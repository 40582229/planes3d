import * as three from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
// buildContours is imported by the contour block below — uncomment both together
import { buildSurface, loadElevationGrid, projector } from 'earth-geo-data'
import type { GlobeView } from 'earth-geo-data'

/* ════════════════════════════════════════════════════════════════════════════
   planes3d — live aircraft over a real globe

   The whole application, in one file: real elevation data becomes a sphere, and
   the ADS-B feed from the receiver on the roof becomes aircraft on it.

       fetch JSON  ->  decode base64  ->  Float32Array of metres
                   ->  BufferAttribute  ->  geometry  ->  object  ->  scene

   The fetching, the decoding and the projection live in the earth-geo-data
   package, because they are the same for forty-two datasets and none of them is
   what this page is about. What is left here is the scene: three setAttribute
   calls and an object.
   ════════════════════════════════════════════════════════════════════════════ */

/* ── the data, in one call ──────────────────────────────────────────────────
   `positions` is x, y, z per vertex, already on a sphere — 6,294,528 numbers,
   that is 2,098,176 vertices.

   `colors` is the same length, r g b per vertex, from the elevation ramp.

   The conversion those numbers went through is worth knowing once, because it
   is where the classic itemSize mistake comes from:

     the file stores ONE height per grid cell — an altitude, with no x and no z.
     Handing it straight to BufferAttribute(heights, 3) is the classic NaN:
     524288 numbers is not divisible by 3, so the last vertex reads past the end
     of the array and comes back undefined.

     A globe is just an equirectangular map, so the two grid indices become two
     angles — column → longitude −180°..180°, row → latitude +90°..−90° — and the
     height pushes the point out from the centre by that much more. Where column 0
     starts and how far the columns run are in the file's header, and the loader
     reads them there instead of assuming: a globe turned about its own axis still
     looks like a globe, and that is exactly how it can be wrong without looking
     wrong. One extra column is written past the last one so the seam closes.

   buildSurface() in earth-geo-data is that conversion, with the arithmetic
   spelled out.
   ─────────────────────────────────────────────────────────────────────────── */

const elevation = await loadElevationGrid('terrain-4096',{ base: '/data/earthGeoData/'})
/* The one description of the scene's scale. The mesh, the aircraft placer and
   the camera framing all read it, so they cannot drift apart — which is exactly
   what had happened here: the view had grown to radius 10000 while the camera
   was still parked where a radius-20 globe needed it. */
const VIEW: GlobeView = {
    surface: 'plane',
    radius: 20000, // how wide the map is, in scene units
    heightExaggeration: 15, // 1 = true to life — and true to life is flat
    longitudeOffset: -45, // -45 turns 0°E — Africa and Europe — to face the camera
}

const globe   = buildSurface(elevation, { view: VIEW })

const { positions, colors, indices, width, height } = globe



console.log(`globe: ${width} x ${height} grid -> ${positions.length} numbers`)
console.log(`  = ${positions.length / 3} vertices (${positions.length % 3 === 0 ? 'whole number, good' : 'NOT divisible by 3 — NaN incoming'})`)

const canvas = document.querySelector<HTMLCanvasElement>('canvas.canvas')!
const scene = new three.Scene()
/* Near used to be 10 units, which is 20 km — so anything closer than that was
   clipped away, and "zoom to the ground" cut the ground off before you got there.
   Far only has to cover the furthest corner of the map from the furthest camera. */
/* `far` has to reach the furthest thing from the furthest camera, and the two
   surfaces are furthest apart in different places: the map is 2·radius wide and
   you stand 1.3 radii off it, while a globe you have to get outside of and its
   far side is another radius beyond the centre. 16 radii covers both. */
const camera = new three.PerspectiveCamera(45, window.innerWidth / window.innerHeight, 1, VIEW.radius * 16)

/* Home is the one camera position that has to know what it is looking at.
   A plane is 2·radius wide and radius deep, so 0.7 radii up and 1.1 out frames
   all of it at an angle you can read the relief from. A globe has to be got
   outside of: 2.6 radii out and 1.0 up is a distance of 2.8 radii, where the
   tangent circle is 21° off the axis against a 22.5° half-fov — the whole ball
   inside the frame, poles included. */
camera.position.set(
  0,
  VIEW.surface === 'sphere' ? VIEW.radius * 1.0 : VIEW.radius * 0.7,
  VIEW.surface === 'sphere' ? VIEW.radius * 2.6 : VIEW.radius * 1.1,
)

const renderer = new three.WebGLRenderer({ canvas, antialias: true })
/* One device pixel is not one CSS pixel. On a retina screen this is 2, and
   without this line every contour is drawn at half the thickness the browser
   then scales up — which is what "the lines look jagged" actually means. Capped
   at 2, because a 3x phone would otherwise render nine times the pixels for a
   difference nobody can see. */
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
renderer.setSize(window.innerWidth, window.innerHeight)
/* ── the contours are off ───────────────────────────────────────────────────
   Two point two million line segments, alpha-blended, on every frame — by far the
   most expensive thing in this scene and the first thing to go when the globe has
   to turn smoothly. The terrain alone already reads as a planet.

   To bring them back: uncomment this block and put buildContours back in the
   import at the top of the file.
   ─────────────────────────────────────────────────────────────────────────── */
// /* Both halves of the planet. Seven heights below sea level, nine above it, which
//    is what HYPSOMETRIC_LEVELS already is — listed out here so you can see the two
//    groups and delete one of them to compare. The ocean levels are the majority of
//    the geometry (1,402,314 of 2,197,861 segments on this grid) because the sea
//    floor is the largest surface there is: those are the lines drawing the ridges,
//    trenches and shelf breaks. The land levels are the ones that read as mountains.
//
//    The tracer sorts them ascending, so they come back -6000 first and 6000 last
//    whatever order they go in here. */
// const lines = buildContours(globe, {
//   levels: [
//     -500, -1000, -2000, -3000, -4000, -5000, -6000, // ocean
//     250, 500, 1000, 1500, 2000, 3000, 4000, 5000, 6000, // land
//   ],
// })
//
// const geomecountourGeometry = new three.BufferGeometry()
// geomecountourGeometry.setAttribute('position', new three.BufferAttribute(lines.positions, 3))
// /* The contours lie *on* the terrain, not above it, so this material is doing real
//    work: a hard opaque line fights the surface underneath it, and alpha blending
//    is what turns a million one-pixel segments into a soft texture instead of a
//    field of jagged specks. It is how vector-globe-ts draws them — pale blue at
//    30%, not writing depth. */
// const contourMaterial = new three.LineBasicMaterial({
//   color: 0xbfe4ff,
//   transparent: true,
//   opacity: 0.3,
//   depthWrite: false,
// })
// scene.add(new three.LineSegments(geomecountourGeometry, contourMaterial))


/* ── orbit controls: drag to spin, wheel to zoom ────────────────────────────
   One object, given the camera and the element it listens on. It edits
   camera.position for you as you drag, so from here on the camera belongs to the
   controls — you never set camera.position yourself again.

   The one thing that must not be forgotten is controls.update() inside the
   render loop. Miss it and the drag is ignored. It is needed every frame because
   damping keeps moving the camera for a moment after you let go; with
   enableDamping = false you could call it once after each change instead.
   ─────────────────────────────────────────────────────────────────────────── */
const controls = new OrbitControls(camera, renderer.domElement)

// the globe is centred on the origin, and that is the one point the camera looks at
controls.target.set(0, 0, 0)

controls.enableDamping = true // glide to a stop instead of stopping dead
controls.dampingFactor = 0.05
controls.rotateSpeed = 0.6

/* Distance is the zoom, and both ends come out of VIEW rather than out of habit.

   It is the distance to the *target*, not to the middle of the world — that
   distinction is the whole of it. On the map the target sits on the ground, so
   "5 units from it" is 10 km above the ground. On a globe with zoomToCursor on,
   the target is dragged along the pointer ray every time you turn the wheel, so
   it ends up on the surface too, and the same 5 units is the same 10 km. Reading
   the floor as a distance from the Earth's centre instead is what had it stuck
   at 1.02 radii — 127 km up, nowhere near close enough to see anything. */
controls.minDistance = VIEW.radius * 0.0005

/* Far, this time, is a distance from the middle: the map is 2 radii wide, so 4
   holds all of it; the globe is 2 radii across and you stand 2.8 radii off it, so
   6 holds all of that. */
controls.maxDistance = VIEW.radius * (VIEW.surface === 'sphere' ? 6 : 4)

/* The wheel zooms toward the pointer instead of toward the target. Without it,
   every zoom pulls the camera toward the orbit centre — from the edge of the map
   that means the ground you are pointing at slides away instead of filling the
   screen, which reads as the controls fighting you. */
controls.zoomToCursor = true

/* How far up and down you may swing — the one direction a map and a globe
   disagree about.

   Plane: the ground is drawn double-sided, so from underneath it is a flat sheet
   with the terrain poking through it. Elevation stops just short of horizontal,
   so you can get down to the horizon and never past it.

   Globe: there is no underneath. The camera already orbits outside the ball (the
   near limit is 1.02 radii), so the range runs pole to pole and the Arctic and
   the Antarctic are ordinary places to look at. Stopping this at the equator is
   what made the globe feel like it would only turn one way round. */
controls.minPolarAngle = 0.05
controls.maxPolarAngle = VIEW.surface === 'sphere' ? Math.PI - 0.05 : Math.PI / 2 - 0.02

/* Panning is the part that moves the world instead of spinning it, and
   screenSpacePanning is the flag that decides how. With it off, a drag slides
   the target along the ground plane only — you can travel east and north, never
   up. With it on, the drag follows the screen, so the camera translates on all
   three axes, up included.

   Right-drag pans, left-drag still orbits, and the wheel is the third axis. */
controls.enablePan = true
controls.screenSpacePanning = true
controls.panSpeed = 1
controls.keyPanSpeed = 30 // arrow keys: panning a globe needs a coarse step

/* Once you can move freely you can also lose the globe off the edge of the
   screen, so home is one key. R restores the camera and the target together. */
const home = camera.position.clone()

addEventListener('keydown', (event) => {
  if (event.key !== 'r' && event.key !== 'R') return
  camera.position.copy(home)
  controls.target.set(0, 0, 0)
  controls.update()
})

/* ── the four lines this lesson is about ────────────────────────────────────
   Everything above produced typed arrays. This is where they become a picture,
   and it is the same four moves as lesson 01:

     positions (Float32Array)  ->  BufferAttribute(positions, 3)
     ->  geometry.setAttribute('position', ...)  ->  Mesh  ->  scene.add

   `itemSize` 3 because a vertex is three numbers. Get it wrong and the GPU reads
   a triangle's worth of vertices out of two triangles' worth of data — the
   mountain range you were expecting comes out as a spiral.

   setIndex is the one that is new here. Lesson 03 built a triangle strip by
   repeating vertices; a globe with 8.4 million vertices cannot afford to repeat
   anything, so the index says which three vertices make each triangle and every
   vertex is stored once. It is the difference between 25 million numbers and 6.
   ─────────────────────────────────────────────────────────────────────────── */
const geometry = new three.BufferGeometry()
geometry.setAttribute('position', new three.BufferAttribute(positions, 3))
geometry.setAttribute('color', new three.BufferAttribute(colors, 3))
geometry.setIndex(new three.BufferAttribute(indices, 1)) // 1 number per index

// ── normals: the price of a lit material ───────────────────────────────────
// MeshBasicMaterial ignores light, so it never asks which way a surface faces.
// MeshStandardMaterial and MeshPhysicalMaterial do, and they read it from a
// `normal` attribute that this geometry has never had: the shader does
// `vec3 objectNormal = vec3( normal )` and an attribute you did not supply reads
// as zero, so every normal is (0,0,0) and nothing lights up — a black globe.
//
// computeVertexNormals() averages the faces around each vertex and writes it.
// It costs a second at load and 96 MB for this grid (one more vec3 per vertex),
// which is why it is worth knowing you only pay it when you want light.
geometry.computeVertexNormals()

/* ── light ──────────────────────────────────────────────────────────────────
   And now something has to actually shine on it. Two lights is the usual
   starting pair: an ambient light that lifts everything evenly so nothing is
   ever black, and a directional light from one side that gives the relief a
   lit face and a shadowed face.

   The intensities look high. That is not a mistake: a three.js light is divided
   by PI on its way into the surface (the Lambert BRDF), so a white surface
   facing a light of intensity 1 reflects 1/PI — a third of what you asked for.
   Ambient 1.5 plus directional 1.6 gives about (1.5 + 1.6)/PI = 0.99 facing the
   light and 1.5/PI = 0.48 turned away from it: full brightness where it is lit,
   half in shadow, and the colours stay recognisable over the whole sphere.

   Move the light and the terrain changes shape in front of you — that is the
   whole point of paying for normals.
   ─────────────────────────────────────────────────────────────────────────── */
scene.add(new three.AmbientLight(0xffffff, 1.5))
const sun = new three.DirectionalLight(0xffffff, 1.6)
sun.position.set(VIEW.radius * 0.4, VIEW.radius * 0.8, VIEW.radius * 0.3) // over the viewer's shoulder, where the camera starts
scene.add(sun)

// The terrain is opaque and unclipped: you want to see all of it, sea floor
// included.
//
// MeshPhysicalMaterial is MeshStandardMaterial plus clearcoat, sheen, iridescence
// and transmission. None of those are set here, so this globe is paying for
// machinery it does not use — swap it for MeshStandardMaterial and you get the
// same picture. It is also why the material is no longer the whole story: a lit
// material needs the normals and the lights above, where MeshBasicMaterial
// needed neither.
const material = new three.MeshPhysicalMaterial({ vertexColors: true, side:three.DoubleSide  })
/* Push the terrain back in depth without moving it a millimetre, so the contours
   lying exactly on its surface win the depth test cleanly. The two numbers are in
   different units — a slope factor and a constant offset — and 1 and 1 is the
   smallest pair that reliably works on every driver. */
material.polygonOffset = true
material.polygonOffsetFactor = 1
material.polygonOffsetUnits = 1

const mesh = new three.Mesh(geometry, material)
scene.add(mesh)

/* ── what you are looking at ────────────────────────────────────────────────
   A real globe, from real measurements, in the same four moves as lesson 01.

   Two knobs are yours, both fields of the `view` argument to loadGlobe():

     radius              how big the globe is in your scene (this demo: 20)
     heightExaggeration  default 30. Set it to 1 for true scale — and see how
                         flat Earth really is: the whole range of relief is
                         16 km against a 6371 km radius, 0.25% of it.

   And the thing to try first if it looks wrong: the camera is at (28, 16, 28)
   looking at the origin, so a globe of radius 20 fills the view. If you see
   nothing, check the console — the vertex count is printed above, and it tells
   you whether the array is a whole number of vertices.

   One thing this file deliberately still gets wrong, because it is a one-word
   change and a good exercise: terrain-4096 stores *bedrock* elevation, so
   Antarctica is drawn with the ice taken off and reads 276 m at the South Pole
   instead of 2834. Swap the id for 'etopo2022-surface-4096' and the ice is back.
   ─────────────────────────────────────────────────────────────────────────── */

/* ── one live aircraft, exactly as the relay sends it ───────────────────────
   gpswebsocketapi merges dump1090's SBS stream per airframe and pushes the whole
   object on every update, so one message is one aircraft. Everything except hex
   is optional, because an aircraft only says what its transponder can say.

   The units are aviation units, not SI: altitude in feet, speed in knots, track
   in degrees clockwise from true north, vertical rate in feet per minute. */
type EmitterCategory =
  | 'A0' | 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6' | 'A7'
  | 'B1' | 'B2' | 'B3' | 'B4' | 'B6' | 'B7'
  | 'C1' | 'C2' | 'C3' | 'C4' | 'C5'

interface Aircraft {
  /** ICAO 24-bit address, uppercase hex. The stable key for this airframe. */
  hex: string
  callsign?: string
  /** Barometric altitude in feet — above the standard datum, not the ground. */
  altitude?: number
  /** WGS84 decimal degrees. Absent until the dump resolves a first fix. */
  lat?: number
  lon?: number
  /** Ground speed in knots. */
  speed?: number
  /** Degrees clockwise from true north. */
  track?: number
  /** Feet per minute, negative descending. */
  verticalRate?: number
  squawk?: string
  onGround?: boolean
  category?: EmitterCategory
  /** Epoch milliseconds when the relay last heard anything for this aircraft. */
  lastSeen: number
}

/* Written as a guard because `if (a.lat && a.lon)` silently drops every aircraft
   exactly on the equator or the Greenwich meridian — 0 is falsy. */
function hasPosition(
  aircraft: Aircraft,
): aircraft is Aircraft & { lat: number; lon: number } {
  return aircraft.lat !== undefined && aircraft.lon !== undefined
}

/* ── the live traffic ───────────────────────────────────────────────────────
   One WebSocket, one Map, one clone of the model per aircraft. That is the whole
   of it: a message arrives, the plane moves there. Nothing is simulated yet.

   The relay on the Pi (gpswebsocketapi) already merged the dump's SBS stream, so
   one message is one whole aircraft — no decoding, no CPR, no merging here. If it
   has a position it can be drawn, and the relay does not send the ones that
   cannot be.

   The position is not typed in. `projector(VIEW)` is the same conversion the
   terrain went through, so an aircraft cannot land somewhere the map disagrees
   with: write(lon, lat, metres) gives back scene x, y, z, and the altitude is
   exaggerated by the same figure the relief is — because both are one multiply.

   Every model in public/data/models was authored nose down +Z, in metres, at the
   real size of the aircraft it stands for. three.js calls -Z forward, so each is
   turned round once inside a wrapper; after that the wrapper is a place and a
   frame, and the only size number is the one factor they all share.

   Both of those — where the frame points and how many units a metre is — are
   questions only the surface can answer, so both are asked of it below rather than
   written down as plane numbers.
   ─────────────────────────────────────────────────────────────────────────── */
const RELAY_URL =
  new URLSearchParams(location.search).get('relay') ?? 'ws://192.168.0.184:3001'

/* ── size: the first place the surface changes the answer ───────────────────
   How big the icon reads, not how big an aeroplane is. 36 m of real aircraft on a
   map 20000 units wide is 0.02 of a unit — a pixel of nothing. Every map draws its
   aircraft oversized; the only choice is whether the number is written down.

   The number that survives a change of surface is an *angle*, not a length. A
   plane is 2·radius wide, so one degree is radius/180 units; a globe of the same
   radius is 2π·radius round, so one degree is π times bigger. Size the fleet off
   `radius` and switching sphere <-> plane resizes every aircraft on screen by
   3.14 without touching the models. Size it off degrees and it does not move.

   A320_DEGREES is the old plane figure written as what it always was: 0.0004
   radii at radius/180 units per degree is 0.072° of the map, about 8 km of
   ground, which is the width the whole fleet is scaled against. */
const A320_METRES = 36 // the reference: one shared factor, so an A380 is twice a Cessna
const A320_DEGREES = 0.072
const UNITS_PER_DEGREE =
  VIEW.surface === 'sphere' ? (VIEW.radius * Math.PI) / 180 : VIEW.radius / 180
const PLANE_UNITS = A320_DEGREES * UNITS_PER_DEGREE
const METRES_TO_UNITS = PLANE_UNITS / A320_METRES

/* Altitude is exaggerated by the same figure as the relief — that is what makes
   a mountain look like a mountain — and at cruise that is a problem: 10 km comes
   out as 314 units, taller than Everest's 278, so every airliner sits at
   satellite height. Aircraft get their own, smaller factor. Set it to 1 for
   honest heights. */
const ALTITUDE_SCALE = 1.0

/* Which way the model's nose points in its own coordinates, turned to match
   the wrapper's -Z forward. The GLBs are authored nose-down-+Z, so this is pi.
   It is a rotation *inside* the wrapper, so it is the same on either surface. */
const MODEL_YAW = Math.PI

const place = projector(VIEW)
const at = new Float32Array(3)

/* ── orientation: the second place, and the bigger one ──────────────────────
   A plane has one up (+y) and one north (-z) everywhere, which is why a fleet
   turned by `rotation.y` alone works there. A globe has neither: up is the
   radius under the aircraft, north runs along the meridian, and at 50°N the local
   vertical is 50° off the pole axis — so the same one-line rotation lays every
   aircraft on its side, all pointing the same way in world axes.

   So the axes are built per surface, and `receive` does not care which is on.
   Right-handed, east × north = up, because that is what the projector writes:

     plane   up +y, east +x, north -z
     sphere  up = the position (the projector puts the aircraft on a radius),
             east = pole × up, north = up × east

   The model is then placed in that frame: local +Y is up, local -Z is the nose,
   and the wrapper's basis is the rotation that says so. */
const POLE = new three.Vector3(0, 1, 0)
const upAxis = new three.Vector3()
const eastAxis = new three.Vector3()
const northAxis = new three.Vector3()
const heading = new three.Vector3()
const rightAxis = new three.Vector3()
const backAxis = new three.Vector3()
const basis = new three.Matrix4()
const RADIANS = Math.PI / 180

function orient(mesh: three.Object3D, x: number, y: number, z: number, track: number | undefined): void {
  if (VIEW.surface === 'sphere') {
    upAxis.set(x, y, z).normalize()
    eastAxis.crossVectors(POLE, upAxis)
    /* Exactly at a pole the pole axis and the vertical are the same line and
       there is no east. Any direction will do; +x keeps the maths finite. */
    if (eastAxis.lengthSq() < 1e-8) eastAxis.set(1, 0, 0)
    eastAxis.normalize()
    northAxis.crossVectors(upAxis, eastAxis)
  } else {
    upAxis.copy(POLE)
    eastAxis.set(1, 0, 0)
    northAxis.set(0, 0, -1)
  }

  /* Track is degrees clockwise from north — aircraft, not maths — so east is
     sin and north is cos, and the nose is that heading. */
  const theta = (track ?? 0) * RADIANS
  heading.copy(northAxis).multiplyScalar(Math.cos(theta)).addScaledVector(eastAxis, Math.sin(theta))
  /* nose -Z, so the frame's third axis points backwards: right = east·cosθ -
     north·sinθ is the one that gives east × north = up on both surfaces. */
  rightAxis.copy(eastAxis).multiplyScalar(Math.cos(theta)).addScaledVector(northAxis, -Math.sin(theta))
  backAxis.copy(heading).negate()

  mesh.quaternion.setFromRotationMatrix(basis.makeBasis(rightAxis, upAxis, backAxis))
}

interface Tracked {
  readonly mesh: three.Group
  lastSeen: number
}

const traffic = new Map<string, Tracked>()

/* The feed carries exactly one piece of type information — the emitter category,
   four bits wide — so these thirteen silhouettes are the whole world of aircraft
   we can be told about. Anything else, including A0 ("no information"), gets an
   airliner: an unidentified aircraft over Britain is an airliner about nine times
   in ten. B5 does not exist. */
const MODEL_FOR: Readonly<Record<string, string>> = {
  A1: 'a1', A2: 'a2', A3: 'a3', A4: 'a4', A5: 'a5', A6: 'a6', A7: 'a7',
  B1: 'b1', B2: 'b2', B3: 'b3', B4: 'b4', B6: 'b6', B7: 'b7',
}
const FALLBACK_MODEL = 'a3'

const MODEL_KEYS = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7',
                    'b1', 'b2', 'b3', 'b4', 'b6', 'b7']

/* Load once, clone per aircraft. A clone shares geometry and materials with the
   original, so a hundred aircraft cost one model's worth of memory — the same
   trick as instancing, with none of the setup. */
function loadModel(key: string): Promise<[string, three.Group]> {
  return new Promise((resolve, reject) => {
    new GLTFLoader().load(
      `/data/models/ac_${key}.glb`,
      (gltf) => {
        const model = gltf.scene
        model.rotation.y = MODEL_YAW // nose +Z -> nose -Z

        // authored in metres at life size: one shared factor keeps the proportions
        model.scale.setScalar(METRES_TO_UNITS)

        // centre it, then lift it so the bottom of the aircraft sits at the height
        // the feed reports — a fire truck at 0 must not be half underground
        const box = new three.Box3().setFromObject(model) // already in scene units
        const centre = box.getCenter(new three.Vector3())
        const height = box.max.y - box.min.y
        model.position.copy(centre).negate()
        model.position.y += height * 0.5

        const wrapper = new three.Group()
        wrapper.add(model) // wrapper.position = where, wrapper.rotation = which way
        resolve([key, wrapper])
      },
      undefined,
      reject,
    )
  })
}

const templates = new Map<string, three.Group>()
for (const [key, wrapper] of await Promise.all(MODEL_KEYS.map(loadModel))) {
  templates.set(key, wrapper)
}

function receive(raw: string): void {
  const message = JSON.parse(raw) as Aircraft
  if (!hasPosition(message)) return // the relay filters these too; belt and braces

  /* C1–C5 are airport vehicles and fixed obstacles, not aircraft. They transmit a
     position like everything else, and the relay forwards them, but a fire truck
     sitting on a taxiway is not traffic — do not fly an aeroplane icon to it. */
  if (message.category?.startsWith('C')) return

  let entry = traffic.get(message.hex)
  if (!entry) {
    const template = templates.get(MODEL_FOR[message.category ?? ''] ?? FALLBACK_MODEL)
    if (!template) return // models still loading, or one of them failed
    entry = { mesh: template.clone(true), lastSeen: 0 }
    scene.add(entry.mesh)
    traffic.set(message.hex, entry)
  }

  // feet in the feed, metres here, because the projector's exaggeration is per metre
  const altitudeM = (message.altitude ?? 0) * 0.3048 * ALTITUDE_SCALE
  place.write(at, 0, message.lon, message.lat, altitudeM)
  entry.mesh.position.set(at[0], at[1], at[2])

  /* The map writer says *where*; this says *which way*. On the plane it is one
     turn about y; on the globe the aircraft's up is a different direction in
     every place on it. */
  orient(entry.mesh, at[0], at[1], at[2], message.track)

  entry.lastSeen = Date.now()
}

/* The relay restarts, the wifi drops, the Pi sleeps — so a closed socket is not
   the end of the demo, it is two seconds of missing traffic. */
function listen(): void {
  const socket = new WebSocket(RELAY_URL)
  socket.onopen = () => console.log(`relay: ${RELAY_URL}`)
  socket.onmessage = (event) => receive(event.data as string)
  socket.onerror = () => socket.close()
  socket.onclose = () => setTimeout(listen, 2000)
}

listen()

/* An aircraft that stops sending never gets another message, so without this it
   would sit on the map forever. `lastSeen` is local time, not the relay's — the
   two clocks are not the same clock. */
const STALE_MS = 30_000

function tick(): void {
  /* The target is what the camera orbits. On the map, let it sink below the
     ground — vertical panning will do it — and the camera follows it underneath,
     so the input is clamped instead. Clamping the camera afterwards would be
     fought by controls.update() every frame. The globe's target is the centre of
     the Earth and never moves. */
  if (VIEW.surface === 'plane' && controls.target.y < 0) controls.target.y = 0

  controls.update() // <- without this line the dragging does nothing

  const cutoff = Date.now() - STALE_MS
  for (const [hex, entry] of traffic) {
    if (entry.lastSeen > cutoff) continue
    scene.remove(entry.mesh)
    traffic.delete(hex)
  }

  renderer.render(scene, camera)
  window.requestAnimationFrame(tick)
}
tick()

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight
  camera.updateProjectionMatrix()
  renderer.setSize(window.innerWidth, window.innerHeight)
})
