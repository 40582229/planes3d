# AGENTS.md

Guidance for AI coding agents working in this repo.

## What this is

A live 3D aircraft tracker. A Raspberry Pi receives ADS-B broadcasts, a separate relay ([gpswebsocketapi](https://github.com/40582229/gpswebsocketapi)) streams one JSON message per aircraft over a WebSocket, and this page draws each aircraft on a Three.js terrain map built with [earth-geo-data](https://www.npmjs.com/package/earth-geo-data).

Stack: TypeScript (strict), Three.js, Vite. No framework.

## Commands

```sh
npm run dev        # http://localhost:3000/?relay=ws://<relay-host>:3001
npm run typecheck
npm run build      # typecheck + production build into dist/
npm run deploy     # build and publish to GitHub Pages: only when asked
```

Run `typecheck` and `build` after every change.

## Layout

- `src/main.ts`: wiring only. Runs the three `Globe` steps, loads the aircraft, connects the socket to `updateAircraft` and the status badge, and runs the render loop (stale removal, badge, resize).
- `src/Globe/globeDataInit/`: loads the elevation grid and builds the terrain vertices with earth-geo-data; owns the `view` settings. Exports `GlobeData`, the type of what it returns.
- `src/Globe/globeRendererInit/`: scene, camera, renderer and orbit controls (R resets the camera).
- `src/Globe/globeInit/`: terrain mesh, material and lights, added to the scene.
- `src/Aircraft/initAircraft/`: loads one model per category and returns `{ templates, place, traffic }`. Exports `AircraftData`, the type of what it returns.
- `src/Aircraft/updateAircraft/`: handles one relay message: `hasPosition`, then `spawnAircraft` if it's new, then `moveAircraft`.
- `src/Aircraft/aircraft.types.ts` / `aircraft.constants.ts`: types and constants used by more than one Aircraft folder. A constant used in one place stays in that file.
- `src/Socket/initSocket/`: the relay WebSocket; calls `onMessage` per message, reports `onStatus(connected)`, and reconnects after 2 s.
- `src/Status/initStatus/`: the corner badge in `index.html`: "offline" while the relay is down, "no planes in range" when it's up but the sky is empty.
- One function per folder, each with an `index.ts` barrel; each top-level folder's `index.ts` re-exports them all.
- `vite.config.ts`: a small plugin that serves the elevation data from the installed `earth-geo-data` package in dev and copies it into `dist` on build. `base` is `/planes3d/` for GitHub Pages builds.
- `public/data/models/`: one `.glb` per ADS-B emitter category.

## Rules

- **The owner must be able to explain every line.** This is a learning project. Keep changes small and explain them. Don't add features, maths or refactors that weren't asked for.
- **Motion is teleport-only for now.** Each message moves the aircraft straight to its new position and heading. Smoothing is being rebuilt by hand, one piece at a time, in this order: heading, bad-fix filter, lerp smoothing, dead reckoning, bank. Don't jump ahead. When asked about the maths, explain it rather than writing it.
- **New logic goes in small pure functions**, one per file under `src/`, each with a test. There's no test runner yet; ask before adding one (Vitest is the likely choice).
- **Comments: short and in plain English.** One line, saying *why*, not *what*. No essay blocks, no tutorial-style explanations, no commented-out code.
- **camelCase for every identifier we declare**, module-level constants included: `relayUrl`, `modelYaw`, `staleMs`, not `RELAY_URL`. Types and interfaces stay PascalCase (`Aircraft`), and names we don't own keep their own spelling (Three.js APIs, env vars, ADS-B codes like `'A1'`).
- **Derive types from `GlobeData`, don't redeclare them.** Props built from its data use `Pick` / `Omit` on it (`Pick<GlobeData, 'view'>`), so a change to `globeDataInit`'s return flows through. Import types with `import type`.
- **Only the flat map is used** (`view.surface = 'plane'`). Don't add globe-only code.
- **Asset URLs use `import.meta.env.BASE_URL`**, or they break on GitHub Pages.
- **Keep the README honest.** It must describe only what the code actually does. Update it in the same change as the feature.
- **Don't commit, push or deploy unless asked.**
