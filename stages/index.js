// @ts-check
/**
 * Every effect, in the order the gallery and the catalog show them. An effect is `effects/<id>.js`
 * and its stage `stages/<id>.js`; a stage is loaded when it is first shown.
 */
export const IDS = Object.freeze([
  'fire',
  'smoke',
  'explosion',
  'hit',
  'aura',
  'portal',
  'weapon-trail',
  'rain',
  'snow',
  'water',
  'sky',
  'screen-looks',
]);

/**
 * An effect's stage.
 * @param {string} id
 * @returns {Promise<import('../player/show.js').Stage>}
 */
export async function loadStage(id) {
  if (!IDS.includes(id)) throw new Error(`no effect named ${id}`);
  return (await import(`./${id}.js`)).default;
}

/** Every stage, in order. */
export const loadStages = () => Promise.all(IDS.map(loadStage));

/**
 * A look by its address, `fire/torch`; a stage's first look where none is named.
 * @param {string} address
 */
export async function lookAt(address) {
  const [id, name] = address.split('/');
  const stage = await loadStage(id);
  const look = name ?? Object.keys(stage.looks)[0];
  if (!stage.looks[look]) throw new Error(`${id} has no look named ${look}`);
  return { stage, look };
}
