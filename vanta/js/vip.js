import { store } from './store.js';
export const TIERS = [
  { name: 'Bronze', from: 0, daily: 1000, skin: 'linear-gradient(135deg,#ffcf9e,#a8642a)' }, { name: 'Silver', from: 25e3, daily: 2000, skin: 'linear-gradient(135deg,#fff,#9aa0b0)' }, { name: 'Gold', from: 1e5, daily: 4000, skin: 'linear-gradient(135deg,#ffe9a3,#d9930d)' },
  { name: 'Platinum', from: 5e5, daily: 8000, skin: 'linear-gradient(135deg,#e6fbff,#6cb7d6)' }, { name: 'Onyx', from: 2e6, daily: 15000, skin: 'linear-gradient(135deg,#ff8a9a,#8c0419)' },
];
export function tier() { const w = store.state.wagered, i = TIERS.findLastIndex(t => w >= t.from), next = TIERS[i + 1]; return { ...TIERS[i], i, next, part: next ? (w - TIERS[i].from) / (next.from - TIERS[i].from) : 1 }; }
