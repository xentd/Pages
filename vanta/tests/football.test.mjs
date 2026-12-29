// Real football: the prices, the rules, and bets on a real server that reads a stand-in for the match source.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import { boot, wait } from './helper.mjs';
import { feed, season } from './feed.mjs';
import * as F from '../js/core/football.js';
import { LAST } from '../js/core/last-season.js';

const HOUR = 36e5;
const DAY = 24 * HOUR;

// ---- the sums ----
test('the chances on every match add up, whatever the sides', () => {
  for (const xh of [0.3, 0.9, 1.6, 3.4])
    for (const xa of [0.2, 1.1, 2.7]) {
      const c = F.chances(xh, xa);
      for (const set of ['hda', 'ou', 'yn']) assert.ok(Math.abs([...set].reduce((a, k) => a + c[k], 0) - 1) < 1e-12);
      assert.ok(Object.values(c).every(p => p > 0 && p < 1));
    }
});
test('prices worked out match by match through a real season come close to what happened', () => {
  const all = season().map(m => ({ ...m, t: Date.parse(m.date + 'Z') }));
  const sum = {};
  let n = 0;
  for (const t of new Set(all.map(m => m.t))) {
    const known = all.map(({ score, ...m }) => (m.t < t ? { ...m, score } : m));
    for (const m of F.board(known, t - 1)) {
      if (m.t !== t || !m.odds) continue;
      n++;
      const { score } = all.find(x => x.id === m.id);
      for (const k in F.PICKS) {
        const x = (sum[k] ||= { said: 0, was: 0 });
        x.said += (F.RETURN * 100) / m.odds[k];
        x.was += F.PICKS[k].wins(...score) ? 1 : 0;
      }
    }
  }
  assert.ok(n > 230, `${n} matches priced`);
  for (const [k, x] of Object.entries(sum))
    assert.ok(Math.abs(x.said - x.was) / n < 0.08, `${k}: ${x.said / n} ${x.was / n}`);
});
test('no price is offered before both sides have played enough, or once a match has started', () => {
  const now = Date.now();
  const m = (id, t, home, away, score) => ({ id, t, home, away, round: 1, ...(score && { score }) });
  const few = [1, 2, 3, 4].map(i => m(i, now - i * DAY, 'A', 'B', [1, 0]));
  const next = [m(9, now + HOUR, 'A', 'B'), m(10, now - 1, 'A', 'B')];
  assert.ok(F.board([...few, ...next], now).every(x => !x.odds));
  const [ready, started] = F.board([...few, m(5, now - 5 * DAY, 'B', 'A', [0, 0]), ...next], now).slice(-2);
  assert.ok(ready.odds && !started.odds);
});
test('last season’s strengths fit the names OpenLigaDB uses, and only promoted sides are new', () => {
  const now = {
    pl: 'FC Arsenal|Manchester City|Brighton & Hove Albion|FC Liverpool|Aston Villa|Leeds United|Brentford F.C.|Chelsea FC|Hull City|Newcastle United FC|Tottenham Hotspur FC|AFC Bournemouth|Nottingham Forest|Everton FC|Sunderland|Coventry City|Manchester United FC|Fulham FC|Crystal Palace FC|Ipswich Town',
    bl1: 'Bayer 04 Leverkusen|SC Freiburg|Borussia Dortmund|FC Bayern München|RB Leipzig|FC Augsburg|SV 07 Elversberg|Eintracht Frankfurt|SV Werder Bremen|TSG Hoffenheim|1. FC Köln|1. FSV Mainz 05|VfB Stuttgart|Hamburger SV|SC Paderborn 07|FC Schalke 04|1. FC Union Berlin|Borussia Mönchengladbach',
  };
  const fresh = l => now[l].split('|').filter(n => !LAST[l].sides[F.sideKey(n)]);
  assert.deepEqual(fresh('pl'), ['Hull City', 'Coventry City', 'Ipswich Town']);
  assert.deepEqual(fresh('bl1'), ['SV 07 Elversberg', 'SC Paderborn 07', 'FC Schalke 04']);
});
test('returns are exact, round down, and stop at the limit', () => {
  assert.equal(F.returns(1000, [185]), 1850);
  assert.equal(F.returns(33, [133]), 43);
  assert.equal(F.returns(1, [101, 101, 101]), 1);
  assert.equal(F.returns(1000000, Array(10).fill(5000)), F.MAX_RETURN);
});
test('odd data from the source is dropped rather than guessed at', () => {
  const good = {
    matchID: 5,
    matchDateTimeUTC: '2026-12-19T14:30:00Z',
    team1: { teamName: 'A' },
    team2: { teamName: 'B' },
    matchIsFinished: true,
    matchResults: [{ resultTypeID: 2, pointsTeam1: 2, pointsTeam2: 1 }],
  };
  assert.deepEqual(F.readMatch(good).score, [2, 1]);
  const english = n => F.readMatch({ ...good, team1: { teamName: n } }, 'pl').home;
  assert.deepEqual(
    ['FC Liverpool', 'Brentford F.C.', 'AFC Bournemouth', 'Newcastle United FC', 'Hull City'].map(english),
    ['Liverpool', 'Brentford', 'Bournemouth', 'Newcastle United', 'Hull City'],
  );
  for (const bad of [
    null,
    {},
    { ...good, matchID: 'x' },
    { ...good, matchDateTimeUTC: 'soon' },
    { ...good, team1: null },
  ])
    assert.equal(F.readMatch(bad), null);
  const unscored = [
    { matchIsFinished: false },
    { matchResults: [] },
    { matchResults: undefined },
    { matchResults: [{ resultTypeID: 1, pointsTeam1: 2, pointsTeam2: 1 }] },
    { matchResults: [{ resultTypeID: 2, pointsTeam1: -1, pointsTeam2: 1 }] },
    { matchResults: [{ resultTypeID: 2, pointsTeam1: '2', pointsTeam2: 1 }] },
  ];
  for (const x of unscored) assert.equal(F.readMatch({ ...good, ...x }).score, undefined);
});
test('settling: won, lost, returned, and accumulators with a match called off', () => {
  const t = 1e12;
  const placed = t - HOUR;
  const leg = (m, k, p) => ({ m, k, p, t });
  const is = (legs, scores, at) =>
    F.settleSlip({ t: placed, stake: 1000, legs }, id => ({ id, t, ...(scores[id] && { score: scores[id] }) }), at);
  const later = t + 3 * HOUR;
  assert.equal(is([leg(1, 'h', 200)], { 1: [2, 1] }, t + HOUR).state, 'open'); // a score that turns up too early waits
  assert.deepEqual([is([leg(1, 'h', 200)], { 1: [2, 1] }, later)].map(r => [r.state, r.pay])[0], ['won', 2000]);
  assert.equal(is([leg(1, 'a', 200)], { 1: [2, 1] }, later).state, 'lost');
  assert.equal(is([leg(1, 'h', 200)], {}, later).state, 'open');
  assert.deepEqual([is([leg(1, 'h', 200)], {}, t + 15 * DAY)].map(r => [r.state, r.pay])[0], ['void', 1000]);
  const two = [leg(1, 'h', 200), leg(2, 'o', 150)];
  assert.equal(is(two, { 1: [2, 1] }, later).state, 'open');
  assert.equal(is(two, { 1: [0, 1] }, later).state, 'lost'); // one lost leg is enough
  assert.equal(is(two, { 1: [2, 1], 2: [2, 1] }, later).pay, 3000);
  assert.equal(is(two, { 1: [2, 1] }, t + 15 * DAY).pay, 2000); // the match called off drops out
  const early = { id: 1, t: placed - 1, score: [2, 1] };
  assert.equal(F.settleSlip({ t: placed, stake: 1000, legs: [leg(1, 'h', 200)] }, () => early, later).state, 'void');
});

// ---- a real server ----
let src, s, ann, bob, owner;
const slip = (p, bets, o = {}) => p.post('slip', { bets, coin: 'usdt', key: randomUUID(), ...o });
const one = (m, k, stake = 1000) => ({ stake, legs: [{ m: m.id, k, p: m.odds[k] }] });
const books = async () => assert.deepEqual((await owner.post('admin/check')).books.faults, []);
const upcoming = async () => (await ann.get('football?league=bl1')).list.filter(m => m.odds);
const until = async f => {
  for (let i = 0; i < 130; i++) {
    const x = await f();
    if (x) return x;
    await wait(100);
  }
  throw new Error('It never happened');
};
before(async () => {
  src = await feed();
  s = await boot({ SPORTS_FEED: src.url, SPORTS_PACE: '200000' });
  owner = s.person();
  await owner.join('Boss', { invite: 'ownercode' });
  [ann, bob] = [s.person(), s.person()];
  await ann.join('ann');
  await bob.join('bob');
  await ann.fund(100000);
  await bob.fund(3000);
  await until(async () => (await ann.get('football?league=bl1')).list.length);
});
after(async () => {
  await s.end();
  src.end();
});

test('real fixtures come through with prices, and a league that fails doesn’t take the others down', async () => {
  const x = await s.person().get('football?league=bl1'); // no account needed to look
  assert.ok(x.open && x.read > 0);
  const next = x.list.filter(m => m.odds);
  assert.ok(next.length >= 9);
  assert.ok(next.every(m => m.t > Date.now() && Object.keys(m.odds).length === 7 && !m.score));
  const third = await ann.get('football?league=bl3');
  assert.deepEqual([third.open, third.list], [false, []]);
  assert.equal((await ann.get('football?league=__proto__')).league, 'pl');
  assert.equal(x.table.length, 18);
  assert.deepEqual(
    x.table.map(r => r.pts),
    x.table.map(r => r.pts).sort((a, b) => b - a),
  );
  assert.ok(x.table.every(r => r.p === 20 && r.w + r.d + r.l === r.p && r.pts === r.w * 3 + r.d));
});
test('the page can’t name its own price, match, score or stake', async () => {
  const [m, m2] = await upcoming();
  const start = await ann.balance();
  const bad = [
    [{ stake: 1000, legs: [{ m: m.id, k: 'h', p: 5000 }] }],
    [{ stake: 1000, legs: [{ m: m.id, k: 'constructor', p: 200 }] }],
    [{ stake: 1000, legs: [{ m: 1, k: 'h', p: 200 }] }],
    [{ stake: 1000, legs: [{ m: String(m.id), k: 'h', p: m.odds.h }] }],
    [{ ...one(m, 'h'), stake: 0 }],
    [{ ...one(m, 'h'), stake: -500 }],
    [{ ...one(m, 'h'), stake: 10.5 }],
    [{ ...one(m, 'h'), stake: 1e9 }],
    [{ stake: 1000, legs: [...one(m, 'h').legs, ...one(m, 'o').legs] }],
    [{ stake: 1000, legs: [] }],
    [],
    'all',
    Array(11).fill(one(m, 'h')),
    [one(m2, 'h'), { stake: 1000, legs: [{ m: m.id, k: 'h', p: 1 }] }],
  ];
  for (const b of bad) assert.ok([400, 409].includes((await slip(ann, b)).status), JSON.stringify(b));
  const moved = await slip(ann, [{ stake: 1000, legs: [{ m: m.id, k: 'h', p: m.odds.h + 1 }] }]);
  assert.deepEqual([moved.status, moved.moved], [409, [{ m: m.id, k: 'h', p: m.odds.h }]]);
  assert.equal((await slip(s.person(), [one(m, 'h')])).status, 401);
  assert.equal(await ann.balance(), start);
  await books();
});
test('a repeated request is one bet, and ten at once can’t spend more than there is', async () => {
  const m = (await upcoming())[6]; // still to come when the last test looks at it
  const key = randomUUID();
  const start = await ann.balance();
  const twice = await Promise.all([1, 2, 3].map(() => slip(ann, [one(m, 'd', 700)], { key })));
  assert.equal(new Set(twice.map(r => r.bets[0].code)).size, 1);
  assert.equal(await ann.balance(), start - 700);
  const rush = await Promise.all(Array.from({ length: 10 }, () => slip(bob, [one(m, 'h', 1000)])));
  assert.equal(rush.filter(r => r.status === 200).length, 3);
  assert.equal(await bob.balance(), 0);
  await books();
});
test('bets close at kick-off, pay the real score to the cent, and can’t be changed afterwards', async () => {
  const off = Date.now() + 2500;
  const src4 = (await upcoming()).slice(0, 3).map(m => src.matches.find(x => x.id === m.id));
  for (const x of src4) x.t = off;
  const [a, b, c] = await until(async () => {
    const l = (await upcoming()).filter(m => m.t === off);
    return l.length === 3 && src4.map(x => l.find(m => m.id === x.id));
  });
  const start = await ann.balance();
  const right = x => ['h', 'd', 'a'].find(k => F.PICKS[k].wins(...x.real));
  const wrong = x => ['h', 'd', 'a'].find(k => !F.PICKS[k].wins(...x.real));
  const [ka, kb] = [right(src4[0]), right(src4[1])];
  const placed = await slip(ann, [
    one(a, ka, 1234),
    one(b, wrong(src4[1]), 500),
    { stake: 777, legs: [...one(a, ka).legs, ...one(b, kb).legs] },
    { stake: 900, legs: [...one(a, ka).legs, ...one(c, 'h').legs] }, // c is called off
    one(c, 'o', 650),
  ]);
  assert.equal(placed.status, 200);
  assert.equal(await ann.balance(), start - 1234 - 500 - 777 - 900 - 650);
  await books();
  // the matches kick off: no more bets, whatever price the page still shows
  await wait(Math.max(0, off - Date.now()) + 20);
  const late = await slip(ann, [one(a, ka)]);
  assert.deepEqual([late.status, late.closed], [400, a.id]);
  // the real scores arrive for two of them
  src4[0].score = src4[0].real;
  src4[1].score = src4[1].real;
  const find = i => async () =>
    (await ann.get('slips')).list.find(x => x.code === placed.bets[i].code && x.state !== 'open');
  const [w, l, acca] = [await until(find(0)), await until(find(1)), await until(find(2))];
  assert.deepEqual([w.state, w.pay], ['won', Math.floor((1234 * a.odds[ka]) / 100)]);
  assert.deepEqual([l.state, l.pay], ['lost', 0]);
  assert.deepEqual([acca.state, acca.pay], ['won', F.returns(777, [a.odds[ka], b.odds[kb]])]);
  assert.deepEqual(w.legs[0].score, src4[0].real);
  // the third is never played: single returned, and the accumulator goes on without it
  const [part, back] = [await until(find(3)), await until(find(4))];
  assert.deepEqual([part.state, part.pay], ['won', Math.floor((900 * a.odds[ka]) / 100)]);
  assert.deepEqual([back.state, back.pay], ['void', 650]);
  assert.equal(await ann.balance(), start - 4061 + w.pay + acca.pay + part.pay + back.pay);
  const kinds = (await ann.get('notices')).list
    .filter(n => n.kind === 'slip')
    .map(n => n.detail.state)
    .sort();
  assert.deepEqual(kinds, ['lost', 'void', 'won', 'won', 'won']);
  const total = (await ann.get('overview')).games.find(g => g.game === 'football');
  assert.deepEqual([total.rounds, total.staked], [4, 1234 + 500 + 777 + 900]); // a returned bet isn't counted
  await books();
  const db = new DatabaseSync(join(s.dir, 'vanta.db'));
  assert.throws(() => db.exec(`UPDATE slips SET pay=1 WHERE code='${l.code}'`), /can't be changed/);
  assert.throws(() => db.exec(`DELETE FROM slips WHERE code='${l.code}'`), /can't be deleted/);
  db.close();
  // a score corrected after paying out changes nothing
  src4[0].score = [0, 9];
  await wait(700);
  assert.equal((await ann.get('slips')).list.find(x => x.code === w.code).pay, w.pay);
});
test('open bets hold an account open, and limits and breaks apply to football too', async () => {
  const carl = s.person();
  await carl.join('carl');
  await carl.fund(5000);
  const [m] = await upcoming();
  await carl.post('safer/limit', { kind: 'stake', period: 'day', amount: 2000 });
  assert.equal((await slip(carl, [one(m, 'h', 1500)])).status, 200);
  const over = await slip(carl, [one(m, 'a', 600)]);
  assert.deepEqual([over.status, over.limit], [403, true]);
  const shut = await carl.post('close', { pass: 'plum teapot 47' });
  assert.equal(shut.status, 400);
  assert.match(shut.error, /football/);
  await carl.post('safer/break', { ms: DAY });
  assert.equal((await slip(carl, [one(m, 'h', 100)])).status, 403);
});
test('bets survive a restart, and old prices are never taken when the source is down', async () => {
  const open = (await bob.get('slips')).list.filter(x => x.state === 'open');
  assert.equal(open.length, 3);
  const [m] = await upcoming();
  await s.stop();
  const db = new DatabaseSync(join(s.dir, 'vanta.db'));
  db.exec(`UPDATE feeds SET read=${Date.now() - 7 * HOUR}`);
  db.close();
  src.down = true;
  const again = await boot({ SPORTS_FEED: src.url, SPORTS_PACE: '200000' }, s.dir);
  Object.assign(s, { base: again.base, stop: again.stop, end: again.end, child: again.child });
  assert.equal((await bob.get('slips')).list.filter(x => x.state === 'open').length, 3);
  const board = await ann.get('football?league=bl1');
  assert.ok(!board.open && board.list.length > 0);
  const r = await slip(ann, [one(m, 'h')]);
  assert.equal(r.status, 503);
  src.down = false;
  await until(async () => (await ann.get('football?league=bl1')).open);
  assert.equal((await slip(ann, [one((await upcoming())[0], 'h')])).status, 200);
  await books();
});
