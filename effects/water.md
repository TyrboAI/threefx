# Water

Stylized water for a three.js scene: a surface that rolls with Gerstner waves, pale on the crests
and deep in the troughs, mirrors the sky at a glance, glints in the sun and carries drifting lines
of foam. A tap or a splash leaves rings that spread and fade, and `heightAt` tells a boat or a
barrel where the surface is. Three presets: `lagoon`, `ocean` and `night`. Made by
[Tyrbo](https://tyrbo.ai) and free under the MIT license.

## Use it

Copy `water.js` into your game. It imports only `three` (written for 0.186).

```js
import { createWater } from './water.js';

const water = createWater(scene, { preset: 'lagoon' });

// every frame, with the seconds since the last one:
water.update(dt);
barrel.position.y = water.heightAt(barrel.position.x, barrel.position.z);
```

The water is a square of `size` at the height of `position` (y = 0 by default). Give it the sky's
colours (`sky`, `horizon`) and the sun's direction (`sunDirection`, or `setSun` later) so its
mirror and glints match your scene, and set the scene's fog to the horizon's colour so its far
edge fades into it. For a phone, fewer `segments` keep it light.

See it live in [the gallery](https://tyrboai.github.io/threefx/#water). Tap the water to make rings.

## Options

Every option is optional. A preset sets the colours and the waves; any option below overrides it.

| Option         | Default                          | What it does                                                  |
| -------------- | -------------------------------- | ------------------------------------------------------------- |
| `preset`       | `lagoon`                         | `lagoon`, `ocean` or `night`.                                 |
| `position`     | the origin                       | Where the middle of the water is.                             |
| `size`         | 60                               | Width of the square of water, in world units.                 |
| `segments`     | 160                              | Rows of the grid the waves move; more for smoother big waves. |
| `waves`        | preset                           | Up to four `{ angle, length, steepness }`; see below.         |
| `speed`        | preset                           | How fast the waves run; 1 is as fast as real waves.           |
| `deep`         | preset                           | Colour in the troughs.                                        |
| `shallow`      | preset                           | Colour on the crests and looking down.                        |
| `sky`          | preset                           | Colour the water mirrors overhead.                            |
| `horizon`      | preset                           | Colour it mirrors at the horizon.                             |
| `foam`         | preset                           | Colour of the foam.                                           |
| `sun`          | preset                           | Colour of the sun's glints.                                   |
| `sunDirection` | `{ x: -0.4, y: 0.35, z: -0.85 }` | Where the sun is, seen from the water.                        |
| `foamLines`    | preset                           | How much of the drifting foam pattern shows, 0 to 1.          |
| `seed`         | random                           | The same seed gives the same foam.                            |

A wave runs the way of its `angle` (radians, 0 along +x), is `length` units from crest to crest,
and has a `steepness` from 0 (flat) to 1 (sharp crests). Keep the steepness of all four under 1
in sum, or the crests fold over.

## What it gives back

- `update(dt)`: moves the waves on by `dt` seconds. Call it once a frame.
- `heightAt(x, z)`: the height of the surface at that place in world space, for floating things.
- `ripple(x, z, strength)`: strikes the water there; a ring spreads and fades. 1 for a stone.
- `setSun(direction)`: moves the sun the water glints with.
- `object`: the water's mesh; move it to move the water.
- `dispose()`: removes it from the scene and frees its GPU memory.

## How it works

The waves are Gerstner waves, worked out in the vertex shader from the clock: each lifts and
shifts the surface and bends its normal. `heightAt` runs the same sums on the CPU. The fragment
shader mixes the deep and shallow colours by the crest and the angle of view, mirrors the sky by
the Fresnel term, adds the sun's glints, and lays foam on the highest crests and along the edges
of a drifting cell pattern from a small tileable texture it makes at start. A frame sends a few
numbers to the GPU and allocates nothing; the water is one draw call. It follows the scene's fog
and the renderer's tone mapping.

## License

MIT (see [LICENSE](../LICENSE)): use it in any project, commercial or not, and change it as you
like. Keep the notice at the top of the file with it.
