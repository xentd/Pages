/* The live-money gate. It is closed, and nothing in the running platform can open it: there is no setting, no admin button
   and no live payment provider, and the database refuses to create a live-money account. This list records what has to be
   done first, so it can be assessed properly. Clearing it takes a reviewed code change and a database migration. */
import { q } from './db.mjs';
import { audit } from './audit.mjs';
import { refuse } from './util.mjs';

export const GATE = [
  // Great Britain
  ['licence', 'Remote casino operating licence', 'Gambling Commission'],
  ['software', 'Gambling software licence, for making the games', 'Gambling Commission'],
  ['people', 'Personal management licences for the people in charge', 'Gambling Commission'],
  ['legal', 'Written legal advice on the whole plan', 'A gambling solicitor'],
  ['rng', 'Random number generator tested', 'An approved test house'],
  ['games', 'Every game tested for its rules and return', 'An approved test house'],
  ['security', 'Security audit and penetration test', 'An independent auditor'],
  ['identity', 'Age and identity checks before anyone can pay in', 'An identity provider'],
  ['gamstop', 'GAMSTOP, the national self-exclusion scheme', 'GAMSTOP'],
  ['aml', 'Money-laundering risk assessment and controls', 'A compliance officer'],
  ['payments', 'A payment provider that has approved a casino', 'The provider and its bank'],
  ['funds', 'Player money kept apart from the company’s', 'A bank'],
  ['disputes', 'An approved service for player disputes', 'An ADR provider'],
  ['privacy', 'ICO registration and a data protection assessment', 'The ICO'],
  // Curaçao. This doesn't cover players or equipment in Great Britain
  ['cw-company', 'A Curaçao company, with a managing director who lives there', 'A Curaçao notary', 'cw'],
  ['cw-people', 'Personal history forms for every owner and key person', 'Curaçao Gaming Authority', 'cw'],
  ['cw-plan', 'Business plan, source of funds and enough cash to pay prizes', 'Curaçao Gaming Authority', 'cw'],
  ['cw-care', 'Responsible gambling policy and a disputes service', 'Curaçao Gaming Authority', 'cw'],
  ['cw-aml', 'Registration in goAML and money-laundering controls', 'Curaçao’s FIU', 'cw'],
  ['cw-licence', 'Online gaming licence, and its seal', 'Curaçao Gaming Authority', 'cw'],
  ['cw-block', 'Great Britain and every other closed country blocked, and the block tested', 'An outside tester', 'cw'],
  ['cw-studio', 'A licensed live studio, if real dealers are wanted', 'The studio', 'cw'],
];
export const LIVE_MONEY = false;
export function gate() {
  const have = Object.fromEntries(
    q('SELECT g.*, u.name FROM gate g JOIN users u ON u.id=g.by')
      .all()
      .map(g => [g.item, g]),
  );
  return {
    open: LIVE_MONEY,
    items: GATE.map(([id, title, who, place = 'gb']) => ({
      id,
      place,
      title,
      who,
      ...(have[id] && { evidence: have[id].evidence, by: have[id].name, t: have[id].t }),
    })),
  };
}
export function recordEvidence(owner, { item, evidence }) {
  if (!GATE.some(g => g[0] === item)) refuse(400, 'Unknown item');
  const text = String(evidence || '')
    .trim()
    .slice(0, 200);
  if (text)
    q(
      'INSERT INTO gate VALUES(?,?,?,?) ON CONFLICT DO UPDATE SET evidence=excluded.evidence, by=excluded.by, t=excluded.t',
    ).run(item, text, owner.id, Date.now());
  else q('DELETE FROM gate WHERE item=?').run(item);
  audit(owner.id, null, text ? 'compliance evidence recorded' : 'compliance evidence removed', {
    item,
    evidence: text,
  });
}
