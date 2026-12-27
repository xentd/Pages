/* The demo wallet's coins. Rates are a fixed snapshot from 27 December 2026, so balances never move on their own.
   Everything is counted in demo dollars underneath and shown as a coin on top. None of it is real money. */
export const COINS = [
  { id: 'btc', sym: 'BTC', name: 'Bitcoin', rate: 49285.34, dp: 8, start: 2000 },
  { id: 'eth', sym: 'ETH', name: 'Ethereum', rate: 1580.34, dp: 8, start: 1250 },
  { id: 'usdt', sym: 'USDT', name: 'Tether', rate: 1, dp: 2, start: 5000 },
  { id: 'sol', sym: 'SOL', name: 'Solana', rate: 59.84, dp: 6, start: 600 },
  { id: 'ltc', sym: 'LTC', name: 'Litecoin', rate: 42.052, dp: 6, start: 350 },
  { id: 'xrp', sym: 'XRP', name: 'XRP', rate: 0.8028, dp: 4, start: 300 },
  { id: 'doge', sym: 'DOGE', name: 'Dogecoin', rate: 0.048668, dp: 2, start: 200 },
  { id: 'bch', sym: 'BCH', name: 'Bitcoin Cash', rate: 184.82, dp: 6, start: 300 },
];
export const coinById = Object.fromEntries(COINS.map(c => [c.id, c])),
  START = COINS.reduce((a, c) => a + c.start, 0);
const nf = {};
export const inCoin = (usd, id) => {
  const c = coinById[id] || coinById.usdt;
  return (nf[c.dp] ||= new Intl.NumberFormat('en-GB', {
    minimumFractionDigits: Math.min(c.dp, 8),
    maximumFractionDigits: c.dp,
  })).format(usd / c.rate);
};
