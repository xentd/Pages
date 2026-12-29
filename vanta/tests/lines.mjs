/* The dealers' lines, read out of the page's own file, which can't be imported here because it draws on a page. */
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../js/dealers.js', import.meta.url), 'utf8');
const body = src.slice(src.indexOf('const NUM = ['), src.indexOf('export const DEALERS'));
const { ROULETTE, BACCARAT } = new Function(`${body}; return { ROULETTE, BACCARAT };`)();
const [R, B] = [ROULETTE, BACCARAT].map(x => Object.keys(x));
export const DEALERS = { elena: R, maya: R, marcus: B, daniel: B };
