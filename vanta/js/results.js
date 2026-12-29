/* What a table has been landing on: numbers for roulette and Sic Bo, a road for the card tables, and shares for them all. */
import { REDS } from './core/engine.js';
import { h, fill } from './ui.js';

const hue = n => (n === 0 ? 'g' : REDS.has(n) ? 'r' : 'k');
/** How each kind of table keeps score. `parts` are the shares along the top: [name, colour, which results count]. */
const KINDS = {
  roulette: {
    parts: [
      ['Red', 'r', n => REDS.has(n)],
      ['Zero', 'g', n => n === 0],
      ['Black', 'k', n => n && !REDS.has(n)],
    ],
    ball: n => [n, hue(n)],
  },
  sicbo: {
    parts: [
      ['Small', 'p', x => x[1] === 'small'],
      ['Triple', 't', x => x[1] === 'triple'],
      ['Big', 'r', x => x[1] === 'big'],
    ],
    ball: ([n, kind]) => [n, { small: 'p', triple: 't', big: 'r' }[kind]],
  },
  baccarat: {
    parts: [
      ['Player', 'p', x => x === 'player'],
      ['Tie', 't', x => x === 'tie'],
      ['Banker', 'b', x => x === 'banker'],
    ],
  },
  dragontiger: {
    parts: [
      ['Dragon', 'r', x => x === 'dragon'],
      ['Tie', 't', x => x === 'tie'],
      ['Tiger', 'o', x => x === 'tiger'],
    ],
  },
};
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
    const { parts, ball } = KINDS[kind];
    fill(
      body,
      share(
        parts.map(([name, cls, is]) => [name, cls, list.filter(is).length]),
        all,
      ),
      ball
        ? h(
            'ol.balls',
            list.map(x => {
              const [n, cls] = ball(x);
              return h('li.' + cls, String(n));
            }),
          )
        : // six to a column, oldest first, the way baccarat rooms keep score
          h(
            'ol.beads',
            [...list].reverse().map(x => {
              const [name, cls] = parts.find(q => q[2](x));
              return h('li.' + cls, { title: name, 'aria-label': name }, name === 'Tiger' ? 'G' : name[0]);
            }),
          ),
      h(
        'p.mute',
        `The last ${all === 1 ? 'result' : `${all} results`}, newest ${ball ? 'first' : 'last'}. Every round is separate, so they don’t change what comes next.`,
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
