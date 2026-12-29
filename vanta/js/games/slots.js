/* The slots. The whole spin is already decided when the reels start, so all this does is show it.
   Two house rules: nothing is added to look like a near miss, and a spin that pays back less than it cost is never
   dressed up as a win. */
import { SLOTS } from '../core/slots.js';
import { heatOf, waysOf } from '../core/slots-more.js';
import { orbOf } from '../core/slots-new.js';
import { payout } from '../core/games.js';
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
  torii: 'Shrine gate',
  fox: 'Fox mask',
  koi: 'Koi',
  fan: 'Fan',
  lantern: 'Lantern',
  umbrella: 'Umbrella',
  teapot: 'Teapot',
  blossom: 'Blossom',
  leaf: 'Maple leaf',
  box: 'Strongbox',
  train: 'Train',
  dynamite: 'Dynamite',
  hat: 'Hat',
  badge: 'Badge',
  lamp: 'Lamp',
  shoe: 'Horseshoe',
  boot: 'Boot',
  cactus: 'Cactus',
  egg: 'Dragon egg',
  dragon: 'Dragon',
  crown: 'Crown',
  chalice: 'Chalice',
  shield: 'Shield',
  ring: 'Ring',
  potion: 'Potion',
  scroll: 'Scroll',
  ice: 'Ice',
  mask: 'Golden mask',
  falcon: 'Falcon',
  scarab: 'Scarab',
  ankh: 'Ankh',
  cobra: 'Cobra',
  lotus: 'Lotus',
  jar: 'Canopic jar',
  eye: 'Eye',
  raven: 'Raven',
  hammer: 'Hammer',
  helm: 'Winged helm',
  horn: 'Horn',
  axe: 'Axe',
  red: 'Red stone',
  green: 'Green stone',
  violet: 'Violet stone',
};
const nameOf = (id, sym) => (id === 'tomb' && sym === 'wild' ? 'Book' : NAMES[sym]);
const pic = (id, sym) => `img/s-${id}-${sym}.webp`;
const total = wins => wins.reduce((a, w) => a + w.pay, 0);
const both = wins => wins.flatMap(w => w.cells);

const LINED = new Set(['lines', 'sevens', 'hold', 'book']);
const HEADS = {
  sevens: ['A line'],
  lines: ['3', '4', '5'],
  book: ['3', '4', '5'],
  hold: ['3', '4', '5'],
  falls: ['8 to 9', '10 to 11', '12+'],
  ways: ['3', '4', '5', '6'],
  cluster: ['5', '8', '10', '12', '15+'],
};
const SHOWN = { cluster: [0, 3, 5, 7, 10] };
const trigger = (id, S) =>
  ({
    book: () => `Stands in for everything. ${S.free.need} or more anywhere: ${S.free.spins} free spins`,
    hold: () => `${S.hold.need} or more anywhere: the hold starts, with ${S.hold.goes} goes`,
    cluster: () => `${S.free.need} or more anywhere: ${S.free.spins[0]} free spins, or more for extra gates`,
  })[S.kind]?.() || `${S.free.need} or more anywhere: ${S.free.spins} free ${id === 'abyss' ? 'drops' : 'spins'}`;

/** The pay table, in multiples of the bet. */
function paytable(id) {
  const S = SLOTS[id];
  const k = LINED.has(S.kind) ? 1 / S.lines.length : 1;
  const say = v => (v * k < 0.1 ? `${+(v * k).toFixed(3)}×` : times(v * k));
  const heads = HEADS[S.kind];
  return h(
    'div.paytable',
    S.symbols
      .filter(x => S.pays[x] && x !== S.scatter)
      .map(x => {
        const all = [S.pays[x]].flat();
        return h(
          'div.pay',
          h('img', { src: pic(id, x), alt: '', loading: 'lazy' }),
          h(
            'div',
            h('b', nameOf(id, x)),
            (SHOWN[S.kind] || all.map((_, i) => i)).map((at, i) => h('span', h('small', heads[i]), say(all[at]))),
          ),
        );
      }),
    S.scatter &&
      h(
        'div.pay.wide',
        h('img', { src: pic(id, S.scatter), alt: '', loading: 'lazy' }),
        h('div', h('b', nameOf(id, S.scatter)), h('p', trigger(id, S))),
      ),
  );
}

function create(id, look) {
  const S = SLOTS[id];
  const falling = S.kind === 'falls' || S.kind === 'cluster' || S.kind === 'ways';
  const high = S.kind === 'ways' ? 5 : S.rows;
  return c => {
    const stage = c.view({ fov: 22, shadow: 2, key: 0.6 });
    const R = c.V.reels(stage, {
      art: Object.fromEntries(S.symbols.map(x => [x, pic(id, x)])),
      cols: S.reels,
      rows: S.rows,
      high,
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
    // the board under the symbols (squares that heat up) and the labels over them
    const place = (a, b) => `left:${((a + 0.5) * 100) / S.reels}%;top:${((b + 0.5) * 100) / S.rows}%`;
    const squares =
      (S.kind === 'cluster' || S.kind === 'hold') &&
      Array.from({ length: S.reels }, (_, a) =>
        Array.from({ length: S.rows }, (_, b) => h('i', { style: place(a, b) })),
      );
    const under = squares && h('div.r-under', { 'aria-hidden': 'true' }, squares.flat());
    const hot =
      S.kind === 'cluster'
        ? Array.from({ length: S.reels }, (_, a) =>
            Array.from({ length: S.rows }, (_, b) => h('s', { style: place(a, b) })),
          )
        : [];
    const over = h('div.r-over', { 'aria-hidden': 'true' }, hot.flat());
    const meter =
      (S.kind === 'ways' || S.kind === 'hold' || S.kind === 'book' || id === 'storm') &&
      h('div.meter', { 'aria-hidden': 'true' });
    const reelsBox = h('div.reels', h('div.window', under, stage.el, over), side, meter);
    c.scene.append(
      h('div.lay.slot.' + id, h('div.slotbox', { style: `--cols:${S.reels};--rows:${high}` }, reelsBox, plaque)),
    );
    let price = 1; // a bought feature costs this many bets, and pays in bets
    const worth = (r, mult) => payout(Math.round(r.first * 100) / price, mult) / 100;
    const say = (...x) => fill(plaque, ...x);
    const rest = () => say(h('span', look.rest));
    const deep = n =>
      side && [...side.children].forEach((e, i) => ((e.className = i === n ? 'on' : i < n ? 'was' : ''), 0));
    rest();
    deep(0);
    R.set(look.first);
    if (look.air) {
      let owed = 0;
      stage.on(dt => {
        if (calm()) return;
        owed += dt * look.air.rate * (stage.host.classList.contains('free') ? 3 : 1);
        while (owed > 1) {
          owed--;
          id === 'abyss' ? R.bubbles(1) : R.drift(1, look.air);
        }
      });
    }

    // ---- what each kind adds around the reels ----
    const heat = grid =>
      squares &&
      squares.forEach((col, a) =>
        col.forEach((e, b) => {
          const n = grid ? grid[a][b] : 0;
          e.className = n ? 'm' + Math.min(8, n) : '';
          const tag = hot[a]?.[b];
          if (!tag) return;
          tag.textContent = n > 1 ? `${heatOf(n)}×` : '';
          tag.className = n > 4 ? 'top' : '';
        }),
      );
    const ways = (grid, mult = 1) =>
      S.kind === 'ways' &&
      fill(
        meter,
        h('span', h('b', waysOf(grid).toLocaleString('en-GB')), ' ways'),
        h('span.x' + (mult > 1 ? '.on' : ''), `${mult}×`),
      );
    const prizes = () => {
      if (S.kind !== 'hold') return;
      const list = [['Grand', S.hold.grand], ...Object.entries(S.hold.names).map(([v, n]) => [n, +v])];
      list.sort((a, b) => b[1] - a[1]);
      fill(
        meter,
        list.map(([n, v]) => h('span.' + n.toLowerCase(), h('small', n), h('b', c.money(c.bet() * v)))),
      );
    };
    ways(look.first);
    prizes();
    /** The symbol the book opened on, which fills its reels in the free spins. */
    const openPage = page =>
      S.kind === 'book' &&
      fill(
        meter,
        page
          ? h('span.page', h('img', { src: pic(id, page), alt: '' }), h('b', nameOf(id, page)), ' fills its reels')
          : h('span.page', h('img', { src: pic(id, S.scatter), alt: '' }), 'Three books open 10 free spins'),
      );
    /** What the orbs of these free spins have added up to so far. */
    const thunder = n =>
      id === 'storm' &&
      fill(meter, h('span', n ? 'Thunder' : 'Orbs multiply the win'), h('span.x' + (n ? '.on' : ''), `${n || 1}×`));
    openPage();
    thunder(0);
    /** A label that floats up from a win. */
    const float = (cells, text, big) => {
      if (calm()) return;
      const n = cells.length;
      const x = cells.reduce((a, q) => a + q[0], 0) / n;
      const y = cells.reduce((a, q) => a + (q[1] + 0.5) / (R.grid[q[0]]?.length || S.rows), 0) / n;
      const e = h('b' + (big ? '.big' : ''), { style: `left:${((x + 0.5) * 100) / S.reels}%;top:${y * 100}%` }, text);
      over.append(e);
      setTimeout(() => e.remove(), 1300);
    };

    const show = {
      /** Counts the money up on the plaque. */
      async pay(r, from, to, ms = 420) {
        const money = v => c.money(worth(r, v));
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
            float(w.cells, c.money(worth(r, w.pay * mult)));
            await c.sleep(300);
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
    /** Turns the pages of the book until it stops on the symbol that was drawn. */
    async function turnPages(page) {
      const list = S.symbols.filter(x => x !== S.scatter);
      const face = h('img', { src: pic(id, list[0]), alt: '' });
      const box = h('div.banner2.book', { role: 'status' }, h('span', 'The book opens on'), face, h('b', '\u00a0'));
      c.scene.append(box);
      const n = calm() ? 1 : 16;
      for (let i = 0; i < n && !c.dead; i++) {
        face.src = pic(id, i === n - 1 ? page : list[i % list.length]);
        face.animate?.([{ transform: 'rotateY(70deg)' }, { transform: 'none' }], 70);
        sfx('tick', i / n);
        await c.sleep(50 + i * 9);
      }
      box.lastChild.textContent = nameOf(id, page);
      sfx('big');
      await c.sleep(1100);
      box.remove();
      openPage(page);
    }
    /** What a feature came to, counted up on its own card. */
    async function summary(title, amount, note) {
      const n = h('b', c.money(0));
      const box = h('div.banner2.sum', { role: 'status' }, h('span', title), n, h('small', note));
      c.scene.append(box);
      sfx('cash');
      await stage.tween(
        1100,
        t => (n.textContent = c.money(Math.round(amount * t * 100) / 100)),
        t => 1 - (1 - t) ** 3,
      );
      await c.sleep(900);
      box.remove();
    }

    // ---- one screen of each kind ----
    const seen = grid => grid.map(col => col.filter(x => x === S.scatter).length);
    const strips = S.strips || Array.from({ length: S.reels }, () => look.belt);
    async function linesScreen(r, s, sofar, k) {
      const d = S.scatter ? seen(s.grid) : null;
      const need = S.hold?.need || S.free?.need;
      if (s.mult) await dial(S.dial, s.mult, 'This spin pays');
      await R.spin(s.grid, {
        strips,
        slow: i => !!d && !c.fast && !c.auto && i > 1 && d.slice(0, i).reduce((a, b) => a + b, 0) >= need - 1,
        landed: i => d?.[i] && sfx('coinland'),
      });
      if (s.boxes) tags(r, s.boxes);
      sofar = await show.screen(r, s, sofar, k);
      if (!s.grow || c.dead) return sofar;
      // the page's symbol fills its reels, then pays on all the lines
      const { sym, reels, pay } = s.grow;
      const all = reels.flatMap(a => Array.from({ length: S.rows }, (_, b) => [a, b]));
      const grow = all.filter(([a, b]) => s.grid[a][b] !== sym);
      await c.sleep(160);
      sfx('sweep');
      if (grow.length)
        await R.respin(
          grow,
          grow.map(([a, b]) => [a, b, sym]),
          [sym],
        );
      await R.light(all);
      sfx('gem', 10);
      await show.pay(r, sofar, sofar + pay, 620);
      float(all, c.money(worth(r, pay)), true);
      await c.sleep(420);
      return sofar + pay;
    }
    async function fallScreen(r, s, sofar) {
      deep(Math.min(s.deep, (S.depth?.length || 1) - 1));
      if (S.kind === 'cluster') heat(s.heat);
      ways(s.grid, s.mult);
      await R.drop(s.grid);
      let at = s.deep;
      let k = 0;
      for (const f of s.falls) {
        await R.light(both(f.wins));
        const won = f.wins.reduce((a, w) => a + w.pay * (w.mult || 1), 0) * (f.mult || 1);
        for (const w of f.wins)
          float(
            w.cells,
            [c.money(worth(r, w.pay * (f.mult || 1))), w.mult > 1 && h('i', ` ×${w.mult}`)],
            (w.mult || 1) * w.pay * (f.mult || 1) >= 5,
          );
        if (f.heat) heat(f.heat);
        await show.pay(r, sofar, sofar + won, 420);
        sofar += won;
        await c.sleep(f.wins.some(w => w.mult > 1) ? 420 : 180);
        await R.fall(both(f.wins), f.fresh, look.light);
        k++;
        if (S.depth) deep((at = Math.min(at + 1, S.depth.length - 1)));
        if (S.kind === 'ways' && s.end > s.mult) {
          ways(R.grid, s.mult + k);
          meter.lastChild.animate?.([{ transform: 'scale(1.5)' }, { transform: 'none' }], 260);
          sfx('rise');
        }
        if (id === 'abyss') R.bubbles(10);
      }
      if (s.boost) {
        // the storm breaks: the orbs left on the board add up, and multiply what the falls won
        const orbs = R.grid.flatMap((col, a) => col.flatMap((x, b) => (orbOf(x) ? [[a, b]] : [])));
        const won = s.won / s.boost;
        await R.light(orbs);
        sfx('thunder');
        stage.host.animate?.([{ filter: 'brightness(2.1)' }, { filter: 'none' }], 420);
        thunder(s.boost);
        say(h('span', c.money(worth(r, won))), h('b', `× ${s.boost}`));
        await c.sleep(c.fast ? 260 : 620);
        await show.pay(r, sofar, sofar + s.won - won, 620);
        sofar += s.won - won;
        await c.sleep(200);
      }
      return sofar;
    }

    // ---- Iron Rush: values on the boxes, and the hold ----
    let labels = new Map();
    const wipe = () => {
      labels.forEach(e => e.remove());
      labels = new Map();
    };
    function tags(r, boxes) {
      for (const [a, b, v] of boxes) {
        const name = S.hold.names[v];
        const e = h(
          'em' + (name ? '.' + name.toLowerCase() : ''),
          { style: place(a, b) },
          name && h('small', name),
          c.money(worth(r, v)),
        );
        labels.get(a * 10 + b)?.remove();
        labels.set(a * 10 + b, e);
        over.append(e);
      }
    }
    async function holdScreen(r, first, hold, sofar) {
      await R.light(first.boxes.map(([a, b]) => [a, b]));
      stage.host.classList.add('free');
      await banner('Hold the train', 'Three goes. Every strongbox that lands starts them again');
      await R.lock(first.boxes);
      const on = new Set(first.boxes.map(([a, b]) => a * 10 + b));
      squares.forEach((col, a) => col.forEach((e, b) => (e.className = on.has(a * 10 + b) ? 'held' : 'open')));
      let pot = first.boxes.reduce((a, b) => a + b[2], 0);
      const status = left =>
        say(
          h('span', 'Goes left'),
          h(
            'span.pips',
            Array.from({ length: S.hold.goes }, (_, i) => h('i' + (i < left ? '.on' : ''))),
          ),
          h('b', c.money(worth(r, pot))),
        );
      status(S.hold.goes);
      await c.sleep(300);
      for (const step of hold.steps) {
        if (c.dead) return sofar;
        const open = squares.flatMap((col, a) => col.flatMap((_, b) => (on.has(a * 10 + b) ? [] : [[a, b]])));
        sfx('sweep');
        await R.respin(
          open,
          step.add.map(([a, b, , train]) => [a, b, train ? 'train' : 'box']),
          ['box', 'cactus', 'shoe', 'lamp', 'boot', 'hat'],
        );
        for (const [a, b, v, train] of step.add) {
          on.add(a * 10 + b);
          squares[a][b].className = train ? 'held rail' : 'held';
          if (train) {
            // the train goes round the board and takes a copy of every value on it
            sfx('launch');
            for (const key of labels.keys()) {
              const e = labels.get(key);
              e.animate?.(
                [{ transform: 'translate(-50%,-50%) scale(1.35)' }, { transform: 'translate(-50%,-50%)' }],
                300,
              );
              if (!c.fast) await c.sleep(45);
            }
            stage.coins(18);
          }
          tags(r, [[a, b, v]]);
          pot += v;
          sfx(train ? 'big' : 'coinland');
          await R.pulse(a, b);
        }
        status(step.left);
        await c.sleep(step.add.length ? 260 : 120);
      }
      if (hold.full) await banner('Full board', `The Grand: ${c.money(worth(r, S.hold.grand))}`, 2200);
      await summary('The hold paid', worth(r, hold.pot), `${on.size} of 15 places filled`);
      stage.host.classList.remove('free');
      heat(null);
      return sofar + hold.pot;
    }

    async function run(buying) {
      price = buying ? S.buy : 1;
      const r = await c.open(buying ? { buy: true } : {}, c.bet() * price);
      if (!r) return null;
      c.lock(true);
      c.hurry = false;
      c.main(look.verbing, { disabled: true });
      say(h('span', buying ? 'Feature bought' : 'Good luck'));
      sfx('bet');
      wipe();
      heat(null);
      await R.ready;
      const { screens, hold } = r.view;
      let sofar = 0;
      const hum = calm() ? null : loop('roll');
      hum?.set(0.7, 0.16);
      const first = screens[0];
      const skip = first.bought && S.kind !== 'hold'; // a bought feature has no first screen
      if (falling && !skip) sofar = await fallScreen(r, first, 0);
      else if (!skip) {
        sofar = await linesScreen(r, first, 0, 0);
        if (first.respin != null && screens[1]) {
          say(h('span', 'Two reels match'), h('b', 'Respin'));
          sfx('rise');
          await c.sleep(420);
          await R.spin(screens[1].grid, { strips, only: first.respin });
          sofar = await show.screen(r, screens[1], sofar, 2);
        }
      }
      hum?.stop();
      if (hold && !c.dead) sofar = await holdScreen(r, first, hold, sofar);
      const free = first.respin != null ? 0 : screens.length - 1;
      if (free && !c.dead) {
        if (!first.bought) {
          await R.light(R.grid.flatMap((col, a) => col.flatMap((x, b) => (x === S.scatter ? [[a, b]] : []))));
          if (first.gift) {
            await show.pay(r, sofar, sofar + first.gift);
            sofar += first.gift;
          } else await c.sleep(700);
        }
        const before = sofar;
        stage.host.classList.add('free');
        if (first.page) await turnPages(first.page);
        await banner(`${first.spins || S.free.spins} free ${look.free}`, look.freeText);
        for (let i = 1; i <= free && !c.dead; i++) {
          const s = screens[i];
          say(h('span', `Free ${look.free.slice(0, -1)} ${i} of ${s.left + i}`), h('b', c.money(worth(r, sofar))));
          sofar = falling ? await fallScreen(r, s, sofar) : await linesScreen(r, s, sofar, 1);
          if (s.more) await banner(`${s.more} more`, `${s.left} left to play`, 1000);
          await c.sleep(c.fast ? 100 : 260);
        }
        if (!c.dead) await summary(`Free ${look.free} paid`, worth(r, sofar - before), `Over ${free} ${look.free}`);
        stage.host.classList.remove('free');
        openPage();
        thunder(0);
      }
      c.hurry = false;
      const ended = r.pay;
      const rec = c.finish(r);
      if (ended)
        say(
          h('span', free || hold ? 'The whole spin paid' : 'Paid'),
          h('b', c.money(ended)),
          h('small', times(ended / r.bet)),
        );
      else say(h('span', 'No win this time'));
      deep(0);
      c.lock(false);
      c.main(look.verb);
      price = 1;
      return rec;
    }
    // a tap on the reels hurries things along, where faster play is allowed
    c.scene.addEventListener('click', () => (c.hurry = true));

    // ---- buying the feature ----
    const cost = h('b');
    const buyBtn =
      S.buy &&
      c.policy.buy &&
      h('button.buyf', { type: 'button', onclick: () => offer() }, h('span', 'Buy ', look.buys), cost);
    const priced = () => {
      if (buyBtn) cost.textContent = c.money(c.bet() * S.buy);
      prizes();
    };
    function offer() {
      if (c.scene.querySelector('.offer')) return;
      const shut = () => {
        box.remove();
        buyBtn.focus({ preventScroll: true });
      };
      const yes = h(
        'button.btn.white',
        {
          type: 'button',
          onclick: () => {
            box.remove();
            run(true);
          },
        },
        `Buy for ${c.money(c.bet() * S.buy)}`,
      );
      const box = h(
        'div.banner2.offer',
        {
          role: 'dialog',
          'aria-label': `Buy ${look.buys}`,
          onclick: e => e.stopPropagation(),
          onkeydown: e => e.key === 'Escape' && shut(),
        },
        h('b', `Buy ${look.buys}`),
        h(
          'span',
          `${look.buyText} It costs ${S.buy} bets and returns ${look.buyRtp} on average, so most buys pay back less than they cost.`,
        ),
        h('div', yes, h('button.btn', { type: 'button', onclick: shut }, 'Cancel')),
      );
      c.scene.append(box);
      yes.focus({ preventScroll: true });
    }
    priced();

    c.main(look.verb);
    return {
      opts: buyBtn || null,
      bet: priced,
      lock: on => buyBtn && (buyBtn.disabled = on),
      primary: () => {
        c.scene.querySelector('.offer')?.remove();
        return run(false);
      },
      destroy: () => R.kill(),
    };
  };
}
const make = (id, name, look, how) => ({
  id,
  name,
  slot: true,
  fresh: ['tomb', 'storm'].includes(id),
  edge: look.edge,
  rtp: look.rtp,
  glow: look.glow,
  auto: true,
  size: 'slot',
  how,
  paytable: () => paytable(id),
  facts: [
    ['Return', look.rtp],
    ['Swings', look.swing],
    ['A win on', look.hit],
    ['Feature', look.often],
    ['Most a spin pays', look.top || '5,000×'],
  ],
  replay: () => 'Open one of your own bets on this slot to replay it',
  create: create(id, look),
});

export const sevens = make(
  'sevens',
  'Ember Sevens',
  {
    glow: '#e8451c',
    swing: 'Medium',
    hit: '1 in 6 spins',
    often: 'Respin, 1 in 22',
    top: '2,000×',
    air: { rate: 7, colors: ['#ff8a2a', '#ffd27a', '#ff4a1c'], up: true, size: 0.09, life: 3 },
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
    swing: 'High',
    hit: '1 in 2 spins',
    often: 'Free spins, 1 in 115',
    air: { rate: 2.5, colors: ['#ffe7ad', '#9fc4ff'], size: 0.06, side: 0.2, life: 5 },
    buys: 'free spins',
    buyText: 'Ten free spins, each with its own multiplier.',
    buyRtp: '96.0%',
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
    swing: 'High',
    hit: '1 in 3 drops',
    often: 'Free drops, 1 in 140',
    air: { rate: 1.4 },
    buys: 'free drops',
    buyText: 'Ten free drops, and the multiplier only climbs.',
    buyRtp: '95.5%',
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
export const fox = make(
  'fox',
  'Fox Storm',
  {
    glow: '#b03a86',
    edge: '3.9%',
    rtp: '96.1%',
    swing: 'Very high',
    hit: '3 in 5 spins',
    often: 'Free spins, 1 in 175',
    light: '#ff9bd0',
    size: 0.92,
    rest: 'Five touching win. Squares that win again multiply',
    paid: 'Paid',
    verb: 'Spin',
    verbing: 'Spinning',
    free: 'spins',
    freeText: 'Every multiplier square stays until the end',
    air: { rate: 5, colors: ['#ffb7d9', '#ff8fc2', '#ffe3f0'], size: 0.13, side: 0.9, life: 6 },
    buys: 'free spins',
    buyText: 'Ten free spins, where every multiplier square stays.',
    buyRtp: '97.1%',
    first: [
      ['leaf', 'blossom', 'teapot', 'fan', 'leaf', 'koi', 'blossom'],
      ['umbrella', 'leaf', 'blossom', 'leaf', 'teapot', 'lantern', 'leaf'],
      ['teapot', 'lantern', 'fox', 'blossom', 'umbrella', 'leaf', 'teapot'],
      ['blossom', 'koi', 'leaf', 'torii', 'leaf', 'fan', 'blossom'],
      ['leaf', 'teapot', 'umbrella', 'blossom', 'fox', 'teapot', 'leaf'],
      ['fan', 'blossom', 'teapot', 'leaf', 'blossom', 'umbrella', 'lantern'],
      ['teapot', 'leaf', 'lantern', 'umbrella', 'leaf', 'blossom', 'koi'],
    ],
  },
  [
    'Five or more of the same symbol, touching side by side, pay. They vanish and new ones fall in.',
    'A square that wins twice in one spin starts at 2× and doubles each time after, up to 128×.',
    'A win is multiplied by all the squares under it added together.',
    'Three shrine gates start ten free spins or more, and in those the squares keep their multipliers.',
  ],
);
export const rush = make(
  'rush',
  'Iron Rush',
  {
    glow: '#c9621a',
    edge: '3.3%',
    rtp: '96.7%',
    swing: 'High',
    hit: '3 in 10 spins',
    often: 'The hold, 1 in 180',
    light: '#ffc46b',
    rest: 'Six strongboxes start the hold',
    paid: 'Paid',
    verb: 'Spin',
    verbing: 'Spinning',
    belt: [
      'cactus',
      'boot',
      'shoe',
      'lamp',
      'badge',
      'box',
      'boot',
      'hat',
      'cactus',
      'dynamite',
      'shoe',
      'lamp',
      'train',
    ],
    air: { rate: 3, colors: ['#ffd9a0', '#d8b48a'], size: 0.07, side: 1.4, life: 5 },
    buys: 'the hold',
    buyText: 'Starts with six strongboxes locked and three goes.',
    buyRtp: '96.5%',
    first: [
      ['hat', 'train', 'cactus'],
      ['badge', 'box', 'lamp'],
      ['dynamite', 'wild', 'boot'],
      ['shoe', 'box', 'hat'],
      ['lamp', 'train', 'badge'],
    ],
  },
  [
    'Three or more matching symbols from the left pay on any of the twenty lines. The Vanta wild stands in for all but the strongbox.',
    'Every strongbox has a value on it. Six or more lock in place and start the hold.',
    'You get three goes to land more. Each strongbox or train that lands starts the three again.',
    'A train is worth everything already on the board. Fill all fifteen places for the Grand, 1,000× the bet.',
  ],
);
export const wyrm = make(
  'wyrm',
  'Wyrmhold',
  {
    glow: '#177a4c',
    edge: '3.1%',
    rtp: '96.9%',
    swing: 'Very high',
    hit: '3 in 5 spins',
    often: 'Free spins, 1 in 200',
    light: '#8dffb0',
    rest: 'Up to 117,649 ways on every spin',
    paid: 'Paid',
    verb: 'Spin',
    verbing: 'Spinning',
    free: 'spins',
    freeText: 'The multiplier goes up with every fall and never comes down',
    air: { rate: 4, colors: ['#ffd76a', '#8dffb0'], up: true, size: 0.07, side: 0.3, life: 5 },
    buys: 'free spins',
    buyText: 'Ten free spins with a multiplier that never comes down.',
    buyRtp: '96.0%',
    first: [
      ['ice', 'dragon', 'scroll'],
      ['potion', 'ring', 'ice', 'crown', 'scroll'],
      ['shield', 'wild', 'chalice', 'ice'],
      ['scroll', 'egg', 'potion', 'ring', 'ice', 'shield'],
      ['crown', 'ice', 'dragon', 'scroll'],
      ['ring', 'potion', 'chalice'],
    ],
  },
  [
    'Each reel shows two to seven symbols, so the number of ways to win changes every spin, up to 117,649.',
    'Three or more reels in a row from the left with the same symbol pay, once for every way.',
    'Winning symbols vanish and new ones fall in, for as long as you keep winning.',
    'Four dragon eggs start ten free spins. The multiplier goes up by one with every fall and never comes down.',
  ],
);
export const tomb = make(
  'tomb',
  'Tomb of Khepri',
  {
    glow: '#d08a1c',
    edge: '3.1%',
    rtp: '96.9%',
    swing: 'High',
    hit: '3 in 10 spins',
    often: 'Free spins, 1 in 175',
    light: '#ffd27a',
    rest: 'Three books open ten free spins',
    paid: 'Paid',
    verb: 'Spin',
    verbing: 'Spinning',
    free: 'spins',
    freeText: 'The symbol in the book fills every reel it lands on',
    belt: ['eye', 'jar', 'lotus', 'cobra', 'ankh', 'jar', 'wild', 'eye', 'scarab', 'lotus', 'falcon', 'cobra', 'mask'],
    air: { rate: 5, colors: ['#ffe2a0', '#ffc765'], size: 0.05, side: 0.25, life: 6 },
    buys: 'free spins',
    buyText: 'Ten free spins with a symbol that fills its reels.',
    buyRtp: '96.3%',
    first: [
      ['jar', 'falcon', 'lotus'],
      ['cobra', 'mask', 'eye'],
      ['ankh', 'wild', 'scarab'],
      ['eye', 'mask', 'cobra'],
      ['lotus', 'falcon', 'jar'],
    ],
  },
  [
    'Three or more matching symbols from the left pay on any of the ten lines.',
    'The book stands in for every other symbol. Three or more books anywhere also pay, and start ten free spins.',
    'Before the free spins, the book opens on one symbol. When it lands on three or more reels it fills them, and pays on all ten lines.',
    'Three more books add ten spins, up to a hundred in all. The most a spin can pay is 5,000×.',
  ],
);
export const storm = make(
  'storm',
  'Thunderhall',
  {
    glow: '#5a6cf0',
    edge: '2.9%',
    rtp: '97.1%',
    swing: 'Very high',
    hit: '1 in 4 spins',
    often: 'Free spins, 1 in 131',
    light: '#a9c6ff',
    rest: 'Eight alike anywhere win. Orbs multiply it all',
    paid: 'Paid',
    verb: 'Spin',
    verbing: 'Falling',
    free: 'spins',
    freeText: 'What the orbs add up to is kept until the end',
    air: { rate: 6, colors: ['#dfe9ff', '#9db8ff'], size: 0.06, side: 1.2, life: 4 },
    buys: 'free spins',
    buyText: 'Fifteen free spins, and the thunder keeps building.',
    buyRtp: '95.3%',
    first: [
      ['violet', 'helm', 'red', 'green', 'axe'],
      ['shield', 'green', 'hammer', 'violet', 'red'],
      ['red', 'x5', 'horn', 'axe', 'green'],
      ['green', 'violet', 'hammer', 'shield', 'raven'],
      ['axe', 'horn', 'violet', 'x10', 'red'],
      ['red', 'shield', 'green', 'helm', 'violet'],
    ],
  },
  [
    'There are no lines. Eight or more of the same symbol anywhere pay, then shatter and let new ones fall.',
    'Orbs carry a multiplier from 2× to 500×. They stay until the board settles, then add up and multiply everything you won.',
    'Four ravens start fifteen free spins. There, the orbs of every winning spin are added to a total that never drops.',
    'Three more ravens add five spins, up to sixty in all. The most a spin can pay is 5,000×.',
  ],
);
