# Snow

Snow for a three.js scene: flakes that drift down swaying and turning, some soft and some six
armed crystals, falling in a box that follows the camera. Flakes close to the lens grow soft and
out of focus, crystals flash as they turn, and flakes near a lamp catch its warm light. Made by
[Tyrbo](https://tyrbo.ai) and free under the MIT license.

## Use it

Copy `snow.js` into your game. It imports only `three` (written for 0.186).

```js
import { createSnow } from './snow.js';

const snow = createSnow(scene, { follow: camera });

// every frame, with the seconds since the last one:
snow.update(dt);
```

Add it to the scene itself, not to a moved group: the flakes are placed in the world, in a box
around `follow`. They melt away at `ground` height; a roof does not stop a flake. For a lighter
fall set `snow.flakes = 1500`; for a phone, start with fewer flakes.

For a gust, change the wind a little each frame: the flakes drift on from where they are, so a
change of wind never makes them jump.

```js
snow.setWind(0.5 + gust * 3, 0.15);
```

See it live in [the gallery](https://tyrboai.github.io/threefx/#snow). Tap for a gust of wind.

## Options

Every option is optional.

| Option     | Default          | What it does                                                   |
| ---------- | ---------------- | -------------------------------------------------------------- |
| `follow`   | none             | The object the snow falls around, usually the camera.          |
| `flakes`   | 4000             | Flakes falling at once; `snow.flakes` shows fewer later.       |
| `area`     | 16               | Width of the box of snow, in world units.                      |
| `height`   | 8                | Height it falls from, above the ground.                        |
| `ground`   | 0                | Height of the ground, where the flakes melt away.              |
| `speed`    | 0.9              | Units a second a flake falls; bigger flakes fall a bit faster. |
| `wind`     | `[0.5, 0, 0.15]` | Units a second the wind carries a flake sideways.              |
| `sway`     | 0.35             | How far a flake swings side to side as it falls.               |
| `size`     | `[0.03, 0.12]`   | The smallest and largest flake, in world units.                |
| `crystals` | 0.35             | Share of the flakes, the largest, drawn as crystals, 0 to 1.   |
| `color`    | `#f4f8ff`        | Colour of the snow.                                            |
| `opacity`  | 0.9              | How strong it shows, 0 to 1.                                   |
| `lamp`     | none             | `{ position, color, range }`: a light the flakes catch.        |
| `seed`     | random           | The same seed gives the same snow.                             |

## What it gives back

- `update(dt)`: moves the snow on by `dt` seconds and its box to `follow`. Call it once a frame.
- `flakes`: how many flakes are drawn, up to the number made; set it for a heavier or lighter fall.
- `setWind(x, z)`: changes the wind; the flakes drift on with it from where they are.
- `setLamp(lamp)`: moves the light the flakes catch, or `setLamp(null)` for none.
- `object`: the snow's group; leave it at the origin.
- `dispose()`: removes it from the scene and frees its GPU memory.

## How it works

Each flake is an instance of one quad, facing the camera. A flake's place comes from its seed and
the clock: it falls, melts at the ground, and starts again somewhere new in the box, which wraps
around the camera as it moves. The wind's push is summed on the CPU into one offset, so a gust
moves every flake smoothly. `update` sends a few numbers to the GPU and allocates nothing; the
whole fall is one draw call. It follows the scene's fog and the renderer's tone mapping.

## License

MIT (see [LICENSE](../LICENSE)): use it in any project, commercial or not, and change it as you
like. Keep the notice at the top of the file with it.
