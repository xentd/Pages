/* How much one server can take. `node tests/load.mjs [players] [seconds]` starts a throwaway server, signs people up, has
   them all bet at once, and then proves the books. It isn't part of `npm test`. */
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { boot } from './helper.mjs';

const [people = 200, seconds = 20] = process.argv.slice(2).map(Number);
const s = await boot({ RATE_LIMITS: '100000', SANDBOX_DELAY: '1' });
const took = [];
const failed = {};
const call = async f => {
  const t = performance.now();
  const r = await f();
  took.push(performance.now() - t);
  if (r.status !== 200) failed[`${r.status} ${r.error}`] = (failed[`${r.status} ${r.error}`] || 0) + 1;
  return r;
};
const crowd = [];
for (let i = 0; i < people; i += 20)
  crowd.push(
    ...(await Promise.all(
      Array.from({ length: Math.min(20, people - i) }, async (_, k) => {
        const p = s.person();
        await p.join('Load' + (i + k));
        await p.fund(5000000);
        return p;
      }),
    )),
  );
console.log(`${people} people signed up, each with money in`);
let bets = 0;
const stop = Date.now() + seconds * 1000;
await Promise.all(
  crowd.map(async (p, n) => {
    for (let i = 0; Date.now() < stop; i++) {
      const pick = (n + i) % 10;
      if (pick < 5) await call(() => p.play('dice', { t: 50, over: true }, 100)).then(() => bets++);
      else if (pick < 7) await call(() => p.play('wyrm', {}, 100)).then(() => bets++);
      else if (pick < 8) await call(() => p.play('roulette', { bets: { red: 100, 17: 100 } }, 200)).then(() => bets++);
      else if (pick < 9) await call(() => p.get('bets'));
      else await call(() => p.get('start'));
    }
  }),
);
took.sort((a, b) => a - b);
const at = q => took[Math.floor(took.length * q)].toFixed(0) + ' ms';
console.log(
  `${bets} bets in ${seconds} s: ${Math.round(bets / seconds)} a second, ${Math.round(took.length / seconds)} requests a second`,
);
console.log(
  `answered in ${at(0.5)} (half), ${at(0.95)} (95%), ${at(0.99)} (99%), ${took.at(-1).toFixed(0)} ms (slowest)`,
);
console.log('refused or failed:', failed);
const boss = s.person();
await boss.join('Boss', { invite: 'OWNERCODE' });
const t = performance.now();
const { books, log } = await boss.post('admin/check');
console.log(
  `books ${books.ok ? 'add up' : 'DO NOT ADD UP'} over ${books.transfers} transfers, log ${log.ok ? 'whole' : 'BROKEN'}, checked in ${(performance.now() - t).toFixed(0)} ms`,
);
console.log(
  `database ${(statSync(join(s.dir, 'vanta.db')).size / 1e6).toFixed(0)} MB, server errors: ${s.errors || 'none'}`,
);
await s.end();
process.exit(books.ok && log.ok ? 0 : 1);
