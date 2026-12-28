/* The test lab: checks that run in this browser, on this device, against the same code the games use.
   Nothing here can change the result of a real bet or touch the wallet. */
import * as E from './core/engine.js';
import { Round, advise } from './core/blackjack.js';
import { check, replay } from './core/games.js';
import { COINS, START, inCoin } from './core/coins.js';
import { store } from './store.js';
import { h, $, fill, icon, toast, times } from './ui.js';
import { sfx, loop, stopLoops, SOUND_NAMES } from './sound.js';
import { GAMES, LIVE, TABLES } from './games/index.js';
import { SLOTS } from './core/slots.js';
import { RANKS } from './vip.js';

const need = (ok, why) => {
    if (!ok) throw new Error(why || 'Not as expected');
  },
  near = (a, b, d, why) =>
    need(Math.abs(a - b) <= d, `${why || 'Value'}: got ${(+a).toFixed(4)}, wanted ${(+b).toFixed(4)}`),
  pct = x => (x * 100).toFixed(2) + '%',
  rnd = Math.random;
const rest = () => new Promise(f => setTimeout(f)); /** Plays n rounds in slices so the page never freezes. */
async function sim(n, f) {
  let s = 0;
  for (let i = 0; i < n; i++) {
    s += f(i);
    if (i % 20000 === 19999) await rest();
  }
  return s / n;
}
const TESTS = [
  [
    'Fairness',
    'Hashing matches the published SHA-256 and HMAC examples',
    () => {
      need(E.sha256hex('abc') === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
      need(
        [...E.hmac('Jefe', 'what do ya want for nothing?')].map(x => x.toString(16).padStart(2, '0')).join('') ===
          '5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
      );
    },
  ],
  [
    'Fairness',
    'The same seeds always give the same result, and different ones don’t',
    () => {
      const a = E.stream('s', 'c', 1),
        b = E.stream('s', 'c', 1),
        c = E.stream('s', 'c', 2);
      let same = 0;
      for (let i = 0; i < 50; i++) {
        const x = a();
        need(x === b());
        same += x === c();
      }
      need(!same);
    },
  ],
  [
    'Fairness',
    'Random numbers are spread evenly',
    async () => {
      const n = Array(20).fill(0);
      for (let i = 0; i < 40000; i++) {
        n[(E.stream('lab', 'x', i)() * 20) | 0]++;
        if (i % 4000 === 0) await rest();
      }
      const x = n.reduce((a, v) => a + (v - 2000) ** 2 / 2000, 0);
      need(x < 50, 'Spread is off: ' + x.toFixed(1));
      return `Score ${x.toFixed(1)}, under 50 passes`;
    },
  ],
  [
    'Odds',
    'Dice pays back 99%',
    () => {
      let lo = 1,
        hi = 0;
      for (let t = 2; t <= 98; t++)
        for (const o of [true, false]) {
          const r = (E.dice.chance(t, o) / 100) * E.dice.mult(t, o);
          lo = Math.min(lo, r);
          hi = Math.max(hi, r);
        }
      need(lo > 0.985 && hi <= 0.9901);
      return `${pct(lo)} to ${pct(hi)}`;
    },
  ],
  [
    'Odds',
    'Limbo and Crash pay back 99%',
    async () => {
      const r = await sim(4e5, () => (E.curvePoint(rnd) >= 2 ? 2 : 0));
      near(r, 0.99, 0.012, 'Return');
      return pct(r) + ' over 400,000 rounds';
    },
  ],
  [
    'Odds',
    'Mines, Tower, Heist and Coinflip pay back 98% to 99%',
    () => {
      let lo = 1,
        hi = 0;
      const see = r => {
        lo = Math.min(lo, r);
        hi = Math.max(hi, r);
      };
      for (let k = 1; k <= 24; k++)
        for (let f = 1; f <= 25 - k; f++) see((E.minesMult(k, f) * E.choose(25 - k, f)) / E.choose(25, f));
      for (const [p, n] of [
        [0.5, E.FLIPS],
        ...Object.values(E.HEIST).map(d => [d.p, d.gates]),
        ...Object.keys(E.TOWER).map(d => [E.towerChance(d), E.FLOORS]),
      ])
        for (let i = 1; i <= n; i++) see(E.climb(p, i) * p ** i);
      need(lo > 0.98 && hi <= 0.9901);
      return `${pct(lo)} to ${pct(hi)}`;
    },
  ],
  [
    'Odds',
    'Plinko, Keno and Wheel tables add up',
    () => {
      let lo = 1,
        hi = 0;
      const see = r => {
        lo = Math.min(lo, r);
        hi = Math.max(hi, r);
      };
      for (const k in E.PLINKO)
        for (const r in E.PLINKO[k]) see(E.PLINKO[k][r].reduce((a, v, i) => a + (v * E.choose(+r, i)) / 2 ** r, 0));
      for (const m in E.KENO)
        for (const n in E.KENO[m])
          see(E.KENO[m][n].reduce((a, v, i) => a + (v * E.choose(10, i) * E.choose(30, n - i)) / E.choose(40, +n), 0));
      for (const r of ['low', 'medium', 'high'])
        for (const n of [10, 20, 30, 40, 50]) see(E.wheelSlots(r, n).reduce((a, v) => a + v, 0) / n);
      need(lo > 0.97 && hi <= 0.9901);
      return `${pct(lo)} to ${pct(hi)}`;
    },
  ],
  [
    'Odds',
    'Roulette keeps 2.70% on every kind of bet',
    () => {
      for (const k of ['0', '17', 'red', 'black', 'odd', 'even', 'low', 'high', 'd1', 'd2', 'd3', 'c1', 'c2', 'c3']) {
        let s = 0;
        for (let n = 0; n <= 36; n++) s += E.roulettePays(k, n);
        near(s / 37, 36 / 37, 1e-9, k);
      }
    },
  ],
  [
    'Odds',
    'Baccarat follows the third-card rules',
    async () => {
      let p = 0,
        b = 0,
        t = 0;
      const N = 2e5;
      await sim(N, () => {
        const g = E.baccarat(() => E.card(rnd));
        g.winner === 'player' ? p++ : g.winner === 'banker' ? b++ : t++;
        need(g.player.length <= 3 && g.banker.length <= 3);
        return 0;
      });
      near(p / N, 0.4462, 0.006, 'Player');
      near(b / N, 0.4586, 0.006, 'Banker');
      near(t / N, 0.0952, 0.004, 'Tie');
      return `Player ${pct(p / N)}, banker ${pct(b / N)}, tie ${pct(t / N)}`;
    },
  ],
  [
    'Rules',
    'Blackjack: 60,000 hands with every rule checked',
    async () => {
      let net = 0,
        most = 0;
      await sim(6e4, () => {
        const g = new Round(rnd, 100);
        for (let k = 0; g.phase !== 'over'; k++) {
          need(k < 60);
          g.move(advise(g));
        }
        most = Math.max(most, g.hands.length);
        for (const x of g.hands) {
          net += (x.back - x.bet) / 100;
          if (x.aces) need(x.cards.length === 2);
        }
        const d = E.bjValue(g.dealer).total;
        if (g.dealer.length > 2) need(d >= 17 && E.bjValue(g.dealer.slice(0, -1)).total < 17, 'Dealer drew wrongly');
        return 0;
      });
      need(most <= 4);
      near(-net / 6e4, 0.0042, 0.02, 'House edge');
      return `Up to ${most} hands, dealer always stood on 17`;
    },
  ],
  [
    'Rules',
    'Poker hands are ranked correctly',
    () => {
      const H = s => s.split(' ').map(x => ({ r: '_A23456789TJQK'.indexOf(x[0]), s: 'shdc'.indexOf(x[1]) }));
      for (const [s, w] of [
        ['Ts Js Qs Ks As', 'Royal flush'],
        ['5h 6h 7h 8h 9h', 'Straight flush'],
        ['9s 9h 9d 9c 2s', 'Four of a kind'],
        ['3s 3h 3d Kc Ks', 'Full house'],
        ['2d 5d 9d Jd Kd', 'Flush'],
        ['As 2h 3d 4c 5s', 'Straight'],
        ['7s 7h 7d 2c Ks', 'Three of a kind'],
        ['4s 4h Jd Jc 2s', 'Two pair'],
        ['Qs Qh 2d 7c 9s', 'Jacks or better'],
        ['Ts Th 2d 7c 9s', null],
      ])
        need(E.pokerHand(H(s)) === w, s);
    },
  ],
  [
    'Rules',
    'Bad bets are refused, and a replayed round always gives the same result',
    () => {
      for (const [g, p, b] of [
        ['dice', { t: 1, over: true }, 500],
        ['dice', { t: 50, over: true }, -1],
        ['keno', { mode: 'bold', picks: [1, 1] }, 500],
        ['roulette', { bets: { 99: 500 } }],
        ['mines', {}, 500],
      ]) {
        let bad = false;
        try {
          check(g, p, b);
        } catch {
          bad = true;
        }
        need(bad, g);
      }
      for (let i = 0; i < 300; i++) {
        const o = {
          game: 'mines',
          params: { mines: 3 },
          stake: 1000,
          server: 'a',
          client: 'b',
          nonce: i,
          moves: [{ a: 'pick', i: 7 }],
        };
        const [x, y] = [replay(o), replay(o)];
        need(x.over === y.over && x.pay === y.pay && x.over === !!x.view().bombs?.includes(7));
      }
    },
  ],
  [
    'Site',
    'The wallet adds up',
    () => {
      near(
        store.total(),
        COINS.reduce((a, c) => a + store.held(c.id), 0),
        0.011,
        'Total',
      );
      need(COINS.every(c => c.rate > 0 && inCoin(100, c.id).length));
      need(START === 10000);
      return `${COINS.length} coins`;
    },
  ],
  [
    'Site',
    'Your progress can be saved',
    () => {
      try {
        localStorage.setItem('vanta-lab', '1');
        need(localStorage.getItem('vanta-lab') === '1');
        localStorage.removeItem('vanta-lab');
      } catch {
        throw new Error('Storage is blocked, so progress is lost when you close the page');
      }
    },
  ],
  [
    'Site',
    'Every picture loads',
    async () => {
      const l = [
          ...GAMES.flatMap(g => [`k-${g.id}`, `n-${g.id}`]),
          ...GAMES.filter(g => !g.felt).map(g => `room-${g.id}`),
          ...TABLES.map(t => `t-${t.look}`),
          ...LIVE.map(t => `live-${t.dealer}`),
          ...Object.entries(SLOTS).flatMap(([id, s]) => s.symbols.map(x => `s-${id}-${x}`)),
          ...COINS.map(c => `c-${c.id}`),
          ...RANKS.flatMap(r => [`rank-${r.id}`, `m-${r.id}`]),
          'hero',
          'hero-heist',
          'hero-live',
          'hero-slots',
          'p-target',
          'p-gift',
          'p-shield',
          'p-deck',
          'p-cup',
        ],
        bad = (
          await Promise.all(
            [...new Set(l)].map(
              n =>
                new Promise(f => {
                  const i = new Image();
                  i.onload = () => f(i.naturalWidth ? null : n);
                  i.onerror = () => f(n);
                  i.src = `img/${n}.webp`;
                }),
            ),
          )
        ).filter(Boolean);
      need(!bad.length, 'Missing: ' + bad.join(', '));
      return `${new Set(l).size} pictures`;
    },
  ],
  [
    'Site',
    'Every sound loads',
    async () => {
      const bad = (
        await Promise.all(
          SOUND_NAMES.map(([n, x]) =>
            fetch(`sfx/${n}.${x}`).then(
              r => (r.ok ? null : n),
              () => n,
            ),
          ),
        )
      ).filter(Boolean);
      need(!bad.length, 'Missing: ' + bad.join(', '));
      return `${SOUND_NAMES.length} sounds`;
    },
  ],
  [
    'Site',
    'This device can draw 3D',
    async load => {
      const V = await load();
      need(V.ready(), '3D is turned off in this browser');
      return 'Working';
    },
  ],
];

/** Runs a real 3D scene for a few seconds and times the frames. */
async function speed(load, box, out) {
  const V = await load(),
    view = h('div.view'),
    host = h('section.stage', h('div.bgi', { style: 'background-image:url(img/room-heist.webp)' }), view);
  fill(box, host);
  const S = new V.Stage(host, view, { tint: '#ff2b57' }),
    H = V.scenes.heist(S, () => {});
  H.build(Array.from({ length: 15 }, (_, i) => times(E.climb(0.85, i + 1))));
  const was = V.quality.level,
    q0 = V.quality.auto;
  V.quality.auto = false;
  const f = [];
  let last = 0,
    on = true;
  const tick = t => {
    if (last) f.push(t - last);
    last = t;
    if (on) requestAnimationFrame(tick);
  };
  await new Promise(r => setTimeout(r, 400));
  requestAnimationFrame(tick);
  for (let i = 0; i < 8 && box.isConnected; i++) {
    out(`Testing, ${Math.round(((i + 1) / 8) * 100)}%`);
    await H.go(true, false);
  }
  on = false;
  V.quality.auto = q0;
  V.quality.level = was;
  S.kill();
  f.sort((a, b) => a - b);
  const avg = f.reduce((a, b) => a + b, 0) / Math.max(1, f.length),
    slow = f[Math.floor(f.length * 0.95)] || avg;
  return { fps: 1000 / avg, slow: 1000 / slow, frames: f.length };
}

export function labPage(load) {
  const page = h('div.page'),
    rows = TESTS.map(([group, name, run]) => ({
      group,
      name,
      run,
      el: h('li', h('i'), h('span', h('b', name), h('small'))),
    })),
    log = {};
  let alive = true,
    busy = false;
  const sum = h('p', 'Run these on your phone to check the maths, the files and the speed on that device.'),
    all = h('button.btn.white.tall', { type: 'button', onclick: () => go() }, icon('play'), 'Run all tests');
  async function go() {
    if (busy) return;
    busy = true;
    all.disabled = true;
    let ok = 0;
    rows.forEach(r => {
      r.el.className = '';
      r.el.querySelector('small').textContent = '';
    });
    for (const r of rows) {
      if (!alive) return;
      r.el.className = 'run';
      await rest();
      const t = performance.now();
      try {
        const note = await r.run(load);
        r.el.className = 'ok';
        r.el.querySelector('small').textContent = note || 'Passed';
        ok++;
        log[r.name] = 'pass' + (note ? ` (${note})` : '');
      } catch (e) {
        r.el.className = 'bad';
        r.el.querySelector('small').textContent = e.message;
        log[r.name] = 'FAIL ' + e.message;
      }
      r.ms = performance.now() - t;
      sum.textContent = `${ok} of ${rows.length} passed`;
    }
    busy = false;
    all.disabled = false;
    toast(ok === rows.length ? 'Every test passed' : `${rows.length - ok} failed`);
  }
  const box = h('div.bench'),
    says = h('p.sub', 'Runs a live 3D scene for about five seconds.'),
    test = h(
      'button.btn',
      {
        type: 'button',
        onclick: async () => {
          test.disabled = true;
          try {
            const r = await speed(load, box, t => {
              says.textContent = t;
            });
            says.textContent = `${Math.round(r.fps)} frames a second on average, ${Math.round(r.slow)} at its slowest. ${r.fps > 50 ? 'Smooth.' : r.fps > 28 ? 'Playable. Vanta lowers the sharpness by itself to help.' : 'Slow on this device. Copy the report so it can be fixed.'}`;
            log.Speed = says.textContent;
          } catch (e) {
            says.textContent = e.message;
          }
          fill(box);
          test.disabled = false;
        },
      },
      icon('bolt'),
      'Test the speed',
    );
  const board = h(
    'div.board-s',
    SOUND_NAMES.map(([n, x]) =>
      h(
        'button.btn',
        {
          type: 'button',
          onclick: () => {
            if (!store.state.set.sound) return toast('Sound is off in Settings');
            stopLoops();
            if (x === 'wav') {
              const l = loop(n);
              l.set(1, 0.6);
              setTimeout(() => l.stop(), 1600);
            } else sfx(n);
          },
        },
        n,
      ),
    ),
  );
  const device = () => ({
    screen: `${innerWidth}×${innerHeight} at ${devicePixelRatio}x`,
    touch: navigator.maxTouchPoints > 0,
    browser: navigator.userAgent,
    installed: matchMedia('(display-mode:standalone)').matches,
    sound: store.state.set.sound,
  });
  const copy = async () => {
    const t =
      'Vanta test report\n' +
      Object.entries({ ...device(), ...log })
        .map(([a, b]) => `${a}: ${b}`)
        .join('\n');
    try {
      await navigator.clipboard.writeText(t);
      toast('Report copied');
    } catch {
      fill(box, h('textarea.in.rep', { readonly: true }, t));
      box.scrollIntoView({ block: 'center' });
    }
  };
  const show = [
    ['Big win', () => preview(12.4, 1240, 'Big win')],
    ['Huge win', () => preview(50, 5000, 'Huge win')],
    ['Colossal win', () => preview(1000, 100000, 'Colossal win')],
    ['Message', () => toast('This is what a message looks like')],
  ];
  const preview = (m, n, t) => {
    const b = h(
      'div.party.demo-p',
      { onclick: () => b.remove() },
      h('span', t),
      h('strong', times(m)),
      h('small', 'Preview only'),
    );
    document.body.append(b);
    sfx('big');
    setTimeout(() => b.remove(), 2800);
  };
  fill(
    page,
    h(
      'section.banner.lab',
      { style: '--c:#0a4a35' },
      h(
        'div',
        h('h1', 'Test lab'),
        sum,
        h('div.row', all, h('button.btn.glass.tall', { type: 'button', onclick: copy }, 'Copy report')),
      ),
      h('img.pic', { src: 'img/p-shield.webp', alt: '' }),
    ),
    ['Fairness', 'Odds', 'Rules', 'Site'].map(g =>
      h(
        'section.shelf',
        h('div.shelf-h', h('h2', g)),
        h(
          'ul.tests',
          rows.filter(r => r.group === g).map(r => r.el),
        ),
      ),
    ),
    h('section.shelf', h('div.shelf-h', h('h2', 'Speed')), says, test, box),
    h(
      'section.shelf',
      h('div.shelf-h', h('h2', 'Sound board')),
      h('p.sub', 'Tap one to hear it. If you hear nothing, turn silent mode off.'),
      board,
    ),
    h(
      'section.shelf',
      h('div.shelf-h', h('h2', 'Screen previews')),
      h('p.sub', 'Shows how a moment looks. It doesn’t place a bet or change your wallet.'),
      h(
        'div.chipset',
        show.map(([t, f]) => h('button.btn', { type: 'button', onclick: f }, t)),
      ),
    ),
  );
  $('#main').append(page);
  return () => {
    alive = false;
    stopLoops();
  };
}
