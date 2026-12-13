# Contributing

An effect, a look, a fix or a better stage are all welcome. One change a pull request.

## Add an effect

1. Copy the effect nearest to yours, and its stage and its page:
   `effects/<name>.js`, `stages/<name>.js`, `effects/<name>.md`.
2. Add its name to `IDS` in `stages/index.js`, where the gallery should show it.
3. Go round the loop until it looks right: `node tools/look.mjs <name>`, look at
   `out/<name>-look.png`, fix the worst thing, draw it again. `npm run gallery` plays it live.
4. Write its sprite sheets and its catalog entry:

   ```bash
   npm run sheets
   ```

   ```bash
   node tools/catalog.mjs
   ```

5. Run the gate:

   ```bash
   npm run check
   ```

   ```bash
   npm test
   ```

[docs/AUTHORING.md](docs/AUTHORING.md) has the contract an effect and its stage keep, and the bar
an effect is held to. The short of it:

- An effect imports only `three`. No helper module, no texture file, no other package.
- It gives back `object`, `update(dt)` and `dispose()`, and frees what it made.
- Its random numbers come from its `seed`.
- It reads at night and by day, on a phone.
- Its file starts with what it is and the license notice.

## Add a look

A look is a preset shown: add the preset to the effect and a look of the same name to its stage,
then steps 3 to 5 above.

## Your work and its license

What you send is yours, and you license it as the repository is licensed: code under MIT, and the
sprite sheets drawn from it under CC0. Send only what you wrote or may license this way, and say in
the pull request where an idea or a technique came from.

## The pull request

Say what the effect is and show it: the contact sheet from `tools/look.mjs` is the picture to
attach. The check runs on the pull request and must pass.

Made by [Tyrbo](https://tyrbo.ai).
