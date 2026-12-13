# Sky

A sky for a three.js scene: a gradient from the horizon up, a sun with its glow, drifting cartoon
clouds lit from the sun's side with a bright rim toward it, and at night stars that twinkle and a
moon. Three presets: `day`, `sunset` and `night`. Made by [Tyrbo](https://tyrbo.ai) and free under the MIT license.

## Use it

Copy `sky.js` into your game. It imports only `three` (written for 0.186).

```js
import { createSky } from './sky.js';

const sky = createSky(scene, { preset: 'sunset' });

// aim your light with the sky's sun:
light.position.copy(sky.sun.direction).multiplyScalar(50);
light.color.copy(sky.sun.color);

// every frame, with the seconds since the last one:
sky.update(dt);
```

The sky draws behind everything and stays around the camera wherever it goes; it needs no size
and never meets the camera's far plane. Set the scene's fog to the sky's horizon colour so far
hills fade into it. `sky.set({ preset: 'night' })` changes it at once, for a time of day.

See it live in [the gallery](https://tyrboai.github.io/threefx/#sky).

## Options

Every option is optional. A preset sets them all; any option below overrides it.

| Option         | Default           | What it does                                                |
| -------------- | ----------------- | ----------------------------------------------------------- |
| `preset`       | `day`             | `day`, `sunset` or `night`.                                 |
| `zenith`       | preset            | Colour overhead.                                            |
| `horizon`      | preset            | Colour at the horizon.                                      |
| `ground`       | preset            | Colour below the horizon.                                   |
| `sunColor`     | preset            | Colour of the sun, or the moon at night.                    |
| `sunDirection` | preset            | Where the sun is, seen from the viewer.                     |
| `sunSize`      | preset            | How big its disc is; 1 is a stylized sun, a few times real. |
| `glow`         | preset            | How strongly the sun lights the sky around it.              |
| `clouds`       | preset            | How much of the sky the clouds cover, 0 to 1.               |
| `cloudLight`   | preset            | Colour of a cloud's sunlit side.                            |
| `cloudShade`   | preset            | Colour of its shaded side.                                  |
| `wind`         | `[0.004, 0.0015]` | How fast the clouds drift, east and south.                  |
| `stars`        | preset            | How many stars show, 0 to 1.                                |
| `seed`         | random            | The same seed gives the same clouds and stars.              |

## What it gives back

- `update(dt)`: moves the clouds and the stars on by `dt` seconds. Call it once a frame.
- `set(options)`: changes the sky at once. A preset starts again from that preset; options alone
  change the sky as it is.
- `sun`: `{ direction, color }`, kept current, to aim a light with.
- `object`: the sky's mesh.
- `dispose()`: removes it from the scene and frees its GPU memory.

## How it works

The sky is a sphere around the camera, turned with it but never moved, drawn first with no depth
so the scene draws over it. Its fragment shader mixes the horizon and zenith colours, adds the
sun's glow and disc and the stars, and lays clouds from a small tileable noise texture it makes at
start, seen on a flat layer overhead so they shrink toward the horizon. Each cloud is lit by how it
thins toward the sun. A frame sends a few numbers to the GPU and allocates nothing; the sky is one
draw call. It follows the renderer's tone mapping.

## License

MIT (see [LICENSE](../LICENSE)): use it in any project, commercial or not, and change it as you
like. Keep the notice at the top of the file with it.
