/* A live table: everyone here bets on the same round, against the same clock, and sees the same result. */
import { store, cents } from './store.js';
import { h, fill, icon, amt, usd, toast, calm } from './ui.js';
import { WHEEL, REDS, roulettePays, bacTotal } from './core/engine.js';
import { LIVE, liveById } from './core/catalog.js';
import { account } from './social.js';
import { results } from './results.js';
import { reminder } from './safer.js';
import { sfx, loop, stopLoops } from './sound.js';
import { chipFor, spots } from './games/spots.js';
import { byId } from './games/index.js';
import { rouletteCloth } from './games/roulette.js';
import { dealer } from './dealers.js';
import * as D from './dialogs.js';
import { bets as betsTable } from './lobby.js';
import { chipOf, liveRoom } from './livecards.js';

const CLOTH = { elena: '#0d3b26', maya: '#14244f', marcus: '#0b4a57', daniel: '#0a4331' };
const FELT = { marcus: '#0d7486', daniel: '#0d5c46' };

const TAU = Math.PI * 2;
const SLICE = TAU / 37;
const hue = n => (n === 0 ? 'g' : REDS.has(n) ? 'r' : 'k');
const CHIPS = [5, 50, 100, 1000, 5000];

export function tablePage(id, V) {
  const def = liveById[id];
  const g = byId[def.game];
  const wait = new Set();
  let dead = false;
  const sleep = ms =>
    new Promise(f => {
      if (dead) return;
      const t = setTimeout(() => (wait.delete(t), f()), ms);
      wait.add(t);
    });

  // ---- the picture: the dealer, and the camera over the wheel or the cards ----
  const host = dealer(def.dealer);
  const cam = h('div.cam');
  const clock = h('b');
  const ring = h('div.ring', { role: 'timer', 'aria-label': 'Seconds left to bet' }, clock);
  const state = h('span');
  const board = results(def.game);
  const past = h('div.past', { role: 'group', 'aria-label': 'Last results' });
  const outcome = h('div.outcome', { role: 'status' });
  const stage = h(
    'section.stage.live.' + def.game,
    { 'aria-label': def.name, style: `--glow:${g.glow}` },
    host.el,
    h('div.bgi.none'),
    cam,
    h('div.livebar', h('div.badge-live', h('i'), state), past),
    ring,
    outcome,
  );
  const S = new V.Stage(stage, cam, def.game === 'roulette' ? { shadow: 5, sun: [-4, 9, 4] } : { shadow: 6 });

  // ---- betting ----
  let chip = 50;
  const chips = h(
    'div.chips',
    CHIPS.map(v =>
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
  const go = h('button.go', { type: 'button', disabled: true, onclick: () => send() }, 'Place bet');
  const balance = h('b');
  const again = h('button.btn', { type: 'button', onclick: () => repeat() }, 'Same as last time');
  let label = 'Place bet';
  let loose = false;
  const c = {
    bet: () => chip,
    max: def.max,
    funds: () => store.state.balance,
    say: toast,
    broke() {
      toast('Not enough balance for that bet');
      if (store.state.balance < def.min) D.wallet('deposit');
    },
    main(_, { disabled }) {
      loose = !disabled;
      paintGo();
    },
  };
  const paintGo = () => {
    go.disabled = !loose || sending || phase !== 'bet';
    go.textContent = phase === 'bet' ? label : 'Bets are closed';
  };
  let phase = 'wait';
  let sending = false;
  let now = null; // the table as the backend last described it
  const mine = new Map();
  let lastBets = null;
  let seenNo = 0;
  const s = spots(c);
  const cloth = h('div.cloth.' + def.game, { style: `--cloth:${CLOTH[def.dealer]}` });
  if (def.game === 'roulette') {
    const grid = h('div.rg');
    cloth.append(grid);
    rouletteCloth(s, grid);
  } else
    cloth.append(
      h(
        'div.zones',
        [
          ['player', 'Player', '1 to 1'],
          ['tie', 'Tie', '8 to 1'],
          ['banker', 'Banker', '0.95 to 1'],
        ].map(([k, n, p]) => s.spot(k, 'button.zone.' + k, {}, h('b', n), h('span', p))),
      ),
    );
  const placed = () => {
    const all = {};
    for (const r of mine.values())
      for (const [k, v] of Object.entries(r.params.bets)) all[k] = cents((all[k] || 0) + v / 100);
    return all;
  };
  const staked = () => cents([...mine.values()].reduce((a, r) => a + r.first, 0));
  async function send() {
    if (sending || phase !== 'bet') return;
    if (!store.ready) return account();
    const stake = s.total();
    if (!stake) return;
    const no = now.no;
    sending = true;
    paintGo();
    try {
      const r = await store.tableBet(id, no, s.params(), stake);
      if (no === now.no) {
        mine.set(r.code, r);
        s.settle(placed());
        sfx('bet');
        label = 'Add to your bet';
      }
    } catch (e) {
      if (e.status === 401) account();
      else if (e.funds) c.broke();
      else if (e.remind) reminder(e.remind);
      else toast(e.message);
      if (e.late) s.settle(placed());
    }
    sending = false;
    paintGo();
    paintMoney();
  }
  function repeat() {
    if (!lastBets || phase !== 'bet') return;
    s.load(lastBets);
  }
  const mineBox = h('p.mybet');
  const paintMoney = () => {
    balance.textContent = amt(store.state.balance);
    const t = staked();
    fill(mineBox, t ? ['Your bet this round ', h('b', amt(t))] : 'You haven’t bet on this round');
    again.hidden = !lastBets || mine.size > 0;
  };

  // ---- people ----
  const people = h('div.people');
  const paintPeople = x => {
    if (!x.players) return (people.hidden = true);
    fill(
      people,
      h('h2', icon('user'), `${x.watching} ${x.watching === 1 ? 'person' : 'people'} at the table`),
      x.players.length
        ? x.players.map(p =>
            h(
              'div',
              h('span', p.name || 'Hidden'),
              h(
                'b' + (p.pay > p.bet ? '.up' : ''),
                p.pay > p.bet ? '+' + usd((p.pay - p.bet) / 100) : usd(p.bet / 100),
              ),
            ),
          )
        : h('p.mute', 'Nobody has bet on this round yet. Only real players are shown here.'),
    );
  };
  const hash = h('code');
  const proof = h('button.btn', { type: 'button', onclick: () => check() }, 'Check the last round');
  let lastRound = null;
  const check = () =>
    lastRound &&
    D.fairness('verify', { g: def.game, seed: lastRound.secret, c: id, n: lastRound.no, h: lastRound.hash });

  // ---- how each game is shown ----
  const show = def.game === 'roulette' ? rouletteShow() : baccaratShow();
  function rouletteShow() {
    const W = V.scenes.roulette(S, WHEEL, hue);
    let rot = 0;
    let ang = 0.6;
    let spinning = false;
    W.set(rot, ang, 1);
    if (!calm())
      S.on(dt => {
        if (spinning) return;
        rot += dt * 0.16;
        ang += dt * 0.16;
        W.set(rot, ang, 1);
      });
    return {
      rest(out) {
        ang = rot + WHEEL.indexOf(out.n) * SLICE;
        W.set(rot, ang, 1);
      },
      clear: () => W.win(false),
      async play(out) {
        host.say('done');
        host.learn(['n' + out.n]);
        await sleep(def.quick ? 1500 : 2300);
        view('cam');
        spinning = true;
        const r0 = rot % TAU;
        const r1 = r0 + 7.4;
        const b0 = ang % TAU;
        let b1 = r1 + WHEEL.indexOf(out.n) * SLICE;
        while (b1 > b0 - 38) b1 -= TAU;
        const hum = loop('roll');
        let q = 0;
        await S.tween(
          calm() ? 1 : def.quick ? 4600 : 6600,
          t => {
            const e = 1 - (1 - t) ** 2.6;
            const d = Math.min(1, Math.max(0, (t - 0.62) / 0.3));
            rot = r0 + (r1 - r0) * e;
            ang = b0 + (b1 - b0) * e;
            W.set(rot, ang, d);
            hum.set(0.55 + (1 - t) * 0.7, d > 0 ? 0.5 * (1 - d) : 0.75 * (1 - t * 0.5));
            const k = Math.floor(d * 7);
            if (k !== q) sfx('ball', (q = k));
          },
          x => x,
        );
        hum.stop();
        spinning = false;
        W.win(true, '#ffe0a0');
        await sleep(700);
        view('host');
        await host.say('n' + out.n);
      },
      result: out => [
        h('b.' + hue(out.n), String(out.n)),
        h('span', out.n ? `${REDS.has(out.n) ? 'Red' : 'Black'}, ${out.n % 2 ? 'odd' : 'even'}` : 'Zero'),
      ],
      wins: out => k => roulettePays(k, out.n) > 0,
    };
  }
  function baccaratShow() {
    const X = [-1.15, 1.15];
    const names = ['Player', 'Banker'];
    const T = V.scenes.table(S, sfx, {
      felt: FELT[def.dealer],
      shoe: [3.5, 0.5, -2.2],
      ring: { cz: -5.4, r: 3.7 },
      tray: -3.25,
    });
    const tag = names.map((n, i) => {
      const e = h('span.tag2', n);
      S.label(e, V.V3(X[i], 0, 1.02));
      return e;
    });
    S.frame(
      [
        [-2.25, 0, -0.95],
        [2.25, 0, -0.95],
        [-2.25, 0, 1.24],
        [2.25, 0, 1.24],
      ],
      [0, 1.8, 1],
    );
    for (const x of X)
      T.print(
        2.16,
        1.62,
        (p, w, h2) => {
          p.strokeStyle = '#ffe0a090';
          p.lineWidth = 10;
          p.beginPath();
          p.roundRect(10, 10, w - 20, h2 - 20, 70);
          p.stroke();
        },
        x,
        -0.05,
      );
    const clear = async () => {
      tag.forEach((e, i) => {
        e.className = 'tag2 pin';
        e.textContent = names[i];
      });
      await T.sweep(220);
    };
    return {
      rest() {},
      clear,
      async play(g2) {
        host.say('done');
        host.learn(['pthird', 'bthird', 'natural', g2.winner + (g2.winner === 'banker' ? g2.B : g2.P)]);
        await sleep(def.quick ? 1500 : 2300);
        view('cam');
        await clear();
        const seen = [[], []];
        const held = [[], []];
        const put = async (i, k) => {
          seen[i].push(k);
          held[i].forEach((q, j) => T.move(q, V.scenes.fan(j, seen[i].length, X[i], -0.05)));
          held[i].push(
            await T.deal(k, V.scenes.fan(seen[i].length - 1, seen[i].length, X[i], -0.05), {
              ms: def.quick ? 340 : 520,
            }),
          );
          tag[i].textContent = `${names[i]} ${bacTotal(seen[i])}`;
          await sleep(def.quick ? 90 : 160);
        };
        for (const i of [0, 1]) {
          await put(0, g2.player[i]);
          await put(1, g2.banker[i]);
        }
        if (!g2.player[2] && !g2.banker[2] && Math.max(g2.P, g2.B) >= 8) await host.say('natural');
        for (const [i, k, line] of [
          [0, g2.player[2], 'pthird'],
          [1, g2.banker[2], 'bthird'],
        ])
          if (k) {
            host.say(line);
            await sleep(700);
            await put(i, k);
          }
        if (g2.winner !== 'tie') {
          const i = g2.winner === 'player' ? 0 : 1;
          tag[i].classList.add('w');
          T.spark(X[i], -0.05);
        }
        await sleep(500);
        view('host');
        await host.say(g2.winner + (g2.winner === 'banker' ? g2.B : g2.P));
      },
      result: g2 => [
        h('b.' + { player: 'k', banker: 'r', tie: 'g' }[g2.winner], `${g2.P} : ${g2.B}`),
        h('span', { player: 'Player wins', banker: 'Banker wins', tie: 'Tie' }[g2.winner]),
      ],
      wins: g2 => k => k === g2.winner,
    };
  }
  /** Cuts between the dealer and the camera over the table. Whichever isn't on screen sits in the corner. */
  let off3d = 0;
  const view = v => {
    stage.setAttribute('data-view', v);
    clearTimeout(off3d);
    if (v === 'cam') S.hide(false);
    else off3d = setTimeout(() => S.hide(true), 500); // once the fade is over
  };
  view('host');

  // ---- the clock ----
  let ends = 0;
  let warned = false;
  const tick = setInterval(() => {
    const left = Math.max(0, ends - performance.now());
    const n = Math.ceil(left / 1000);
    if (clock.textContent !== String(n)) {
      clock.textContent = n;
      if (phase === 'bet' && n <= 3 && n > 0) sfx('tick', 0.6);
    }
    if (now) ring.style.setProperty('--at', phase === 'bet' ? left / def.bet : 0);
    ring.classList.toggle('soon', phase === 'bet' && n <= 5);
    if (phase === 'bet' && !warned && left < 5200 && left > 3500) {
      warned = true;
      host.say('last');
    }
  }, 100);

  const paintPast = list => {
    fill(
      past,
      list.slice(0, 14).map(r => chipOf(def.game, r.out)),
    );
    board.set(list.map(r => (def.game === 'roulette' ? r.out.n : r.out.winner)));
  };
  function finish(x) {
    const rounds = [...mine.values()].filter(r => r.over && !r.shown);
    const bet = cents(rounds.reduce((a, r) => a + r.bet, 0));
    const pay = cents(rounds.reduce((a, r) => a + r.pay, 0));
    rounds.forEach(r => r.reveal());
    const net = cents(pay - bet);
    s.mark(show.wins(x.out));
    fill(
      outcome,
      ...show.result(x.out),
      bet > 0 &&
        h(
          'em' + (net > 0 ? '.up' : ''),
          net > 0 ? `You won ${amt(net)}` : net === 0 ? 'Bet back' : `You lost ${amt(-net)}`,
        ),
    );
    outcome.classList.add('on');
    if (net > 0) {
      sfx(pay / bet >= 10 ? 'big' : 'win', pay / bet);
    }
    paintPast(x.past);
    paintPeople(x);
    paintMoney();
    lastRound = { secret: x.secret, no: x.no, hash: x.hash };
    proof.disabled = false;
    return net;
  }
  async function run() {
    let first = true;
    let greeted = false;
    while (!dead) {
      let x;
      try {
        x = await store.table(id, mine);
      } catch (e) {
        if (dead) return;
        if (first) toast(e.message);
        state.textContent = 'Reconnecting';
        await sleep(2500);
        continue;
      }
      if (dead) return;
      now = x;
      first = false;
      ends = performance.now() + x.left;
      paintPeople(x);
      if (x.phase === 'bet') {
        if (seenNo !== x.no) {
          // a new round: clear the cloth and open the betting
          seenNo = x.no;
          for (const [k, r] of mine)
            if (r.nonce !== x.no) {
              r.reveal(); // a result nobody saw land still counts
              mine.delete(k);
            }
          paintPast(x.past);
          outcome.classList.remove('on');
          show.clear();
          s.mark(() => false);
          hash.textContent = x.hash;
          warned = x.left < 5000;
          label = mine.size ? 'Add to your bet' : 'Place bet';
          s.settle(placed());
          if (x.left > 4000) host.say(greeted ? (Math.random() < 0.5 ? 'bets' : 'bets2') : 'hello').then(() => {});
          greeted = true;
        }
        phase = 'bet';
        view('host');
        state.textContent = `Round ${x.no}`;
        s.lock(false);
        paintGo();
        paintMoney();
        // look again halfway for who else has bet, and as soon as betting closes
        const half = x.left > 7000 ? x.left / 2 : x.left + 40;
        await sleep(half);
        continue;
      }
      // betting has closed, and the result is in
      phase = 'play';
      if (s.loose) toast('Those chips weren’t placed in time, so they’re back in your balance');
      s.settle(placed());
      s.lock(true);
      paintGo();
      paintMoney();
      const gone = def.play - x.left;
      hash.textContent = x.hash;
      if (mine.size) lastBets = placed();
      if (seenNo === x.no && gone < 2500) {
        await show.play(x.out);
        if (dead) return;
        const net = finish(x);
        if (net > 0) host.say('yours');
      } else {
        seenNo = x.no; // arrived part way through
        show.rest(x.out);
        finish(x);
        state.textContent = `Round ${x.no}`;
      }
      const left = ends - performance.now();
      await sleep(Math.max(60, left + 60));
    }
  }

  const how = h(
    'ul.how',
    { hidden: true },
    [
      'Tap the chips onto the table, then press Place bet before the clock runs out. Chips you haven’t placed don’t count.',
      'Everyone at the table plays the same round. The result comes from a seed whose hash is shown before you bet.',
      ...g.how.slice(1),
    ].map(t => h('li', t)),
  );
  const [log, off1] = betsTable(def.game);
  const panel = h(
    'div.panel',
    h('div.f', h('span', 'Chip value', h('span', 'Balance ', balance)), chips),
    s.opts,
    again,
    go,
    mineBox,
    people,
  );
  document.querySelector('#main').append(
    h('div.game.livegame', h('div.gbody', panel, h('div.table', stage, cloth))),
    h(
      'section.ginfo',
      h('h1', def.name),
      h('span', `${usd(def.min)} to ${usd(def.max)}`),
      h('span', 'House edge ', h('b', g.edge)),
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
      proof,
      how,
    ),
    board.el,
    h(
      'section.promise',
      icon('shield'),
      h('div', h('b', 'This round is already sealed'), h('small', 'Its hash: ', hash)),
    ),
    h(
      'section.shelf',
      h('div.shelf-h', h('h2', 'More live tables')),
      h('div.track.rooms.lives', LIVE.filter(t => t.id !== id).map(liveRoom)),
    ),
    log,
  );
  proof.disabled = true;
  s.lock(true);
  paintMoney();
  host.learn(['hello', 'bets', 'bets2', 'last', 'done', 'yours']);
  run();
  const off2 = store.on(paintMoney);
  return () => {
    dead = true;
    wait.forEach(clearTimeout);
    clearInterval(tick);
    host.hush();
    // a result still playing out is added to the balance straight away
    mine.forEach(r => r.over && r.reveal());
    clearTimeout(off3d);
    S.kill();
    stopLoops();
    off1();
    off2();
  };
}
