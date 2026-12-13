import assert from 'node:assert/strict';
import { test } from 'node:test';

import { cellOf, frameCount, gridOf, sheetData } from './sheet.js';

test('a grid is as near a square as whole rows allow, wider than tall', () => {
  assert.deepEqual(gridOf(1), { columns: 1, rows: 1 });
  assert.deepEqual(gridOf(24), { columns: 5, rows: 5 });
  assert.deepEqual(gridOf(32), { columns: 6, rows: 6 });
  assert.deepEqual(gridOf(12), { columns: 4, rows: 3 });
});

test('a frame sits in reading order', () => {
  const sheet = { width: 64, height: 48, columns: 4 };
  assert.deepEqual(cellOf(0, sheet), { x: 0, y: 0, w: 64, h: 48 });
  assert.deepEqual(cellOf(5, sheet), { x: 64, y: 48, w: 64, h: 48 });
});

test('a loop adds frames to fade into its start; a one-shot adds none', () => {
  assert.deepEqual(frameCount({ seconds: 2, loop: true }, 16), { count: 32, fade: 8 });
  assert.deepEqual(frameCount({ seconds: 1.5, loop: false }, 16), { count: 24, fade: 0 });
  assert.deepEqual(frameCount({ seconds: 0.01, loop: true }, 16), { count: 1, fade: 1 });
});

test("the data names every frame, its place and its time, as Aseprite's does", () => {
  const data = sheetData('fire-torch', { width: 64, height: 64, count: 6, fps: 16, loop: true });
  assert.deepEqual(
    Object.keys(data.frames),
    [0, 1, 2, 3, 4, 5].map((i) => `fire-torch ${i}`)
  );
  assert.deepEqual(data.frames['fire-torch 4'].frame, { x: 64, y: 64, w: 64, h: 64 });
  assert.equal(data.frames['fire-torch 0'].duration, 63);
  assert.deepEqual(data.meta.size, { w: 192, h: 128 });
  assert.equal(data.meta.image, 'fire-torch.png');
  assert.deepEqual(data.meta.frameTags, [
    { name: 'fire-torch', from: 0, to: 5, direction: 'forward' },
  ]);
  assert.deepEqual(data.meta.threefx, { fps: 16, loop: true, columns: 3, rows: 2, frames: 6 });
});
