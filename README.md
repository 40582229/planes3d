# planes3D

Live aircraft on a 3D terrain map, picked up by a radio receiver at home.

A Raspberry Pi with a cheap USB radio stick listens to the position broadcasts aircraft send. A small Node.js relay tidies them up, and a Three.js scene flies a 3D model for every aircraft in range, in real time.

![The 3D terrain map planes3D draws. Aircraft appear once the receiver feed is connected.](docs/screenshot.jpg)

## How it works

```
 RTL-SDR stick + Raspberry Pi ──► dump1090-fa ──► gpswebsocketapi ──WebSocket──► planes3D
 listens on 1090 MHz              decodes ADS-B    Node.js relay                  Three.js scene
```

1. **Radio.** Aircraft broadcast their position, altitude, speed and heading on 1090 MHz (ADS-B). An RTL-SDR stick on a Raspberry Pi receives them and [dump1090-fa](https://github.com/flightaware/dump1090) decodes them.
2. **Relay.** [gpswebsocketapi](https://github.com/40582229/gpswebsocketapi) reads the decoded feed, merges the separate messages each aircraft sends into one record, adds the aircraft's category, and pushes updates to the browser over a WebSocket.
3. **Scene.** The terrain is built from global elevation data by my [earth-geo-data](https://www.npmjs.com/package/earth-geo-data) package, 3.7 km a cell, with height exaggerated 15x so mountains read. Each aircraft gets a 3D model for its type.

## How the code fits together

`src/main.ts` is wiring only. It builds the map once, then turns every relay message into a plane in the sky, runs a single loop per frame, and keeps the corner badge honest.

![The four paths through the code: boot, one relay message, one frame, and the corner badge.](docs/code-flow.png)

Each folder is one job, and a folder is only reached through its `index.ts`: `Globe/` turns elevation data into a mesh and a camera, `Aircraft/` loads the models and keeps the live map of traffic, `Socket/` owns the WebSocket and reports when the relay connects or drops, and `Status/` is the corner badge.

## What's interesting in the code

- **A model per aircraft type.** ADS-B tells you an aircraft's emitter category: light, large, heavy, rotorcraft, glider, balloon, drone and so on. Each category has its own model, and all share one scale, so an A380 shows up about twice the size of a Cessna. The 13 models were made by an AI agent through a Blender plugin I wrote for DeepSeek's agent harness.
- **Simple, honest motion for now.** Each position update moves the aircraft straight to its new spot and turns it to its reported heading, and an aircraft that stops sending is removed after 30 seconds. Positions arrive about once a second, so movement steps rather than glides. Smoothing, pitch and bank are next, added one tested piece at a time.
- **One source of truth for the map data.** The elevation data — 89 MB, gzipped, one grid of 10800 by 5400 — ships inside the earth-geo-data package. A small Vite plugin serves it straight from the package in development and copies it into the build, so there is no second copy to go stale.
- **The map is sized to the device.** `divisorFor` reads the grid's real size from the package manifest, works out what each step of detail costs at its peak — payload, decoded grid, vertices, indices — and takes the most detailed one the device can be asked for. On a phone that lands on a third of the grid, 698 MB at peak and 13 million triangles instead of 117 million; on a desktop it takes the lot, 3.5 GB.

## Run it

You need a Linux machine (a Raspberry Pi works) with an RTL-SDR USB stick and dump1090-fa, and Node.js 20 or later.

1. Start the relay: see the [gpswebsocketapi README](https://github.com/40582229/gpswebsocketapi). It listens on port 3001.
2. Start the scene. `npm run dev` serves it on every interface, so a phone on the same network can open the LAN address it prints:

   ```sh
   npm install
   npm run dev
   ```

3. Open `http://localhost:3000/?relay=ws://<relay-host>:3001`.

Without a relay you get the map and no aircraft. If the page is served over HTTPS, the browser will only connect to a secure WebSocket (`wss://`), so put the relay behind HTTPS too, for example with ngrok. The live site connects to my Pi's relay through an ngrok tunnel. A badge in the corner says when the relay is offline, or when it's connected but no planes are in range of the antenna.

**Controls:** drag to orbit, scroll to zoom, arrow keys to pan, `R` to reset the camera.

## Built with

TypeScript, Three.js, Vite and [earth-geo-data](https://www.npmjs.com/package/earth-geo-data). The relay is Node.js.

## Licence

[Apache 2.0](LICENSE)
