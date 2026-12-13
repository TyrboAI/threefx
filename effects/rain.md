# Rain

Rain for a three.js scene: thousands of streaks slanted by the wind, falling in a box that follows
the camera, and where each drop lands a ripple on the ground and a small crown of droplets. Drops
near a lamp catch its light. Made by [Tyrbo](https://tyrbo.ai) and free under the MIT license.

## Use it

Copy `rain.js` into your game. It imports only `three` (written for 0.186).

```js
import { createRain } from './rain.js';

const rain = createRain(scene, { follow: camera });

// every frame, with the seconds since the last one:
rain.update(dt);
```

Add it to the scene itself, not to a moved group: the drops are placed in the world, in a box
around `follow`. It splashes on flat ground at `ground` height; a roof or a table does not stop a
drop. For a lighter shower set `rain.drops = 800`; for a phone, start with fewer drops.

See it live in [the gallery](https://tyrboai.github.io/threefx/#rain). Tap for a flash of lightning (the stage's own).

## Options

Every option is optional.

| Option     | Default         | What it does                                                     |
| ---------- | --------------- | ---------------------------------------------------------------- |
| `follow`   | none            | The object the rain falls around, usually the camera.            |
| `drops`    | 2400            | Drops falling at once; `rain.drops` shows fewer later.           |
| `splashes` | 0.25            | Share of the drops that splash where they land, 0 to 1.          |
| `area`     | 22              | Width of the box of rain, in world units.                        |
| `height`   | 12              | Height it falls from, above the ground.                          |
| `ground`   | 0               | Height of the ground the drops splash on.                        |
| `speed`    | 13              | Units a second a drop falls.                                     |
| `wind`     | `[1.6, 0, 0.5]` | Units a second the wind carries a drop sideways.                 |
| `length`   | 0.55            | Length of a streak.                                              |
| `width`    | 0.015           | Width of a streak.                                               |
| `color`    | `#b9c9da`       | Colour of the rain. In a bright scene, a darker grey shows more. |
| `opacity`  | 0.55            | How strong it shows, 0 to 1.                                     |
| `lamp`     | none            | `{ position, color, range }`: a light the drops catch near it.   |
| `seed`     | random          | The same seed gives the same rain.                               |

## What it gives back

- `update(dt)`: moves the rain on by `dt` seconds and its box to `follow`. Call it once a frame.
- `drops`: how many drops are drawn, up to the number made; set it for a heavier or lighter shower.
- `setWind(x, z)`: changes the wind at once.
- `setLamp(lamp)`: moves the light the drops catch, or `setLamp(null)` for none.
- `object`: the rain's group; leave it at the origin.
- `dispose()`: removes it from the scene and frees its GPU memory.

## How it works

Each drop is an instance of one quad, stretched along its path in the vertex shader. A drop's
place comes from its seed and the clock: it falls, lands, and starts again somewhere new in the
box, which wraps around the camera as it moves. Its splash reads the same seed, so it lands right
under the drop that made it. `update` sends a few numbers to the GPU and allocates nothing; the
whole storm is two draw calls. It follows the scene's fog and the renderer's tone mapping.

## License

MIT (see [LICENSE](../LICENSE)): use it in any project, commercial or not, and change it as you
like. Keep the notice at the top of the file with it.
