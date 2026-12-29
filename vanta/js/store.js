/* What the pages know about the player. Everything here is a copy of what the backend said. Amounts are in dollars. */
import { api, once } from './api.js';
import { COINS } from './core/coins.js';
import { DAY, RAKE_UNIT, rankFor, rankPrize } from './core/rewards.js';

export const cents = x => Math.round((x + Number.EPSILON) * 100) / 100;
const toCents = x => Math.round(x * 100);
const SET = 'vanta-settings';
const set = { sound: true, fast: false, slim: false, unit: 'usd' };
try {
  Object.assign(set, JSON.parse(localStorage.getItem('vanta-1'))?.set, JSON.parse(localStorage.getItem(SET)));
} catch {
  /* private mode */
}
const empty = () => ({
  me: null,
  wallet: { balances: {}, race: null, wagered: 0, rake: 0, claimed: 0, daily: 0, week: 0, tasks: {} },
  open: [],
  bets: [],
  more: null,
});
let d = empty();
let info = { signup: 'open', setup: false };
/** Payouts the table hasn't shown yet. They're already in the account, and stay out of sight until the ball lands. */
const unseen = {};

const subs = new Set();
const changed = (what, x) => subs.forEach(f => f(what, x));
const pocket = id => ((d.wallet.balances[id.toUpperCase()] || 0) - (unseen[id] || 0)) / 100;
const line = b => ({ ...b, b: b.b / 100, p: b.p / 100 });

export const session = { since: Date.now(), rounds: 0, staked: 0, back: 0, line: [0] };
const clearSession = () => Object.assign(session, { since: Date.now(), rounds: 0, staked: 0, back: 0, line: [0] });

/** A round on the page. `over` and `pay` come from the backend; reveal() shows the result once the table has played it. */
class Table {
  constructor(r) {
    this.shown = false;
    this.take(r);
  }
  take(r) {
    const { bet, pay, staked, ...rest } = r;
    Object.assign(this, rest, {
      first: bet / 100,
      bet: staked / 100,
      pay: (pay || 0) / 100,
      coin: r.coin.toLowerCase(),
    });
    d.open = d.open.filter(x => x.code !== r.code);
    if (!r.over && !r.table?.startsWith('live-')) d.open.push(r);
    if (r.over && !this.counted) {
      this.counted = true;
      this.key = this.race ? 'race' : this.coin;
      unseen[this.key] = (unseen[this.key] || 0) + (pay || 0);
    }
  }
  async move(move) {
    const x = await api.post('move', { code: this.code, step: this.step, move });
    this.take(x.round);
    apply(x.wallet);
    return this;
  }
  /** Waits for a round with a clock to end. */
  async wait() {
    while (!this.over) {
      const x = await api.post('wait', { code: this.code });
      this.take(x.round);
      d.wallet = x.wallet;
    }
    return this;
  }
  reveal() {
    if (this.shown || !this.over) return null;
    this.shown = true;
    unseen[this.key] -= toCents(this.pay);
    const rec = {
      id: this.code,
      g: this.game,
      table: this.table,
      race: this.race,
      b: this.bet,
      first: toCents(this.first),
      p: this.pay,
      t: Date.now(),
      n: this.nonce,
      h: this.hash,
      c: this.client,
      k: this.coin,
      note: this.note,
      params: this.params,
      moves: this.moves,
      sealed: !this.secret,
      ...(this.secret && { seed: this.secret }),
    };
    if (!this.race) {
      d.bets.unshift(rec);
      d.bets.length = Math.min(d.bets.length, 60);
      session.rounds++;
      session.staked = cents(session.staked + rec.b);
      session.back = cents(session.back + rec.p);
      session.line.push(cents(session.back - session.staked));
      if (session.line.length > 400) session.line.splice(1, 1);
    }
    changed('round', rec);
    return rec;
  }
}
function apply(wallet, what = 'balance') {
  d.wallet = wallet;
  changed(what);
}

export const store = {
  online: api.online,
  get info() {
    return info;
  },
  get me() {
    return d.me;
  },
  /** False only on a server, before signing in. */
  get ready() {
    return !!d.me;
  },
  get policy() {
    return d.me?.policy || info.policy || { autobet: true, fast: true, buy: true, cycle: 0, together: 12 };
  },
  get state() {
    const coin = d.me?.coin || 'usdt';
    const w = d.wallet;
    return {
      coin,
      set,
      balance: pocket(coin),
      favs: d.me?.favs || [],
      rounds: d.bets,
      wagered: w.wagered / 100,
      rake: w.rake / RAKE_UNIT / 100,
      rank: rankFor(w.wagered),
      prize: rankPrize(w.wagered, w.claimed) / 100,
      tasks: w.tasks,
      week: w.week,
      open: d.open.length,
    };
  },
  on(f) {
    subs.add(f);
    return () => subs.delete(f);
  },
  /** Reads everything again: at the start, and after signing in or out. */
  async load(me) {
    if (me === undefined) {
      const x = await api.get('start');
      info = x;
      me = x.me;
    }
    for (const k in unseen) delete unseen[k];
    d = empty();
    if (me) {
      d = { ...empty(), me, wallet: me.wallet, open: me.open };
      const h = await api.get('bets');
      d.bets = h.list.map(line);
    }
    clearSession();
    changed('load');
  },
  async play(game, params, stake, { race = false, table } = {}) {
    const x = await api.post('play', {
      game,
      params,
      bet: toCents(stake),
      coin: this.state.coin,
      key: once(),
      race,
      table,
    });
    const t = new Table(x.round);
    apply(x.wallet);
    return t;
  },
  popular: () => api.get('popular'),
  /** Every live table at a glance: the round, the clock and the last results. */
  tables: () => api.get('tables'),
  /** A live table as it stands. `seen` holds this page's own bets on the round, by code. */
  async table(id, seen) {
    const x = await api.get('table?id=' + id);
    for (const r of x.mine || []) seen.has(r.code) ? seen.get(r.code).take(r) : seen.set(r.code, new Table(r));
    if (x.wallet) apply(x.wallet);
    return x;
  },
  async tableBet(id, no, params, stake, coin = this.state.coin) {
    const x = await api.post('table/bet', { id, no, params, bet: toCents(stake), coin, key: once() });
    const t = new Table(x.round);
    apply(x.wallet);
    return t;
  },
  /** A football league's matches, prices and scores. */
  football: league => api.get('football?league=' + league),
  slips: before => api.get('slips' + (before ? '?before=' + before : '')),
  /** `bets` is [{ legs: [{ m, k, p }], stake in dollars }]. The same key makes a repeat harmless. */
  async slip(bets, key) {
    const x = await api.post('slip', {
      bets: bets.map(b => ({ ...b, stake: toCents(b.stake) })),
      coin: this.state.coin,
      key,
    });
    apply(x.wallet);
    return x.bets;
  },
  /** The round left open in a game, if there is one. */
  waiting(game) {
    const r = d.open.find(x => x.game === game && !x.over);
    return r && new Table(r);
  },
  /** Every round left open, for the lobby. */
  unfinished: () =>
    d.open
      .filter(r => !r.ends && r.game !== 'crash')
      .map(r => ({ game: r.game, table: r.table, bet: r.staked / 100, race: r.race })),
  held: id => pocket(id),
  /** What is locked away in the vault, in one coin or in all of them. */
  vaulted: id =>
    (id ? d.wallet.vault?.[id.toUpperCase()] || 0 : Object.values(d.wallet.vault || {}).reduce((a, b) => a + b, 0)) /
    100,
  async vault(coin, amount, way, proof = {}) {
    apply((await api.post('vault', { coin, amount: toCents(amount), way, key: once(), ...proof })).wallet);
  },
  total: () => COINS.reduce((a, c) => a + pocket(c.id), 0),
  race: () => (d.wallet.race === null ? null : (d.wallet.race - (unseen.race || 0)) / 100),
  dailyIn: () => Math.max(0, d.wallet.daily + DAY - Date.now()),
  topped: () => !!d.wallet.topped,
  async claim(what, key) {
    const x = await api.post('claim', { what, key, coin: this.state.coin });
    apply(x.wallet, 'rewards');
    return x.amount / 100;
  },
  async swap(from, to, amount) {
    apply((await api.post('swap', { from, to, amount: toCents(amount), key: once() })).wallet, 'coin');
  },
  async use(coin) {
    d.me.coin = coin;
    changed('coin');
    await api.post('prefer', { coin });
  },
  async fav(id) {
    if (!d.me) return;
    d.me.favs = d.me.favs.includes(id) ? d.me.favs.filter(x => x !== id) : [...d.me.favs, id];
    changed('fav');
    await api.post('prefer', { favs: d.me.favs });
  },
  get fair() {
    return d.me?.fair;
  },
  async rotate(client) {
    d.me.fair = await api.post('rotate', { client });
    d.bets.forEach(b => {
      b.sealed = !b.seed && !d.me.fair.old.some(o => o.hash === b.h);
    });
    changed('seed');
  },
  set(k, v) {
    set[k] = v;
    try {
      localStorage.setItem(SET, JSON.stringify(set));
    } catch {
      /* private mode */
    }
    changed('set');
  },
  /** A wallet sent by the server on its own, when a payment lands. */
  wallet: w => apply(w),
  bets: async query => {
    const x = await api.get('bets?' + new URLSearchParams(query));
    return { list: x.list.map(line), more: x.more };
  },
};
