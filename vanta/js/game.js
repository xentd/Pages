import { store, cents } from './store.js';
import { $, h, fill, icon, money, amt, usd, times, coin, toast, seg, toggle, field, calm } from './ui.js';
import { inCoin, coinById } from './core/coins.js';
import { payout } from './core/games.js';
import { account, social } from './social.js';
import { results } from './results.js';
import { reminder } from './safer.js';
import { sfx, stopLoops } from './sound.js';
import { GAMES, tableById } from './games/index.js';
import { chipFor } from './games/spots.js';
import * as D from './dialogs.js';
import { shelf, tile, bets } from './lobby.js';
import { challenges } from './vip.js';

let last = 100;
/** V is the 3D engine, loaded the first time a game is opened. */
export function gamePage(g, tableId, V) {
  const room = tableById[tableId]?.game === g.id ? tableById[tableId] : null,
    min = room?.min ?? 0.01,
    max = room?.max ?? 1e6;
  const scene = h('div.scene'),
    trail = h('div.trail', { 'aria-hidden': 'true' }),
    result = h('div.res', { role: 'status' }),
    stage = h(
      'section.stage' + (g.size ? '.is-' + g.size : ''),
      { 'aria-label': `${g.name} table`, style: `--glow:${g.glow}` },
      h('div.bgi' + (g.felt ? '.none' : ''), g.felt ? {} : { style: `background-image:url(img/room-${g.id}.webp)` }),
      h('div.hud', result, trail),
      scene,
    ),
    stages = [];
  const waits = new Set(),
    rounds = new Set();
  let game,
    placed = 0,
    resT,
    opening = false,
    race = false,
    pending = 0,
    tab = 'manual';

  // ---- bet controls ----
  const input = h('input.in', { type: 'number', inputmode: 'decimal', min, step: 'any', 'aria-label': 'Bet amount' }),
    balance = h('b'),
    worth = h('span.worth');
  const setBet = v => {
      last = Math.max(min, Math.min(max, cents(v) || min));
      input.value = last;
      paintBet();
    },
    paintBet = () => {
      const id = store.state.coin;
      game?.bet?.();
      worth.textContent = race ? 'Race credits' : `${inCoin(+input.value || 0, id)} ${coinById[id].sym}`;
    };
  input.addEventListener('input', () => paintBet());
  input.addEventListener('change', () => setBet(+input.value));
  setBet(last);
  const half = h('button', { type: 'button', 'aria-label': '½, halve the bet', onclick: () => setBet(last / 2) }, '½'),
    dub = h(
      'button',
      {
        type: 'button',
        'aria-label': '2×, double the bet',
        onclick: () => setBet(Math.min(last * 2, Math.max(min, c.funds()))),
      },
      '2×',
    );
  let chip = 100;
  const CH = [10, 50, 100, 1000, 5000],
    chips = h(
      'div.chips',
      CH.map(v =>
        h(
          'button' + (v === chip ? '.on' : ''),
          {
            type: 'button',
            'aria-label': `${v >= 1000 ? v / 1000 + 'K' : v} chip`,
            onclick: e => {
              chip = v;
              [...chips.children].forEach(b => b.classList.toggle('on', b === e.currentTarget));
              sfx('chip');
            },
          },
          h('img', { src: chipFor(v), alt: '' }),
          h('b', v >= 1000 ? v / 1000 + 'K' : String(v)),
        ),
      ),
    );
  const board = g.board && results(g.board, g.id);
  const main = h('button.go', { type: 'button', onclick: () => press() }),
    acts = h('div.f.acts', main),
    betIcon = h('span.bi'),
    showBal = () => {
      balance.textContent = race ? money(c.funds()) : amt(store.state.balance);
      fill(betIcon, race ? icon('trophy') : coin());
      paintBet();
    };

  const c = {
    scene,
    room,
    V,
    dead: false,
    auto: false,
    max,
    say: toast,
    /** Opens a 3D stage. Put its .el where the picture should go. */
    view(o = {}) {
      const el = h('div.view'),
        S = new V.Stage(stage, el, { tint: g.glow, ...o });
      S.el = el;
      S.speed = () => (c.fast ? 0.42 : 1);
      stages.push(S);
      return S;
    },
    hurry: false,
    get policy() {
      return store.policy;
    },
    get fast() {
      return (store.state.set.fast || c.hurry) && store.policy.fast;
    },
    bet: () => (g.chips ? chip : cents(+input.value)),
    funds: () => (race ? (store.race() ?? 10000) : store.state.balance),
    broke() {
      toast(race ? 'Not enough race credits for that bet' : 'Not enough balance for that bet');
      if (!race && store.state.balance < min) D.wallet('deposit');
      return null;
    },
    /** Shows the player why something was refused, and opens whatever would sort it out. */
    refused(e) {
      if (e.status === 401) account();
      else if (e.funds) c.broke();
      else if (e.remind) reminder(e.remind);
      else toast(e.message);
      return null;
    },
    /** Places the bet. The result comes back already decided, or the round is ready for its first move. */
    async open(params, stake = c.bet()) {
      if (opening && !g.multi) return null;
      const no = text => (toast(text), null);
      if (!store.ready) return (account(), null);
      if (!(stake >= min)) return no(min < 1 ? 'Enter a bet above 0' : `The smallest bet at this table is ${usd(min)}`);
      if (stake > max) return no(`The biggest bet here is ${usd(max)}`);
      if (stake > c.funds()) return c.broke();
      opening = true;
      try {
        const early = placed + store.policy.cycle - Date.now();
        if (early > 0) await c.sleepRaw(early);
        placed = Date.now();
        const r = await store.play(g.id, params, stake, { race, table: room?.id });
        rounds.add(r);
        show();
        return r;
      } catch (e) {
        return c.refused(e);
      } finally {
        opening = false;
      }
    },
    /** Plays a move. Returns false if it was refused, and the round stays as it was. */
    async act(r, move) {
      try {
        await r.move(move);
        return true;
      } catch (e) {
        c.refused(e);
        return false;
      }
    },
    /** An amount in whatever is being played: the wallet's coin, or race credits. */
    money: x => (race ? money : amt)(x),
    /** What a round is worth at a multiplier, exactly as it would be paid. */
    worth: (r, mult) => payout(Math.round(r.first * 100), mult) / 100,
    sleepRaw: ms =>
      new Promise(f => {
        if (c.dead) return f();
        const done = () => {
            clearTimeout(t);
            waits.delete(done);
            f();
          },
          t = setTimeout(done, ms);
        waits.add(done);
      }),
    sleep: ms => c.sleepRaw(c.fast ? ms * 0.35 : ms),
    main(text, o = {}) {
      if (main.parentNode !== acts) acts.replaceChildren(main);
      if (main.textContent !== text) main.textContent = text;
      main.disabled = !!o.disabled;
      main.classList.toggle('cash', !!o.cash);
    },
    moves(list) {
      const had = acts.contains(document.activeElement) ? document.activeElement.textContent : null;
      acts.replaceChildren(h('div.moves', list));
      if (had)
        (list.find(b => b.textContent === had && !b.disabled) || list.find(b => !b.disabled))?.focus({
          preventScroll: true,
        });
    },
    lock(on) {
      if (!on && c.auto) return game.lock?.(true);
      [input, half, dub, ...chips.children, ...tabs.children].forEach(x => {
        x.disabled = on;
      });
      game.lock?.(on);
      if (g.auto && g.id !== 'crash' && !c.auto) main.disabled = on;
    },
    /** Adds a result to the table's past results. */
    landed: x => board?.add(x),
    trail(t, cls) {
      trail.append(h('span' + (cls ? '.' + cls : ''), t));
      while (trail.children.length > 12) trail.firstChild.remove();
    },
    /** Shows the result of a round that has ended. */
    finish(r, o = {}) {
      rounds.delete(r);
      const rec = r.reveal();
      if (!rec) return null; // the page has moved on, and the result was added then
      const net = cents(rec.p - rec.b),
        m = rec.p / rec.b;
      if (c.dead) return rec;
      show(
        net > 0 ? 'w' : net === 0 ? 'e' : 'l',
        net > 0 ? 'Won' : net === 0 ? 'Bet back' : 'Lost',
        Math.abs(net) || rec.p,
      );
      if (net > 0 && m >= 10 && !c.auto) party(m, rec.p);
      if (!o.mute) sfx(net > 0 ? (m >= 10 ? 'big' : 'win') : net === 0 ? 'push' : 'lose', m);
      return rec;
    },
  };
  /** The result has its own place above the game, so it never covers anything. */
  function show(kind, word, amount) {
    clearTimeout(resT);
    result.className = 'res' + (kind ? ' ' + kind : '');
    kind ? fill(result, word, race ? h('b', money(amount)) : [coin(), h('b', amt(amount))]) : result.replaceChildren();
    if (kind) resT = setTimeout(() => result.classList.add('fade'), 4200);
  }
  /** Wins of 10x and over get a moment to themselves. Tap to skip it. */
  function party(m, amount) {
    const name = m >= 100 ? 'Colossal win' : m >= 40 ? 'Huge win' : 'Big win',
      num = h('b', amt(0)),
      box = h(
        'div.party',
        { onclick: () => box.remove() },
        h('span', name),
        h('strong', times(m)),
        h('div.val', !race && coin(), num),
      );
    stage.append(box);
    stages.at(-1)?.coins(46);
    if (m >= 40) setTimeout(() => c.dead || stages.at(-1)?.coins(46), 700);
    const t0 = performance.now(),
      f = () => {
        const t = calm() ? 1 : Math.min(1, (performance.now() - t0) / 1100);
        num.textContent = (race ? money : amt)(t < 1 ? Math.round(amount * (1 - (1 - t) ** 3)) : amount);
        if (t < 1 && box.isConnected) requestAnimationFrame(f);
      };
    f();
    setTimeout(() => box.classList.add('out'), 2600);
    setTimeout(() => box.remove(), 3000);
  }

  // ---- autobet ----
  const tabs = seg(
      [
        ['manual', 'Manual'],
        ['auto', 'Auto'],
      ],
      tab,
      v => {
        tab = v;
        auto.hidden = v !== 'auto';
        label();
      },
      '.big.tabs',
    ),
    num = (v, p) => h('input.in', { type: 'number', inputmode: 'decimal', min: 0, value: v, placeholder: p }),
    count = num(10),
    loss = num('', '0%'),
    up = num('', 'Off'),
    down = num('', 'Off'),
    auto = h(
      'div.panel',
      { hidden: true, style: 'padding:0;border:0' },
      h('div.two', field('Number of bets', count), field('Raise after a loss', loss)),
      h('div.two', field('Stop on profit', up), field('Stop on loss', down)),
    );
  function label() {
    if (tab === 'auto' && !c.auto) {
      c.stash ??= main.textContent;
      main.textContent = 'Start autobet';
    } else if (c.stash) {
      main.textContent = c.stash;
      c.stash = null;
    }
  }
  async function runAuto() {
    if (game.autoReady && !game.autoReady()) return;
    const total = Math.min(1000, Math.max(1, Math.floor(+count.value) || 1)),
      base = last,
      raise = Math.max(0, +loss.value || 0) / 100,
      hi = +up.value || Infinity,
      lo = +down.value || Infinity;
    let net = 0,
      i = 0;
    c.auto = true;
    c.lock(true);
    [count, loss, up, down].forEach(x => {
      x.disabled = true;
    });
    const stop = h('button.go', {
      type: 'button',
      onclick: () => {
        c.auto = false;
        stop.disabled = true;
        stop.textContent = 'Stopping';
      },
    });
    acts.append(stop);
    main.hidden = true;
    while (c.auto && !c.dead && i < total) {
      stop.textContent = `Stop autobet (${total - i} left)`;
      const r = await game.primary();
      if (!r) break;
      i++;
      const d = cents(r.p - r.b);
      net = cents(net + d);
      if (net >= hi || -net >= lo) break;
      if (raise) {
        const v = d < 0 ? cents(r.b * (1 + raise)) : base;
        if (v > c.funds() || v > max) {
          toast('The next bet would be too big, so autobet stopped');
          break;
        }
        setBet(v);
      }
      await c.sleep(g.multi ? 60 : 400);
    }
    c.auto = false;
    if (c.dead) return;
    stop.remove();
    main.hidden = false;
    [count, loss, up, down].forEach(x => {
      x.disabled = false;
    });
    if (raise) setBet(base);
    c.lock(false);
    main.disabled = false;
    c.stash = null;
    label();
    toast(
      `Autobet finished: ${i} bet${i === 1 ? '' : 's'}, ${net >= 0 ? 'up' : 'down'} ${(race ? money : amt)(Math.abs(net))}`,
    );
  }
  async function press() {
    if (c.auto || main.disabled) return;
    if (tab === 'auto') return runAuto();
    if (!g.multi) return game.primary();
    if (pending >= 12) return;
    pending++;
    try {
      await game.primary();
    } finally {
      pending--;
    }
  }

  game = g.create(c);
  showBal();
  /** Race mode: the same game, played with the week's race credits. */
  const racer = store.online && !room && h('div.racer'),
    setRace = on => {
      race = on;
      social.racing = on;
      paintRace();
      showBal();
      show();
    },
    paintRace = () => {
      if (!racer) return;
      fill(
        racer,
        icon('trophy'),
        h(
          'span',
          h('b', 'Race mode'),
          h('small', race ? 'Playing with race credits' : 'Play for the weekly leaderboard'),
        ),
        toggle(
          '',
          race,
          v => {
            if (opening || c.auto || input.disabled) {
              toast('Finish this bet first');
              return paintRace();
            }
            setRace(v);
          },
          'Race mode',
        ),
      );
    };
  paintRace();
  if (g.auto) {
    const m = c.main;
    c.main = (t, o) => {
      m(t, o);
      if (tab === 'auto' && !c.auto) {
        c.stash = t;
        main.textContent = 'Start autobet';
      }
    };
  }
  const amount = g.chips
    ? h('div.f', h('span', 'Chip value', h('span', 'Balance ', balance)), chips)
    : h(
        'div.f',
        h('span', 'Bet amount', worth),
        h('div.bet', h('div', betIcon, input), half, dub),
        h('span.have', 'Balance ', balance),
      );
  const panel = h('div.panel', g.auto && store.policy.autobet && tabs, amount, racer, game.opts, auto, acts);

  // ---- toolbar ----
  const tool = (i, label, fn, on) =>
      h(
        'button.ib',
        {
          type: 'button',
          'aria-label': label,
          title: label,
          'aria-pressed': on == null ? null : String(on),
          onclick: fn,
        },
        icon(i),
      ),
    press2 = (b, on) => b.setAttribute('aria-pressed', on);
  const frame = h('div.game'),
    snd = tool(store.state.set.sound ? 'sound' : 'mute', 'Sound', () => {
      store.set('sound', !store.state.set.sound);
    }),
    fav = tool(
      'star',
      'Favourite',
      () => {
        store.fav(g.id);
        press2(fav, store.state.favs.includes(g.id));
      },
      store.state.favs.includes(g.id),
    );
  const bar = h(
    'div.tools',
    tool('gear', 'Settings', () => D.settings()),
    tool(
      'theatre',
      'Theatre mode',
      e => {
        const on = document.documentElement.classList.toggle('theatre');
        press2(e.currentTarget, on);
      },
      false,
    ),
    frame.requestFullscreen &&
      tool('full', 'Full screen', () =>
        document.fullscreenElement ? document.exitFullscreen() : frame.requestFullscreen(),
      ),
    tool('chart', 'Live stats', () => D.stats(true)),
    tool('shield', 'Provably fair', () => D.fairness()),
    fav,
    tool('keys', 'Hotkeys', () => D.hotkeys(game.keys)),
    snd,
    h('img.sign', { src: 'img/wordmark.svg', alt: '' }),
  );
  frame.append(h('div.gbody', panel, stage), bar);
  const goal = h('a.goal', { href: '#/rewards' }),
    showGoal = () => {
      const t = challenges().find(t => t.g === g.id && t.state !== 'claimed');
      goal.hidden = !t;
      if (t)
        fill(
          goal,
          icon('target'),
          t.state === 'ready' ? 'Challenge done, claim it' : `Challenge: win ${t.x}× or more for ${usd(t.prize)}`,
        );
    };
  showGoal();
  const how = h(
      'ul.how',
      { hidden: true },
      g.how.map(t => h('li', t)),
    ),
    [b, off1] = bets(g.id);
  const page = [
    frame,
    h(
      'section.ginfo',
      h('h1', room?.name || g.name),
      h('span', room ? `${usd(min)} to ${usd(max)}` : g.slot ? 'Vanta slot' : 'Vanta Originals'),
      h('span', 'House edge ', h('b', g.edge)),
      goal,
      h(
        'button.btn',
        {
          type: 'button',
          'aria-expanded': 'false',
          onclick: e => {
            how.hidden = !how.hidden;
            e.currentTarget.setAttribute('aria-expanded', !how.hidden);
          },
        },
        'How to play',
      ),
      how,
    ),
    board?.el,
    g.paytable &&
      h(
        'section.paybox',
        h('h2', 'What it pays'),
        h('p.mute', 'Each figure is a multiple of your whole bet.'),
        g.facts &&
          h(
            'dl.facts',
            g.facts.map(([k, v]) => h('div', h('dt', k), h('dd', v))),
          ),
        g.paytable(),
      ),
    shelf('More games', 'vanta', 'games', GAMES.filter(x => x !== g).map(tile)),
    b,
  ];
  $('#main').append(...page.filter(Boolean));

  const off2 = store.on(k => {
    showBal();
    showGoal();
    if (k === 'set') {
      fill(snd, icon(store.state.set.sound ? 'sound' : 'mute'));
    }
  });
  const key = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || $('dialog[open]')) return;
    const el = e.target,
      typing = /INPUT|SELECT/.test(el.tagName) && el.type !== 'range';
    if (e.code === 'Space' && !typing && !/^(BUTTON|A)$/.test(el.tagName)) {
      e.preventDefault();
      if (!e.repeat && main.isConnected && !main.hidden) press();
      return;
    }
    if (typing || e.repeat) return;
    const k = e.key.toLowerCase();
    if (k === 'q' && !half.disabled) half.click();
    else if (k === 'w' && !dub.disabled) dub.click();
    else game.keys?.[k]?.[1]();
  };
  addEventListener('keydown', key);
  /** Picks up a round that was left open, on this device or another one. */
  const left = game.resume && store.waiting(g.id);
  if (left) {
    if (left.race) setRace(true);
    last = left.first;
    input.value = last;
    paintBet();
    rounds.add(left);
    c.lock(true);
    toast('Picking up where you left off');
    game.resume(left);
  }
  return () => {
    c.dead = true;
    c.auto = false;
    removeEventListener('keydown', key);
    document.documentElement.classList.remove('theatre');
    [...waits].forEach(f => f());
    game.destroy?.();
    rounds.forEach(r => r.reveal()); // a result still playing out is added to the balance straight away
    stages.forEach(S => S.kill());
    stopLoops();
    off1();
    off2();
    social.racing = false;
    $('.float')?.shut();
  };
}
