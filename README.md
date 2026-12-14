# 📦 Drone Courier

A small arcade game you play in the browser: fly a delivery drone through a city, grab packages and drop them off before the timer runs out. Your battery keeps draining, so stop at charging pads, and watch out for birds and buildings.

**▶ Play it here:** https://vulpepavel-alt.github.io/drone-courier/

<!-- Add a screenshot or GIF here: ![Gameplay](docs/gameplay.gif) -->

## How to play

| | |
|---|---|
| **Fly** | WASD or arrow keys · on touch screens, drag anywhere |
| **Pause** | P or Esc |
| **Mute** | M |

- Fly over the 📦 to pick it up, then deliver it to the ring before its countdown runs out.
- Faster deliveries score more. Deliveries in a row build a combo, up to **x5**.
- Hover over a ⚡ pad to recharge. Every delivery also gives +10 battery.
- Birds home in on you, and crashing into walls drains the battery.
- The game gets harder with every delivery: tighter timers, more and faster birds.

## Tech

Plain JavaScript and the Canvas 2D API. No frameworks, no build step, no assets: everything is drawn in code.

- **Fixed-timestep game loop** (60 Hz simulation, rendering on `requestAnimationFrame`), so physics behaves the same at any frame rate.
- **Drone physics** with acceleration, drag and a speed cap, plus a fake tilt when moving.
- **Circle-vs-rectangle collision** with bounce and impact damage.
- **Homing AI** for birds, with a limited turn rate so they can be outmaneuvered.
- **Procedural city**: a new random layout of buildings, parks and chargers every run, drawn once to an offscreen canvas.
- **Input abstraction**: keys and a touch virtual joystick map to the same actions.
- **Synthesized sound effects** with the Web Audio API.
- Best score saved in `localStorage`.

```
src/
├── main.js      game loop, states, rules, rendering
├── entities.js  Drone, Bird, Particles
├── world.js     city generation and prerendering
├── input.js     keyboard + touch joystick → actions
├── audio.js     Web Audio sound effects
└── utils.js     small math helpers
```

## Run locally

ES modules need a local server (opening `index.html` directly will not work):

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000. Add `?debug` to the URL to inspect the game state from the console (`game.state`).

## License

MIT
