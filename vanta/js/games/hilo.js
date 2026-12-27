import { hilo as H, card } from '../engine.js';
import { h, icon, times, amt, cardText, cardName, figures } from '../ui.js';
import { sfx } from '../sound.js';
export default {
  id: 'hilo',
  name: 'HiLo',
  edge: '1.00%',
  rtp: '99%',
  glow: '#0bb3c9',
  felt: true,
  size: 'two',
  how: [
    'Guess whether the next card is higher or lower. Aces are low and kings are high.',
    'A matching card wins for either side. On an ace or king, Same is its own bet.',
    'Each right guess multiplies your payout. Cash out after any of them.',
  ],
  replay: r => 'Cards: ' + Array.from({ length: 8 }, () => cardText(card(r))).join(' '),
  create(c) {
    let R = null,
      cur = null,
      m = 1,
      n = 0,
      busy = false,
      face = null,
      past = [];
    const S = c.view({ shadow: 6 }),
      T = c.V.scenes.table(S, sfx, { felt: '#8a2a7a', shoe: [3.4, 0.5, -0.6] }),
      { models: M } = c.V,
      live = h('p.sr', { 'aria-live': 'polite' }),
      [trio, set] = figures('Payout now', 'Right so far', 'You would get');
    c.scene.append(h('div.lay', S.el, trio, live));
    S.frame(
      [
        [-2.2, 0, -1.72],
        [2.2, 0, -1.72],
        [-2.2, 0, 2.22],
        [2.2, 0, 2.22],
      ],
      [0, 1.9, 1],
    );
    for (let i = 0; i < 9; i++) {
      const k = M.card(null);
      k.position.set(1.2 + i * 0.006, 0.015 + i * 0.028, -0.36 - i * 0.004);
      k.rotation.set(0, 0.06, Math.PI);
      k.scale.setScalar(1.66);
      S.add(k);
    }
    T.shoe.set(1.2, 0.3, -0.36);
    T.print(
      2.0,
      2.75,
      (g, w, h2) => {
        g.strokeStyle = '#ffffff50';
        g.lineWidth = 7;
        g.setLineDash([40, 26]);
        g.beginPath();
        g.roundRect(14, 14, w - 28, h2 - 28, 90);
        g.stroke();
      },
      -0.98,
      -0.36,
    );
    const spot = { x: -0.98, y: 0.015, z: -0.36, s: 1.82, r: 0 },
      row = (i, k) => ({ x: (i - (k - 1) / 2) * 0.47, y: 0.015 + i * 0.004, z: 1.7, s: 0.56, r: 0 });
    const paint = () => {
      set(times(m), n, R ? amt(Math.floor(R.bet * m * 100) / 100) : '0');
      if (!R) return c.main('Bet');
      const o = H.options(cur.r);
      c.moves([
        ...o.map(o =>
          h(
            'button.btn.guess.' + o.key,
            { type: 'button', disabled: busy, onclick: () => guess(o) },
            icon({ high: 'up', low: 'down', same: 'equal' }[o.key]),
            h('span', h('b', o.label), h('small', `${((o.n / 13) * 100).toFixed(0)}%, ${times(m * H.step(o.n))}`)),
          ),
        ),
        h(
          'button.btn.cash.full',
          { type: 'button', disabled: busy || !n, onclick: () => cash() },
          n ? 'Cash out ' + amt(Math.floor(R.bet * m * 100) / 100) : 'Higher or lower?',
        ),
      ]);
    };
    const shelve = () => {
      if (face) past.push(face);
      while (past.length > 9) {
        const k = past.shift();
        T.live.delete(k);
        S.scene.remove(k);
      }
      past.forEach((k, i) => T.move(k, row(i, past.length), 280));
    };
    const end = pay => {
        const r = R;
        R = null;
        c.trail(pay ? times(pay / r.bet) : 'Miss', pay && 'w');
        if (pay && n) T.spark(-0.98, -0.36);
        c.finish(
          r,
          pay,
          pay
            ? !n
              ? 'Left before guessing, bet returned'
              : `${n} right in a row`
            : `Wrong on guess ${n + 1}, the card was ${cardText(cur)}`,
        );
        c.lock(false);
        paint();
      },
      cash = () => {
        if (R && n && !busy) {
          sfx('cash');
          end(R.bet * m);
        }
      };
    async function draw() {
      cur = card(R.rnd);
      shelve();
      face = await T.deal(cur, { ...spot });
      live.textContent = cardName(cur);
    }
    async function guess(o) {
      if (!R || busy) return;
      busy = true;
      paint();
      const from = cur.r;
      await draw();
      if (!R) return;
      const ok = H.wins(from, cur.r, o.key);
      busy = false;
      if (!ok) return end(0);
      m *= H.step(o.n);
      n++;
      sfx('gem', n);
      if (c.dead) return end(R.bet * m);
      T.spark(-0.98, -0.36);
      paint();
    }
    paint();
    return {
      opts: [],
      lock() {},
      keys: {
        h: ['Higher', () => R && !busy && guess(H.options(cur.r)[0])],
        l: ['Lower', () => R && !busy && guess(H.options(cur.r)[1])],
        c: ['Cash out', cash],
      },
      destroy: () => {
        if (R && !busy) end(n ? R.bet * m : R.bet);
      },
      async primary() {
        if (R) return null;
        const r = c.open();
        if (!r) return null;
        R = r;
        m = 1;
        n = 0;
        busy = true;
        c.lock(true);
        sfx('bet');
        T.sweep(200);
        face = null;
        past = [];
        const go = draw();
        paint();
        await go;
        busy = false;
        if (c.dead) return (R && end(R.bet), null);
        paint();
        return null;
      },
    };
  },
};
