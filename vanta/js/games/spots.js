// Chips on a betting layout, shared by roulette and baccarat.
import { cents } from '../store.js';
import { h, amt, short } from '../ui.js';
import { sfx } from '../sound.js';
const colour = v => (v >= 5000 ? 'gold' : v >= 1000 ? 'purple' : v >= 100 ? 'red' : v >= 50 ? 'green' : 'blue');
export const chipFor = v => `img/chip-${colour(v)}.webp`;
export function spots(c) {
  const bets = new Map(),
    els = new Map(),
    out = h('b');
  let log = [],
    locked = false,
    set = {}; // chips already bet at a live table: they stay on the cloth, and can't be picked up
  const total = () => cents([...bets.values()].reduce((a, v) => a + v, 0));
  const clear = h(
      'button.btn',
      {
        type: 'button',
        onclick: () => {
          bets.clear();
          log = [];
          paint();
        },
      },
      'Clear',
    ),
    undo = h(
      'button.btn',
      {
        type: 'button',
        onclick: () => {
          const [k, v] = log.pop(),
            n = cents(bets.get(k) - v);
          n > 0 ? bets.set(k, n) : bets.delete(k);
          paint();
        },
      },
      'Undo',
    );
  const more = h(
    'button.btn',
    {
      type: 'button',
      onclick: () => {
        const t = total();
        if (t * 2 > c.max) return c.say(`The most you can bet here is ${amt(c.max)}`);
        if (t * 2 > c.funds()) return c.broke();
        [...bets].forEach(([k, v]) => {
          bets.set(k, v * 2);
          log.push([k, v]);
        });
        sfx('chip');
        paint();
      },
    },
    'Double',
  );
  function paint() {
    els.forEach((e, k) => {
      e.querySelector('.stk')?.remove();
      const v = cents((bets.get(k) || 0) + (set[k] || 0));
      if (v)
        e.append(h('span.stk' + (bets.has(k) ? '' : '.set'), h('img', { src: chipFor(v), alt: '' }), h('b', short(v))));
    });
    const t = total();
    out.textContent = amt(t);
    clear.disabled = undo.disabled = more.disabled = locked || !log.length;
    if (!locked) c.main('Bet', { disabled: !t });
  }
  const add = k => {
    if (locked) return;
    const v = c.bet();
    if (total() + v > c.max) return c.say(`The most you can bet here is ${amt(c.max)}`);
    if (total() + v > c.funds()) return c.broke();
    els.forEach(e => e.classList.remove('won'));
    bets.set(k, cents((bets.get(k) || 0) + v));
    log.push([k, v]);
    sfx('chip');
    paint();
  };
  return {
    bets,
    total,
    /** The bets as the rules want them: whole cents on each spot. */
    params: () => ({ bets: Object.fromEntries([...bets].map(([k, v]) => [k, Math.round(v * 100)])) }),
    paint,
    /** Shows what has already been bet, and takes the loose chips off. */
    settle(placed) {
      set = placed;
      bets.clear();
      log = [];
      paint();
    },
    /** Puts a whole layout of loose chips down at once. */
    load(all) {
      const sum = cents(Object.values(all).reduce((a, v) => a + v, 0));
      if (sum > c.max || sum > c.funds()) return c.broke();
      bets.clear();
      log = Object.entries(all);
      log.forEach(([k, v]) => bets.set(k, v));
      sfx('chip');
      paint();
    },
    get loose() {
      return log.length > 0;
    },
    spot(k, tag, attrs, ...kids) {
      const e = h(tag, { type: 'button', ...attrs, onclick: () => add(k) }, kids);
      els.set(k, e);
      return e;
    },
    opts: [h('div.f', h('span', 'Total bet', out)), h('div.three', undo, more, clear)],
    lock(on) {
      locked = on;
      els.forEach(e => {
        e.disabled = on;
      });
      paint();
    },
    mark: f => els.forEach((e, k) => e.classList.toggle('won', f(k))),
  };
}
