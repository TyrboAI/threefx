# Weapon trail

A weapon trail for a three.js scene: the ribbon of light a blade leaves in the air as it swings,
white hot along the edge with a soft glow past it, frayed on its inner side, narrowing and fading
behind. Three presets: `steel`, `fire` and `arcane`. Made by [Tyrbo](https://tyrbo.ai) and free under the MIT license.

## Use it

Copy `weapon-trail.js` into your game. It imports only `three` (written for 0.186).

```js
import { createTrail } from './weapon-trail.js';

const trail = createTrail(scene, { preset: 'fire' });
const hilt = new THREE.Vector3();
const edge = new THREE.Vector3();

// every frame, with the seconds since the last one:
sword.localToWorld(hilt.set(0, 0.35, 0)); // a point partway up the blade
sword.localToWorld(edge.set(0, 1.1, 0)); // the blade's tip
trail.update(dt, hilt, edge);
```

Add the trail to the scene itself, not to the sword: it stays in the world where the blade passed.
Call `update` every frame, swinging or not, with the two points in world space. The ribbon runs
between them, so a hilt point partway up the blade gives a trail on its outer part only.

It lays a trail from the start. For a trail only while a swing lasts, call `trail.stop()` when
the sword is made, `trail.start()` as a swing begins and `trail.stop()` as it ends; what is
there fades on its own.

Between two frames the ribbon curves through the blade's path. A very fast swing turns the blade
far in one frame; for a rounder arc, feed it several poses a frame, as its stage does: move the
sword a part of the frame, call `update(dt / 4, hilt, edge)`, and repeat.

See it live in [the gallery](https://tyrboai.github.io/threefx/#weapon-trail). Tap to swing sooner.

## Options

Every option is optional. A preset sets the colours; any option below overrides it.

| Option       | Default | What it does                                                    |
| ------------ | ------- | --------------------------------------------------------------- |
| `preset`     | `steel` | `steel`, `fire` or `arcane`.                                    |
| `life`       | 0.26    | Seconds a stretch of the trail lasts.                           |
| `points`     | 256     | Most points the ribbon holds; a full ribbon fades at its end.   |
| `spacing`    | 0.06    | Distance between points along the tip's path, in world units.   |
| `taper`      | 0.85    | How far the ribbon narrows toward the tip as it fades, 0 to 1.  |
| `halo`       | 0.14    | How far the glow spills past the tip, as a share of the ribbon. |
| `core`       | preset  | Colour along the blade's edge.                                  |
| `color`      | preset  | Colour of the ribbon.                                           |
| `tail`       | preset  | Colour it fades through on its inner side.                      |
| `brightness` | preset  | How hard it glows.                                              |
| `opacity`    | 1       | How strong it shows, 0 to 1.                                    |

Make your own look from a preset: `createTrail(scene, { preset: 'arcane', color: '#4dffb0' })`.

## What it gives back

- `update(dt, hilt, edge)`: moves the trail on by `dt` seconds with the blade where it is now.
- `start()` and `stop()`: begin and end laying the trail; `emitting` says which.
- `points`: how many points are alive now.
- `object`: the ribbon's mesh; leave it at the origin.
- `dispose()`: removes it from the scene and frees its GPU memory.

## How it works

The trail keeps the last few samples of the blade and lays a Catmull-Rom curve between them, a
point every `spacing` along the tip's path. The newest stretch is laid with a guess at where the
blade goes next and laid again once it is known, so the ribbon has no kinks. Its points live in a
ring of fixed size, written into buffers made once, so a frame allocates nothing and the trail is
one draw call. The shader shades it from each point's age and its place across the ribbon. It
follows the scene's fog and the renderer's tone mapping.

## License

MIT (see [LICENSE](../LICENSE)): use it in any project, commercial or not, and change it as you
like. Keep the notice at the top of the file with it.
