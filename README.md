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
3. **Scene.** The terrain is built from global elevation data by my [earth-geo-data](https://www.npmjs.com/package/earth-geo-data) package, with height exaggerated 15x so mountains read. Each aircraft gets a 3D model for its type.

## What's interesting in the code

- **A model per aircraft type.** ADS-B tells you an aircraft's emitter category: light, large, heavy, rotorcraft, glider, balloon, drone and so on. Each category has its own model, and all share one scale, so an A380 shows up about twice the size of a Cessna. The 13 models were made by an AI agent through a Blender plugin I wrote for DeepSeek's agent harness.
- **Smooth motion between updates.** Positions arrive about once a second. Between fixes, dead reckoning carries each aircraft along its speed and track. When a new fix lands, the error is blended in over half a second, so aircraft glide instead of jumping.
- **Believable pitch and bank.** Neither is in the feed, so both are inferred. Pitch comes from the climb rate, fitted over 7 seconds of altitude history. Bank comes from how fast the track turns: a coordinated turn at speed *v* and turn rate *ω* banks atan(*v*·*ω* / *g*). Both are eased, so radio noise doesn't make aircraft wobble.
- **Bad data is handled.** A fix that implies more than 800 knots is ignored. If an aircraft goes quiet, it keeps flying for 3 seconds, then slows to a stop over the next 4.
- **One source of truth for the map data.** The 22 MB of elevation data ships inside the earth-geo-data package. A small Vite plugin serves it straight from the package in development and copies it into the build, so there is no second copy to go stale.

## Run it

You need a Linux machine (a Raspberry Pi works) with an RTL-SDR USB stick and dump1090-fa, and Node.js 20 or later.

1. Start the relay: see the [gpswebsocketapi README](https://github.com/40582229/gpswebsocketapi). It listens on port 3001.
2. Start the scene:

   ```sh
   npm install
   npm run dev
   ```

3. Open `http://localhost:3000/?relay=ws://<relay-host>:3001`.

Without a relay you get the map and no aircraft. If the page is served over HTTPS, the browser will only connect to a secure WebSocket (`wss://`), so put the relay behind HTTPS too, for example with ngrok.

**Controls:** drag to orbit, scroll to zoom, arrow keys to pan, `R` to reset the camera.

## Built with

TypeScript, Three.js, Vite and [earth-geo-data](https://www.npmjs.com/package/earth-geo-data). The relay is Node.js.

## Licence

[Apache 2.0](LICENSE)
