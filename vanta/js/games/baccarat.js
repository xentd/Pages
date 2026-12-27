import { baccarat as deal, baccaratPays, bacTotal, card } from '../engine.js';
import { h, cardText, cardName } from '../ui.js';
import { sfx } from '../sound.js';
import { spots } from './spots.js';
export default {
  id: 'baccarat',
  name: 'Baccarat',
  edge: '1.1% to 1.2%, tie 14%',
  rtp: '98.9%',
  glow: '#1230c9',
  chips: true,
  felt: true,
  size: 'low',
  how: [
    'Bet on which hand finishes closer to 9: player or banker.',
    'Tens and face cards count as 0, and only the last digit of a total counts.',
    'Player pays 1 to 1, banker 0.95 to 1. A tie returns both.',
    'Tie pays 8 to 1 but has a 14% house edge, the worst bet on the site.',
  ],
  replay: r => {
    const g = deal(() => card(r));
    return `Player ${g.P} (${g.player.map(cardText).join(' ')}), banker ${g.B} (${g.banker.map(cardText).join(' ')})`;
  },
  create(c) {
    const s = spots(c),
      S = c.view({ shadow: 6 }),
      { scenes, V3 } = c.V,
      T = scenes.table(S, sfx, { felt: '#0d7486', shoe: [3.5, 0.5, -2.2] }),
      live = h('p.sr', { 'aria-live': 'polite' }),
      z = (k, n, p) => s.spot(k, 'button.zone.' + k, {}, h('b', n), h('span', p)),
      X = [-1.15, 1.15],
      tag = ['Player', 'Banker'].map((n, i) => {
        const e = h('span.tag2', n);
        S.label(e, V3(X[i], 0, 1.02));
        return e;
      });
    c.scene.append(
      h(
        'div.lay',
        S.el,
        h('div.zones', z('player', 'Player', '1 to 1'), z('tie', 'Tie', '8 to 1'), z('banker', 'Banker', '0.95 to 1')),
        live,
      ),
    );
    S.frame(
      [
        [-2.25, 0, -0.95],
        [2.25, 0, -0.95],
        [-2.25, 0, 1.24],
        [2.25, 0, 1.24],
      ],
      [0, 1.8, 1],
    );
    s.paint();
    for (const x of X)
      T.print(
        2.16,
        1.62,
        (g, w, h2) => {
          g.strokeStyle = '#ffe0a090';
          g.lineWidth = 10;
          g.beginPath();
          g.roundRect(10, 10, w - 20, h2 - 20, 70);
          g.stroke();
        },
        x,
        -0.05,
      );
    return {
      opts: s.opts,
      lock: s.lock,
      async primary() {
        if (!s.total()) return null;
        const r = await c.open(s.total(), { bets: Object.fromEntries(s.bets) });
        if (!r) return null;
        c.lock(true);
        c.main('Dealing', { disabled: true });
        sfx('bet');
        const g = deal(() => card(r.rnd)),
          seen = [[], []],
          held = [[], []];
        s.mark(() => false);
        tag.forEach((e, i) => {
          e.className = 'tag2 pin';
          e.textContent = ['Player', 'Banker'][i];
        });
        await T.sweep(220);
        const put = async (i, k) => {
          seen[i].push(k);
          held[i].forEach((q, j) => T.move(q, scenes.fan(j, seen[i].length, X[i], -0.05)));
          const q = await T.deal(k, scenes.fan(seen[i].length - 1, seen[i].length, X[i], -0.05), { ms: 400 });
          held[i].push(q);
          tag[i].textContent = `${['Player', 'Banker'][i]} ${bacTotal(seen[i])}`;
          await c.sleep(70);
        };
        for (const i of [0, 1]) {
          await put(0, g.player[i]);
          await put(1, g.banker[i]);
        }
        if (g.player[2]) {
          await c.sleep(240);
          await put(0, g.player[2]);
        }
        if (g.banker[2]) {
          await c.sleep(240);
          await put(1, g.banker[2]);
        }
        live.textContent = `Player ${g.player.map(cardName).join(', ')}. Banker ${g.banker.map(cardName).join(', ')}.`;
        if (g.winner !== 'tie') {
          const i = g.winner === 'player' ? 0 : 1;
          tag[i].classList.add('w');
          T.spark(X[i], -0.05);
        }
        let pay = 0;
        s.bets.forEach((v, k) => {
          pay += v * baccaratPays(k, g.winner);
        });
        c.trail(g.winner[0].toUpperCase() + g.winner.slice(1), pay > r.bet && 'w');
        c.finish(r, pay, `${{ tie: 'Tie', player: 'Player won', banker: 'Banker won' }[g.winner]}, ${g.P} to ${g.B}`);
        c.lock(false);
        s.mark(k => k === g.winner);
        return null;
      },
    };
  },
};
