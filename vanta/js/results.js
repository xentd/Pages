/* What a table has been landing on: a road for baccarat, numbers and shares for roulette. */
import { REDS } from './core/engine.js';
import { h, fill } from './ui.js';

const hue = n => (n === 0 ? 'g' : REDS.has(n) ? 'r' : 'k');
const HANDS = [
  ['player', 'Player', 'p'],
  ['tie', 'Tie', 't'],
  ['banker', 'Banker', 'b'],
];
const KEPT = 60;
/** What each solo table has landed on since the page was opened, newest first. */
const seen = {};

const share = (parts, all) =>
  h(
    'div.shares',
    parts.map(([name, cls, n]) =>
      h(
        'div.' + cls,
        { style: `flex-grow:${Math.max(n, all * 0.12)}` },
        h('b', `${Math.round((n / all) * 100)}%`),
        h('span', name),
      ),
    ),
  );

/** `list` is newest first. Give `key` instead for a solo table, and add to it as rounds finish. */
export function results(kind, key) {
  const body = h('div.past-b');
  const el = h('section.results', { 'aria-label': 'Past results' }, h('h2', 'Past results'), body);
  let list = [];
  const paint = () => {
    const all = list.length;
    if (!all) return fill(body, h('p.mute', 'Results show up here as you play.'));
    const count = f => list.filter(f).length;
    fill(
      body,
      kind === 'roulette'
        ? [
            share(
              [
                ['Red', 'r', count(n => REDS.has(n))],
                ['Zero', 'g', count(n => n === 0)],
                ['Black', 'k', count(n => n && !REDS.has(n))],
              ],
              all,
            ),
            h(
              'ol.balls',
              list.map(n => h('li.' + hue(n), String(n))),
            ),
          ]
        : [
            share(
              HANDS.map(([k, name, cls]) => [name, cls, count(x => x === k)]),
              all,
            ),
            // six to a column, oldest first, the way baccarat rooms keep score
            h(
              'ol.beads',
              [...list].reverse().map(x => {
                const [, name, cls] = HANDS.find(q => q[0] === x);
                return h('li.' + cls, { title: name, 'aria-label': name }, name[0]);
              }),
            ),
          ],
      h(
        'p.mute',
        `The last ${all === 1 ? 'result' : `${all} results`}, newest ${kind === 'roulette' ? 'first' : 'last'}. Every round is separate, so they don’t change what comes next.`,
      ),
    );
  };
  const set = x => {
    list = x.slice(0, KEPT);
    paint();
  };
  set(seen[key] || []);
  return {
    el,
    set,
    add(x) {
      set([x, ...list]);
      if (key) seen[key] = list;
    },
  };
}
