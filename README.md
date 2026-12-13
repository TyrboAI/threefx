<p align="center">
  <img src="docs/montage.gif" width="800" alt="Twelve game effects playing at once: a campfire, an explosion, a magic portal, a hit spark, a healing aura, a smoke plume, a sword trail, a lagoon, a sunset sky, rain, snow and a pixel art look.">
</p>

# threefx

**<!-- effects -->12<!-- /effects --> game effects for three.js in <!-- looks -->30<!-- /looks --> looks, every one a single file of code.**
Fire, smoke, explosions, hits, magic, weather, water and sky. Play them live, copy one file into
your game, or export a sprite sheet for any engine. Plus a Claude Code skill that makes new ones
the way an effects artist would: draft, render, look, refine.

Made by [Tyrbo](https://tyrbo.ai), where you make a mobile game by talking to an AI. Need
characters to go with the effects? Tyrbo's [asset generator](https://tyrbo.ai/asset-generator)
draws a game's whole cast in one look and animates each of them. These effects come from Tyrbo's
[free game asset library](https://tyrbo.ai/free-game-assets).

**[Open the gallery](https://tyrboai.github.io/threefx/)** · [catalog](docs/CATALOG.md) ·
[use one](#use-one) · [export](#export) · [make your own](#make-your-own) ·
[how it works](#how-it-works)

## What's in it

<!-- catalog -->

| Effect                                  | Looks                     | What it is                                                                                                                                                                                                |
| --------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Fire](effects/fire.md)                 | campfire, torch           | A campfire or a torch: flames, rising embers, smoke, a glow and a warm pool of light on the ground, one draw call beside a flickering light.                                                              |
| [Smoke](effects/smoke.md)               | plume, steam, black, puff | A plume rising from a chimney, a vent or a wreck, and puffs on demand for a landing or a vanishing act, each puff shaded like a lit volume, all in one draw call.                                         |
| [Explosion](effects/explosion.md)       | explosion                 | A blast: a flash, a rolling fireball, smoke, sparks and embers, a shockwave racing across the ground, a scorch mark, dust and bouncing debris that glows as it cools, from a fixed pool at any size.      |
| [Impact hits](effects/hit.md)           | spark, magic, slash       | The flash where a blow lands: a four pointed star, a ring, sparks thrown off the surface and a crescent cut for blades, each style a pool drawn in one call.                                              |
| [Magic aura](effects/aura.md)           | heal, arcane, frost       | A turning circle of runes on the ground, a column of light, motes rising round it and ribbons spiralling up, with a wave that rolls out on a pulse, all moved on the GPU.                                 |
| [Portal](effects/portal.md)             | arcane, fel, ice          | A swirling vortex that pulls the eye into its depth, a crackling rim, motes spiralling in and light spilled on the ground, opening from a point and snapping shut, three draw calls.                      |
| [Weapon trail](effects/weapon-trail.md) | steel, fire, arcane       | The ribbon of light a blade leaves as it swings: white hot along the edge, a soft glow past it, frayed and tapering as it fades, curved between frames so a fast cut stays round, one draw call.          |
| [Rain](effects/rain.md)                 | rain                      | Thousands of streaks slanted by the wind in a box that follows the camera, and a ripple and a crown of droplets where each drop lands, worked out on the GPU in two draw calls.                           |
| [Snow](effects/snow.md)                 | snow                      | Flakes that drift down swaying and turning, some soft and some six armed crystals, in a box that follows the camera, the near ones out of focus and gusts pushing them smoothly, one draw call.           |
| [Water](effects/water.md)               | lagoon, ocean, night      | A water surface that rolls with Gerstner waves, pale on the crests and deep in the troughs, mirrors the sky, glints in the sun and carries drifting foam; a tap leaves rings, and heightAt floats a boat. |
| [Sky](effects/sky.md)                   | day, sunset, night        | A gradient sky from the horizon up with a sun and its glow, drifting cartoon clouds lit from the sun, and at night twinkling stars and a moon: one draw call behind everything.                           |
| [Screen looks](effects/screen-looks.md) | pixel, crt, outline       | Three ways to draw a whole scene, each one pass after it: chunky pixels in a 16 colour palette with ordered dithering, an old tube with curved glass and scanlines, and toon ink lines along every edge.  |

<!-- /catalog -->

Every effect is one file, `effects/<name>.js`, that imports only `three`. Its page beside it
(`effects/<name>.md`) lists its options and what it gives back. The [catalog](docs/CATALOG.md)
lists every look.

## Use one

**In a three.js game**, copy the file. It has no dependency but `three` (written for 0.186), no
build step and no texture to load: every picture it needs it draws itself.

```js
import { createFire } from './fire.js';

const fire = createFire(scene, { preset: 'campfire' });
fire.object.position.set(2, 0, -1);

// every frame, with the seconds since the last one:
fire.update(dt);
```

Or install the lot with `npm i threefx` and import `threefx/effects/fire`, typed for TypeScript. Every effect has the same shape: `create…(scene, options)` gives back an
`object` to place, `update(dt)` to call each frame and `dispose()`; a burst (an explosion, a hit)
is a pool you set off as often as you like. They are built for phones: particles move on the GPU,
most effects are one draw call, and a frame allocates nothing.

**In any other engine** (Godot, Unity, GameMaker, Phaser, PixiJS, Defold, LÖVE), use the sprite
sheets. [`sheets/`](sheets) holds one for each of the <!-- sheets -->21<!-- /sheets --> looks that
stand alone: a transparent PNG and a JSON of its frames, free under CC0.

## Export

From the [gallery](https://tyrboai.github.io/threefx/): open a look, pick a frame size and a rate,
and save a sprite sheet, a still or a clip. Nothing to install.

From the command line, after `npm install` and `npx playwright install chromium`:

```bash
node tools/export.mjs fire/torch --sheet
```

writes `out/fire-torch.png` and `out/fire-torch.json`: one turn of the torch alone on a clear
ground, 256 px a frame at 16 frames a second, a loop's end faded into its start.

```bash
node tools/export.mjs explosion --sheet --size 128 --fps 24
```

```bash
node tools/export.mjs portal/fel --clip mp4 --theme light
```

`--all` takes every look. `--still` writes one moment (`--at 0.4` says which second), `--clip` takes `mp4`, `webm` or `gif`
and needs ffmpeg, and `--clear` draws a still or a clip alone instead of in its scene. Time is
stepped, never read from a clock, so the same look gives the same frames on any machine.

## Make your own

The `threefx` skill teaches Claude Code to use, export and make effects. Install it as a plugin:

```
/plugin marketplace add TyrboAI/threefx
/plugin install threefx@threefx
```

or copy `skills/threefx` into `~/.claude/skills/`. Then ask for what you want:

- "Add a campfire to my scene and a torch on each wall."
- "Make a lightning strike effect, three takes, and show me the best."
- "This explosion feels slow. Make it snappier."
- "Export every fire and magic look as sprite sheets for Godot."

By hand it is the same loop:

```bash
node tools/look.mjs fire/torch
```

draws `out/fire-torch-look.png`, the look's turn as moments in a row: in its scene at night, by
day, and alone. Look at it, fix the worst thing, draw it again.

```bash
npm run gallery
```

runs the gallery on your laptop with your effects in it, and `npm run check` is the gate: every
effect imports only `three` and typechecks from its JSDoc, every look plays in a real browser at night, by day and alone with no
error, and the catalog is up to date. [docs/AUTHORING.md](docs/AUTHORING.md) has the contract and
the bar an effect is held to; [CONTRIBUTING.md](CONTRIBUTING.md) says how to send one.

## How it works

- **One file an effect, one engine.** An effect imports `three` and nothing else: no helper
  module, no texture file, no build. Copy it and it runs.
- **Moved on the GPU.** A particle's place, size and colour come from its own seed and the clock in
  the vertex shader, so `update` sends a number or two and allocates nothing. Most effects are one
  draw call however many particles they hold.
- **Seeded.** Every random number comes from the effect's seed, so a look is the same every time
  and a sprite sheet can be made again.
- **Light that reads by day.** A flame covers part of what is behind it and adds the rest as
  light, so it shows on a bright scene and a dark one. On a sprite sheet that light is kept as
  alpha, so plain alpha blending draws it right.
- **A stage for each effect.** `stages/<name>.js` says how an effect is shown: its looks, each
  one's camera and length, the set it stands in and what a tap does. One player
  (`player/show.js`) puts a stage on screen, and the gallery, the exporter and the check all go
  through it, so a card, a sprite sheet and a clip are the same picture.
- **A real browser for every capture.** The exporter and the check drive headless Chromium, the
  same WebGL a player's phone runs.

## License

The code is MIT ([LICENSE](LICENSE)): use it in anything, commercial included, and keep the notice
at the top of a file you copy. The sprite sheets in `sheets/` are CC0: no credit needed.

Made by [Tyrbo](https://tyrbo.ai). If these saved you a day, a star helps other game makers find
them.
