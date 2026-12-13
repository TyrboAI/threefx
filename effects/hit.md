# Impact Hits

Hit effects for a three.js game: the flash where a blow lands, a four pointed star, a ring,
sparks thrown off the surface, and for a blade a crescent cut. Three styles to start from:
`spark` (steel on steel), `magic` (a spell landing) and `slash` (a blade's cut). Made by
[Tyrbo](https://tyrbo.ai) and free under the MIT license.

## Use it

Copy `hit.js` into your game. It imports only `three` (written for 0.186).

```js
import { createHits } from './hit.js';

const hits = createHits(scene, { preset: 'spark' }); // a pool, made once

// where a sword meets a shield, with the shield's normal there:
hits.hit(contact.point, { normal: contact.normal });

// every frame, with the seconds since the last one:
hits.update(dt);
```

Make one pool per style you use; each is one draw call. With a `normal`, sparks fly off the
surface; without one they fly every way. A hit is drawn a little toward the camera so a wall it
lands on does not cut it.

See it live in [the gallery](https://tyrboai.github.io/threefx/#hit). Tap the dummy to land a hit.

## Options

Every option is optional; a preset fills the rest.

| Option    | Spark     | Magic     | Slash     | What it does                                |
| --------- | --------- | --------- | --------- | ------------------------------------------- |
| `preset`  | default   | `'magic'` | `'slash'` | The style to start from.                    |
| `slots`   | 12        | 12        | 12        | Hits alive at once; the oldest is reused.   |
| `size`    | 0.9       | 1         | 1.1       | World units across the flash.               |
| `core`    | `#ffffff` | `#f4fbff` | `#ffffff` | The hot middle.                             |
| `color`   | `#ffa424` | `#3cc8ff` | `#ff3d5e` | The sparks, the ring and the slash.         |
| `accent`  | `#ffe08a` | `#b57cff` | `#ffd0d8` | The motes.                                  |
| `sparks`  | 16        | 8         | 10        | Sparks a hit throws, up to 16.              |
| `motes`   | 0         | 10        | 0         | Drifting motes a hit leaves, up to 10.      |
| `ring`    | `true`    | `true`    | `false`   | An expanding ring.                          |
| `star`    | `true`    | `true`    | `false`   | A four pointed star.                        |
| `slash`   | `false`   | `false`   | `true`    | A crescent cut.                             |
| `speed`   | 9         | 5         | 7         | How fast the sparks fly, in sizes a second. |
| `life`    | 0.38      | 0.5       | 0.3       | Seconds the sparks live.                    |
| `gravity` | 9         | -1.5      | 5         | How hard sparks fall; negative lifts them.  |
| `seed`    | random    | random    | random    | The same seed gives the same hits.          |

A critical hit in gold: `createHits(scene, { preset: 'slash', color: '#ffc21a', size: 1.6 })`.

## What it gives back

- `hit(position, { normal, size })`: lands a hit at a point in the world. `size` scales this hit
  against the preset's.
- `update(dt)`: moves every hit on by `dt` seconds. Call it once a frame.
- `object`: the group holding the pool; leave it at the origin.
- `dispose()`: removes it from the scene and frees its GPU memory.

## How it works

Every part of every hit is an instance of one quad, made once. `hit()` writes the hit's place,
time, normal and size into its slot, and the vertex shader works out each part from there, so
nothing is made or thrown away while the game runs. Sparks are streaks along their path. Light
adds like a screen blend and the coloured parts also cover what is behind them, so hits read on a
dark scene and a bright one. It follows the scene's fog and the renderer's tone mapping.

## License

MIT (see [LICENSE](../LICENSE)): use it in any project, commercial or not, and change it as you
like. Keep the notice at the top of the file with it.
