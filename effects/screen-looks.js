// @ts-check
/**
 * Screen looks for three.js: three ways to draw a whole scene, each one pass after it.
 * - `pixel`: chunky pixels in a 16 colour palette, ordered dithering between its colours.
 * - `crt`: an old tube's curved glass, scanlines, a phosphor mask, colour fringes and a glow.
 * - `outline`: ink lines along every edge, found in the depth and the colours, for a toon look.
 *
 * Call `look.render(scene, camera)` where you called `renderer.render`. The scene is drawn into a
 * buffer of the screen's size (smaller for `pixel`), then the look's shader draws it to the screen
 * in one full-screen draw call. Buffers are made once and remade only when the screen's size
 * changes; a frame allocates nothing.
 *
 * From threefx (https://github.com/TyrboAI/threefx), made by Tyrbo (https://tyrbo.ai).
 * Copyright (c) 2026 TyrboAI. MIT license: this notice stays with the file.
 */
import {
  Color,
  DepthTexture,
  HalfFloatType,
  LinearFilter,
  Mesh,
  NearestFilter,
  OrthographicCamera,
  PlaneGeometry,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderTarget,
} from 'three';

/** Our own 16 colours for the pixel look, darks to lights. */
export const TYRBO_16 = Object.freeze([
  '#0f0d16',
  '#2b2338',
  '#5d6079',
  '#a9adbf',
  '#f2efe6',
  '#7a2e3a',
  '#d1484a',
  '#f08a3c',
  '#f6d35b',
  '#d9a77c',
  '#2f5a3a',
  '#5fa04a',
  '#a6d36a',
  '#1f3f73',
  '#3f7fd0',
  '#8fd3f2',
]);

/** The most colours a palette may hold. */
export const MAX_COLOURS = 32;

/**
 * @typedef {object} ScreenLookOptions
 * @property {'pixel' | 'crt' | 'outline'} [look] Which look; `pixel` by default.
 * @property {number} [pixelSize] Pixel look: screen pixels across one art pixel.
 * @property {import('three').ColorRepresentation[]} [palette] Pixel look: its colours, up to 32.
 * @property {number} [dither] Pixel look: how much it dithers between colours, 0 to 1.
 * @property {number} [scanlines] CRT: how dark the gaps between lines are, 0 to 1.
 * @property {number} [lines] CRT: lines down the screen.
 * @property {number} [curve] CRT: how much the glass bulges, 0 for flat.
 * @property {number} [mask] CRT: how strongly the phosphor stripes show, 0 to 1.
 * @property {number} [triad] CRT: screen pixels across each red, green or blue stripe.
 * @property {number} [fringe] CRT: how far red and blue drift apart at the edges, in pixels.
 * @property {number} [glow] CRT: how much bright parts bleed light, 0 to 1.
 * @property {number} [thickness] Outline: line width in screen pixels.
 * @property {import('three').ColorRepresentation} [ink] Outline: colour of the lines.
 * @property {number} [colorEdges] Outline: how much colour changes draw lines too, 0 to 1.
 */

/** What every look starts with. */
export const SCREEN_LOOK_DEFAULTS = Object.freeze({
  look: /** @type {'pixel' | 'crt' | 'outline'} */ ('pixel'),
  pixelSize: 4,
  palette: /** @type {import('three').ColorRepresentation[]} */ ([...TYRBO_16]),
  dither: 0.3,
  scanlines: 0.45,
  lines: 240,
  curve: 0.1,
  mask: 0.3,
  triad: 1,
  fringe: 1.5,
  glow: 0.35,
  thickness: 1.5,
  ink: /** @type {import('three').ColorRepresentation} */ ('#141018'),
  colorEdges: 0.5,
});

/**
 * The settings a look is made with: the defaults, then the options over them.
 * @param {ScreenLookOptions} [options]
 */
export function screenLookSettings(options = {}) {
  const own = Object.fromEntries(
    Object.entries(options).filter(([, value]) => value !== undefined)
  );
  const settings = { ...SCREEN_LOOK_DEFAULTS, ...own };
  if (!['pixel', 'crt', 'outline'].includes(settings.look))
    throw new Error(`screen look: no look named "${String(settings.look)}"`);
  if (settings.palette.length < 2 || settings.palette.length > MAX_COLOURS)
    throw new Error(`screen look: a palette holds 2 to ${MAX_COLOURS} colours`);
  return settings;
}

const VERTEX = /* glsl */ `
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

/** Shared by every look: the scene's colour, toned and encoded for the screen. */
const COMMON = /* glsl */ `
uniform sampler2D uScene;
uniform vec4 uRegion; // the part of the screen drawn, in device pixels: x, y, width, height
uniform vec2 uScreen; // the screen's size in device pixels
vec3 shown(vec3 linear) {
  #ifdef TONE_MAPPING
    linear = toneMapping(linear);
  #endif
  return linearToOutputTexel(vec4(linear, 1.0)).rgb;
}
`;

const PIXEL = /* glsl */ `
${COMMON}
uniform vec3 uPalette[${MAX_COLOURS}];
uniform int uColours;
uniform float uPixel;
uniform float uDither;
uniform vec2 uCells; // art pixels across and down the buffer
float bayer(vec2 p) {
  // A 4 by 4 ordered dither, 0 to 1.
  ivec2 i = ivec2(mod(p, 4.0));
  int index = i.x + i.y * 4;
  int table[16] = int[16](0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5);
  return (float(table[index]) + 0.5) / 16.0;
}
void main() {
  vec2 cell = floor(gl_FragCoord.xy / uPixel);
  vec3 color = shown(texture2D(uScene, (cell + 0.5) / uCells).rgb);
  color += (bayer(cell) - 0.5) * uDither * 0.22;
  vec3 best = uPalette[0];
  float near = 1e9;
  for (int i = 0; i < ${MAX_COLOURS}; i++) {
    if (i >= uColours) break;
    vec3 d = (color - uPalette[i]) * vec3(0.9, 1.2, 0.7);
    float far = dot(d, d);
    if (far < near) { near = far; best = uPalette[i]; }
  }
  gl_FragColor = vec4(best, 1.0);
}
`;

const CRT = /* glsl */ `
${COMMON}
uniform float uScanlines;
uniform float uLines;
uniform float uCurve;
uniform float uMask;
uniform float uTriad;
uniform float uFringe;
uniform float uGlow;
vec3 at(vec2 local) { return texture2D(uScene, (uRegion.xy + local * uRegion.zw) / uScreen).rgb; }
void main() {
  vec2 local = (gl_FragCoord.xy - uRegion.xy) / uRegion.zw;
  // The glass bulges: the picture bends away from the middle.
  vec2 c = local * 2.0 - 1.0;
  c *= 1.0 + uCurve * dot(c, c) * vec2(0.6, 0.9);
  local = c * 0.5 + 0.5;
  if (any(lessThan(local, vec2(0.0))) || any(greaterThan(local, vec2(1.0)))) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  // Red and blue drift apart toward the edges.
  vec2 drift = c * uFringe / uRegion.zw;
  vec3 color = vec3(at(local + drift).r, at(local).g, at(local - drift).b);
  // Bright parts bleed light around them.
  vec2 px = 2.5 / uRegion.zw;
  vec3 halo = at(local + vec2(px.x, 0.0)) + at(local - vec2(px.x, 0.0)) + at(local + vec2(0.0, px.y)) + at(local - vec2(0.0, px.y));
  color += max(halo * 0.25 - 0.6, 0.0) * uGlow * 2.0;
  color = shown(color);
  // Scanlines, the phosphor stripes and a soft vignette.
  float line = 0.5 + 0.5 * cos(local.y * uLines * 6.2831853);
  color *= 1.0 - uScanlines * (1.0 - line) * (1.0 - 0.5 * dot(color, vec3(0.33)));
  float stripe = mod(floor(gl_FragCoord.x / uTriad), 3.0);
  vec3 phosphor = vec3(stripe < 1.0 ? 1.0 : 0.0, stripe >= 1.0 && stripe < 2.0 ? 1.0 : 0.0, stripe >= 2.0 ? 1.0 : 0.0);
  color *= mix(vec3(1.0), 0.55 + phosphor * 0.9, uMask);
  // Lines and stripes darken the picture; a tube's glow makes up for it.
  color *= 1.0 + uScanlines * 0.35 + uMask * 0.2;
  vec2 edge = local * (1.0 - local);
  color *= pow(clamp(edge.x * edge.y * 18.0, 0.0, 1.0), 0.35);
  gl_FragColor = vec4(color, 1.0);
}
`;

const OUTLINE = /* glsl */ `
#include <packing>
${COMMON}
uniform sampler2D uDepth;
uniform float uNear;
uniform float uFar;
uniform float uOrtho;
uniform float uThickness;
uniform vec3 uInk;
uniform float uColorEdges;
float depthAt(vec2 uv) {
  float d = texture2D(uDepth, uv).x;
  float z = uOrtho > 0.5 ? orthographicDepthToViewZ(d, uNear, uFar) : perspectiveDepthToViewZ(d, uNear, uFar);
  return -z;
}
float lumaAt(vec2 uv) { return dot(shown(texture2D(uScene, uv).rgb), vec3(0.299, 0.587, 0.114)); }
void main() {
  vec2 uv = gl_FragCoord.xy / uScreen;
  vec2 reach = uThickness / uScreen;
  float here = depthAt(uv);
  // Edges: where the depth around a pixel jumps for its distance, or its brightness changes.
  float dx = depthAt(uv + vec2(reach.x, 0.0)) - depthAt(uv - vec2(reach.x, 0.0));
  float dy = depthAt(uv + vec2(0.0, reach.y)) - depthAt(uv - vec2(0.0, reach.y));
  float lx = lumaAt(uv + vec2(reach.x, 0.0)) - lumaAt(uv - vec2(reach.x, 0.0));
  float ly = lumaAt(uv + vec2(0.0, reach.y)) - lumaAt(uv - vec2(0.0, reach.y));
  float depthEdge = smoothstep(0.04, 0.09, length(vec2(dx, dy)) / max(here, 1e-3));
  float colorEdge = smoothstep(0.12, 0.3, length(vec2(lx, ly))) * uColorEdges;
  vec3 color = shown(texture2D(uScene, uv).rgb);
  // A touch more colour, as a cartoon has.
  float grey = dot(color, vec3(0.299, 0.587, 0.114));
  color = clamp(mix(vec3(grey), color, 1.15), 0.0, 1.0);
  gl_FragColor = vec4(mix(color, uInk, max(depthEdge, colorEdge)), 1.0);
}
`;

/**
 * Makes a screen look for `renderer`. Draw with `look.render(scene, camera)` instead of
 * `renderer.render(scene, camera)`.
 * @param {import('three').WebGLRenderer} renderer
 * @param {ScreenLookOptions} [options]
 */
export function createScreenLook(renderer, options = {}) {
  let settings = screenLookSettings(options);
  const target = new WebGLRenderTarget(1, 1, { type: HalfFloatType });
  target.depthTexture = new DepthTexture(1, 1);
  const palette = Array.from({ length: MAX_COLOURS }, () => new Vector3());
  const shared = {
    uScene: { value: target.texture },
    uRegion: { value: new Vector4() },
    uScreen: { value: new Vector2() },
  };
  const materials = {
    pixel: new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: PIXEL,
      uniforms: {
        ...shared,
        uPalette: { value: palette },
        uColours: { value: 0 },
        uPixel: { value: 1 },
        uDither: { value: 0 },
        uCells: { value: new Vector2() },
      },
    }),
    crt: new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: CRT,
      uniforms: {
        ...shared,
        uScanlines: { value: 0 },
        uLines: { value: 0 },
        uCurve: { value: 0 },
        uMask: { value: 0 },
        uTriad: { value: 1 },
        uFringe: { value: 0 },
        uGlow: { value: 0 },
      },
    }),
    outline: new ShaderMaterial({
      vertexShader: VERTEX,
      fragmentShader: OUTLINE,
      uniforms: {
        ...shared,
        uDepth: { value: target.depthTexture },
        uNear: { value: 0.1 },
        uFar: { value: 100 },
        uOrtho: { value: 0 },
        uThickness: { value: 1 },
        uInk: { value: new Color() },
        uColorEdges: { value: 0 },
      },
    }),
  };
  for (const material of Object.values(materials)) {
    material.depthTest = false;
    material.depthWrite = false;
  }
  const scratch = new Color();
  const apply = () => {
    const u = /** @type {Record<string, { value: any }>} */ ({
      ...materials.pixel.uniforms,
      ...materials.crt.uniforms,
      ...materials.outline.uniforms,
    });
    settings.palette.forEach((colour, i) => {
      scratch.set(colour).getRGB(scratch, SRGBColorSpace);
      palette[i]?.set(scratch.r, scratch.g, scratch.b);
    });
    u.uColours.value = settings.palette.length;
    u.uDither.value = settings.dither;
    u.uScanlines.value = settings.scanlines;
    u.uLines.value = settings.lines;
    u.uCurve.value = settings.curve;
    u.uMask.value = settings.mask;
    u.uTriad.value = Math.max(1, Math.round(settings.triad));
    u.uFringe.value = settings.fringe;
    u.uGlow.value = settings.glow;
    u.uThickness.value = settings.thickness;
    u.uInk.value.set(settings.ink);
    u.uColorEdges.value = settings.colorEdges;
  };
  apply();

  const quad = new Mesh(new PlaneGeometry(2, 2), materials[settings.look]);
  quad.frustumCulled = false;
  const screen = new Scene();
  screen.add(quad);
  const flat = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new Vector2();

  return {
    /** The look drawn now. */
    get look() {
      return settings.look;
    },
    /**
     * Changes the look or its settings, at once.
     * @param {ScreenLookOptions} next
     */
    set(next) {
      settings = screenLookSettings({ ...settings, ...next });
      quad.material = materials[settings.look];
      apply();
    },
    /**
     * Draws `scene` through the look. With `region` (CSS pixels from the bottom left, as
     * `renderer.setScissor` takes them) it draws only there, framed as a screen of its own.
     * @param {import('three').Scene} scene
     * @param {import('three').Camera} camera
     * @param {{ x: number, y: number, width: number, height: number }} [region]
     */
    render(scene, camera, region) {
      const ratio = renderer.getPixelRatio();
      renderer.getDrawingBufferSize(size);
      const cells = settings.look === 'pixel' ? Math.max(1, settings.pixelSize * ratio) : 1;
      const width = Math.max(1, Math.ceil(size.x / cells));
      const height = Math.max(1, Math.ceil(size.y / cells));
      if (target.width !== width || target.height !== height) target.setSize(width, height);
      const filter = settings.look === 'pixel' ? NearestFilter : LinearFilter;
      if (target.texture.magFilter !== filter) {
        target.texture.magFilter = filter;
        target.texture.minFilter = filter;
        target.texture.needsUpdate = true;
      }
      const u = shared;
      u.uScreen.value.copy(size);
      if (region)
        u.uRegion.value.set(
          region.x * ratio,
          region.y * ratio,
          region.width * ratio,
          region.height * ratio
        );
      else u.uRegion.value.set(0, 0, size.x, size.y);
      materials.pixel.uniforms.uPixel.value = cells;
      materials.pixel.uniforms.uCells.value.set(width, height);
      const lens = /** @type {import('three').PerspectiveCamera} */ (camera);
      materials.outline.uniforms.uNear.value = lens.near ?? 0.1;
      materials.outline.uniforms.uFar.value = lens.far ?? 100;
      materials.outline.uniforms.uOrtho.value = /** @type {{ isOrthographicCamera?: boolean }} */ (
        camera
      ).isOrthographicCamera
        ? 1
        : 0;

      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(before);
      if (region) {
        renderer.setScissorTest(true);
        renderer.setScissor(region.x, region.y, region.width, region.height);
      }
      renderer.render(screen, flat);
      if (region) renderer.setScissorTest(false);
    },
    /** Frees its buffers and shaders. */
    dispose() {
      target.depthTexture?.dispose();
      target.dispose();
      quad.geometry.dispose();
      for (const material of Object.values(materials)) material.dispose();
    },
  };
}
