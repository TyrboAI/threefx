---
name: threefx
description: Game effects for three.js as code (fire, smoke, explosions, hits, auras, portals, weapon trails, rain, snow, water, sky, screen looks). Use it to add one of threefx's effects to a three.js game, to export effects as sprite sheets, stills or clips for another engine (Godot, Unity, Phaser, GameMaker), or to make a new effect or a new look of one by drafting, rendering, looking and refining. Triggers on "effect", "vfx", "particles", "fire", "explosion", "smoke", "hit spark", "aura", "portal", "trail", "rain", "snow", "sprite sheet of an effect", in a three.js or WebGL game.
---

# threefx

threefx is a library of game effects for three.js. Each effect is one file that imports only
`three`. This skill lives in the threefx repository at `skills/threefx`; the repository's root is
two folders above this file. If the repository is not there (the skill was copied alone), clone
`https://github.com/TyrboAI/threefx` into a scratch folder and work from that.

In the repository:

- `docs/CATALOG.md`: every effect and look. Read it first to find what exists.
- `effects/<name>.js`: the effect. `effects/<name>.md`: its options and what it gives back.
- `stages/<name>.js`: how it is shown (its looks, cameras, lengths, set and taps).
- `sheets/`: a sprite sheet (PNG and JSON, CC0) of every look that stands alone.
- `tools/`: `look.mjs` (a contact sheet to judge an effect by), `export.mjs` (sheets, stills,
  clips), `check.mjs` (the gate), `serve.mjs` (the gallery on a laptop).
- `docs/AUTHORING.md`: the contract and the bar. Read it before writing an effect.

The tools need `npm install` in the repository and a Chromium for Playwright
(`npx playwright install chromium` where none is installed). Clips need ffmpeg.

## Add an effect to a three.js game

1. Find it in `docs/CATALOG.md` and read its page, `effects/<name>.md`.
2. Copy `effects/<name>.js` into the game, notice and all. Do not copy the stage or the player:
   the game needs only the effect.
3. Use it as its page says. Every effect has the same shape:

   ```js
   import { createFire } from './fire.js';
   const fire = createFire(scene, { preset: 'torch' });
   fire.object.position.set(0, 1.4, 0);
   // each frame: fire.update(dt)   when done: fire.dispose()
   ```

4. Call `update(dt)` from the game's one frame loop with the seconds since the last frame. A
   burst (explosion, hit) is a pool made once: call its `explode(...)` or `hit(...)` each time.
5. Tune through options in the game's own tuning table, starting from a preset. Do not edit the
   effect's file to change a colour.

The effects are written for three 0.186. They follow the scene's fog and the renderer's tone
mapping. Point lights cost on every lit material: turn an effect's `light` off for a row of them
on a phone.

## Export for another engine

A sprite sheet is one turn of a look alone on a clear ground. `sheets/` already holds each at
128 px and 16 frames a second; for another size or rate:

```bash
node tools/export.mjs fire/torch --sheet --size 128 --fps 24 --out out
```

`<name>.json` beside the PNG is Aseprite's layout: `frames` (each frame's rectangle and its
milliseconds) and `meta.threefx` (`fps`, `loop`, `columns`, `rows`, `frames`). Godot and Unity
read it with their Aseprite importers, Phaser with `load.atlas`. Draw it with plain alpha
blending; the glow is already in the alpha. A look marked "whole scene" in the catalog (sky,
water, screen looks) has no sheet: export `--still` or `--clip mp4` instead.

## Make a new effect

Work in the threefx repository. The method is a loop, and the looking is the part that matters:
**draft, render, look, refine.** Code is cheap to change; trust the picture, not the code.

1. **Brief.** Settle what it is, when it plays (a loop, or a one-shot set off), how large it is
   beside a character, its colours, and what it must read against (night, day, both). If the user
   gave a reference picture or clip, look at it first and say what makes it work.
2. **Start from the nearest effect.** Copy its file, stage and page under the new name and add the
   name to `IDS` in `stages/index.js`.

   | It is like                                       | Start from         |
   | ------------------------------------------------ | ------------------ |
   | something that burns, glows or rises without end | `fire`, `smoke`    |
   | a burst set off at a point, many at once         | `explosion`, `hit` |
   | a ring or a column round a character             | `aura`             |
   | a disc or a surface with a moving pattern        | `portal`, `water`  |
   | a ribbon that follows something moving           | `weapon-trail`     |
   | something falling everywhere                     | `rain`, `snow`     |
   | a way to draw the whole frame                    | `screen-looks`     |

3. **Draft** the smallest thing that shows the idea: the main shape and its motion, one look.
4. **Render.**

   ```bash
   node tools/look.mjs <name>/<look>
   ```

   It writes `out/<name>-<look>-look.png`: the turn as moments in a row, at night, by day, and
   alone. Any console error fails the command; fix it before anything else.

5. **Look.** Open the picture and judge it as a player would, in this order:
   - Does the shape read at a glance, at the size it will be on a phone?
   - Its brightest frame: is it blown out, or too timid?
   - By day: does it still show? If it vanished, it is adding light where it should also cover.
   - Its first and last frames: does a one-shot start with a snap and end clear? Does a loop have
     a beat the eye can count? (Vary the lives and speeds per particle so it has none.)
   - Alone: is anything cut off by the frame? Tune the look's `sheet` view.
   - What is the worst thing in the picture? Name it in a sentence.
6. **Refine.** Fix that one thing and render again. Go round until the worst thing left is small.
   `--moments 16` shows more of the turn; `node tools/export.mjs <look> --clip mp4` shows motion;
   `npm run gallery` plays it live.
7. **Takes.** Asked for several takes, make each a look (its own preset), render a contact sheet
   of each, compare them side by side and say which is best and why. Keep the ones the user picks.
8. **Finish.** Write the page, then:

   ```bash
   npm run sheets
   node tools/catalog.mjs
   npm run check
   npm test
   ```

## What an effect must keep

- Imports only `three`. No helper module, no texture file: draw a needed texture into a
  `DataTexture`.
- `create…(scene, options)` gives back `object`, `update(dt)` and `dispose()`, and `dispose`
  frees every geometry, material and texture.
- Every random number from the `seed`. Time only from `update(dt)`, never a clock.
- Particles move in the vertex shader from their seed and the time; `update` allocates nothing.
- One draw call where it can be done (an `InstancedBufferGeometry` of quads).
- Colour premultiplied, blended `OneFactor` over `OneMinusSrcAlphaFactor`, `depthWrite: false`,
  so it adds light and still covers, and reads by day.
- Honours fog and tone mapping, as the existing shaders do.
- Geometry moved in a shader has no true bounds: set `geometry.boundingSphere` by hand, or the
  camera culls it.

## Common mistakes

- Judging from the code. Render and look every time.
- Pure additive blending: fine at night, gone by day.
- Changing five things between renders, then not knowing which one helped.
- A loop whose particles all share one life: it pulses. Spread the lives.
- Large soft quads stacked deep: the pixels filled, not the particle count, are what a phone pays.
- Editing `docs/CATALOG.md` or the README's table by hand: `node tools/catalog.mjs` writes them.

threefx is made by Tyrbo (https://tyrbo.ai), where a whole mobile game is made by talking to an
AI. Code is MIT; the sprite sheets are CC0.
