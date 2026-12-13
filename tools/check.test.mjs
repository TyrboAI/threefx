import assert from 'node:assert/strict';
import { test } from 'node:test';

import { effectProblems, folderProblems, sheetProblems, stageProblems } from './check.mjs';

const NOTICE = '/** Copyright (c) 2026 TyrboAI. MIT license: this notice stays with the file. */\n';

test('an effect that imports only three passes', () => {
  const source = `${NOTICE}import {\n  Color,\n  Mesh,\n} from 'three';\nexport function createGlow() {}\n`;
  assert.deepEqual(effectProblems('glow', source), []);
});

test('an effect that imports anything else is refused, however it imports it', () => {
  for (const line of [
    "import { OrbitControls } from 'three/addons/controls/OrbitControls.js';",
    "import { noise } from './noise.js';",
    "import gsap from 'gsap';",
    "export { noise } from '../player/set.js';",
    "const more = await import('./more.js');",
    "import './side-effect.js';",
  ]) {
    assert.equal(
      effectProblems('glow', `${NOTICE}import { Color } from 'three';\n${line}\n`).length,
      1,
      line
    );
  }
});

test('the word import inside a shader or a comment is not an import', () => {
  const source = `${NOTICE}import { Color } from 'three';\n// import this from 'elsewhere' one day\nconst GLSL = \`// from 'noise'\`;\n`;
  assert.deepEqual(effectProblems('glow', source), []);
});

test('an effect without its notice is refused', () => {
  assert.equal(effectProblems('glow', "import { Color } from 'three';\n").length, 1);
});

test('an effect needs its stage, its page and its place in the order', () => {
  const have = { effects: ['fire', 'glow'], stages: ['fire'], pages: ['fire'], ids: ['fire'] };
  assert.deepEqual(folderProblems(have), [
    'effects/glow.js has no stages/glow.js',
    'effects/glow.js has no effects/glow.md',
    'effects/glow.js has no glow in stages/index.js',
  ]);
});

test('a stage, a page or a listed id without its effect is refused', () => {
  const have = {
    effects: ['fire'],
    stages: ['fire', 'old'],
    pages: ['fire', 'old'],
    ids: ['fire', 'old'],
  };
  assert.equal(folderProblems(have).length, 3);
});

const look = {
  camera: { from: [0, 1, 3], at: [0, 0, 0] },
  seconds: 2,
  loop: true,
  use: "import { createGlow } from './glow.js';",
};
const stage = {
  id: 'glow',
  title: 'Glow',
  blurb: 'A glow.',
  tags: ['light'],
  looks: { soft: look },
  build: () => ({ update() {}, dispose() {} }),
};

test('a whole stage passes', () => {
  assert.deepEqual(stageProblems(stage, 'glow'), []);
});

test('a stage is held to its file, its words and its looks', () => {
  assert.equal(stageProblems({ ...stage, id: 'shine' }, 'glow').length, 1);
  assert.equal(stageProblems({ ...stage, blurb: '' }, 'glow').length, 1);
  assert.equal(stageProblems({ ...stage, tags: [] }, 'glow').length, 1);
  assert.equal(stageProblems({ ...stage, looks: {} }, 'glow').length, 1);
  assert.equal(stageProblems({ ...stage, looks: { 'Soft Glow': look } }, 'glow').length, 1);
  assert.equal(
    stageProblems({ ...stage, looks: { soft: { ...look, seconds: 0 } } }, 'glow').length,
    1
  );
  assert.equal(
    stageProblems({ ...stage, looks: { soft: { ...look, use: 'createGlow(scene)' } } }, 'glow')
      .length,
    1
  );
});

test('every look that stands alone has its sheet, and no sheet is left over', () => {
  const stages = [{ ...stage, looks: { soft: look, sky: { ...look, alone: false } } }];
  assert.deepEqual(
    sheetProblems(stages, ['glow-soft.png', 'glow-soft.json', 'LICENSE', 'README.md']),
    []
  );
  assert.equal(sheetProblems(stages, ['glow-soft.png']).length, 1);
  assert.equal(
    sheetProblems(stages, ['glow-soft.png', 'glow-soft.json', 'glow-sky.png']).length,
    1
  );
});
