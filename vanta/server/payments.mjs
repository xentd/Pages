/* Deposits and withdrawals. Money is only credited when the provider's signed message arrives, never on the page's word,
   and a withdrawal is held in its own account from the moment it's asked for until the provider says it has gone. */
import { q, atomic } from './db.mjs';
import { account, post, HOUSE, VAULT } from './ledger.mjs';
import { audit } from './audit.mjs';
import { config } from './config.mjs';
import { code as newCode, limit, refuse } from './util.mjs';
import { allowDeposit, spend } from './safer.mjs';
import { confirm } from './auth.mjs';
import { walletOf } from './play.mjs';
import { tell } from './live.mjs';
import { notify } from './notices.mjs';
import { sandbox, simulatePayment } from './sandbox.mjs';
import { PAY_MAX as MAX, PAY_MIN as MIN, coinById, netOf } from '../js/core/coins.js';

/** Providers that can be used. Live ones would be added here, after the compliance gate has been cleared and removed. */
const PROVIDERS = { sandbox };
const now = () => Date.now();
const goodKey = k => (typeof k === 'string' && /^[\w-]{8,40}$/.test(k)) || refuse(400, 'Bad request');
const already = (u, b) => q('SELECT id FROM payments WHERE user=? AND key=?').get(u.id, b.key)?.id;
const show = p => ({
  code: p.code,
  way: p.way,
  coin: p.asset,
  amount: p.amount,
  settled: p.settled,
  state: p.state,
  reason: p.reason,
  address: p.address,
  made: p.made,
  until: p.until,
  provider: p.provider,
  net: p.net,
  tag: p.tag,
  conf: p.conf,
  need: p.need,
  any: !!p.anyway,
});
const byId = id => q('SELECT * FROM payments WHERE id=?').get(id);

function step(p, state, detail = {}, more = {}) {
  const cols = Object.keys(more);
  q(`UPDATE payments SET state=?, updated=?${cols.map(c => `, ${c}=?`).join('')} WHERE id=?`).run(
    state,
    now(),
    ...Object.values(more),
    p.id,
  );
  q('INSERT INTO payment_events(payment,state,detail,t) VALUES(?,?,?,?)').run(
    p.id,
    state,
    JSON.stringify(detail),
    now(),
  );
}
const announce = id => {
  const p = byId(id);
  if (['done', 'failed', 'refused'].includes(p.state))
    notify(p.user, 'payment', {
      way: p.way,
      state: p.state,
      coin: p.asset,
      amount: p.settled || p.amount,
      code: p.code,
    });
  tell('payment', { ...show(p), wallet: walletOf(p.user) }, p.user);
};
const read = (u, b) => {
  limit('pay' + u.id, 12, 6e4);
  goodKey(b.key);
  if (!Number.isInteger(b.amount) || b.amount < MIN || b.amount > MAX) refuse(400, 'Amounts are $10 to $50,000');
  return coinById[String(b.coin).toLowerCase()]?.sym || refuse(400, 'Choose a coin');
};

export function deposit(u, b) {
  // with no amount, the address takes whatever is sent to it
  const any = b.amount === undefined;
  if (any) b = { ...b, amount: MIN };
  const asset = read(u, b);
  const id = atomic(() => {
    const again = q('SELECT id FROM payments WHERE user=? AND key=?').get(u.id, b.key);
    if (again) return again.id;
    allowDeposit(u, b.amount);
    const net = netOf(asset.toLowerCase(), b.net);
    if (any) {
      // one open address for each coin and network, so asking again shows the same one
      const mine = q(
        "SELECT id FROM payments WHERE user=? AND way='in' AND state='waiting' AND anyway=1 AND asset=? AND net=? AND until>?",
      ).get(u.id, asset, net[0], now() + 3e5);
      if (mine) return mine.id;
    }
    if (q("SELECT COUNT(*) n FROM payments WHERE user=? AND way='in' AND state='waiting'").get(u.id).n >= 14)
      refuse(400, 'You have a lot of deposits waiting. Pay or let one expire first');
    const d = sandbox.createDeposit({ asset, amount: b.amount, need: net[2] });
    const id = Number(
      q(
        "INSERT INTO payments(code,key,user,way,book,asset,amount,provider,provider_ref,address,state,made,updated,until,net,tag,need,anyway) VALUES(?,?,?,'in','test',?,?,?,?,?,'waiting',?,?,?,?,?,?,?)",
      ).run(
        newCode(12),
        b.key,
        u.id,
        asset,
        b.amount,
        sandbox.name,
        d.ref,
        d.address,
        now(),
        now(),
        d.until,
        net[0],
        d.tag,
        net[2],
        any ? 1 : 0,
      ).lastInsertRowid,
    );
    step(byId(id), 'waiting');
    audit(u.id, u.id, 'deposit started', { code: byId(id).code, asset, amount: b.amount });
    return id;
  });
  return { payment: show(byId(id)) };
}
/** Sandbox only: plays the part of the player's own wallet sending the coins. */
export function pretendToPay(u, b) {
  const p =
    q("SELECT * FROM payments WHERE user=? AND code=? AND way='in' AND provider='sandbox'").get(
      u.id,
      String(b.code || ''),
    ) || refuse(404, 'That deposit doesn’t exist');
  const amount = b.amount ?? p.amount;
  if (!Number.isInteger(amount) || amount < 1 || amount > MAX) refuse(400, 'Enter an amount');
  if (p.anyway) {
    if (amount < MIN) refuse(400, 'The smallest deposit is $10');
    allowDeposit(u, amount);
  }
  if (!simulatePayment(p.provider_ref, amount)) refuse(400, 'That deposit has already been paid');
  return { payment: show(p) };
}

export async function withdraw(u, b) {
  const asset = read(u, b);
  const address = String(b.address || '').trim();
  if (!sandbox.addressOk(address))
    refuse(400, 'This is the sandbox, so only addresses that start with SANDBOX- are accepted. Never enter a real one');
  // a dropped connection makes the page ask again, and by then the two-step code has been used
  const before = already(u, b);
  if (before) return { payment: show(byId(before)), wallet: walletOf(u.id) };
  await confirm(u, b);
  const id = atomic(() => {
    const again = q('SELECT id FROM payments WHERE user=? AND key=?').get(u.id, b.key);
    if (again) return again.id;
    const cash = account(u.id, 'test', asset);
    if (cash.balance < b.amount) refuse(400, 'You don’t have that much in this coin');
    const code = newCode(12);
    const paidIn = q("SELECT COALESCE(SUM(settled),0) n FROM payments WHERE user=? AND way='in' AND state='done'").get(
      u.id,
    ).n;
    const { wagered } = q('SELECT wagered FROM rewards WHERE user=?').get(u.id);
    const why =
      b.amount > config.reviewOver
        ? 'Large withdrawal'
        : u.held_until > now()
          ? 'Password reset in the last day'
          : wagered < paidIn / 2
            ? 'Paid in and taken out with little play'
            : null;
    const id = Number(
      q(
        "INSERT INTO payments(code,key,user,way,book,asset,amount,provider,address,state,reason,made,updated,net) VALUES(?,?,?,'out','test',?,?,?,?,?,?,?,?,?)",
      ).run(
        code,
        b.key,
        u.id,
        asset,
        b.amount,
        sandbox.name,
        address,
        'review',
        why,
        now(),
        now(),
        netOf(asset.toLowerCase(), b.net)[0],
      ).lastInsertRowid,
    );
    post('withdrawal', u.id, code, [
      [cash, -b.amount],
      [account(u.id, 'test', asset, 'held'), b.amount],
    ]);
    step(byId(id), 'review', { why });
    audit(u.id, u.id, 'withdrawal asked for', { code, asset, amount: b.amount, review: why });
    if (!why) send(byId(id));
    return id;
  });
  return { payment: show(byId(id)), wallet: walletOf(u.id) };
}
function send(p) {
  const { ref } = PROVIDERS[p.provider].createPayout({ asset: p.asset, amount: p.amount, address: p.address });
  step(p, 'sending', {}, { provider_ref: ref, reason: null });
}
function giveBack(p, state, reason) {
  post('withdrawal returned', p.user, p.code, [
    [account(p.user, 'test', p.asset, 'held'), -p.amount],
    [account(p.user, 'test', p.asset), p.amount],
  ]);
  step(p, state, { reason }, { reason });
}
/** Moves money between the balance a player bets from and their vault. Taking it back out needs the password. */
export async function vault(u, b) {
  const asset = coinById[String(b.coin).toLowerCase()]?.sym || refuse(400, 'Choose a coin');
  goodKey(b.key);
  if (!Number.isSafeInteger(b.amount) || b.amount < 1) refuse(400, 'Enter an amount');
  const putIn = b.way === 'in';
  const ref = `${u.id}:${b.key}`;
  const moved = () => q("SELECT 1 FROM transfers WHERE kind IN ('vault in','vault out') AND ref=?").get(ref);
  if (moved()) return { wallet: walletOf(u.id) };
  if (!putIn) await confirm(u, b);
  atomic(() => {
    if (moved()) return;
    const cash = account(u.id, 'test', asset);
    const safe = account(u.id, 'test', asset, 'cash', VAULT);
    const [from, to] = putIn ? [cash, safe] : [safe, cash];
    if (from.balance < b.amount)
      refuse(400, putIn ? 'You don’t have that much in this coin' : 'Your vault doesn’t hold that much');
    post(putIn ? 'vault in' : 'vault out', u.id, ref, [
      [from, -b.amount],
      [to, b.amount],
    ]);
  });
  return { wallet: walletOf(u.id) };
}
/** An operator's decision on a withdrawal waiting for review. Nobody can approve their own. */
export function review(admin, { code, ok, reason }) {
  const id = atomic(() => {
    const p =
      q("SELECT * FROM payments WHERE code=? AND way='out' AND state='review'").get(String(code || '')) ||
      refuse(404, 'Nothing to review there');
    if (ok && p.user === admin.id) refuse(403, 'Someone else has to approve your own withdrawal');
    if (ok) send(p);
    else giveBack(p, 'refused', String(reason || 'Refused after review').slice(0, 120));
    q('UPDATE payments SET reviewed_by=? WHERE id=?').run(admin.id, p.id);
    audit(admin.id, p.user, ok ? 'withdrawal approved' : 'withdrawal refused', { code: p.code, reason });
    return p.id;
  });
  announce(id);
}

/** Acts on a provider's message. Each one counts once, however many times it's sent, and in whatever order. */
export function webhook(name, headers, raw) {
  const provider = Object.hasOwn(PROVIDERS, name) ? PROVIDERS[name] : refuse(404, 'Not found');
  apply(name, provider.readWebhook(headers, raw) || refuse(401, 'Bad signature'));
}
function apply(name, e) {
  const id = atomic(() => {
    if (!q('INSERT OR IGNORE INTO webhooks VALUES(?,?,?)').run(name, String(e.id), now()).changes) return null;
    let p = q('SELECT * FROM payments WHERE provider=? AND provider_ref=?').get(name, String(e.ref));
    if (!p || p.asset !== e.asset || !Number.isSafeInteger(e.amount) || e.amount < 1) refuse(400, 'Unknown payment');
    // More coins sent to an address that has already been paid are a new deposit, and still the player's. It has to be a
    // different transaction, though: the same one reported again, under any message number, is worth nothing.
    if (p.way === 'in' && p.state === 'done' && e.type === 'deposit.confirmed') {
      if (!e.tx || !p.tx || q('SELECT 1 FROM payments WHERE provider=? AND tx=?').get(name, String(e.tx))) return null;
      p = another(p, e);
    }
    if (
      e.type === 'deposit.seen' &&
      p.way === 'in' &&
      (['waiting', 'expired'].includes(p.state) || (p.state === 'confirming' && e.conf > p.conf))
    ) {
      const conf = Math.min(p.need, Math.max(0, Number(e.conf) || 0));
      step(p, 'confirming', { conf }, { conf, settled: e.amount });
    } else if (
      e.type === 'deposit.confirmed' &&
      p.way === 'in' &&
      ['waiting', 'confirming', 'expired'].includes(p.state)
    ) {
      // credit what actually arrived, even if it's late or not the amount asked for
      post('deposit', p.user, p.code, [
        [account(p.user, 'test', p.asset), e.amount],
        [account(HOUSE, 'test', p.asset, 'clearing'), -e.amount],
      ]);
      spend(p.user, { deposit: e.amount });
      step(
        p,
        'done',
        { amount: e.amount, tx: e.tx },
        { settled: e.amount, conf: p.need, tx: e.tx ? String(e.tx) : null },
      );
      audit(0, p.user, 'deposit credited', { code: p.code, amount: e.amount });
    } else if (e.type === 'payout.sent' && p.state === 'sending') {
      post('withdrawal sent', p.user, p.code, [
        [account(p.user, 'test', p.asset, 'held'), -p.amount],
        [account(HOUSE, 'test', p.asset, 'clearing'), p.amount],
      ]);
      step(p, 'done', {}, { settled: p.amount });
      audit(0, p.user, 'withdrawal sent', { code: p.code, amount: p.amount });
    } else if (e.type === 'payout.failed' && p.state === 'sending') {
      giveBack(p, 'failed', 'The provider couldn’t send it, so it’s back in your wallet');
      audit(0, p.user, 'withdrawal failed', { code: p.code });
    } else return null;
    return p.id;
  });
  if (id) announce(id);
}
function another(p, e) {
  const code = newCode(12);
  const id = q(
    "INSERT INTO payments(code,key,user,way,book,asset,amount,provider,provider_ref,address,state,made,updated,net,tag,need,anyway) VALUES(?,?,?,'in','test',?,?,?,?,?,'confirming',?,?,?,?,?,1)",
  ).run(
    code,
    'again-' + code,
    p.user,
    p.asset,
    e.amount,
    p.provider,
    `${p.provider_ref}#${code}`,
    p.address,
    now(),
    now(),
    p.net,
    p.tag,
    p.need,
  ).lastInsertRowid;
  step(byId(id), 'confirming', { again: p.code });
  return byId(id);
}
/** Messages get lost. Anything that has sat still for two minutes is looked up at the provider, and whatever was missed is
    acted on exactly as if the message had arrived. */
export async function chase(after = 12e4) {
  const late = q(
    "SELECT * FROM payments WHERE state IN ('waiting','confirming','sending') AND updated<? AND provider_ref IS NOT NULL ORDER BY COALESCE(chased,0) LIMIT 50",
  ).all(now() - after);
  for (const p of late) {
    q('UPDATE payments SET chased=? WHERE id=?').run(now(), p.id);
    const e = await PROVIDERS[p.provider].lookup(p.provider_ref);
    if (!e || q('SELECT 1 FROM webhooks WHERE provider=? AND event=?').get(p.provider, e.id)) continue;
    audit(0, p.user, 'missed payment message recovered', { code: p.code, type: e.type });
    apply(p.provider, e);
  }
}
/** Payments that should have finished by now, for a person to look at. */
export const stuck = () =>
  q(
    "SELECT p.*, u.name FROM payments p JOIN users u ON u.id=p.user WHERE p.state IN ('confirming','sending') AND p.updated<? ORDER BY p.id LIMIT 50",
  )
    .all(now() - 18e5)
    .map(p => ({ ...show(p), name: p.name }));
export function expireOld() {
  for (const p of q("SELECT * FROM payments WHERE state='waiting' AND until<?").all(now()))
    atomic(() => step(p, 'expired'));
}
export const payments = user => q('SELECT * FROM payments WHERE user=? ORDER BY id DESC LIMIT 60').all(user).map(show);
export const reviewList = () =>
  q("SELECT p.*, u.name FROM payments p JOIN users u ON u.id=p.user WHERE p.state='review' ORDER BY p.id")
    .all()
    .map(p => ({ ...show(p), name: p.name }));
