# Smoke

Smoke for a three.js scene: a plume rising from a chimney, a vent or a burning wreck, and puffs on
demand for a landing, a cannon shot or something vanishing. Each puff is shaded like a lit volume,
bright on the side toward the light and dark beneath. The plume and every puff draw in one call.
Made by [Tyrbo](https://tyrbo.ai) and free under the MIT license.

## Use it

Copy `smoke.js` into your game. It imports only `three` (written for 0.186).

```js
import { createSmoke } from './smoke.js';

const smoke = createSmoke(scene, { preset: 'plume' });
smoke.object.position.set(0.3, 2.9, 0); // the top of the chimney

// every frame, with the seconds since the last one:
smoke.update(dt);

// a puff anywhere in the world, say where a crate vanished:
smoke.puff(crate.position, 12);
```

For puffs alone, with no plume, pass `{ puffs: 0 }`. See it live in [the gallery](https://tyrboai.github.io/threefx/#smoke). Tap the ground to
puff smoke there.

## Options

Every option is optional; a preset fills the rest.

| Option    | Plume            | Steam        | Black        | What it does                                    |
| --------- | ---------------- | ------------ | ------------ | ----------------------------------------------- |
| `preset`  | default          | `'steam'`    | `'black'`    | The kind to start from.                         |
| `puffs`   | 72               | 64           | 80           | Puffs in the rising plume; 0 for bursts only.   |
| `bursts`  | 48               | 48           | 48           | Slots for `puff()`; the oldest is reused.       |
| `life`    | 6                | 2.6          | 6.5          | Seconds a plume puff lives.                     |
| `rise`    | 0.75             | 1.4          | 1            | Units a second it rises.                        |
| `spread`  | 0.9              | 0.7          | 1.1          | How far the plume widens.                       |
| `size`    | `[0.7, 3]`       | `[0.4, 1.9]` | `[0.9, 3.6]` | A puff's width at birth and at death.           |
| `color`   | `#d8d4cf`        | `#ffffff`    | `#5b5753`    | Colour on the lit side.                         |
| `shade`   | `#56524f`        | `#aebcc6`    | `#121111`    | Colour on the dark side.                        |
| `opacity` | 0.75             | 0.6          | 0.92         | How thick it is, 0 to 1.                        |
| `wind`    | `[0.35, 0, 0]`   | `[0.2,0,0]`  | `[0.45,0,0]` | Wind in units a second; it bends the plume.     |
| `light`   | `[-0.5,0.8,0.4]` | same         | same         | Direction the light comes from: match your sun. |
| `seed`    | random           | random       | random       | The same seed gives the same smoke.             |

Smoke lit by your sun: `createSmoke(scene, { light: sun.position.toArray() })` for a
directional light aimed at the origin.

## What it gives back

- `object`: the plume's group; place it, or add it to something that moves.
- `update(dt)`: moves it on by `dt` seconds. Call it once a frame.
- `puff(at, count = 10, strength = 1)`: a burst at a point in the world.
- `stop()`: no new plume puffs; the last ones rise away. `start()` starts it again. `rising` says
  which.
- `dispose()`: removes it from the scene and frees its GPU memory.

## How it works

Each puff is one instance of a single quad. A plume puff loops in the vertex shader from its own
seed and the clock; a burst writes its puffs' start into a fixed ring of slots, so nothing is
made or thrown away while the game runs. The fragment shader roughens a ball with two layers of a
small noise picture (made in code at start) and lights it from `light`. It follows the scene's fog
and the renderer's tone mapping. Large soft puffs fill many pixels: on a phone, fewer `puffs` or
a smaller `size` keeps the frame fast.

## License

MIT (see [LICENSE](../LICENSE)): use it in any project, commercial or not, and change it as you
like. Keep the notice at the top of the file with it.
