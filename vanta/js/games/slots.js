/* The slots. The whole spin is already decided when the reels start, so all this does is show it.
   Two house rules: nothing is added to look like a near miss, and a spin that pays back less than it cost is never
   dressed up as a win. */
import { SLOTS } from '../core/slots.js';
import { h, fill, times, calm } from '../ui.js';
import { sfx, loop } from '../sound.js';

const NAMES = {
  wild: 'Vanta wild',
  seven: 'Seven',
  bar: 'Gold bars',
  bell: 'Bell',
  melon: 'Melon',
  plum: 'Plum',
  lemon: 'Lemon',
  cherry: 'Cherry',
  door: 'Vault door',
  diamond: 'Diamond',
  gold: 'Gold bars',
  cash: 'Cash',
  watch: 'Watch',
  ruby: 'Ruby',
  emerald: 'Emerald',
  sapphire: 'Sapphire',
  amber: 'Amber',
  pearl: 'Pearl',
  ray: 'Manta ray',
  jelly: 'Jellyfish',
  seahorse: 'Seahorse',
  turtle: 'Turtle',
  coral: 'Coral',
  shell: 'Shell',
  star: 'Starfish',
  kelp: 'Kelp',
};
const pic = (id, sym) => `img/s-${id}-${sym}.webp`;
const total = wins => wins.reduce((a, w) => a + w.pay, 0);
const both = wins => wins.flatMap(w => w.cells);

/** The pay table, in multiples of the bet. */
function paytable(id) {
  const S = SLOTS[id];
  const k = S.kind === 'lines' ? 1 / S.lines.length : S.kind === 'sevens' ? 1 / S.lines.length : 1;
  const say = v => times(v * k);
  const heads = S.kind === 'sevens' ? ['A line'] : S.kind === 'lines' ? ['3', '4', '5'] : ['8 to 9', '10 to 11', '12+'];
  return h(
    'div.paytable',
    S.symbols
      .filter(x => S.pays[x])
      .map(x =>
        h(
          'div.pay',
          h('img', { src: pic(id, x), alt: '', loading: 'lazy' }),
          h(
            'div',
            h('b', NAMES[x]),
            [S.pays[x]].flat().map((v, i) => h('span', h('small', heads[i]), say(v))),
          ),
        ),
      ),
    S.scatter &&
      h(
        'div.pay.wide',
        h('img', { src: pic(id, S.scatter), alt: '', loading: 'lazy' }),
        h(
          'div',
          h('b', NAMES[S.scatter]),
          h('p', `${S.free.need} or more anywhere: ${S.free.spins} free ${id === 'abyss' ? 'drops' : 'spins'}`),
        ),
      ),
  );
}

function create(id, look) {
  const S = SLOTS[id];
  return c => {
    const stage = c.view({ fov: 22, shadow: 2, key: 0.6 });
    const R = c.V.reels(stage, {
      art: Object.fromEntries(S.symbols.map(x => [x, pic(id, x)])),
      cols: S.reels,
      rows: S.rows,
      sfx,
      colour: look.light,
      size: look.size,
    });
    const plaque = h('div.plaque', { 'aria-live': 'polite' });
    const side =
      S.depth &&
      h(
        'ol.depth',
        { 'aria-hidden': 'true' },
        S.depth.map(d => h('li', `${d}×`)),
      );
    const reelsBox = h('div.reels', h('div.window', stage.el), side);
    c.scene.append(
      h('div.lay.slot.' + id, h('div.slotbox', { style: `--cols:${S.reels};--rows:${S.rows}` }, reelsBox, plaque)),
    );
    const say = (...x) => fill(plaque, ...x);
    const rest = () => say(h('span', look.rest));
    const deep = n =>
      side && [...side.children].forEach((e, i) => ((e.className = i === n ? 'on' : i < n ? 'was' : ''), 0));
    rest();
    deep(0);
    R.set(look.first);
    if (id === 'abyss') stage.on(dt => !calm() && Math.random() < dt * 1.4 && R.bubbles(1));

    const show = {
      /** Counts the money up on the plaque. */
      async pay(r, from, to, ms = 420) {
        const money = v => c.money(c.worth(r, v));
        await stage.tween(
          ms,
          t => say(h('span', look.paid), h('b', money(from + (to - from) * t))),
          t => t,
        );
      },
      async screen(r, s, sofar, k) {
        const mult = s.mult || 1;
        if (!s.wins.length) return sofar;
        const won = total(s.wins) * mult * (s.wheel || 1);
        await R.light(both(s.wins), {
          line: s.wins.length === 1 && s.wins[0].line != null ? S.lines[s.wins[0].line] : null,
        });
        sfx('gem', Math.min(10, 1 + s.wins.length + k));
        if (s.wheel) await dial(S.wheel, s.wheel, 'Full screen');
        await show.pay(r, sofar, sofar + won, s.wins.length > 1 || won > 3 ? 620 : 380);
        if (s.wins.length > 1 && !c.auto && !c.fast)
          for (const w of s.wins.slice(0, 4)) {
            if (c.dead) break;
            await R.light(w.cells, { line: S.lines?.[w.line], burst: false });
            await c.sleep(260);
          }
        await c.sleep(180);
        return sofar + won;
      },
    };
    /** A strip of multipliers that slows to a stop on the one that was drawn. */
    async function dial(options, value, title) {
      const list = options.map(o => o[0]);
      const n = 14;
      const roll = Array.from({ length: n }, (_, i) => list[(i + ((Math.random() * 3) | 0)) % list.length]);
      roll[n - 1] = value;
      const track = h(
        'div',
        roll.map(v => h('span', `${v}×`)),
      );
      const box = h(
        'div.dial',
        { role: 'status' },
        h('small', title),
        h('div.dialw', track),
        h('p.sr', `${value} times`),
      );
      c.scene.append(box);
      let at = -1;
      await stage.tween(
        1100,
        t => {
          track.style.transform = `translateY(${(-(n - 1) * t * 100) / n}%)`;
          const k = Math.round((n - 1) * t);
          if (k !== at) sfx('tick', (at = k) / n);
        },
        t => 1 - (1 - t) ** 3,
      );
      box.classList.add('on');
      sfx(value >= 10 ? 'big' : 'coinland');
      await c.sleep(620);
      box.remove();
    }
    async function banner(big, small, ms = 1500) {
      const box = h('div.banner2', { role: 'status', onclick: () => box.remove() }, h('b', big), h('span', small));
      c.scene.append(box);
      sfx('rankup');
      stage.coins(24);
      await c.sleep(ms);
      box.remove();
    }

    // ---- one screen of each kind ----
    const doors = grid => grid.map(col => col.filter(x => x === S.scatter).length);
    async function linesScreen(r, s, sofar, k) {
      const d = S.scatter ? doors(s.grid) : null;
      if (s.mult) await dial(S.dial, s.mult, 'This spin pays');
      await R.spin(s.grid, {
        strips: S.strips,
        slow: i => !!d && !c.fast && !c.auto && d.slice(0, i).reduce((a, b) => a + b, 0) >= S.free.need - 1,
        landed: i => d?.[i] && sfx('coinland'),
      });
      return show.screen(r, s, sofar, k);
    }
    async function fallScreen(r, s, sofar) {
      deep(Math.min(s.deep, S.depth.length - 1));
      await R.drop(s.grid);
      let at = s.deep;
      for (const f of s.falls) {
        await R.light(both(f.wins));
        const won = total(f.wins) * f.mult;
        await show.pay(r, sofar, sofar + won, 420);
        sofar += won;
        await c.sleep(140);
        await R.fall(both(f.wins), f.fresh, look.light);
        at = Math.min(at + 1, S.depth.length - 1);
        deep(at);
        R.bubbles(10);
      }
      return sofar;
    }

    c.main(look.verb);
    return {
      async primary() {
        const r = await c.open({});
        if (!r) return null;
        c.lock(true);
        c.main(look.verbing, { disabled: true });
        say(h('span', 'Good luck'));
        sfx('bet');
        await R.ready;
        const { screens } = r.view;
        let sofar = 0;
        const hum = calm() ? null : loop('roll');
        hum?.set(0.7, 0.16);
        const first = screens[0];
        if (S.kind === 'falls') sofar = await fallScreen(r, first, 0);
        else {
          sofar = await linesScreen(r, first, 0, 0);
          if (first.respin != null && screens[1]) {
            say(h('span', 'Two reels match'), h('b', 'Respin'));
            sfx('rise');
            await c.sleep(420);
            await R.spin(screens[1].grid, { strips: S.strips, only: first.respin });
            sofar = await show.screen(r, screens[1], sofar, 2);
          }
        }
        hum?.stop();
        if (first.gift && !c.dead) {
          await R.light(
            first.grid.flatMap((col, a) =>
              col.flatMap((x, b) => ((S.kind === 'falls' ? R.grid[a][b] : x) === S.scatter ? [[a, b]] : [])),
            ),
          );
          await show.pay(r, sofar, sofar + first.gift);
          sofar += first.gift;
          const free = screens.length - 1;
          stage.host.classList.add('free');
          await banner(`${S.free.spins} free ${look.free}`, look.freeText);
          for (let i = 1; i <= free && !c.dead; i++) {
            const s = screens[i];
            const left = () =>
              say(
                h('span', `Free ${look.free.slice(0, -1)} ${i} of ${s.left + i}`),
                h('b', c.money(c.worth(r, sofar))),
              );
            left();
            sofar = S.kind === 'falls' ? await fallScreen(r, s, sofar) : await linesScreen(r, s, sofar, 1);
            if (s.more) await banner(`${s.more} more`, `${s.left} left to play`, 1000);
            await c.sleep(c.fast ? 100 : 260);
          }
          stage.host.classList.remove('free');
        }
        const ended = r.pay;
        const rec = c.finish(r);
        if (ended)
          say(
            h('span', first.gift ? 'The whole spin paid' : 'Paid'),
            h('b', c.money(ended)),
            h('small', times(ended / r.bet)),
          );
        else say(h('span', 'No win this time'));
        deep(0);
        c.lock(false);
        c.main(look.verb);
        return rec;
      },
      destroy: () => R.kill(),
    };
  };
}
const make = (id, name, look, how) => ({
  id,
  name,
  slot: true,
  fresh: true,
  edge: look.edge,
  rtp: look.rtp,
  glow: look.glow,
  auto: true,
  size: 'slot',
  how,
  paytable: () => paytable(id),
  replay: () => 'Open one of your own bets on this slot to replay it',
  create: create(id, look),
});

export const sevens = make(
  'sevens',
  'Ember Sevens',
  {
    glow: '#e8451c',
    edge: '3.6%',
    rtp: '96.4%',
    light: '#ffb45a',
    rest: 'Five lines. Every win pays more than the bet',
    paid: 'Paid',
    verb: 'Spin',
    verbing: 'Spinning',
    first: [
      ['bell', 'seven', 'cherry'],
      ['plum', 'seven', 'bar'],
      ['melon', 'seven', 'bell'],
    ],
  },
  [
    'Three matching symbols on any of the five lines pay. The Vanta wild stands in for anything.',
    'If two reels fill with the same symbol and nothing has won, the third reel spins again for free.',
    'Fill all nine places with one symbol and the win is multiplied by 2, 3, 5 or 10.',
    'Every win on this slot pays at least 1.6 times the bet.',
  ],
);
export const vault = make(
  'vault',
  'Midnight Vault',
  {
    glow: '#2456c9',
    edge: '3.5%',
    rtp: '96.5%',
    light: '#ffd27a',
    rest: 'Three vault doors open ten free spins',
    paid: 'Paid',
    verb: 'Spin',
    verbing: 'Spinning',
    free: 'spins',
    freeText: 'The dial sets what each spin is worth, from 3× to 25×',
    first: [
      ['ruby', 'gold', 'amber'],
      ['cash', 'diamond', 'emerald'],
      ['watch', 'wild', 'door'],
      ['sapphire', 'diamond', 'gold'],
      ['amber', 'cash', 'ruby'],
    ],
  },
  [
    'Three or more matching symbols from the left pay on any of the twenty lines.',
    'The Vanta wild stands in for everything except the vault door.',
    'Three doors anywhere start ten free spins. Each one has its own multiplier: 3×, 5×, 10× or 25×.',
    'Three more doors during free spins add five, up to fifty in all. The most a spin can pay is 5,000×.',
  ],
);
export const abyss = make(
  'abyss',
  'Abyss',
  {
    glow: '#0b7fa8',
    edge: '3.6%',
    rtp: '96.4%',
    light: '#7ff0ff',
    rest: 'Eight alike anywhere win. Each fall pays more',
    paid: 'Paid',
    verb: 'Drop',
    verbing: 'Falling',
    free: 'drops',
    freeText: 'You never come back up, so the multiplier only climbs',
    first: [
      ['kelp', 'star', 'ray', 'shell', 'coral'],
      ['turtle', 'jelly', 'star', 'kelp', 'shell'],
      ['coral', 'pearl', 'seahorse', 'star', 'kelp'],
      ['shell', 'turtle', 'jelly', 'coral', 'star'],
      ['star', 'kelp', 'coral', 'ray', 'turtle'],
      ['seahorse', 'shell', 'kelp', 'star', 'jelly'],
    ],
  },
  [
    'There are no lines. Eight or more of the same symbol anywhere pay.',
    'Winning symbols sink and new ones fall in. Every fall takes you deeper: 1×, 2×, 3×, 5×, 8×, 15×, then 25×.',
    'Four pearls start ten free drops, and in those you never come back up.',
    'Three pearls during free drops add five, up to fifty in all. The most a drop can pay is 5,000×.',
  ],
);
