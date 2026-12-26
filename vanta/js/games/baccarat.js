import { baccarat as deal, baccaratPays, bacTotal, card } from '../engine.js';
import { h, sfx, cardEl, cardText } from '../ui.js';
import { spots } from './spots.js';
export default {
  id: 'baccarat', name: 'Baccarat', edge: '1.1% to 1.2%, tie 14%', rtp: '98.9%', glow: '#1230c9', chips: true,
  how: ['Bet on which hand finishes closer to 9: player or banker.', 'Tens and face cards count as 0, and only the last digit of a total counts.', 'Player pays 1 to 1, banker 0.95 to 1. A tie returns both.', 'Tie pays 8 to 1 but has a 14% house edge, the worst bet on the site.'],
  replay: r => { const g = deal(() => card(r)); return `Player ${g.P} (${g.player.map(cardText).join(' ')}), banker ${g.B} (${g.banker.map(cardText).join(' ')})`; },
  create(c) {
    const s = spots(c), zone = n => h('div.hand', h('div.cs', h('div.slot'), h('div.slot')), h('span.tg', n)), P = zone('Player'), B = zone('Banker'), z = (k, n, p) => s.spot(k, 'button.zone', {}, n, h('span', p)); c.scene.append(h('div.felt', h('div.hands', P, B), h('div.zones', z('player', 'Player', 'pays 1 to 1'), z('tie', 'Tie', 'pays 8 to 1'), z('banker', 'Banker', 'pays 0.95 to 1')))); s.paint();
    return { opts: s.opts, lock: s.lock, async primary() {
      if (!s.total()) return null; const r = c.open(s.total()); if (!r) return null; c.lock(true); c.main('Dealing', { disabled: true }); const g = deal(() => card(r.rnd)), seen = [[], []]; s.mark(() => false); for (const q of [P, B]) { q.firstChild.replaceChildren(); q.className = 'hand'; }
      const put = async (q, i, k) => { seen[i].push(k); q.firstChild.append(cardEl(k)); q.lastChild.textContent = `${['Player', 'Banker'][i]} ${bacTotal(seen[i])}`; sfx('card'); await c.sleep(380); }; for (const i of [0, 1]) { await put(P, 0, g.player[i]); await put(B, 1, g.banker[i]); } if (g.player[2]) await put(P, 0, g.player[2]); if (g.banker[2]) await put(B, 1, g.banker[2]);
      if (g.winner !== 'tie') (g.winner === 'player' ? P : B).classList.add('won'); let pay = 0; s.bets.forEach((v, k) => { pay += v * baccaratPays(k, g.winner); }); c.trail(g.winner[0].toUpperCase() + g.winner.slice(1), pay > r.bet && 'w'); c.finish(r, pay, `${{ tie: 'Tie', player: 'Player won', banker: 'Banker won' }[g.winner]}, ${g.P} to ${g.B}`, { top: true }); c.lock(false); s.mark(k => k === g.winner); return null;
    } };
  },
};
