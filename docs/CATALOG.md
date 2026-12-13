# Catalog

12 effects in 30 looks. Each effect is one file in `effects/` that imports only
`three`; 21 of the looks stand alone and ship as a sprite sheet in `sheets/`. Written by
`node tools/catalog.mjs` from the stages: change a stage, not this page.

## Fire

A campfire or a torch: flames, rising embers, smoke, a glow and a warm pool of light on the ground, one draw call beside a flickering light.

[`effects/fire.js`](../effects/fire.js) · [options](../effects/fire.md) · [stage](../stages/fire.js) · tags: fire

| Look     | Plays               | Sprite sheet                                                                              | Live                                                     |
| -------- | ------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| campfire | loops, 2 s a turn   | [`fire-campfire.png`](../sheets/fire-campfire.png) · [json](../sheets/fire-campfire.json) | [play](https://tyrboai.github.io/threefx/#fire/campfire) |
| torch    | loops, 1.5 s a turn | [`fire-torch.png`](../sheets/fire-torch.png) · [json](../sheets/fire-torch.json)          | [play](https://tyrboai.github.io/threefx/#fire/torch)    |

## Smoke

A plume rising from a chimney, a vent or a wreck, and puffs on demand for a landing or a vanishing act, each puff shaded like a lit volume, all in one draw call.

[`effects/smoke.js`](../effects/smoke.js) · [options](../effects/smoke.md) · [stage](../stages/smoke.js) · tags: smoke

| Look                                                            | Plays             | Sprite sheet                                                                        | Live                                                   |
| --------------------------------------------------------------- | ----------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------ |
| plume                                                           | loops, 3 s a turn | [`smoke-plume.png`](../sheets/smoke-plume.png) · [json](../sheets/smoke-plume.json) | [play](https://tyrboai.github.io/threefx/#smoke/plume) |
| steam: white and quick, from a kettle or a vent                 | loops, 3 s a turn | [`smoke-steam.png`](../sheets/smoke-steam.png) · [json](../sheets/smoke-steam.json) | [play](https://tyrboai.github.io/threefx/#smoke/steam) |
| black: thick and dark, from something burning                   | loops, 3 s a turn | [`smoke-black.png`](../sheets/smoke-black.png) · [json](../sheets/smoke-black.json) | [play](https://tyrboai.github.io/threefx/#smoke/black) |
| puff: a burst on demand: a landing, a shot, something vanishing | one shot, 4 s     | [`smoke-puff.png`](../sheets/smoke-puff.png) · [json](../sheets/smoke-puff.json)    | [play](https://tyrboai.github.io/threefx/#smoke/puff)  |

## Explosion

A blast: a flash, a rolling fireball, smoke, sparks and embers, a shockwave racing across the ground, a scorch mark, dust and bouncing debris that glows as it cools, from a fixed pool at any size.

[`effects/explosion.js`](../effects/explosion.js) · [options](../effects/explosion.md) · [stage](../stages/explosion.js) · tags: fire, smoke, combat

| Look      | Plays           | Sprite sheet                                                                  | Live                                                           |
| --------- | --------------- | ----------------------------------------------------------------------------- | -------------------------------------------------------------- |
| explosion | one shot, 4.4 s | [`explosion.png`](../sheets/explosion.png) · [json](../sheets/explosion.json) | [play](https://tyrboai.github.io/threefx/#explosion/explosion) |

## Impact hits

The flash where a blow lands: a four pointed star, a ring, sparks thrown off the surface and a crescent cut for blades, each style a pool drawn in one call.

[`effects/hit.js`](../effects/hit.js) · [options](../effects/hit.md) · [stage](../stages/hit.js) · tags: combat

| Look                                                              | Plays           | Sprite sheet                                                                  | Live                                                 |
| ----------------------------------------------------------------- | --------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------- |
| spark: steel on steel: a flash, a star, a ring and falling sparks | one shot, 0.5 s | [`hit-spark.png`](../sheets/hit-spark.png) · [json](../sheets/hit-spark.json) | [play](https://tyrboai.github.io/threefx/#hit/spark) |
| magic: a spell landing: a ring and motes that drift up            | one shot, 1.3 s | [`hit-magic.png`](../sheets/hit-magic.png) · [json](../sheets/hit-magic.json) | [play](https://tyrboai.github.io/threefx/#hit/magic) |
| slash: a blade: a crescent cut and a spray of sparks              | one shot, 0.4 s | [`hit-slash.png`](../sheets/hit-slash.png) · [json](../sheets/hit-slash.json) | [play](https://tyrboai.github.io/threefx/#hit/slash) |

## Magic aura

A turning circle of runes on the ground, a column of light, motes rising round it and ribbons spiralling up, with a wave that rolls out on a pulse, all moved on the GPU.

[`effects/aura.js`](../effects/aura.js) · [options](../effects/aura.md) · [stage](../stages/aura.js) · tags: magic

| Look   | Plays             | Sprite sheet                                                                        | Live                                                   |
| ------ | ----------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------ |
| heal   | loops, 2 s a turn | [`aura-heal.png`](../sheets/aura-heal.png) · [json](../sheets/aura-heal.json)       | [play](https://tyrboai.github.io/threefx/#aura/heal)   |
| arcane | loops, 2 s a turn | [`aura-arcane.png`](../sheets/aura-arcane.png) · [json](../sheets/aura-arcane.json) | [play](https://tyrboai.github.io/threefx/#aura/arcane) |
| frost  | loops, 2 s a turn | [`aura-frost.png`](../sheets/aura-frost.png) · [json](../sheets/aura-frost.json)    | [play](https://tyrboai.github.io/threefx/#aura/frost)  |

## Portal

A swirling vortex that pulls the eye into its depth, a crackling rim, motes spiralling in and light spilled on the ground, opening from a point and snapping shut, three draw calls.

[`effects/portal.js`](../effects/portal.js) · [options](../effects/portal.md) · [stage](../stages/portal.js) · tags: magic

| Look           | Plays               | Sprite sheet                                                                              | Live                                                     |
| -------------- | ------------------- | ----------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| arcane: violet | loops, 2.5 s a turn | [`portal-arcane.png`](../sheets/portal-arcane.png) · [json](../sheets/portal-arcane.json) | [play](https://tyrboai.github.io/threefx/#portal/arcane) |
| fel: green     | loops, 2.5 s a turn | [`portal-fel.png`](../sheets/portal-fel.png) · [json](../sheets/portal-fel.json)          | [play](https://tyrboai.github.io/threefx/#portal/fel)    |
| ice: blue      | loops, 2.5 s a turn | [`portal-ice.png`](../sheets/portal-ice.png) · [json](../sheets/portal-ice.json)          | [play](https://tyrboai.github.io/threefx/#portal/ice)    |

## Weapon trail

The ribbon of light a blade leaves as it swings: white hot along the edge, a soft glow past it, frayed and tapering as it fades, curved between frames so a fast cut stays round, one draw call.

[`effects/weapon-trail.js`](../effects/weapon-trail.js) · [options](../effects/weapon-trail.md) · [stage](../stages/weapon-trail.js) · tags: combat, magic

| Look             | Plays             | Sprite sheet                                                                                                | Live                                                           |
| ---------------- | ----------------- | ----------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- |
| steel: cold blue | loops, 3 s a turn | [`weapon-trail-steel.png`](../sheets/weapon-trail-steel.png) · [json](../sheets/weapon-trail-steel.json)    | [play](https://tyrboai.github.io/threefx/#weapon-trail/steel)  |
| fire             | loops, 3 s a turn | [`weapon-trail-fire.png`](../sheets/weapon-trail-fire.png) · [json](../sheets/weapon-trail-fire.json)       | [play](https://tyrboai.github.io/threefx/#weapon-trail/fire)   |
| arcane: violet   | loops, 3 s a turn | [`weapon-trail-arcane.png`](../sheets/weapon-trail-arcane.png) · [json](../sheets/weapon-trail-arcane.json) | [play](https://tyrboai.github.io/threefx/#weapon-trail/arcane) |

## Rain

Thousands of streaks slanted by the wind in a box that follows the camera, and a ripple and a crown of droplets where each drop lands, worked out on the GPU in two draw calls.

[`effects/rain.js`](../effects/rain.js) · [options](../effects/rain.md) · [stage](../stages/rain.js) · tags: weather, water

| Look | Plays             | Sprite sheet                                                   | Live                                                 |
| ---- | ----------------- | -------------------------------------------------------------- | ---------------------------------------------------- |
| rain | loops, 2 s a turn | [`rain.png`](../sheets/rain.png) · [json](../sheets/rain.json) | [play](https://tyrboai.github.io/threefx/#rain/rain) |

## Snow

Flakes that drift down swaying and turning, some soft and some six armed crystals, in a box that follows the camera, the near ones out of focus and gusts pushing them smoothly, one draw call.

[`effects/snow.js`](../effects/snow.js) · [options](../effects/snow.md) · [stage](../stages/snow.js) · tags: weather

| Look | Plays             | Sprite sheet                                                   | Live                                                 |
| ---- | ----------------- | -------------------------------------------------------------- | ---------------------------------------------------- |
| snow | loops, 3 s a turn | [`snow.png`](../sheets/snow.png) · [json](../sheets/snow.json) | [play](https://tyrboai.github.io/threefx/#snow/snow) |

## Water

A water surface that rolls with Gerstner waves, pale on the crests and deep in the troughs, mirrors the sky, glints in the sun and carries drifting foam; a tap leaves rings, and heightAt floats a boat.

[`effects/water.js`](../effects/water.js) · [options](../effects/water.md) · [stage](../stages/water.js) · tags: water

| Look   | Plays             | Sprite sheet          | Live                                                    |
| ------ | ----------------- | --------------------- | ------------------------------------------------------- |
| lagoon | loops, 4 s a turn | whole scene, no sheet | [play](https://tyrboai.github.io/threefx/#water/lagoon) |
| ocean  | loops, 4 s a turn | whole scene, no sheet | [play](https://tyrboai.github.io/threefx/#water/ocean)  |
| night  | loops, 4 s a turn | whole scene, no sheet | [play](https://tyrboai.github.io/threefx/#water/night)  |

## Sky

A gradient sky from the horizon up with a sun and its glow, drifting cartoon clouds lit from the sun, and at night twinkling stars and a moon: one draw call behind everything.

[`effects/sky.js`](../effects/sky.js) · [options](../effects/sky.md) · [stage](../stages/sky.js) · tags: sky, weather

| Look   | Plays             | Sprite sheet          | Live                                                  |
| ------ | ----------------- | --------------------- | ----------------------------------------------------- |
| day    | loops, 4 s a turn | whole scene, no sheet | [play](https://tyrboai.github.io/threefx/#sky/day)    |
| sunset | loops, 4 s a turn | whole scene, no sheet | [play](https://tyrboai.github.io/threefx/#sky/sunset) |
| night  | loops, 4 s a turn | whole scene, no sheet | [play](https://tyrboai.github.io/threefx/#sky/night)  |

## Screen looks

Three ways to draw a whole scene, each one pass after it: chunky pixels in a 16 colour palette with ordered dithering, an old tube with curved glass and scanlines, and toon ink lines along every edge.

[`effects/screen-looks.js`](../effects/screen-looks.js) · [options](../effects/screen-looks.md) · [stage](../stages/screen-looks.js) · tags: screen

| Look                                                         | Plays             | Sprite sheet          | Live                                                            |
| ------------------------------------------------------------ | ----------------- | --------------------- | --------------------------------------------------------------- |
| pixel: chunky pixels in a dithered 16 colour palette         | loops, 4 s a turn | whole scene, no sheet | [play](https://tyrboai.github.io/threefx/#screen-looks/pixel)   |
| crt: an old tube: curved glass, scanlines and colour fringes | loops, 4 s a turn | whole scene, no sheet | [play](https://tyrboai.github.io/threefx/#screen-looks/crt)     |
| outline: toon ink lines along every edge                     | loops, 4 s a turn | whole scene, no sheet | [play](https://tyrboai.github.io/threefx/#screen-looks/outline) |
