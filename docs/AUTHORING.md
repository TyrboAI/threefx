# Authoring an effect

An effect is three files: the effect (`effects/<name>.js`), its stage (`stages/<name>.js`) and its
page (`effects/<name>.md`). The effect is what a game maker copies. The stage is how the gallery,
the exporter and the check show it. The page lists its options.

## The effect

One ES module that imports only `three`. It is typed in JSDoc under `// @ts-check`, and starts
with what it is, what it costs and the license notice.

```js
export const GLOW_PRESETS = Object.freeze({ soft: { … }, hard: { … } });
export function glowSettings(options = {}) { … }   // a preset with the options over it
export function createGlow(scene, options = {}) {
  …
  return { object, update(dt) { … }, dispose() { … } };
}
```

- **`create…(scene, options)`** adds the effect to `scene` (any `Object3D`) and gives back a
  handle: `object` (a group to place, scale or parent), `update(dt)` with the seconds since the
  last frame, and `dispose()`, which takes it out of the scene and frees every geometry, material
  and texture it made.
- **A burst is a pool.** An effect that is set off (an explosion, a hit) makes a fixed pool once
  and hands out a slot each time (`explode(position)`, `hit(position, normal)`), so a fight full
  of them allocates nothing.
- **Options are plain data** with a default for each, and presets are named sets of them. A game
  tunes one in its own table: `{ ...GLOW_PRESETS.soft, radius: 2 }`.
- **Seeded.** Take a `seed` and draw every random number from it; `Math.random` only picks the
  seed when none is given.
- **No clock of its own.** Time comes from `update(dt)`. Never read `performance.now()` or
  `Date.now()`: the exporter steps time, and a game may pause it.
- **No files.** A texture the effect needs (noise, a soft dot) it draws into a `DataTexture`.

## The bar

- **Moved on the GPU.** Work out a particle's path in the vertex shader from its seed and the
  clock. `update` should send a few uniforms and allocate nothing.
- **Few draw calls.** One instanced mesh for the whole effect where it can be done; say the count
  in the file's opening comment.
- **Reads at night and by day.** Colour arrives premultiplied (`CustomBlending`, `OneFactor`,
  `OneMinusSrcAlphaFactor`): a flame covers part of what is behind it and adds the rest as light.
  Pure additive blending vanishes on a bright scene.
- **Follows the scene.** Honour fog (`fog: true` and the fog chunks) and the renderer's tone
  mapping and output colour space, so it sits in any game's picture.
- **Motion with a shape.** A hit is fast in and slow out; a fire never repeats on a beat you can
  count; smoke slows as it rises. Look at the contact sheet for the frame where it looks wrong.
- **Cheap on a phone.** Mind the pixels filled more than the particle count: a few large soft
  quads cost more than a hundred small sparks.

## The stage

A stage is the default export of `stages/<name>.js`, typed as `Stage` in `player/show.js`.
`stages/fire.js` is the one to read first.

```js
export default {
  id: 'glow',                       // its effect's file
  title: 'Glow',
  blurb: 'One sentence: what it is and what it costs.',
  tags: ['light', 'magic'],
  looks: {
    soft: {
      options: { preset: 'soft' },  // what build hands the effect
      camera: { from: [0, 1.5, 4], at: [0, 0.8, 0] },
      sheet: { from: [0, 1, 3], at: [0, 0.9, 0], fov: 34 },   // a tighter view, alone
      seconds: 2,                   // one turn: a loop's length on a sheet
      loop: true,
      warm: 3,                      // seconds run before a capture, to reach its steady state
      use: `import { createGlow } from './glow.js'; …`,
    },
  },
  build({ scene, look, options, theme, colors, clear }) {
    …
    return { update(dt) { … }, tap({ ground }) { … }, dispose() { … } };
  },
};
```

- **A look** is one way the effect is shown, most often one preset. Its name is a lower case word.
- **`loop: true`** runs on; the exporter fades its end into its start. **`loop: false`** is a
  one-shot: the handle has a `play()` that sets it off, and `seconds` runs from there to gone.
- **`alone: false`** marks a look that cannot stand on a clear ground (a sky, a water surface, a
  whole-screen look). It has no sprite sheet and is exported in its scene.
- **`build`** adds the effect, and its set (a ground, props) only when `clear` is false: alone,
  nothing but the effect is drawn. The player has already given the scene its backdrop, fog, a
  sky light and a sun for the theme (`dark` or `light`); a stage may change them.
- **`tap`** is what a tap does in the gallery, given its ray and where it meets the ground.
- **`render`** on the handle draws the frame where the stage draws it another way (a screen
  look). The gallery shares one renderer between many looks at many sizes, so size anything you
  keep to the renderer's size on every call.
- Props shared by stages live in `player/set.js`.

## The page

`effects/<name>.md`: what it is, the lines that use it, a table of its options with each preset's
values, what the handle gives back, how it works and what it costs.

## The loop

```bash
node tools/look.mjs glow/soft
```

Open `out/glow-soft-look.png` and judge it as a player would see it: its shape at a glance, its
brightest frame, its last frame, by day as well as at night, and alone. Fix the worst thing. Draw
it again. `--moments 16` shows more of the turn; `node tools/export.mjs glow/soft --clip mp4`
shows the motion; `npm run gallery` plays it live, where a drag turns it and a tap plays with it.

When it holds, write its sheets and the catalog, and run the gate
([CONTRIBUTING.md](../CONTRIBUTING.md)).
