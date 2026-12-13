// @ts-check
/** How rain is shown: a wet street of stone at night, houses with lit windows and a lamp post. */
import {
  BoxGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PointLight,
  SphereGeometry,
  Vector3,
} from 'three';

import { createRain } from '../effects/rain.js';
import { disposeAll, ground, matte } from '../player/set.js';

/** Where the street lamp hangs, which the drops near it catch. */
const LAMP = new Vector3(2.2, 3.25, 0.4);
const LAMP_COLOR = '#ffb766';

/** The street's set: a row of houses, each with a roof and a lit window, and the lamp post. */
function streetSet(/** @type {boolean} */ light) {
  const set = new Group();
  const walls = [
    matte(light ? '#b9a48c' : '#6a6157'),
    matte(light ? '#9a8f84' : '#575965'),
    matte(light ? '#a7856b' : '#6b5a4f'),
  ];
  const tiles = matte(light ? '#5e4a40' : '#241c19');
  const glass = new MeshStandardMaterial({
    color: '#1f160d',
    emissive: '#ffb057',
    emissiveIntensity: light ? 0.4 : 1.8,
  });
  for (let i = 0; i < 6; i += 1) {
    const w = 2.4 + (i % 3) * 0.6;
    const h = 3 + (i % 2) * 1.4;
    const house = new Mesh(new BoxGeometry(w, h, 2.4), walls[i % 3]);
    house.position.set(-7.5 + i * 3.1, h / 2, -4.2 - (i % 2) * 0.5);
    const roof = new Mesh(new ConeGeometry(w * 0.78, 1.1, 4), tiles);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(house.position.x, h + 0.55, house.position.z);
    const pane = new Mesh(new BoxGeometry(0.5, 0.6, 0.05), glass);
    pane.position.set(house.position.x, 1.6, house.position.z + 1.21);
    set.add(house, roof, pane);
  }
  const post = new Mesh(new CylinderGeometry(0.05, 0.07, 3.2, 8), matte('#22252b'));
  post.position.set(LAMP.x, 1.6, LAMP.z);
  const bulb = new MeshBasicMaterial({ color: '#ffd59a' });
  const lamp = new Mesh(new SphereGeometry(0.16, 12, 8), bulb);
  lamp.position.copy(LAMP);
  const glow = new PointLight(LAMP_COLOR, light ? 4 : 12, 0, 2);
  glow.position.copy(LAMP);
  set.add(post, lamp, glow);
  return set;
}

/** @type {import('../player/show.js').Stage} */
export default {
  id: 'rain',
  title: 'Rain',
  blurb:
    'Thousands of streaks slanted by the wind in a box that follows the camera, and a ripple and a crown of droplets where each drop lands, worked out on the GPU in two draw calls.',
  tags: ['weather', 'water'],
  looks: {
    rain: {
      camera: { from: [0, 1.7, 7], at: [0, 1.4, 0], fov: 48 },
      sheet: { from: [0, 1.7, 7], at: [0, 1.7, 0], fov: 40 },
      seconds: 2,
      loop: true,
      warm: 2,
      use: `import { createRain } from './rain.js';

const rain = createRain(scene, { follow: camera }); // on the scene, not a moved group

// every frame, with the seconds since the last one:
rain.update(dt);

rain.drops = 800; // a lighter shower`,
    },
  },
  build({ scene, camera, theme, colors, clear, lights }) {
    const light = theme === 'light';
    const sky = new Color(light ? '#a9b4bd' : '#10141c');
    const lit = new Color(light ? '#dfe7ee' : '#5c6b8f');
    const ambient = light ? 1.8 : 1.1;
    const props = [];
    if (!clear) {
      // An overcast sky and a wet, half-shiny street, brighter than the player's night.
      /** @type {Color} */ (scene.background).copy(sky);
      if (scene.fog) Object.assign(scene.fog, { near: 8, far: 30 }).color.copy(sky);
      lights.sky.color.set(light ? '#e7eef4' : '#7184ad');
      lights.sky.groundColor.set(light ? '#5d6260' : '#16171c');
      lights.sky.intensity = ambient;
      lights.sun.color.set(light ? '#eef3f7' : '#a6b7e0');
      lights.sun.intensity = light ? 1.4 : 1.1;
      lights.sun.position.set(-5, 9, 4);
      const street = ground(light ? '#7d8386' : '#2a2e36');
      /** @type {MeshStandardMaterial} */ (street.material).roughness = 0.55;
      props.push(street, streetSet(light));
      scene.add(...props);
    }
    const rain = createRain(scene, {
      follow: camera,
      seed: 2,
      // Dark drops read against a bright sky, pale ones against the night.
      color: light && !clear ? '#55667a' : '#b9c9da',
      opacity: light && !clear ? 0.75 : 0.55,
      lamp: clear ? undefined : { position: LAMP, color: LAMP_COLOR, range: 5 },
      // Alone it is an overlay drawn small: fewer, nearer, thicker streaks, and the ground they
      // splash on sunk out of sight.
      ...(clear && { drops: 700, area: 12, width: 0.035, length: 0.8, opacity: 0.8 }),
      ...(clear && { ground: -6, height: 16 }),
    });
    let flash = 0;
    return {
      update(dt) {
        // A flash of lightning flickers twice and fades.
        flash = Math.max(0, flash - dt * 2.6);
        const bright = flash * (0.6 + 0.4 * Math.sin(flash * 40));
        if (!clear) {
          lights.sky.intensity = ambient * (1 + bright * 4);
          /** @type {Color} */ (scene.background).copy(sky).lerp(lit, bright);
        }
        rain.update(dt);
      },
      // A tap is a flash of lightning.
      tap() {
        flash = 1;
      },
      dispose() {
        rain.dispose();
        disposeAll(props);
      },
    };
  },
};
