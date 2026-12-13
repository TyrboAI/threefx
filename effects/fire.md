# Fire

A campfire or a torch for a three.js scene: flames, rising embers, smoke, a soft glow and a warm
pool of light on the ground, all in one draw call, with a flickering point light. Made by
[Tyrbo](https://tyrbo.ai) and free under the MIT license.

## Use it

Copy `fire.js` into your game. It imports only `three` (written for 0.186).

```js
import { createFire } from './fire.js';

const fire = createFire(scene, { preset: 'campfire' });
fire.object.position.set(2, 0, -1);

// every frame, with the seconds since the last one:
fire.update(dt);
```

For a torch, add the fire to the torch's model so it moves with it:

```js
const flame = createFire(torchModel, { preset: 'torch' });
flame.object.position.y = 1.4; // the top of the torch
```

See it live in [the gallery](https://tyrboai.github.io/threefx/#fire). Tap the ground to light a fire; tap a fire to put it out.

## Options

Every option is optional; a preset fills the rest.

| Option       | Campfire  | Torch     | What it does                                      |
| ------------ | --------- | --------- | ------------------------------------------------- |
| `preset`     | default   | `'torch'` | The shape to start from.                          |
| `radius`     | 0.42      | 0.13      | Width of the base, in world units.                |
| `height`     | 1.35      | 0.62      | How high the flames reach.                        |
| `flames`     | 64        | 30        | Flame particles: fuller, and more pixels to fill. |
| `embers`     | 40        | 12        | Sparks rising above it.                           |
| `smoke`      | 14        | 10        | Smoke puffs; 0 for none.                          |
| `life`       | 0.95      | 0.62      | Seconds a flame lives; shorter is livelier.       |
| `core`       | `#fff1c2` | `#fff4cf` | Colour at the hot base.                           |
| `flame`      | `#ff8a2a` | `#ff9a36` | Colour of the body (and of the light).            |
| `tip`        | `#d4280c` | `#e0401a` | Colour at the tips.                               |
| `smokeColor` | `#2b2622` | `#2b2622` | Colour of the smoke.                              |
| `brightness` | 1         | 1         | How much light the flames add.                    |
| `wind`       | `[0,0,0]` | `[0,0,0]` | Which way and how far the flames lean, in units.  |
| `light`      | 9         | 3         | The point light's intensity; 0 for no light.      |
| `seed`       | random    | random    | The same seed gives the same flicker.             |

A blue magic fire: `createFire(scene, { core: '#e8fbff', flame: '#3fa8ff', tip: '#3a2bd8' })`.

## What it gives back

- `object`: the group to place, scale or parent. Scale it to resize the whole fire.
- `light`: the point light, or `null` when `light` is 0.
- `update(dt)`: moves it on by `dt` seconds. Call it once a frame.
- `stop()`: puts it out; the last flames die away. `start()` lights it again. `burning` says which.
- `dispose()`: removes it from the scene and frees its GPU memory.

## How it works

Each particle (flame, ember, smoke puff, glow) is one instance of a single quad. Its path loops
in the vertex shader from its own random seed and the clock, so `update` sends one number to the
GPU and allocates nothing. Flames cover part of what is behind them and add the rest as light, so
a fire reads on a dark night and in daylight alike. It follows the scene's fog and the renderer's
tone mapping. A campfire is about 120 quads in one draw call; each point light costs a little on
every lit material, so turn `light` off for a row of torches on a phone.

## License

MIT (see [LICENSE](../LICENSE)): use it in any project, commercial or not, and change it as you
like. Keep the notice at the top of the file with it.
