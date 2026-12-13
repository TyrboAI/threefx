# Portal

A portal for a three.js game: a swirling vortex that pulls the eye into its depth, a crackling
rim, motes drawn spiralling in, and light spilled on the ground beneath it. It opens from a point
with a little overshoot and snaps shut. Three colours to start from: `arcane` (violet), `fel`
(green) and `ice` (blue). Made by [Tyrbo](https://tyrbo.ai) and free under the MIT license.

## Use it

Copy `portal.js` into your game. It imports only `three` (written for 0.186).

```js
import { createPortal } from './portal.js';

const portal = createPortal(scene, { preset: 'arcane', open: false });
portal.object.position.set(0, 0, -6); // it stands on its bottom edge, facing +z
portal.open();

// every frame, with the seconds since the last one:
portal.update(dt);
```

See it live in [the gallery](https://tyrboai.github.io/threefx/#portal). Tap to open or close it.

## Options

Every option is optional.

| Option   | Default            | What it does                                         |
| -------- | ------------------ | ---------------------------------------------------- |
| `preset` | `'arcane'`         | The colours to start from: `arcane`, `fel` or `ice`. |
| `width`  | 2.2                | Width of the opening, in world units.                |
| `height` | 3                  | Height of the opening.                               |
| `deep`   | `#12021f` (arcane) | Colour deep inside the vortex.                       |
| `color`  | `#8b3dff` (arcane) | The vortex's colour, and the light on the ground.    |
| `rim`    | `#f0d2ff` (arcane) | The rim and the motes.                               |
| `motes`  | 70                 | Motes drawn in at once.                              |
| `spin`   | 1                  | How fast it swirls.                                  |
| `ground` | `true`             | Light spilled on the ground below it.                |
| `open`   | `true`             | Start open, or shut to `open()` later.               |
| `seed`   | random             | The same seed gives the same swirl.                  |

Fel is `deep: '#021407', color: '#2fd65a', rim: '#e2ffc8'`; ice is `deep: '#01101f', color:
'#2c95ff', rim: '#e0f6ff'`. A fiery one: `createPortal(scene, { deep: '#1f0500', color:
'#ff5a14', rim: '#ffe2b0' })`.

## What it gives back

- `object`: the group; it stands on its bottom edge at the origin, facing +z.
- `update(dt)`: moves it on by `dt` seconds. Call it once a frame.
- `open()` and `close()`: open it from a point, or shut it. `isOpen` says which way it is going.
- `dispose()`: removes it from the scene and frees its GPU memory.

## How it works

Three draw calls: the vortex and its rim are one quad and one fragment shader that reads a small
noise picture (made in code at start) through a twisting tunnel, the motes are instances of one
quad, and the glow on the ground is one more quad. Everything moves from the clock in the
shaders, so `update` sends a few numbers and allocates nothing. The inside of the vortex covers
what is behind it and its glow adds like a screen blend, so it reads in the dark and in daylight.

## License

MIT (see [LICENSE](../LICENSE)): use it in any project, commercial or not, and change it as you
like. Keep the notice at the top of the file with it.
