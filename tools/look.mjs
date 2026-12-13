/**
 * Draws a look for the eye, not for a game: a contact sheet of its turn (moments in a row, in its
 * scene at night and by day, and alone on a clear ground), the picture to judge an effect by
 * while it is being made.
 *
 *   node tools/look.mjs fire/torch              writes out/fire-torch-look.png
 *   node tools/look.mjs explosion --moments 12  more moments of the turn
 *   node tools/look.mjs --montage               writes docs/montage.gif, the README's picture
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';

import { bytesOf, withCapture } from './browser.mjs';
import { writeClip } from './export.mjs';
import { ROOT } from './site.mjs';

/** The looks the README's montage plays, a row of four at a time, each at night or by day. */
export const MONTAGE = [
  ['fire/campfire', 'dark'],
  ['explosion', 'light'],
  ['portal/arcane', 'dark'],
  ['hit/spark', 'light'],
  ['aura/heal', 'dark'],
  ['smoke/black', 'light'],
  ['weapon-trail/fire', 'dark'],
  ['water/lagoon', 'light'],
  ['sky/sunset', 'dark'],
  ['rain', 'dark'],
  ['snow', 'dark'],
  ['screen-looks/pixel', 'light'],
];
const MONTAGE_SHAPE = { columns: 4, width: 196, height: 147, fps: 12, seconds: 4, gap: 4 };

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    montage: { type: 'boolean', default: false },
    moments: { type: 'string', default: '8' },
    width: { type: 'string', default: '240' },
    height: { type: 'string', default: '180' },
    out: { type: 'string', default: 'out' },
  },
});
if (!values.montage && positionals.length === 0) {
  console.error('name a look, as node tools/look.mjs fire/torch, or --montage');
  process.exit(1);
}

await withCapture(async (ask, errors) => {
  if (values.montage) {
    const frames = await ask('montage', MONTAGE, MONTAGE_SHAPE);
    const file = join(ROOT, 'docs/montage.gif');
    await writeClip(frames.map(bytesOf), { fps: MONTAGE_SHAPE.fps, format: 'gif', file });
    console.log(file);
  }
  const out = resolve(values.out);
  await mkdir(out, { recursive: true });
  for (const address of positionals) {
    const { name } = await ask('look', address);
    const sheet = await ask('contact', address, {
      moments: Number(values.moments),
      width: Number(values.width),
      height: Number(values.height),
    });
    const file = join(out, `${name}-look.png`);
    await writeFile(file, bytesOf(sheet));
    console.log(file);
  }
  if (errors.length > 0) {
    console.error(`logged: ${errors.join('; ')}`);
    process.exit(1);
  }
});
