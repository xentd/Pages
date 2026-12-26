import { store, session, cents } from './store.js';
import * as E from './engine.js';
import { $, h, fill, icon, money, times, val, dialog, field, seg, toggle, toast, chart, sfx } from './ui.js';
import { GAMES, byId } from './games/index.js';
import { TIERS, tier } from './vip.js';

const wait = ms => { const m = Math.ceil(ms / 6e4); return m > 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m`; };
export function wallet() {
  const s = store.state, t = tier(), left = store.dailyIn();
  const d = dialog('Wallet', 'gift', [h('div.stats', h('div', h('small', 'Balance'), h('b', val(s.balance))), h('div', h('small', 'Total wagered'), h('b', val(s.wagered)))), h('p', 'Vanta runs on free credits. They have no cash value and can’t be bought, sold or withdrawn.'),
    h('button.btn.red', { type: 'button', style: 'height:50px', disabled: left > 0, onclick: () => { const n = store.claimDaily(t.daily); if (n) { sfx('win'); toast(`${money(n)} credits added`); } d.close(); } }, left ? `Next daily credits in ${wait(left)}` : `Claim ${money(t.daily)} daily credits`),
    h('button.btn', { type: 'button', disabled: s.balance >= 10000, onclick: () => { store.refill(); toast('Balance topped up to 10,000'); d.close(); } }, s.balance >= 10000 ? 'Free top-up opens below 10,000 credits' : 'Top up to 10,000 for free')]);
}
export function vip() {
  const t = tier(), w = store.state.wagered;
  dialog('VIP Club', 'crown', [h('div.f', h('span', h('b', t.name), t.next ? `${money(cents(t.next.from - w))} to ${t.next.name}` : 'Top level'), h('div.bar', h('i', { style: `width:${Math.max(2, t.part * 100)}%` }))), h('p', 'You move up as you wager credits. A higher level means more free daily credits.'), h('div.tiers', TIERS.map((x, i) => h('div' + (i === t.i ? '.on' : ''), h('i.badge', { style: `--tier:${x.skin};font-style:normal` }, x.name[0]), x.name, h('small', `${x.from ? 'From ' + money(x.from) + ' wagered' : 'Everyone starts here'}`, h('br'), `${money(x.daily)} a day`))))]);
}
export function stats(float) {
  const make = () => { const net = cents(session.back - session.staked), b = (k, v, c = '') => h('div', h('small', k), h('b' + c, v)); return [chart(session.line), h('div.stats', b('Profit', (net > 0 ? '+' : net < 0 ? '−' : '') + money(Math.abs(net)), net > 0 ? '.up' : ''), b('Wagered', money(session.staked)), b('Rounds', money(session.rounds)), b('Time', `${Math.floor((Date.now() - session.since) / 6e4)} min`))]; };
  if (!float) return dialog('Session stats', 'chart', make());
  const old = $('.float'); if (old) return old.shut(); const body = h('div', { style: 'display:grid;gap:10px' }, make()), off = store.on(k => { if (k === 'round') fill(body, make()); });
  const f = h('section.float', { 'aria-label': 'Live stats' }, h('header', 'Live stats', h('button.ib', { type: 'button', 'aria-label': 'Close', onclick: () => f.shut() }, icon('close'))), body); f.shut = () => { off(); f.remove(); }; (document.fullscreenElement || document.body).append(f);
}
export function settings(onSlim) {
  const s = store.state.set; let sure = false;
  const d = dialog('Settings', 'gear', [h('div', toggle('Sound', s.sound, v => { store.set('sound', v); sfx('tap'); }), toggle('Fast play', s.fast, v => store.set('fast', v))), h('button.btn', { type: 'button', onclick: e => { if (!sure) { sure = true; e.currentTarget.textContent = 'This clears your credits and bets. Press again to confirm'; return; } store.wipe(); d.close(); toast('Started over with 10,000 credits'); } }, 'Start over')]);
}
export function hotkeys(extra = {}) { const k = [['Space', 'Bet, roll, drop or cash out'], ['Q', 'Halve the bet'], ['W', 'Double the bet'], ...Object.entries(extra).map(([a, [t]]) => [a.toUpperCase(), t])]; dialog('Hotkeys', 'keys', h('div.keys', k.map(([a, b]) => [h('kbd', a), h('span', b)]))); }

export function fairness(start = 'seeds', pre = {}) {
  const box = h('div', { style: 'display:grid;gap:16px' }), ro = v => h('input.in', { value: v, readonly: true });
  const views = {
    seeds() { const s = store.state, next = h('input.in', { maxlength: 40, placeholder: 'Leave empty for a random one' }); return [h('p', 'Each result comes from a server seed, your client seed and the bet number, mixed with HMAC-SHA256. You see the server seed’s hash first. Rotate your seeds to reveal it and check every bet made with it.'), h('div.f', h('span', 'Server seed (hashed)'), h('code.code', store.hash())), h('div.two', field('Client seed', ro(s.client)), field('Bets with this pair', ro(s.nonce))), field('New client seed', next), h('button.btn.red', { type: 'button', onclick: () => { if (store.rotate(next.value)) { toast('Seeds rotated'); show('seeds'); } else toast('Finish your open bet first'); } }, 'Rotate seeds'), s.old[0] && h('div.f', h('span', 'Previous server seed'), h('code.code', s.old[0].server)), h('p.mute', 'This site has no server, so both seeds are made and kept on your device. A real-money casino must keep the secret seed on its own server.')]; },
    verify() {
      const sv = h('input.in', { value: pre.s || '' }), cl = h('input.in', { value: pre.c || '' }), n = h('input.in', { type: 'number', min: 1, value: pre.n || 1 }), g = h('select.in', GAMES.map(x => h('option', { value: x.id }, x.name))), p = h('input.in', { type: 'number' }), pf = field('Rows', p), out = h('div', { 'aria-live': 'polite', style: 'display:grid;gap:12px' }); g.value = pre.g || 'dice';
      const sync = () => { const q = byId[g.value].param; pf.style.visibility = q ? '' : 'hidden'; if (q) { pf.firstChild.textContent = q[0]; p.value = q[1]; } }; g.addEventListener('change', sync); sync();
      const run = () => fill(out, sv.value.trim() && cl.value ? [h('div.stats', h('div', h('small', 'Result'), h('b', byId[g.value].replay(E.stream(sv.value.trim(), cl.value, +n.value), +p.value)))), h('div.f', h('span', 'Hash of this server seed'), h('code.code', E.sha256hex(sv.value.trim())))] : h('p', 'Fill in both seeds first.')); if (pre.s) run();
      return [field('Server seed', sv), h('div.two', field('Client seed', cl), field('Bet number', n)), h('div.two', field('Game', g), pf), h('button.btn.red', { type: 'button', onclick: run }, 'Verify'), out];
    },
    edge: () => [h('p', 'The house edge is the share of each bet a game keeps on average. These figures are checked by the test script that ships with the code.'), h('div.tiers', GAMES.map(g => h('div', icon(g.id), g.name, h('small', g.edge))))],
  };
  const tabs = seg([['seeds', 'Seeds'], ['verify', 'Verify'], ['edge', 'House edge']], start, v => show(v)), show = v => { tabs.pick(v); fill(box, views[v]()); }; show(start); dialog('Provably fair', 'shield', [tabs, box]);
}
export function betInfo(r) {
  const g = byId[r.g], s = store.seedFor(r.h), d = dialog(`${g.name} bet`, g.id, [h('p', r.note + '.'), h('div.stats', h('div', h('small', 'Bet'), h('b', val(r.b))), h('div', h('small', 'Multiplier'), h('b', times(r.p / r.b))), h('div', h('small', 'Payout'), h('b' + (r.p > r.b ? '.up' : ''), val(r.p)))), h('div.f', h('span', 'Server seed hash'), h('code.code', r.h)), h('div.two', h('div.f', h('span', 'Client seed'), h('code.code', r.c)), h('div.f', h('span', 'Bet number'), h('code.code', r.n))),
    s ? h('button.btn.red', { type: 'button', onclick: () => { d.close(); fairness('verify', { s, c: r.c, n: r.n, g: r.g }); } }, 'Verify this bet') : h('p.mute', 'Rotate your seeds in Provably fair to reveal the server seed and verify this bet.')]);
}
