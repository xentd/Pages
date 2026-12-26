import dice from './dice.js'; import mines from './mines.js'; import plinko from './plinko.js'; import keno from './keno.js'; import limbo from './limbo.js';
import blackjack from './blackjack.js'; import crash from './crash.js'; import roulette from './roulette.js'; import baccarat from './baccarat.js'; import hilo from './hilo.js';
export const GAMES = [dice, mines, plinko, keno, limbo, blackjack, crash, roulette, baccarat, hilo];
export const byId = Object.fromEntries(GAMES.map(g => [g.id, g]));
/** Tables are the same games with their own look and limits. */
export const TABLES = [
  { id: 'noir', game: 'blackjack', name: 'Blackjack Noir', min: 10, max: 2500, note: 'Dealer stands on 17' }, { id: 'emerald', game: 'blackjack', name: 'Blackjack Emerald', min: 50, max: 5000, note: 'Dealer stands on 17' }, { id: 'ruby', game: 'blackjack', name: 'Blackjack Ruby', min: 100, max: 25000, note: 'Dealer stands on 17' },
  { id: 'roulette', game: 'roulette', name: 'Vanta Roulette', min: 10, max: 10000, note: 'European, single zero' }, { id: 'baccarat', game: 'baccarat', name: 'Baccarat Royale', min: 10, max: 25000, note: 'Third-card rules, 8 to 1 tie' }, { id: 'sapphire', game: 'blackjack', name: 'Blackjack Sapphire', min: 500, max: 100000, note: 'High limits' },
];
export const tableById = Object.fromEntries(TABLES.map(t => [t.id, t]));
