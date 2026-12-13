// @ts-check
/**
 * Puts a stage's look on screen: the one place a renderer is made and a look is given its scene,
 * its camera and its light. The gallery, the exporter and the check all show an effect through
 * here, so a card, a sprite sheet and a clip are the same picture.
 *
 * A stage (`stages/<id>.js`) says how one effect is shown; `docs/AUTHORING.md` is its contract.
 */
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  Fog,
  HemisphereLight,
  MathUtils,
  PerspectiveCamera,
  Plane,
  Raycaster,
  Scene,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three';

/** The two scenes a look is shown in: night and day. */
export const THEMES = Object.freeze({
  dark: {
    sky: '#0b0d14',
    ground: '#22252e',
    above: '#3a4a72',
    below: '#0a0a10',
    ambient: 0.7,
    sun: '#7d93c9',
    sunlight: 0.5,
  },
  light: {
    sky: '#d5dde2',
    ground: '#b9ab92',
    above: '#fff6e8',
    below: '#8a7a66',
    ambient: 2.2,
    sun: '#fff1dc',
    sunlight: 2.4,
  },
});

/** The shape every look's camera is written for; a narrower screen keeps its width. */
export const ASPECT = 4 / 3;
/** Seconds a one-shot rests before the gallery plays it again. */
export const REST = 0.5;
/** The longest step an effect is moved by; a slow frame is caught up in steps of it. */
export const STEP = 1 / 30;

/**
 * @typedef {keyof typeof THEMES} Theme
 * @typedef {{ from: number[], at: number[], fov?: number }} View
 * @typedef {object} Look
 * @property {string} [says] What this look is, in a few words, where its name does not say.
 * @property {object} [options] What the stage hands the effect for this look.
 * @property {View} camera Where it is seen from in its scene.
 * @property {Partial<View>} [sheet] A tighter view for a sprite sheet, where the scene's is loose.
 * @property {number} seconds One turn: a loop's length on a sheet, a one-shot from start to gone.
 * @property {boolean} loop Whether it runs on (`true`) or is set off and ends (`false`).
 * @property {number} [warm] Seconds a loop runs before it is captured, to reach its steady state.
 * @property {boolean} [alone] `false` where it cannot stand alone on a clear ground (a sky, a
 *   whole-screen look): it is exported in its scene only.
 * @property {string} use The few lines that put it in a game.
 *
 * @typedef {object} StageContext
 * @property {Scene} scene
 * @property {PerspectiveCamera} camera
 * @property {WebGLRenderer} renderer
 * @property {string} look The look's name.
 * @property {any} options The look's options.
 * @property {Theme} theme
 * @property {typeof THEMES[Theme]} colors The theme's colours, for the stage's own props.
 * @property {boolean} clear Whether the effect stands alone: add no prop, no ground, no backdrop.
 * @property {{ sky: HemisphereLight, sun: DirectionalLight }} lights
 *
 * @typedef {object} Handle
 * @property {(dt: number) => void} update Moves the effect on by `dt` seconds.
 * @property {() => void} [play] Sets a one-shot off. Every look with `loop: false` has one.
 * @property {(tap: { ray: import('three').Ray, ground: Vector3 | null }) => void} [tap]
 *   What a tap does, given its ray and where it meets the ground.
 * @property {(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera) => void} [render]
 *   Draws the frame, where the stage draws it another way than `renderer.render`.
 * @property {() => void} dispose
 *
 * @typedef {object} Stage
 * @property {string} id Its effect's file: `effects/<id>.js`.
 * @property {string} title
 * @property {string} blurb One sentence: what it is and what it costs.
 * @property {string[]} tags
 * @property {Record<string, Look>} looks
 * @property {(context: StageContext) => Handle} build
 */

/**
 * A WebGL renderer as every look expects it: filmic tone mapping on a clear ground.
 * @param {HTMLCanvasElement | OffscreenCanvas} [canvas]
 */
export function makeRenderer(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

/**
 * The lens that keeps on a narrow screen the width a 4:3 one shows.
 * @param {number} fov The look's vertical field of view at 4:3, in degrees.
 * @param {number} aspect
 */
export function fittedFov(fov, aspect) {
  if (aspect >= ASPECT) return fov;
  const half = Math.atan((Math.tan(MathUtils.degToRad(fov / 2)) * ASPECT) / aspect);
  return Math.min(100, MathUtils.radToDeg(2 * half));
}

/**
 * Opens one look of a stage on `renderer`.
 * @param {WebGLRenderer} renderer
 * @param {Stage} stage
 * @param {string} lookName
 * @param {{ theme?: Theme, clear?: boolean }} [how] `clear` shows the effect alone on a clear
 *   ground, as a sprite sheet holds it.
 */
export function openShow(renderer, stage, lookName, { theme = 'dark', clear = false } = {}) {
  const look = stage.looks[lookName];
  if (!look) throw new Error(`${stage.id} has no look named ${lookName}`);
  if (clear && look.alone === false) throw new Error(`${stage.id}/${lookName} cannot stand alone`);
  const colors = THEMES[theme];
  const scene = new Scene();
  if (!clear) {
    scene.background = new Color(colors.sky);
    scene.fog = new Fog(colors.sky, 7, 20);
  }
  const sky = new HemisphereLight(colors.above, colors.below, colors.ambient);
  const sun = new DirectionalLight(colors.sun, colors.sunlight);
  sun.position.set(-4, 8, 3);
  scene.add(sky, sun);

  const view = clear ? { ...look.camera, ...look.sheet } : look.camera;
  const fov = view.fov ?? 42;
  const camera = new PerspectiveCamera(fov, ASPECT, 0.1, 60);
  camera.position.fromArray(view.from);
  const target = new Vector3().fromArray(view.at);
  camera.lookAt(target);

  const handle = stage.build({
    scene,
    camera,
    renderer,
    look: lookName,
    options: look.options ?? {},
    theme,
    colors,
    clear,
    lights: { sky, sun },
  });
  if (!look.loop && !handle.play) throw new Error(`${stage.id}/${lookName} has no play()`);

  const ray = new Raycaster();
  const floor = new Plane(new Vector3(0, 1, 0), 0);
  const size = new Vector2();
  let turn = Infinity;

  return {
    stage,
    look,
    name: lookName,
    scene,
    camera,
    /** What the camera looks at, for a control that orbits it. */
    target,
    /** Moves the effect on by `dt` seconds, in steps no longer than `STEP`. */
    update(/** @type {number} */ dt) {
      for (let left = dt; left > 1e-9; left -= STEP) handle.update(Math.min(left, STEP));
    },
    /** Sets a one-shot off. */
    play() {
      handle.play?.();
      turn = 0;
    },
    /** `update` as the gallery runs it: a one-shot is set off again once it has ended and rested. */
    run(/** @type {number} */ dt) {
      if (!look.loop && turn >= look.seconds + REST) this.play();
      turn += dt;
      this.update(dt);
    },
    /**
     * A tap at a share of the picture's width and height, from its top left.
     * @param {number} x
     * @param {number} y
     */
    tap(x, y) {
      if (!handle.tap) return;
      ray.setFromCamera(new Vector2(x * 2 - 1, 1 - y * 2), camera);
      const ground = ray.ray.intersectPlane(floor, new Vector3());
      handle.tap({ ray: ray.ray, ground });
      turn = 0;
    },
    /**
     * Draws the frame at `width` by `height` pixels.
     * @param {number} width
     * @param {number} height
     */
    render(width, height) {
      renderer.getSize(size);
      if (size.x !== width || size.y !== height) renderer.setSize(width, height, false);
      const aspect = width / height;
      const fitted = fittedFov(fov, aspect);
      if (camera.aspect !== aspect || camera.fov !== fitted) {
        camera.aspect = aspect;
        camera.fov = fitted;
        camera.updateProjectionMatrix();
      }
      if (handle.render) handle.render(renderer, scene, camera);
      else renderer.render(scene, camera);
    },
    dispose() {
      handle.dispose();
      sky.dispose();
      sun.dispose();
    },
  };
}

/** @typedef {ReturnType<typeof openShow>} Show */
