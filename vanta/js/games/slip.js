/* Night Race's bet slip: what's been picked, the stake on each, and what it could return. */
import { h, fill, icon } from '../ui.js';
import { sfx } from '../sound.js';
const MOST = 12;
/** o: { price(id), most(ids): the highest total price that can all win at once, describe(id) -> [title, detail], changed(), go: button text } */
export function slip(c, o) {
  let picks = [];
  let locked = false;
  const list = h('ul.sl-list');
  const sums = h('div.sl-sum', { 'aria-live': 'polite' });
  const cents = x => Math.round(x * 100);
  const s = {
    done: false, // true while a finished event is still on screen
    el: h('div.f.slip', list, sums),
    has: id => picks.includes(id),
    get count() {
      return picks.length;
    },
    get first() {
      return picks[0];
    },
    /** The bets as the server wants them: { id: cents }. */
    bets: () => Object.fromEntries(picks.map(id => [id, cents(c.bet())])),
    total: () => (Object.values(s.bets()).reduce((a, v) => a + v, 0) || 0) / 100,
    toggle(id) {
      if (locked) return;
      if (s.has(id)) picks = picks.filter(q => q !== id);
      else if (picks.length >= MOST) return c.say(`A slip holds up to ${MOST} bets`);
      else picks.push(id);
      sfx('chip');
      paint();
    },
    clear() {
      picks = [];
      paint();
    },
    lock(on) {
      locked = on;
      list.querySelectorAll('button').forEach(b => (b.disabled = on));
    },
    /** Marks each line as won or lost. `one` says whether a single pick came in. */
    result(one) {
      [...list.children].forEach((li, i) => picks[i] && li.classList.add(one(picks[i]) ? 'won' : 'lost'));
    },
    paint,
  };
  function paint() {
    fill(
      list,
      picks.length
        ? picks.map(id => {
            const [title, detail] = o.describe(id);
            return h(
              'li',
              h('div', h('b', title), h('small', detail)),
              h('strong', o.price(id).toFixed(2)),
              h(
                'button.ib',
                { type: 'button', 'aria-label': `Remove ${title}`, disabled: locked, onclick: () => s.toggle(id) },
                icon('close'),
              ),
            );
          })
        : h('li.empty', o.empty),
    );
    const back = o.most(picks) * c.bet();
    fill(
      sums,
      picks.length > 0 && [
        h('div', h('span', 'Total stake'), h('b', c.money(s.total()))),
        h(
          'div',
          h('span', picks.length > 1 ? 'Most it can return' : 'Return if it wins'),
          h('b', c.money(Math.floor(back * 100 + 1e-6) / 100)),
        ),
      ],
    );
    s.ready = picks.length > 0;
    if (!locked && !s.done) c.main(o.go, { disabled: !s.ready });
    o.changed?.();
  }
  return s;
}
