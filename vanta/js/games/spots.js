// Chips on a betting layout, shared by roulette and baccarat.
import { cents } from '../store.js';
import { h, amt, short } from '../ui.js';
import { sfx } from '../sound.js';
const colour = v => (v >= 5000 ? 'gold' : v >= 1000 ? 'purple' : v >= 500 ? 'green' : v >= 100 ? 'red' : 'blue');
export const chipFor = v => `img/chip-${colour(v)}.webp`;
export function spots(c, onchange) {
  const bets = new Map(),
    els = new Map(),
    out = h('b');
  let log = [],
    locked = false;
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
  function paint() {
    els.forEach((e, k) => {
      e.querySelector('.stk')?.remove();
      if (bets.has(k))
        e.append(h('span.stk', h('img', { src: chipFor(bets.get(k)), alt: '' }), h('b', short(bets.get(k)))));
    });
    const t = total();
    out.textContent = amt(t);
    clear.disabled = undo.disabled = locked || !log.length;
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
    paint,
    spot(k, tag, attrs, ...kids) {
      const e = h(tag, { type: 'button', ...attrs, onclick: () => add(k) }, kids);
      els.set(k, e);
      return e;
    },
    opts: [h('div.f', h('span', 'Total bet', out)), h('div.two', undo, clear)],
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
