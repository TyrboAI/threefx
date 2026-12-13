// @ts-check
/** The name a look's files carry, said once: `fire-campfire`, or `rain` where its look is its own. */
export const fileName = (/** @type {string} */ id, /** @type {string} */ look) =>
  id === look ? id : `${id}-${look}`;
