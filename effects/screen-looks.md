# Screen looks

Three ways to draw a whole three.js scene, each one pass after it:

- `pixel`: chunky pixels in a 16 colour palette of our own (`TYRBO_16`), with ordered dithering
  between its colours. Bring your own palette of up to 32 colours.
- `crt`: an old tube's curved glass, scanlines, a phosphor mask, red and blue fringes toward the
  edges, a glow around bright parts and a dark rim.
- `outline`: ink lines along every edge, found where the depth jumps and where the colour
  changes, with a touch more colour, for a toon look.

Made by [Tyrbo](https://tyrbo.ai) and free under the MIT license.

## Use it

Copy `screen-looks.js` into your game. It imports only `three` (written for 0.186).

```js
import { createScreenLook } from './screen-looks.js';

const look = createScreenLook(renderer, { look: 'pixel' });

// every frame, where you called renderer.render(scene, camera):
look.render(scene, camera);
```

The look sizes its buffers from the renderer and follows a resize on its own. Switch looks at
any time with `look.set({ look: 'crt' })`. Give `render` a region (CSS pixels from the bottom
left, as `renderer.setScissor` takes them) to draw the look in only part of the screen, framed as
a screen of its own, so three looks can be drawn side by side.

See it live in [the gallery](https://tyrboai.github.io/threefx/#screen-looks).

## Options

Every option is optional.

| Option       | Default    | What it does                                                |
| ------------ | ---------- | ----------------------------------------------------------- |
| `look`       | `pixel`    | `pixel`, `crt` or `outline`.                                |
| `pixelSize`  | 4          | Pixel: screen pixels across one art pixel (CSS pixels).     |
| `palette`    | `TYRBO_16` | Pixel: its colours, 2 to 32.                                |
| `dither`     | 0.3        | Pixel: how much it dithers between colours, 0 to 1.         |
| `scanlines`  | 0.45       | CRT: how dark the gaps between lines are, 0 to 1.           |
| `lines`      | 240        | CRT: lines down the screen.                                 |
| `curve`      | 0.1        | CRT: how much the glass bulges; 0 for flat.                 |
| `mask`       | 0.3        | CRT: how strongly the phosphor stripes show, 0 to 1.        |
| `triad`      | 1          | CRT: screen pixels across each red, green or blue stripe.   |
| `fringe`     | 1.5        | CRT: how far red and blue drift apart at the edges, pixels. |
| `glow`       | 0.35       | CRT: how much bright parts bleed light, 0 to 1.             |
| `thickness`  | 1.5        | Outline: line width in screen pixels.                       |
| `ink`        | `#141018`  | Outline: colour of the lines.                               |
| `colorEdges` | 0.5        | Outline: how much colour changes draw lines too, 0 to 1.    |

## What it gives back

- `render(scene, camera, region)`: draws the scene through the look, in `region` if given.
- `set(options)`: changes the look or its settings at once.
- `look`: the look drawn now.
- `dispose()`: frees its buffers and shaders.

## How it works

`render` draws the scene into a buffer the size of the screen (for `pixel`, one texel an art
pixel, read without smoothing), keeping its depth for `outline`. Then one full-screen draw call
runs the look's shader: it tone maps the scene's colours as the renderer would, then snaps them to
the palette through a 4 by 4 dither, or bends and lines them like a tube, or inks the edges it
finds in the depth and the brightness. The buffers are made once and remade only when the
screen's size changes; a frame allocates nothing.

## License

MIT (see [LICENSE](../LICENSE)): use it in any project, commercial or not, and change it as you
like. Keep the notice at the top of the file with it.
