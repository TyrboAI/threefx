import assert from 'node:assert/strict';
import { join } from 'node:path';
import { test } from 'node:test';

import { between, catalogPage, countsOf, readmeOf, readmeTable } from './catalog.mjs';
import { parseAsk } from './export.mjs';
import { ROOT, sourceOf } from './site.mjs';

test('the site answers its front page, its folders and its vendored engine', () => {
  assert.equal(sourceOf(''), join(ROOT, 'index.html'));
  assert.equal(sourceOf('gallery/gallery.js'), join(ROOT, 'gallery/gallery.js'));
  assert.equal(sourceOf('effects/fire.js'), join(ROOT, 'effects/fire.js'));
  assert.equal(
    sourceOf('vendor/three.module.js'),
    join(ROOT, 'node_modules/three/build/three.module.js')
  );
  assert.equal(
    sourceOf('vendor/addons/controls/OrbitControls.js'),
    join(ROOT, 'node_modules/three/examples/jsm/controls/OrbitControls.js')
  );
});

test('the site answers nothing above itself, nothing outside its folders, and no suite', () => {
  assert.equal(sourceOf('../package.json'), undefined);
  assert.equal(sourceOf('effects/../../secret'), undefined);
  assert.equal(sourceOf('package.json'), undefined);
  assert.equal(sourceOf('tools/check.mjs'), undefined);
  assert.equal(sourceOf('player/sheet.test.mjs'), undefined);
});

test('an export ask fills its defaults', () => {
  const ask = parseAsk(['fire/torch', '--sheet']);
  assert.deepEqual(
    {
      addresses: ask.addresses,
      sheet: ask.sheet,
      size: ask.size,
      theme: ask.theme,
      clip: ask.clip,
    },
    { addresses: ['fire/torch'], sheet: true, size: 256, theme: 'dark', clip: undefined }
  );
});

test('an export ask says what it lacks', () => {
  assert.throws(() => parseAsk(['fire']), /say what to export/);
  assert.throws(() => parseAsk(['--sheet']), /name a look/);
  assert.throws(() => parseAsk(['fire', '--clip', 'avi']), /a clip is one of/);
  assert.throws(() => parseAsk(['fire', '--still', '--theme', 'dusk']), /a theme is/);
});

const look = { camera: { from: [0, 1, 3], at: [0, 0, 0] }, seconds: 2, loop: true, use: '' };
const stages = [
  {
    id: 'fire',
    title: 'Fire',
    blurb: 'It burns.',
    tags: ['fire'],
    looks: { campfire: look, torch: { ...look, says: 'on a post' } },
    build() {},
  },
  {
    id: 'sky',
    title: 'Sky',
    blurb: 'It is above.',
    tags: ['sky'],
    looks: { sky: { ...look, alone: false, loop: false } },
    build() {},
  },
];

test('the counts are the stages: effects, looks, and the looks that stand alone', () => {
  assert.deepEqual(countsOf(stages), { effects: 2, looks: 3, sheets: 2 });
});

test('the catalog lists every look, its sheet where it has one', () => {
  const page = catalogPage(stages);
  assert.match(page, /2 effects in 3 looks/);
  assert.match(page, /\| campfire \| loops, 2 s a turn \| \[`fire-campfire\.png`\]/);
  assert.match(page, /\| torch: on a post \|/);
  assert.match(page, /\| sky \| one shot, 2 s \| whole scene, no sheet \|/);
});

test('the README keeps its own words and takes the counts and the table', () => {
  const readme =
    'a <!-- effects -->0<!-- /effects --> b <!-- looks -->0<!-- /looks --> c <!-- sheets -->0<!-- /sheets -->\n<!-- catalog -->old<!-- /catalog -->\nend <!-- effects -->9<!-- /effects -->';
  const written = readmeOf(readme, stages);
  assert.match(
    written,
    /a <!-- effects -->2<!-- \/effects --> b <!-- looks -->3<!-- \/looks --> c <!-- sheets -->2<!-- \/sheets -->/
  );
  assert.match(written, /end <!-- effects -->2<!-- \/effects -->$/);
  assert.ok(written.includes(readmeTable(stages)));
  assert.equal(readmeOf(written, stages), written);
});

test('a marker the README lacks is an error, not a silent skip', () => {
  assert.throws(() => between('no markers', 'catalog', 'x'), /no <!-- catalog --> marker/);
});
