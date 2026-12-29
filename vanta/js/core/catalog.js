/* The tables: the same games with their own look and limits. The server enforces these, so they live with the rules. */
export const TABLES = [
  {
    id: 'lounge',
    look: 'lounge',
    game: 'blackjack',
    name: 'Blackjack with Nadia',
    dealer: 'nadia',
    host: 'Nadia',
    min: 5,
    max: 10000,
    note: 'Your own table, at your own pace',
  },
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
/** The picture on a table's card: its dealer, if it has one. */
export const tablePic = t => (t.dealer ? `live-${t.dealer}` : `t-${t.look}`);
export const tableById = Object.fromEntries(TABLES.map(t => [t.id, t]));

/* Live tables: one round at a time, the same result for everyone sitting there. `bet` and `play` are how long each part
   lasts, in milliseconds, and `quick` tables spin and deal faster. The dealers are virtual, and every page that shows one says so. */
export const LIVE = [
  {
    id: 'live-roulette',
    look: 'live-roulette',
    game: 'roulette',
    name: 'Live Roulette',
    dealer: 'elena',
    host: 'Elena',
    min: 5,
    max: 10000,
    bet: 16000,
    play: 15000,
  },
  {
    id: 'live-baccarat',
    look: 'live-baccarat',
    game: 'baccarat',
    name: 'Live Baccarat',
    dealer: 'marcus',
    host: 'Marcus',
    min: 5,
    max: 25000,
    bet: 15000,
    play: 16000,
  },
  {
    id: 'live-speed-roulette',
    look: 'live-roulette',
    game: 'roulette',
    name: 'Speed Roulette',
    dealer: 'maya',
    host: 'Maya',
    min: 1,
    max: 5000,
    bet: 9000,
    play: 11500,
    quick: true,
  },
  {
    id: 'live-speed-baccarat',
    look: 'live-baccarat',
    game: 'baccarat',
    name: 'Speed Baccarat',
    dealer: 'daniel',
    host: 'Daniel',
    min: 1,
    max: 10000,
    bet: 9000,
    play: 13000,
    quick: true,
  },
];
export const liveById = Object.fromEntries(LIVE.map(t => [t.id, t]));
/** Any bet that a table's own rules accept, used to work out a round nobody has bet on. */
export const TOKEN_BET = { roulette: { bets: { red: 1 } }, baccarat: { bets: { tie: 1 } } };
