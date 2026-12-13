# Magic Aura

A magic aura for a three.js game: a turning circle of runes on the ground, a column of light,
motes rising around it and ribbons spiralling up, with a wave of light that rolls out on a pulse.
Three looks to start from: `heal` (green and gold, rising crosses), `arcane` (violet, stars) and
`frost` (ice blue, diamonds). Made by [Tyrbo](https://tyrbo.ai) and free under the MIT license.

## Use it

Copy `aura.js` into your game. It imports only `three` (written for 0.186).

```js
import { createAura } from './aura.js';

const aura = createAura(hero, { preset: 'heal' }); // added to the hero, it follows them
aura.pulse(); // a heal lands

// every frame, with the seconds since the last one:
aura.update(dt);

// when the effect ends:
aura.hide();
```

See it live in [the gallery](https://tyrboai.github.io/threefx/#aura). Tap to send a pulse; tap twice quickly to hide or show it.

## Options

Every option is optional; a preset fills the rest.

| Option    | Heal      | Arcane     | Frost       | What it does                          |
| --------- | --------- | ---------- | ----------- | ------------------------------------- |
| `preset`  | default   | `'arcane'` | `'frost'`   | The look to start from.               |
| `radius`  | 1.1       | 1.1        | 1.1         | Radius of the circle on the ground.   |
| `height`  | 2.6       | 2.6        | 2.6         | Height of the column of light.        |
| `core`    | `#f2ffe6` | `#f3ecff`  | `#f0fbff`   | The brightest light.                  |
| `color`   | `#3dff7a` | `#8f5bff`  | `#4cb8ff`   | The main colour.                      |
| `accent`  | `#ffe066` | `#45d4ff`  | `#d9f4ff`   | A second colour, for motes and runes. |
| `mote`    | `'cross'` | `'star'`   | `'diamond'` | The shape of the rising motes.        |
| `motes`   | 48        | 48         | 48          | Motes rising at once.                 |
| `ribbons` | 3         | 3          | 3           | Ribbons spiralling up; 0 for none.    |
| `speed`   | 1         | 1          | 0.8         | How fast it turns and rises.          |
| `seed`    | random    | random     | random      | The same seed gives the same motes.   |

A poison aura: `createAura(scene, { preset: 'arcane', color: '#7ad13a', accent: '#c6ff4a' })`.

## What it gives back

- `object`: the group; stand it under a character or add it to one.
- `update(dt)`: moves it on by `dt` seconds. Call it once a frame.
- `pulse()`: a wave of light rolls out across the circle. Up to three run at once.
- `show()` and `hide()`: fade it in or out; once hidden it draws nothing.
- `dispose()`: removes it from the scene and frees its GPU memory.

## How it works

Four meshes, four draw calls: the ground circle and its runes are one quad and one fragment
shader; the column is an open cylinder; the motes are instances of one quad; the ribbons are
strips bent into spirals in their vertex shader. All of it moves from the clock in the shaders,
so `update` sends a few numbers and allocates nothing. Light adds like a screen blend, and its
coloured lines also cover a little of what is behind them, so it reads on a dark scene and in
daylight.

## License

MIT (see [LICENSE](../LICENSE)): use it in any project, commercial or not, and change it as you
like. Keep the notice at the top of the file with it.
