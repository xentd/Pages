import { hilo as H, card } from '../core/engine.js';
import { h, icon, times, cardText, cardName, figures } from '../ui.js';
import { sfx } from '../sound.js';
export default {
  id: 'hilo',
  name: 'HiLo',
  edge: '1.00% a guess',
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
    let R = null;
    let busy = false;
    let face = null;
    let past = [];
    const S = c.view({ shadow: 6 });
    const T = c.V.scenes.table(S, sfx, {
      felt: '#8a2a7a',
      shoe: [3.4, 0.5, -0.6],
      ring: { cz: -6.6, r: 4.3, text: 'HIGHER OR LOWER' },
    });
    const { models: M } = c.V;
    const live = h('p.sr', { 'aria-live': 'polite' });
    const [trio, set] = figures('Payout now', 'Right so far', 'You would get');
    c.scene.append(h('div.lay', S.el, trio, live));
    S.frame(
      [
        [-2.2, 0, -2.45],
        [2.2, 0, -2.45],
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
      (g, w, tall) => {
        g.strokeStyle = '#ffffff50';
        g.lineWidth = 7;
        g.setLineDash([40, 26]);
        g.beginPath();
        g.roundRect(14, 14, w - 28, tall - 28, 90);
        g.stroke();
      },
      -0.98,
      -0.36,
    );
    const spot = { x: -0.98, y: 0.015, z: -0.36, s: 1.82, r: 0 };
    const row = (i, k) => ({ x: (i - (k - 1) / 2) * 0.47, y: 0.015 + i * 0.004, z: 1.7, s: 0.56, r: 0 });
    const now = () => R.view.cards.at(-1);
    const right = () => R.view.cards.length - 1;
    const ICON = { high: 'up', low: 'down', same: 'equal' };

    const paint = () => {
      if (!R) {
        set(times(1), 0, '0');
        return c.main('Bet');
      }
      const m = R.view.mult;
      const n = right();
      const get = c.money(c.worth(R, m));
      set(times(m), n, get);
      c.moves([
        ...H.options(now().r).map(o =>
          h(
            'button.btn.guess.' + o.key,
            { type: 'button', disabled: busy, onclick: () => guess(o) },
            icon(ICON[o.key]),
            h('span', h('b', o.label), h('small', `${((o.n / 13) * 100).toFixed(0)}%, ${times(m * H.step(o.n))}`)),
          ),
        ),
        h(
          'button.btn.cash.full',
          { type: 'button', disabled: busy || !n, onclick: () => cash() },
          n ? 'Cash out ' + get : 'Higher or lower?',
        ),
      ]);
    };
    /** Moves the last card to the row at the bottom and turns over the next. */
    async function draw(k) {
      if (face) past.push(face);
      while (past.length > 9) {
        const old = past.shift();
        T.live.delete(old);
        S.scene.remove(old);
      }
      past.forEach((q, i) => T.move(q, row(i, past.length), 280));
      face = await T.deal(k, { ...spot });
      live.textContent = cardName(k);
    }
    function end() {
      const r = R;
      const n = right();
      R = null;
      busy = false;
      c.trail(r.pay ? times(r.pay / r.bet) : 'Miss', r.pay && 'w');
      if (r.pay && n && !c.dead) T.spark(-0.98, -0.36);
      c.finish(r);
      c.lock(false);
      paint();
    }
    async function cash() {
      const r = R;
      if (!r || busy || !right()) return;
      busy = true;
      paint();
      const ok = await c.act(r, { a: 'cash' });
      busy = false;
      if (!ok) return paint();
      sfx('cash');
      end();
    }
    async function guess(o) {
      const r = R;
      if (!r || busy) return;
      busy = true;
      paint();
      if (!(await c.act(r, { a: o.key }))) {
        busy = false;
        return paint();
      }
      await draw(now());
      if (R !== r || c.dead) return;
      busy = false;
      const won = !r.over || r.pay > 0;
      if (won) {
        sfx('gem', right());
        T.spark(-0.98, -0.36);
      }
      if (r.over) return end();
      paint();
    }
    async function start(r) {
      R = r;
      busy = true;
      T.sweep(200);
      face = null;
      past = [];
      paint();
      for (const k of r.view.cards) await draw(k);
      busy = false;
      if (!c.dead) paint();
    }
    paint();
    T.dress([spot]);
    return {
      opts: [],
      lock() {},
      keys: {
        h: ['Higher', () => R && !busy && guess(H.options(now().r)[0])],
        l: ['Lower', () => R && !busy && guess(H.options(now().r)[1])],
        c: ['Cash out', cash],
      },
      resume: start,
      async primary() {
        if (R) return null;
        const r = await c.open({});
        if (!r) return null;
        c.lock(true);
        sfx('bet');
        await start(r);
        return null;
      },
    };
  },
};
