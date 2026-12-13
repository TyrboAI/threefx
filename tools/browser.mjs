/**
 * The one place the tools start a browser: headless Chromium on a page of the site, served from
 * the repository. Every console error and page error is
 * kept, and a request anywhere but the local server is refused and kept too, so a tool can fail
 * on an effect that logs one or reaches for the network.
 */
import { chromium } from 'playwright';

import { serve } from './serve.mjs';

/** WebGL without a GPU, as a CI runner has none. */
const SOFTWARE_GL = [
  '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader',
  '--ignore-gpu-blocklist',
];

/**
 * Opens a page of the site and hands it to `work`, with the errors it has logged so far.
 * @template T
 * @param {string} path The page's path in the site: `''` is the gallery.
 * @param {(page: import('playwright').Page, errors: string[]) => Promise<T>} work
 * @returns {Promise<T>}
 */
export async function withPage(path, work) {
  const server = await serve();
  const browser = await chromium.launch({ args: SOFTWARE_GL });
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    /** @type {string[]} */
    const errors = [];
    await context.route(
      (target) => !target.href.startsWith(server.url),
      async (route) => {
        errors.push(`reached the network: ${route.request().url()}`);
        await route.abort();
      }
    );
    const page = await context.newPage();
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${server.url}${path}`, { waitUntil: 'load' });
    return await work(page, errors);
  } finally {
    await browser.close();
    await server.close();
  }
}

/**
 * Opens the capture page and hands `work` its `ask`, which calls `window.threefx[name](...args)`
 * in the page.
 * @template T
 * @param {(ask: (name: string, ...args: unknown[]) => Promise<any>, errors: string[]) => Promise<T>} work
 * @returns {Promise<T>}
 */
export function withCapture(work) {
  return withPage('gallery/capture.html', async (page, errors) => {
    await page.waitForFunction(() => 'threefx' in window, undefined, { timeout: 30_000 });
    const ask = (/** @type {string} */ name, /** @type {unknown[]} */ ...args) =>
      page.evaluate(([n, a]) => /** @type {any} */ (window).threefx[n](...a), [name, args]);
    return work(ask, errors);
  });
}

/** The bytes of a `data:` URL. */
export const bytesOf = (/** @type {string} */ dataUrl) =>
  Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
