import { HEIST, climb } from '../engine.js';
import { h, icon, seg, sfx, times, money, calm } from '../ui.js';
const safe = (r, d) => { const { p, gates } = HEIST[d]; for (let i = 0; i < gates; i++) if (r() >= p) return i; return gates; };
export default {
  id: 'heist', name: 'Heist', edge: '1.00% to 1.75%', rtp: '99%', glow: '#ff2b47', fresh: true,
  how: ['Send the bot through one laser gate at a time towards the vault.', 'Every gate it gets past raises the payout. If the lasers catch it, the bet is lost.', 'Easy gates are safe 95% of the time, Medium 85%, Hard 70% and Expert 50%.'],
  replay: r => { const x = Array.from({ length: 10 }, () => r()); return Object.entries(HEIST).map(([d, { p }]) => { const i = x.findIndex(v => v >= p); return `${d}: ${i < 0 ? 'past gate 10' : 'caught at gate ' + (i + 1)}`; }).join(', '); },
  create(c) {
    let d = 'medium', R = null, limit = 0, at = 0, busy = false, gates = []; const bot = h('img.bot', { src: 'img/bot.webp', alt: '' }), run = h('div.run'), now = h('b'), next = h('b'), odds = h('b');
    c.scene.append(h('div.fill', h('div.hall', run), h('div.trio', h('div', h('small', 'Payout now'), now), h('div', h('small', 'Next gate'), next), h('div', h('small', 'Safe chance'), odds)))); const mult = n => climb(HEIST[d].p, n);
    const place = () => { run.style.setProperty('--at', at); gates.forEach((g, i) => { g.classList.toggle('next', !!R && !busy && i === at); g.disabled = !R || busy || i !== at; }); now.textContent = times(mult(at)); next.textContent = at < HEIST[d].gates ? times(mult(at + 1)) : 'Vault'; odds.textContent = Math.round(HEIST[d].p * 100) + '%'; };
    const build = () => { at = 0; gates = Array.from({ length: HEIST[d].gates }, (_, i) => h('button.gate', { type: 'button', 'aria-label': `Gate ${i + 1}, pays ${times(mult(i + 1))}`, onclick: () => go() }, h('i.beams', h('i'), h('i'), h('i')), h('b', times(mult(i + 1))))); bot.className = 'bot'; run.replaceChildren(h('div.gate.start', h('b', 'Start')), ...gates, h('div.gate.vault', h('img', { src: 'img/gem.webp', alt: '' }), h('b', 'Vault')), bot); place(); };
    const lv = seg([['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard'], ['expert', 'Expert']], d, v => { d = v; build(); });
    const buttons = () => { if (!R) return c.main('Bet'); c.moves([h('button.btn.red.full', { type: 'button', disabled: busy, onclick: () => go() }, 'Run the next gate'), h('button.btn.cash.full', { type: 'button', disabled: busy || !at, onclick: () => cash() }, at ? 'Cash out ' + money(Math.round(R.bet * mult(at) * 100) / 100) : 'Cash out')]); };
    function end(pay) { const r = R; R = null; busy = false; c.trail(pay ? times(pay / r.bet) : 'Caught', pay && 'w'); c.finish(r, pay, pay ? at ? `Got past ${at} gate${at > 1 ? 's' : ''} (${d})` : 'Left before running, bet returned' : `Caught at gate ${at} (${d})`, { mute: !pay, top: true }); c.lock(false); buttons(); gates.forEach(g => { g.disabled = true; g.classList.remove('next'); }); }
    const cash = () => { if (R && !busy) end(at ? R.bet * mult(at) : R.bet); };
    async function go() { if (!R || busy) return; busy = true; buttons(); const i = at, ok = i < limit; at++; bot.classList.add('hop'); place(); sfx('tick'); await c.sleep(calm() ? 20 : 340); bot.classList.remove('hop'); if (!ok) { gates[i].classList.add('zap'); bot.classList.add('dead'); sfx('zap'); c.shake(); end(0); now.textContent = times(0); return; } gates[i].classList.add('clear'); sfx('gem', at); busy = false; place(); if (at === HEIST[d].gates) return end(R.bet * mult(at)); buttons(); }
    build(); buttons();
    return { opts: [h('div.f', h('span', 'Difficulty'), lv)], lock: on => lv.lock(on), keys: { r: ['Run the next gate', go], c: ['Cash out', () => at && cash()] }, destroy: () => { if (R) { busy = false; end(at && at <= limit ? R.bet * mult(at) : at ? 0 : R.bet); } }, async primary() { if (R) return null; const r = c.open(); if (!r) return null; build(); R = r; limit = safe(r.rnd, d); c.lock(true); sfx('bet'); place(); buttons(); return null; } };
  },
};
