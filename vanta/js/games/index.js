import dice from './dice.js'; import mines from './mines.js'; import plinko from './plinko.js'; import keno from './keno.js'; import limbo from './limbo.js';
import blackjack from './blackjack.js'; import crash from './crash.js'; import roulette from './roulette.js'; import baccarat from './baccarat.js'; import hilo from './hilo.js';
import heist from './heist.js'; import tower from './tower.js'; import wheel from './wheel.js'; import coinflip from './coinflip.js'; import poker from './poker.js';
export const GAMES = [heist, dice, mines, crash, plinko, tower, blackjack, wheel, limbo, roulette, coinflip, keno, poker, hilo, baccarat];
const ABOUT = { heist: ['quick', 'Run the lasers, grab the gem, get out in time.'], dice: ['quick', ''], mines: ['quick', ''], crash: ['quick', ''], plinko: ['quick', ''], tower: ['quick', ''], blackjack: ['cards', ''], wheel: ['wheels', ''], limbo: ['quick', ''], roulette: ['wheels', ''], coinflip: ['quick', ''], keno: ['quick', ''], poker: ['cards', ''], hilo: ['cards', ''], baccarat: ['cards', ''] };
GAMES.forEach(g => { [g.cat, g.line] = ABOUT[g.id]; });
/** The lobby's categories: [key, icon, name]. */
export const CATS = [['lobby', 'home', 'All games'], ['quick', 'bolt', 'Quick games'], ['cards', 'cards', 'Cards'], ['wheels', 'wheel', 'Wheels'], ['tables', 'table', 'Tables'], ['new', 'star', 'New'], ['favs', 'starred', 'Favourites']];
export const byId = Object.fromEntries(GAMES.map(g => [g.id, g]));
/** Tables are the same games with their own look and limits. */
export const TABLES = [
  { id: 'noir', look: 'noir', game: 'blackjack', name: 'Blackjack Noir', min: 10, max: 2500, note: 'Dealer stands on 17' }, { id: 'emerald', look: 'emerald', game: 'blackjack', name: 'Blackjack Emerald', min: 50, max: 5000, note: 'Dealer stands on 17' }, { id: 'ruby', look: 'blackjack', game: 'blackjack', name: 'Blackjack Ruby', min: 100, max: 25000, note: 'Dealer stands on 17' },
  { id: 'roulette', look: 'roulette', game: 'roulette', name: 'Vanta Roulette', min: 10, max: 10000, note: 'European, single zero' }, { id: 'baccarat', look: 'baccarat', game: 'baccarat', name: 'Baccarat Royale', min: 10, max: 25000, note: 'Third-card rules, 8 to 1 tie' }, { id: 'sapphire', look: 'baccarat', game: 'blackjack', name: 'Blackjack Sapphire', min: 500, max: 100000, note: 'High limits' },
];
export const tableById = Object.fromEntries(TABLES.map(t => [t.id, t]));
