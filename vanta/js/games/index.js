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
import gems from './gems.js';
import cases from './cases.js';
import balloon from './balloon.js';
import sicbo from './sicbo.js';
import race from './race.js';
import dragontiger from './dragontiger.js';
import { holdem, threecard } from './versus.js';
import { abyss, fox, rush, sevens, storm, tomb, vault, wyrm } from './slots.js';
export const GAMES = [
  storm,
  wyrm,
  tomb,
  fox,
  rush,
  vault,
  abyss,
  sevens,
  holdem,
  threecard,
  balloon,
  heist,
  dice,
  mines,
  crash,
  gems,
  cases,
  plinko,
  tower,
  blackjack,
  wheel,
  limbo,
  roulette,
  sicbo,
  coinflip,
  keno,
  poker,
  hilo,
  baccarat,
  dragontiger,
  race,
];
/** Each game's category, its line in the lobby and the colour that lights it. Last, where it differs, the dark its cover fades into. */
const ABOUT = {
  three: ['cards', 'Three cards each, play or fold', '#b01c3c', '#42150f'],
  holdem: ['cards', 'Two cards, five to share, beat the dealer', '#2f4fd6', '#0f2242'],
  race: ['quick', 'Eight cars, one night circuit', '#d3152f', '#0f2242'],
  storm: ['slots', 'Lightning orbs multiply every win, up to 500×.', '#3a1f7a'],
  tomb: ['slots', 'One symbol takes over the free spins.', '#a8641a'],
  gems: ['quick', 'Five stones, seven colours, match them up', '#7a35d6', '#2f0f42'],
  cases: ['quick', 'Open one and see what’s inside', '#d9702a', '#0f3b42'],
  balloon: ['quick', 'Pump it up, cash out before it pops', '#e23a4e', '#42150f'],
  sicbo: ['quick', 'Three dice, thirty-seven ways to bet', '#b3202e', '#42150f'],
  dragontiger: ['cards', 'One card each, high card wins', '#c23a1c', '#42220f'],
  wyrm: ['slots', 'Up to 117,649 ways, and a multiplier that never comes down.', '#0f5a38'],
  fox: ['slots', 'Clusters that heat the board up to 128×.', '#7a2a6e'],
  rush: ['slots', 'Lock six strongboxes and hold for the Grand.', '#9a4312'],
  vault: ['slots', 'Three doors open ten free spins.', '#1c2f66'],
  abyss: ['slots', 'Every fall takes you deeper, and pays more.', '#075a78'],
  sevens: ['slots', 'Match two reels and the third spins again.', '#a8260c'],
  heist: ['quick', 'Run the lasers, grab the gem and get out in time.', '#2c3244', '#420f15'],
  dice: ['quick', 'Roll over or under your number', '#1f4fe0', '#0f2242'],
  mines: ['quick', 'Find gems, dodge mines', '#e2601c', '#42150f'],
  crash: ['quick', 'Cash out before it blows', '#6d40e6', '#220f42'],
  plinko: ['quick', 'Drop the ball', '#e65096', '#420f22'],
  tower: ['quick', 'Climb floor by floor', '#12a08a', '#0f422f'],
  blackjack: ['cards', 'Beat the dealer to 21', '#127a4a', '#0f422f'],
  wheel: ['wheels', 'One spin, big slots', '#e0921a', '#42150f'],
  limbo: ['quick', 'Pick a target, aim high', '#3a97e4', '#0f2242'],
  roulette: ['wheels', 'European, single zero', '#a81f3a', '#42150f'],
  coinflip: ['quick', 'Call it, keep going', '#d9a12c', '#422f0f'],
  keno: ['quick', 'Pick up to ten numbers', '#e8483a', '#42150f'],
  poker: ['cards', 'Jacks or better', '#352a86', '#2f0f42'],
  hilo: ['cards', 'Higher or lower?', '#ad3398', '#420f22'],
  baccarat: ['cards', 'Player, banker or tie', '#0f8799', '#0f423b'],
};
GAMES.forEach(g => {
  [g.cat, g.line, g.glow, g.cover = g.glow] = ABOUT[g.id];
});
for (const id of ['three', 'holdem', 'race']) GAMES.find(g => g.id === id).fresh = true;
/** The lobby's categories: [key, icon, name]. */
export const CATS = [
  ['lobby', 'home', 'All games'],
  ['live', 'cam', 'Live tables'],
  ['slots', 'reels', 'Slots'],
  ['quick', 'bolt', 'Quick games'],
  ['cards', 'cards', 'Cards'],
  ['wheels', 'wheel', 'Wheels'],
  ['tables', 'table', 'Tables'],
  ['new', 'star', 'New'],
  ['favs', 'starred', 'Favourites'],
];
export const byId = Object.fromEntries(GAMES.map(g => [g.id, g]));
// not a game, but its bets are counted beside them
byId.football = { id: 'football', name: 'Football', rtp: '95%' };
export { LIVE, TABLES, liveById, tableById, tablePic } from '../core/catalog.js';
