/* A stand-in payment provider for development. It behaves like a real one, with addresses, confirmations, signed webhooks,
   retries and failures, but it moves nothing. Every address starts with SANDBOX, so none can be mistaken for a real one. */
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { q } from './db.mjs';
import { config } from './config.mjs';
import { hmacHex } from './util.mjs';

const SECRET = hmacHex(config.key, 'sandbox webhook');
const id = n => randomBytes(n).toString('hex');
const DUE = () => Date.now() + config.sandboxDelay;

/** Every provider offers these four calls. A real one goes in its own file with the same shape. */
export const sandbox = {
  name: 'sandbox',
  book: 'test',
  createDeposit({ asset, amount, need = 1 }) {
    const ref = 'dep_' + id(8);
    const address = `SANDBOX-${asset}-${id(10)}`;
    q("INSERT INTO sandbox(ref,way,asset,amount,address,state,need) VALUES(?,'in',?,?,?,'waiting',?)").run(
      ref,
      asset,
      amount,
      address,
      need,
    );
    const tag = asset === 'XRP' ? String(randomInt(1e8, 1e9)) : null;
    return { ref, address, tag, until: Date.now() + 36e5 };
  },
  createPayout({ asset, amount, address }) {
    const ref = 'pay_' + id(8);
    q("INSERT INTO sandbox(ref,way,asset,amount,address,state,due) VALUES(?,'out',?,?,?,'sending',?)").run(
      ref,
      asset,
      amount,
      address,
      DUE(),
    );
    return { ref };
  },
  /** Checks the signature on the exact bytes received, and refuses anything older than five minutes. */
  readWebhook(headers, raw) {
    const m = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(headers['vanta-signature'] || '');
    if (!m || Math.abs(Date.now() - m[1]) > 3e5) return null;
    if (!timingSafeEqual(Buffer.from(hmacHex(SECRET, `${m[1]}.${raw}`)), Buffer.from(m[2]))) return null;
    return JSON.parse(raw);
  },
  /** What the provider's own records say, as the message it should already have sent. Null while nothing is final. */
  lookup(ref) {
    const p = q("SELECT * FROM sandbox WHERE ref=? AND state IN ('done','failed')").get(ref);
    return p && finalEvent(p);
  },
  addressOk: a => /^SANDBOX-[A-Za-z0-9-]{4,60}$/.test(a),
};
/** Stands in for the player sending the coins. `amount` can differ from what was asked, as it can in real life. */
export function simulatePayment(ref, amount) {
  return (
    q("UPDATE sandbox SET state='paid', paid=?, due=? WHERE ref=? AND way='in' AND state='waiting'").run(
      amount,
      DUE(),
      ref,
    ).changes === 1
  );
}

const finalEvent = p => {
  const type = p.way === 'in' ? 'deposit.confirmed' : p.state === 'failed' ? 'payout.failed' : 'payout.sent';
  return {
    id: `${p.ref}:${type}`,
    type,
    ref: p.ref,
    amount: p.way === 'in' ? p.paid : p.amount,
    asset: p.asset,
    tx: `${p.ref}:tx`,
  };
};
async function deliver(event, tries = 0) {
  const raw = JSON.stringify(event);
  const t = Date.now();
  try {
    const r = await fetch(`http://127.0.0.1:${config.port}/api/webhooks/sandbox`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'vanta-signature': `t=${t},v1=${hmacHex(SECRET, `${t}.${raw}`)}` },
      body: raw,
    });
    if (r.ok) return;
    throw new Error(String(r.status));
  } catch {
    if (tries < 6) setTimeout(() => deliver(event, tries + 1), 500 * 2 ** tries).unref();
  }
}
/** Moves waiting payments along: seen, then confirmed; or sent, or failed when the address ends in FAIL. */
export function tick() {
  for (const p of q('SELECT * FROM sandbox WHERE due IS NOT NULL AND due<=?').all(Date.now())) {
    const event = (type, conf) =>
      deliver({
        id: `${p.ref}:${type}${conf ? ':' + conf : ''}`,
        type,
        ref: p.ref,
        amount: p.way === 'in' ? p.paid : p.amount,
        asset: p.asset,
        tx: `${p.ref}:tx`,
        ...(conf !== undefined && { conf }),
      });
    if (p.way === 'in' && p.step < p.need) {
      // seen first, then counted one block at a time until there are enough
      q('UPDATE sandbox SET step=step+1, due=? WHERE ref=?').run(DUE(), p.ref);
      event('deposit.seen', p.step);
    } else {
      const type = p.way === 'in' ? 'deposit.confirmed' : /FAIL$/i.test(p.address) ? 'payout.failed' : 'payout.sent';
      q('UPDATE sandbox SET state=?, due=NULL WHERE ref=?').run(type === 'payout.failed' ? 'failed' : 'done', p.ref);
      event(type);
    }
  }
}
export { deliver, SECRET };
