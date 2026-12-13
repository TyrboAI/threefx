// @ts-check
/** How the screen looks are shown: a small village drawn through each, with someone walking. */
import {
  BoxGeometry,
  CapsuleGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Fog,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  OctahedronGeometry,
  RingGeometry,
  SphereGeometry,
  Vector2,
} from 'three';

import { createScreenLook } from '../effects/screen-looks.js';
import { disposeAll } from '../player/set.js';

/** The rows of art pixels the pixel look keeps down the picture, whatever size it is drawn at. */
const PIXEL_ROWS = 150;

const paint = (/** @type {string} */ color, extra = {}) =>
  new MeshStandardMaterial({ color, roughness: 0.85, flatShading: true, ...extra });

/** A small village: houses round a green, a path, trees, a crystal and someone walking. */
function villageSet(dusk) {
  const set = new Group();
  const put = (geometry, material, x, y, z) => {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    set.add(mesh);
    return mesh;
  };
  put(new CylinderGeometry(14, 14.5, 1, 40), paint('#6fae4f'), 0, -0.5, 0);
  put(new RingGeometry(4.2, 5.4, 48).rotateX(-Math.PI / 2), paint('#d9b27c'), 0, 0.01, 0);
  // At dusk the windows are lit.
  const glow = dusk ? { emissive: '#ffcf6a', emissiveIntensity: 1.6 } : {};
  const homes = [
    ['#f2e3c8', '#c24a3c'],
    ['#cfe0ef', '#3f6fa8'],
    ['#f1c9c0', '#7a4a8a'],
    ['#e8e2b0', '#2f7a5a'],
  ];
  homes.forEach(([wall, roof], i) => {
    const a = (i / homes.length) * Math.PI * 2 + 0.4;
    const home = new Group();
    const body = new Mesh(new BoxGeometry(2.2, 1.8, 2), paint(wall));
    body.position.y = 0.9;
    const top = new Mesh(new ConeGeometry(1.9, 1.4, 4), paint(roof));
    top.position.y = 2.5;
    top.rotation.y = Math.PI / 4;
    const door = new Mesh(new BoxGeometry(0.5, 0.9, 0.05), paint('#5a3a28'));
    door.position.set(0, 0.45, 1.01);
    const pane = new Mesh(new BoxGeometry(0.45, 0.45, 0.05), paint('#2b3550', glow));
    pane.position.set(0.65, 1.15, 1.01);
    home.add(body, top, door, pane);
    home.position.set(Math.cos(a) * 8, 0, Math.sin(a) * 8);
    home.lookAt(0, 0, 0);
    set.add(home);
  });
  for (let i = 0; i < 14; i += 1) {
    const a = i * 2.39996;
    const r = 10 + (i % 3) * 1.2;
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (i % 2) {
      put(new CylinderGeometry(0.15, 0.2, 1, 6), paint('#6b4a33'), x, 0.5, z);
      put(new IcosahedronGeometry(0.9, 0), paint('#4f9a45'), x, 1.6, z);
    } else put(new ConeGeometry(0.8, 2.6, 7), paint('#2f6a46'), x, 1.3, z);
  }
  put(new CylinderGeometry(0.7, 0.9, 0.6, 8), paint('#9a9aa8'), 0, 0.3, 0);
  const crystal = put(
    new OctahedronGeometry(0.7, 0),
    paint('#53e0ff', { emissive: '#1aa8d8', emissiveIntensity: 0.8, roughness: 0.3 }),
    0,
    1.6,
    0
  );
  crystal.scale.y = 1.6;
  const walker = new Group();
  const torso = new Mesh(new CapsuleGeometry(0.3, 0.5, 4, 8), paint('#3f7fd0'));
  torso.position.y = 0.65;
  const head = new Mesh(new SphereGeometry(0.26, 12, 8), paint('#e8b48a'));
  head.position.y = 1.3;
  const hat = new Mesh(new ConeGeometry(0.3, 0.45, 8), paint('#d1484a'));
  hat.position.y = 1.65;
  walker.add(torso, head, hat);
  set.add(walker);
  return { set, crystal, walker };
}

/** A look of the screen: the same village, drawn another way. */
const look = (/** @type {'pixel' | 'crt' | 'outline'} */ name, /** @type {string} */ says) => ({
  says,
  // The tube's lines and stripes are chunky, so it still reads when the picture is shown small.
  options: { look: name, lines: 150, triad: 2 },
  camera: { from: [9, 7, 11], at: [0, 1, 0], fov: 45 },
  // Everything that moves in the village comes round every four seconds.
  seconds: 4,
  loop: true,
  alone: false,
  use: `import { createScreenLook } from './screen-looks.js';

const look = createScreenLook(renderer, { look: '${name}' });

// every frame, where you called renderer.render(scene, camera):
look.render(scene, camera);`,
});

/** @type {import('../player/show.js').Stage} */
export default {
  id: 'screen-looks',
  title: 'Screen looks',
  blurb:
    'Three ways to draw a whole scene, each one pass after it: chunky pixels in a 16 colour palette with ordered dithering, an old tube with curved glass and scanlines, and toon ink lines along every edge.',
  tags: ['screen'],
  looks: {
    pixel: look('pixel', 'chunky pixels in a dithered 16 colour palette'),
    crt: look('crt', 'an old tube: curved glass, scanlines and colour fringes'),
    outline: look('outline', 'toon ink lines along every edge'),
  },
  build({ scene, camera, renderer, options, theme, lights }) {
    const dusk = theme === 'dark';
    const backdrop = new Color(dusk ? '#2a2850' : '#8fd3f2');
    scene.background = backdrop;
    scene.fog = new Fog(backdrop, 22, 48);
    // The outline finds its edges in the depth between these two.
    camera.near = 0.5;
    camera.far = 80;
    camera.updateProjectionMatrix();
    lights.sky.color.set(dusk ? '#8b7fd0' : '#ffffff');
    lights.sky.groundColor.set(dusk ? '#2b2338' : '#6f8a4a');
    lights.sky.intensity = dusk ? 0.9 : 1.6;
    lights.sun.color.set(dusk ? '#ff9a6a' : '#fff2da');
    lights.sun.intensity = dusk ? 1.4 : 2.6;
    lights.sun.position.set(-6, 10, 5);

    const { set, crystal, walker } = villageSet(dusk);
    scene.add(set);
    const screen = createScreenLook(renderer, options);
    const size = new Vector2();
    let pixelSize = 0;
    let clock = 0;
    return {
      update(dt) {
        clock += dt;
        crystal.rotation.y = clock * (Math.PI / 2);
        crystal.position.y = 1.7 + Math.sin(clock * Math.PI) * 0.12;
        const pace = (clock / 4) * Math.PI * 2;
        const a = 0.885 + Math.sin(pace) * 0.95;
        walker.position.set(
          Math.cos(a) * 4.8,
          Math.abs(Math.sin(clock * Math.PI * 2)) * 0.08,
          Math.sin(a) * 4.8
        );
        walker.rotation.y = -a + (Math.cos(pace) >= 0 ? 0 : Math.PI);
      },
      // The look sizes its buffers to the renderer on every draw; its art pixels are sized here,
      // so a small card and a large clip show the same picture.
      render(_, drawn, lens) {
        renderer.getDrawingBufferSize(size);
        const wanted = Math.max(1, Math.round(size.y / PIXEL_ROWS)) / renderer.getPixelRatio();
        if (wanted !== pixelSize) {
          pixelSize = wanted;
          screen.set({ pixelSize });
        }
        screen.render(drawn, lens);
      },
      dispose() {
        screen.dispose();
        disposeAll([set]);
      },
    };
  },
};
