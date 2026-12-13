/**
 * The site's layout, said once: the repository's own folders as they are, with the engine laid
 * beside them under `vendor/`. The dev server answers from it and the build copies it, so the
 * gallery on a laptop and on GitHub Pages are the same files at the same addresses.
 *
 *   node tools/site.mjs [folder]    builds the site into `_site` (or `folder`)
 */
import { cp, mkdir, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The path the site is served under, as GitHub Pages serves a repository's. */
export const BASE = '/threefx/';

/** The single files of the site, and where each comes from. */
export const FILES = {
  'index.html': 'index.html',
  'vendor/three.module.js': 'node_modules/three/build/three.module.js',
  'vendor/three.core.js': 'node_modules/three/build/three.core.js',
  'vendor/addons/controls/OrbitControls.js':
    'node_modules/three/examples/jsm/controls/OrbitControls.js',
};

/** The folders of the site, each the repository's own. */
export const FOLDERS = ['gallery', 'effects', 'stages', 'player', 'sheets', 'docs'];

/** A suite beside the code it tests is no part of the site. */
const shipped = (/** @type {string} */ path) => !/\.test\.m?js$/.test(path);

/**
 * The file a site path names, or undefined where the site has none there.
 * @param {string} path The path under the site's base; `''` is the front page.
 */
export function sourceOf(path) {
  const wanted = path === '' || path.endsWith('/') ? `${path}index.html` : path;
  if (wanted.split('/').includes('..') || !shipped(wanted)) return undefined;
  if (wanted in FILES) return join(ROOT, FILES[/** @type {keyof typeof FILES} */ (wanted)]);
  return FOLDERS.some((folder) => wanted.startsWith(`${folder}/`)) ? join(ROOT, wanted) : undefined;
}

/** Copies the site into `folder`, emptied first. */
export async function buildSite(folder = join(ROOT, '_site')) {
  await rm(folder, { recursive: true, force: true });
  for (const name of FOLDERS) {
    await cp(join(ROOT, name), join(folder, name), { recursive: true, filter: shipped });
  }
  for (const [at, from] of Object.entries(FILES)) {
    await mkdir(dirname(join(folder, at)), { recursive: true });
    await cp(join(ROOT, from), join(folder, at));
  }
  return folder;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`site built in ${await buildSite(process.argv[2] && resolve(process.argv[2]))}`);
}
