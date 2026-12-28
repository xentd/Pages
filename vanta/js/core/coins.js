/* The demo wallet's coins. Rates are a fixed snapshot from 27 December 2026, so balances never move on their own.
   Everything is counted in demo dollars underneath and shown as a coin on top. None of it is real money. */
export const COINS = [
  { id: 'btc', sym: 'BTC', name: 'Bitcoin', rate: 49285.34, dp: 8, start: 2000, nets: [['bitcoin', 'Bitcoin', 2]] },
  {
    id: 'eth',
    sym: 'ETH',
    name: 'Ethereum',
    rate: 1580.34,
    dp: 8,
    start: 1250,
    nets: [
      ['ethereum', 'Ethereum', 3],
      ['base', 'Base', 2],
      ['arbitrum', 'Arbitrum', 2],
    ],
  },
  {
    id: 'usdt',
    sym: 'USDT',
    name: 'Tether',
    rate: 1,
    dp: 2,
    start: 5000,
    nets: [
      ['tron', 'Tron TRC20', 2],
      ['ethereum', 'Ethereum ERC20', 3],
      ['bnb', 'BNB BEP20', 2],
      ['solana', 'Solana', 1],
    ],
  },
  { id: 'sol', sym: 'SOL', name: 'Solana', rate: 59.84, dp: 6, start: 600, nets: [['solana', 'Solana', 1]] },
  { id: 'ltc', sym: 'LTC', name: 'Litecoin', rate: 42.052, dp: 6, start: 350, nets: [['litecoin', 'Litecoin', 3]] },
  { id: 'xrp', sym: 'XRP', name: 'XRP', rate: 0.8028, dp: 4, start: 300, nets: [['ripple', 'XRP Ledger', 1]] },
  { id: 'doge', sym: 'DOGE', name: 'Dogecoin', rate: 0.048668, dp: 2, start: 200, nets: [['dogecoin', 'Dogecoin', 3]] },
  {
    id: 'bch',
    sym: 'BCH',
    name: 'Bitcoin Cash',
    rate: 184.82,
    dp: 6,
    start: 300,
    nets: [['bitcoincash', 'Bitcoin Cash', 3]],
  },
];
export const coinById = Object.fromEntries(COINS.map(c => [c.id, c])),
  START = COINS.reduce((a, c) => a + c.start, 0);
/** A coin's network, by id, or its usual one: [id, name, confirmations to wait for]. */
export const netOf = (coin, id) => coinById[coin].nets.find(n => n[0] === id) || coinById[coin].nets[0];
export const PAY_MIN = 1000; // in cents
export const PAY_MAX = 5000000;
const nf = {};
export const inCoin = (usd, id) => {
  const c = coinById[id] || coinById.usdt;
  return (nf[c.dp] ||= new Intl.NumberFormat('en-GB', {
    minimumFractionDigits: Math.min(c.dp, 8),
    maximumFractionDigits: c.dp,
  })).format(usd / c.rate);
};
