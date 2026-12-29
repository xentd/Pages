import * as more from './more.js';
import * as night from './race.js';
import * as own from './scenes.js';
export * from './kit.js';
export { STONES, stonePic } from './more.js';
export * as models from './models.js';
export const scenes = { ...own, ...more, ...night };
export { reels } from './slots.js';
