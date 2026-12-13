# Sprite sheets

Every look that stands alone, drawn to a sprite sheet: a transparent PNG of one turn's frames in a
grid, and beside it the JSON that says where each frame sits and how long it shows (the layout
Aseprite writes, which Phaser's atlas loader and the Aseprite importers for Godot and Unity read).
`meta.threefx` adds the frames a second, whether it loops, and the grid.

A loop's last frame leads into its first. A one-shot starts as it is set off and ends clear. A glow
is drawn to be laid over your picture the plain way (alpha blending); no additive layer is needed.

These pictures are free under CC0 1.0 ([LICENSE](LICENSE)): use them in any game, commercial too,
with no credit. The code that draws them is MIT, like the rest of the repository.

They are written by `npm run sheets`, at 128 px and 16 frames a second. For another size or rate, or a look in its scene, export your own: the
[README](../README.md#export) says how, and the [gallery](https://tyrboai.github.io/threefx/) does
it in the browser.

Made by [Tyrbo](https://tyrbo.ai). More free packs:
[tyrbo.ai/free-game-assets](https://tyrbo.ai/free-game-assets).
