import dice from './dice.js';
import mines from './mines.js';
import plinko from './plinko.js';
import keno from './keno.js';
import limbo from './limbo.js';
import blackjack from './blackjack.js';
import crash from './crash.js';
import roulette from './roulette.js';
import baccarat from './baccarat.js';
import hilo from './hilo.js';
import heist from './heist.js';
import tower from './tower.js';
import wheel from './wheel.js';
import coinflip from './coinflip.js';
import poker from './poker.js';
export const GAMES = [
  heist,
  dice,
  mines,
  crash,
  plinko,
  tower,
  blackjack,
  wheel,
  limbo,
  roulette,
  coinflip,
  keno,
  poker,
  hilo,
  baccarat,
];
/** Each game's category, its line in the lobby and the colour of its art. */
const ABOUT = {
  heist: ['quick', 'Run the lasers, grab the gem and get out in time.', '#2c3244'],
  dice: ['quick', 'Roll over or under your number', '#1f4fe0'],
  mines: ['quick', 'Find gems, dodge mines', '#e2601c'],
  crash: ['quick', 'Cash out before it blows', '#6d40e6'],
  plinko: ['quick', 'Drop the ball', '#e65096'],
  tower: ['quick', 'Climb floor by floor', '#12a08a'],
  blackjack: ['cards', 'Beat the dealer to 21', '#127a4a'],
  wheel: ['wheels', 'One spin, big slots', '#e0921a'],
  limbo: ['quick', 'Pick a target, aim high', '#3a97e4'],
  roulette: ['wheels', 'European, single zero', '#a81f3a'],
  coinflip: ['quick', 'Call it, keep going', '#4b52d6'],
  keno: ['quick', 'Pick up to ten numbers', '#e8483a'],
  poker: ['cards', 'Jacks or better', '#352a86'],
  hilo: ['cards', 'Higher or lower?', '#ad3398'],
  baccarat: ['cards', 'Player, banker or tie', '#0f8799'],
};
GAMES.forEach(g => {
  [g.cat, g.line, g.glow] = ABOUT[g.id];
});
/** The lobby's categories: [key, icon, name]. */
export const CATS = [
  ['lobby', 'home', 'All games'],
  ['quick', 'bolt', 'Quick games'],
  ['cards', 'cards', 'Cards'],
  ['wheels', 'wheel', 'Wheels'],
  ['tables', 'table', 'Tables'],
  ['new', 'star', 'New'],
  ['favs', 'starred', 'Favourites'],
];
export const byId = Object.fromEntries(GAMES.map(g => [g.id, g]));
/** Tables are the same games with their own look and limits. */
export const TABLES = [
  {
    id: 'noir',
    look: 'noir',
    game: 'blackjack',
    name: 'Blackjack Noir',
    min: 10,
    max: 2500,
    note: 'Dealer stands on 17',
  },
  {
    id: 'emerald',
    look: 'emerald',
    game: 'blackjack',
    name: 'Blackjack Emerald',
    min: 50,
    max: 5000,
    note: 'Dealer stands on 17',
  },
  {
    id: 'ruby',
    look: 'ruby',
    game: 'blackjack',
    name: 'Blackjack Ruby',
    min: 100,
    max: 25000,
    note: 'Dealer stands on 17',
  },
  {
    id: 'roulette',
    look: 'royale',
    game: 'roulette',
    name: 'Vanta Roulette',
    min: 10,
    max: 10000,
    note: 'European, single zero',
  },
  {
    id: 'baccarat',
    look: 'bacroyale',
    game: 'baccarat',
    name: 'Baccarat Royale',
    min: 10,
    max: 25000,
    note: 'Third-card rules, 8 to 1 tie',
  },
  {
    id: 'sapphire',
    look: 'sapphire',
    game: 'blackjack',
    name: 'Blackjack Sapphire',
    min: 500,
    max: 100000,
    note: 'High limits',
  },
];
export const tableById = Object.fromEntries(TABLES.map(t => [t.id, t]));
