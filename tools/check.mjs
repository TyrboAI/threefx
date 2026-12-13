/**
 * The gate: what must hold before a change is pushed, each rule a function a test holds to the
 * bug it is for.
 *
 *   node tools/check.mjs            every rule
 *   node tools/check.mjs --static   the rules that need no browser
 *
 * It reports every problem it finds, then fails if there was one.
 */
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { fileName } from '../player/names.js';
import { IDS, loadStages } from '../stages/index.js';
import { withCapture, withPage } from './browser.mjs';
import { staleFiles } from './catalog.mjs';
import { ROOT } from './site.mjs';

/** The one package an effect may import. */
const ENGINE = 'three';
/** The least of a small picture a look must draw at its fullest to count as showing. */
const LEAST_DRAWN = 0.002;

/**
 * What is wrong with an effect's file: an import of anything but the engine, a missing notice.
 * @param {string} id
 * @param {string} source
 */
export function effectProblems(id, source) {
  const problems = [];
  const imports = [
    ...source.matchAll(/(?:^|\n)\s*(?:import|export)\b[^;]*?\bfrom\s*['"]([^'"]+)['"]/g),
  ]
    .map((m) => m[1])
    .concat([...source.matchAll(/\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]))
    .concat([...source.matchAll(/(?:^|\n)\s*import\s*['"]([^'"]+)['"]/g)].map((m) => m[1]));
  for (const from of imports) {
    if (from !== ENGINE)
      problems.push(`effects/${id}.js imports ${from}: an effect imports only ${ENGINE}`);
  }
  if (!/Copyright \(c\) \d{4} .*MIT license/.test(source)) {
    problems.push(`effects/${id}.js has no license notice at its top`);
  }
  return problems;
}

/**
 * What is wrong with the folders: an effect without its stage, its page or its place in the
 * order, or one of those without its effect.
 * @param {{ effects: string[], stages: string[], pages: string[], ids: readonly string[] }} have
 *   Each folder's names without their endings, and the order `stages/index.js` lists.
 */
export function folderProblems({ effects, stages, pages, ids }) {
  const problems = [];
  const each = /** @type {const} */ ([
    ['stages', stages, (/** @type {string} */ id) => `stages/${id}.js`],
    ['pages', pages, (/** @type {string} */ id) => `effects/${id}.md`],
    ['ids', ids, (/** @type {string} */ id) => `${id} in stages/index.js`],
  ]);
  for (const [, held, named] of each) {
    for (const id of effects)
      if (!held.includes(id)) problems.push(`effects/${id}.js has no ${named(id)}`);
    for (const id of held)
      if (!effects.includes(id)) problems.push(`${named(id)} has no effects/${id}.js`);
  }
  return problems;
}

/**
 * What is wrong with a stage's words, which the gallery and the catalog show as written.
 * @param {import('../player/show.js').Stage} stage
 * @param {string} id The file it was loaded from.
 */
export function stageProblems(stage, id) {
  const problems = [];
  const say = (/** @type {string} */ what) => problems.push(`stages/${id}.js: ${what}`);
  if (stage.id !== id) say(`its id is ${stage.id}`);
  if (!stage.title || !stage.blurb) say('it needs a title and a blurb');
  if (!Array.isArray(stage.tags) || stage.tags.length === 0) say('it needs a tag');
  const looks = Object.entries(stage.looks ?? {});
  if (looks.length === 0) say('it has no look');
  for (const [name, look] of looks) {
    if (!/^[a-z][a-z0-9-]*$/.test(name)) say(`the look ${name} is not a lower case word`);
    if (!(look.seconds > 0)) say(`${name} needs its seconds`);
    if (typeof look.loop !== 'boolean') say(`${name} needs loop true or false`);
    if (!look.use?.includes(`./${id}.js`)) say(`${name}'s use does not import ./${id}.js`);
  }
  return problems;
}

/**
 * What is wrong with `sheets/`: a look that stands alone without its sheet, or a sheet no look has.
 * @param {import('../player/show.js').Stage[]} stages
 * @param {string[]} files The folder's file names.
 */
export function sheetProblems(stages, files) {
  const wanted = stages.flatMap((stage) =>
    Object.entries(stage.looks)
      .filter(([, look]) => look.alone !== false)
      .flatMap(([name]) => [`${fileName(stage.id, name)}.png`, `${fileName(stage.id, name)}.json`])
  );
  const kept = files.filter((file) => /\.(png|json)$/.test(file));
  return [
    ...wanted
      .filter((file) => !kept.includes(file))
      .map((file) => `sheets/${file} is missing: npm run sheets`),
    ...kept
      .filter((file) => !wanted.includes(file))
      .map((file) => `sheets/${file} is no look's sheet`),
  ];
}

const named = async (/** @type {string} */ folder, /** @type {string} */ ending) =>
  (await readdir(join(ROOT, folder)))
    .filter((file) => file.endsWith(ending) && !file.endsWith(`.test${ending}`))
    .map((file) => file.slice(0, -ending.length));

/** Every rule that needs no browser. */
export async function staticProblems() {
  const effects = await named('effects', '.js');
  const problems = folderProblems({
    effects,
    stages: (await named('stages', '.js')).filter((id) => id !== 'index'),
    pages: await named('effects', '.md'),
    ids: IDS,
  });
  for (const id of effects) {
    problems.push(...effectProblems(id, await readFile(join(ROOT, 'effects', `${id}.js`), 'utf8')));
  }
  if (problems.length > 0) return problems;
  const stages = await loadStages();
  stages.forEach((stage, i) => problems.push(...stageProblems(stage, IDS[i])));
  problems.push(...sheetProblems(stages, await readdir(join(ROOT, 'sheets'))));
  for (const file of await staleFiles())
    problems.push(`${file} is out of date: node tools/catalog.mjs`);
  return problems;
}

/** Every look played in the browser: night, day and alone, with no error and something drawn. */
export async function playedProblems() {
  const stages = await loadStages();
  return withCapture(async (ask, errors) => {
    const problems = [];
    for (const stage of stages) {
      for (const [name, look] of Object.entries(stage.looks)) {
        const address = `${stage.id}/${name}`;
        const scenes = [
          { theme: 'dark', clear: false },
          { theme: 'light', clear: false },
          ...(look.alone === false ? [] : [{ theme: 'dark', clear: true }]),
        ];
        for (const scene of scenes) {
          const where = scene.clear ? 'alone' : scene.theme;
          try {
            const { fullest } = await ask('probe', address, scene);
            if (fullest < LEAST_DRAWN) problems.push(`${address} draws nothing (${where})`);
          } catch (error) {
            problems.push(
              `${address} failed (${where}): ${/** @type {Error} */ (error).message.split('\n')[0]}`
            );
          }
          for (const logged of errors.splice(0))
            problems.push(`${address} logged (${where}): ${logged}`);
        }
      }
    }
    return problems;
  });
}

/**
 * The gallery itself: a card for every look, and a look opened, turned alone and drawn to a
 * sprite sheet from its buttons, with no error.
 */
export async function galleryProblems() {
  const looks = (await loadStages()).reduce(
    (sum, stage) => sum + Object.keys(stage.looks).length,
    0
  );
  return withPage('', async (page, errors) => {
    const problems = [];
    await page.waitForSelector('.card', { timeout: 30_000 });
    const cards = await page.locator('.card').count();
    if (cards !== looks) problems.push(`the gallery shows ${cards} cards for ${looks} looks`);
    await page.locator('.card a').first().click();
    await page.waitForSelector('dialog[open]');
    await page.locator('[data-scene="clear"]').click();
    await page.locator('#sheet').click();
    await page
      .waitForSelector('#made:not([hidden]) #sheet-png[download]', { timeout: 30_000 })
      .catch(() => problems.push("the gallery's Sprite sheet button made no sheet"));
    await page.keyboard.press('Escape');
    if (await page.locator('dialog[open]').count())
      problems.push('Escape did not close the detail');
    return [...problems, ...errors.map((logged) => `the gallery logged: ${logged}`)];
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const problems = await staticProblems();
  if (problems.length === 0 && !process.argv.includes('--static')) {
    problems.push(...(await playedProblems()), ...(await galleryProblems()));
  }
  for (const problem of problems) console.error(problem);
  if (problems.length > 0) process.exit(1);
  console.log('threefx: all good');
}
