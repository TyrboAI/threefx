/**
 * The catalog's words, written from the stages so no count or list is kept by hand:
 * `docs/CATALOG.md` whole, and the README's parts between its markers.
 *
 *   node tools/catalog.mjs            writes both
 *   node tools/catalog.mjs --check    fails where either is out of date
 */
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { format, resolveConfig } from 'prettier';

import { fileName } from '../player/names.js';
import { GALLERY } from '../player/links.js';
import { loadStages } from '../stages/index.js';
import { ROOT } from './site.mjs';

/** @typedef {import('../player/show.js').Stage} Stage */

/** Every look of a stage, with the name its files carry. */
const looksOf = (/** @type {Stage} */ stage) =>
  Object.entries(stage.looks).map(([name, look]) => ({
    name,
    look,
    file: fileName(stage.id, name),
  }));

/** The looks across every stage, and those that stand alone (each a sprite sheet). */
export function countsOf(/** @type {Stage[]} */ stages) {
  const looks = stages.flatMap(looksOf);
  return {
    effects: stages.length,
    looks: looks.length,
    sheets: looks.filter(({ look }) => look.alone !== false).length,
  };
}

/** `docs/CATALOG.md`. */
export function catalogPage(/** @type {Stage[]} */ stages) {
  const counts = countsOf(stages);
  const lines = [
    '# Catalog',
    '',
    `${counts.effects} effects in ${counts.looks} looks. Each effect is one file in \`effects/\` that imports only`,
    `\`three\`; ${counts.sheets} of the looks stand alone and ship as a sprite sheet in \`sheets/\`. Written by`,
    '`node tools/catalog.mjs` from the stages: change a stage, not this page.',
    '',
  ];
  for (const stage of stages) {
    lines.push(
      `## ${stage.title}`,
      '',
      stage.blurb,
      '',
      `[\`effects/${stage.id}.js\`](../effects/${stage.id}.js) · [options](../effects/${stage.id}.md) · ` +
        `[stage](../stages/${stage.id}.js) · tags: ${stage.tags.join(', ')}`,
      '',
      '| Look | Plays | Sprite sheet | Live |',
      '| --- | --- | --- | --- |'
    );
    for (const { name, look, file } of looksOf(stage)) {
      const plays = look.loop ? `loops, ${look.seconds} s a turn` : `one shot, ${look.seconds} s`;
      const sheet =
        look.alone === false
          ? 'whole scene, no sheet'
          : `[\`${file}.png\`](../sheets/${file}.png) · [json](../sheets/${file}.json)`;
      const said = look.says ? `${name}: ${look.says}` : name;
      lines.push(`| ${said} | ${plays} | ${sheet} | [play](${GALLERY}#${stage.id}/${name}) |`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

/** The README's table: one row an effect. */
export function readmeTable(/** @type {Stage[]} */ stages) {
  const rows = stages.map(
    (stage) =>
      `| [${stage.title}](effects/${stage.id}.md) | ${Object.keys(stage.looks).join(', ')} | ${stage.blurb} |`
  );
  return ['| Effect | Looks | What it is |', '| --- | --- | --- |', ...rows].join('\n');
}

/**
 * `text` with what stands between `<!-- name -->` and `<!-- /name -->` replaced, wherever the
 * markers are.
 * @param {string} text
 * @param {string} name
 * @param {string} inside
 */
export function between(text, name, inside) {
  const marked = new RegExp(`(<!-- ${name} -->)[\\s\\S]*?(<!-- /${name} -->)`, 'g');
  if (!marked.test(text)) throw new Error(`no <!-- ${name} --> marker`);
  return text.replace(marked, (_, open, close) => `${open}${inside}${close}`);
}

/** The README with its counts and its table as the stages have them. */
export function readmeOf(/** @type {string} */ readme, /** @type {Stage[]} */ stages) {
  const counts = countsOf(stages);
  let text = readme;
  for (const [name, count] of Object.entries(counts)) text = between(text, name, String(count));
  return between(text, 'catalog', `\n${readmeTable(stages)}\n`);
}

/** Each file the catalog writes and what it should hold now, laid out as the formatter lays it. */
export async function catalogFiles() {
  const stages = await loadStages();
  const readme = join(ROOT, 'README.md');
  const written = [
    { file: join(ROOT, 'docs/CATALOG.md'), text: catalogPage(stages) },
    { file: readme, text: readmeOf(await readFile(readme, 'utf8'), stages) },
  ];
  return Promise.all(
    written.map(async ({ file, text }) => ({
      file,
      text: await format(text, { ...(await resolveConfig(file)), filepath: file }),
    }))
  );
}

/** The files whose words are out of date. */
export async function staleFiles() {
  const stale = [];
  for (const { file, text } of await catalogFiles()) {
    if ((await readFile(file, 'utf8').catch(() => '')) !== text) stale.push(file);
  }
  return stale;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--check')) {
    const stale = await staleFiles();
    if (stale.length > 0) {
      console.error(`out of date, run node tools/catalog.mjs: ${stale.join(', ')}`);
      process.exit(1);
    }
  } else {
    for (const { file, text } of await catalogFiles()) await writeFile(file, text);
  }
}
