import { store } from './store.js';
import { icon } from './icons.js';
export { icon };
export const $ = (q, r = document) => r.querySelector(q);

/** Tiny element builder: h('div.a.b', { onclick, value }, child, 'text', [more]) */
export function h(tag, props, ...kids) {
  if (props instanceof Node || Array.isArray(props) || props === null || typeof props !== 'object') { kids.unshift(props); props = {}; }
  const [name, ...cls] = tag.split('.'), el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'html') el.innerHTML = v; else if (k === 'style') el.style.cssText = v; else if (k === 'value') el.value = v; else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...tidy(kids)); return el;
}
const tidy = kids => kids.flat(4).filter(k => k != null && k !== false);
export const fill = (el, ...kids) => el.replaceChildren(...tidy(kids));

const nf0 = new Intl.NumberFormat('en-GB'), nf2 = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = x => Number.isInteger(x) ? nf0.format(x) : nf2.format(x);
export const short = x => x >= 1e6 ? +(x / 1e6).toFixed(1) + 'M' : x >= 1e3 ? +(x / 1e3).toFixed(1) + 'K' : String(+x.toFixed(2));
export const times = x => (x >= 1000 ? nf0.format(Math.round(x * 100) / 100) : x.toFixed(2)) + '×';
export const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
export const coin = () => h('img.coin', { src: 'img/coin.webp', alt: '' });
export const val = x => h('span.val', coin(), money(x));

export function toast(text) { const t = h('div.toast', text); $('#toasts').append(t); while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove(); setTimeout(() => t.remove(), 3400); }
export function dialog(title, ic, body, wide) {
  const d = h('dialog' + (wide ? '.wide' : ''), { 'aria-label': title }, h('div.dh', icon(ic), h('h2', title), h('button.ib', { type: 'button', 'aria-label': 'Close', onclick: () => d.close() }, icon('close'))), h('div.db', body));
  d.addEventListener('click', e => { if (e.target === d) d.close(); }); d.addEventListener('close', () => d.remove());
  (document.fullscreenElement || document.body).append(d); d.showModal(); return d;
}
export const field = (label, control, side) => h('label.f', h('span', label, side), control);
export function seg(options, value, onchange, cls = '') {
  const box = h('div.seg' + cls, { role: 'group' });
  const paint = () => [...box.children].forEach((b, i) => { b.classList.toggle('on', options[i][0] === value); b.setAttribute('aria-pressed', options[i][0] === value); });
  options.forEach(([v, t]) => box.append(h('button', { type: 'button', onclick: () => { if (v === value) return; value = v; paint(); onchange(v); } }, t))); paint();
  box.lock = on => [...box.children].forEach(b => { b.disabled = on; }); box.pick = v => { value = v; paint(); }; return box;
}
export function range(min, max, value, oninput) {
  const out = h('b', String(value)), i = h('input.rng', { type: 'range', min, max, step: 1, value }), at = () => i.style.setProperty('--at', (i.value - min) / (max - min) * 100 + '%');
  i.addEventListener('input', () => { out.textContent = i.value; at(); oninput(+i.value); }); at(); return [i, out];
}
export const toggle = (text, on, onchange) => { const b = h('button.sw', { type: 'button', role: 'switch', 'aria-checked': String(on), onclick: () => { on = !on; b.setAttribute('aria-checked', on); onchange(on); } }, text, h('i')); return b; };

/** Line chart of running profit. */
export function chart(line, w = 460, H = 130) {
  const lo = Math.min(0, ...line), hi = Math.max(0, ...line), y = v => H - 10 - (v - lo) / (hi - lo || 1) * (H - 20), pts = line.map((v, i) => `${(i / Math.max(1, line.length - 1) * w).toFixed(1)},${y(v).toFixed(1)}`), col = line.at(-1) < 0 ? '#ff2b47' : '#1fe08a';
  return h('div', { html: `<svg class="chart" viewBox="0 0 ${w} ${H}" preserveAspectRatio="none" width="100%" role="img" aria-label="Running result, round by round"><defs><linearGradient id="cg" x2="0" y2="1"><stop stop-color="${col}" stop-opacity=".45"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs><polygon points="0,${y(0)} ${pts.join(' ')} ${w},${y(0)}" fill="url(#cg)"/><path d="M0 ${y(0)}H${w}" stroke="#55555f" stroke-dasharray="4 5" vector-effect="non-scaling-stroke"/><polyline points="${pts.join(' ')}" fill="none" stroke="${col}" stroke-width="2.500" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>` });
}

// ---- sound, synthesised so there is nothing to download ----
let ac, bus;
function tone(f, len, vol, at = 0, type = 'sine', to) { const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .005); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(bus); o.start(t); o.stop(t + len + .02); }
function noise(len, vol, type, freq, to, at = 0) { const t = ac.currentTime + at, n = Math.ceil(ac.sampleRate * len), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2.500; const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = b; f.type = type; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.value = vol; s.connect(f).connect(g).connect(bus); s.start(t); }
const pluck = (f, v, at) => { tone(f, .5, v, at, 'triangle'); tone(f * 2, .3, v * .4, at); };
const SOUNDS = {
  tap: () => tone(900, .05, .05, 0, 'triangle'), bet: () => { tone(320, .09, .12, 0, 'triangle', 180); noise(.04, .08, 'highpass', 3000); }, chip: () => { noise(.05, .16, 'bandpass', 4200); tone(2100, .05, .03); }, card: () => noise(.1, .22, 'bandpass', 1700, 3600),
  tick: () => tone(1250, .025, .03, 0, 'square'), peg: () => tone(900 + Math.random() * 700, .07, .035, 0, 'triangle'), gem: (n = 0) => { const f = 620 * 2 ** (Math.min(n, 16) / 12); tone(f, .35, .1); tone(f * 1.500, .4, .06, .05); },
  win: () => [0, 4, 7, 12].forEach((s, i) => pluck(523 * 2 ** (s / 12), .1, i * .06)), big: () => [0, 4, 7, 12, 16, 19, 24].forEach((s, i) => pluck(392 * 2 ** (s / 12), .12, i * .09)), lose: () => tone(220, .2, .09, 0, 'triangle', 130), zap: () => { tone(1800, .35, .12, 0, 'sawtooth', 90); noise(.4, .3, 'highpass', 2400, 500); }, boom: () => { noise(.9, .7, 'lowpass', 1400, 70); tone(110, .6, .35, 0, 'sine', 35); },
};
export function sfx(name, arg) { if (!store.state.set.sound) return; try { if (!ac) { ac = new AudioContext(); bus = ac.createGain(); bus.gain.value = .8; bus.connect(ac.destination); } if (ac.state === 'suspended') ac.resume(); SOUNDS[name](arg); } catch { /* no audio on this device */ } }

// ---- playing cards ----
const PIP = ['M12 1c.6 5 9.500 8.500 9.500 14.300 0 4.200-5.200 5.500-8.100 2.200.2 2.700 1.300 4.300 3.400 5.500H7.200c2.100-1.200 3.200-2.800 3.400-5.500-2.900 3.300-8.100 2-8.100-2.200C2.500 9.500 11.400 6 12 1z', 'M12 22.500C10 17.300 1.800 13.800 1.800 7.600 1.800 1.200 10 .8 12 6.300c2-5.500 10.200-5.100 10.200 1.300 0 6.200-8.200 9.700-10.200 14.900z', 'M12 .8L20.300 12 12 23.200 3.700 12z', 'M12 1.200a4.900 4.900 0 013.900 7.900 5 5 0 11-2.600 8.600c.2 2.500 1.300 4.100 3.500 5.300H7.200c2.200-1.200 3.300-2.800 3.500-5.300A5 5 0 118.100 9.100 4.900 4.900 0 0112 1.200z'];
const RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'], NAMES = ['', 'Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King'], SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
export const cardText = c => RANK[c.r] + '♠♥♦♣'[c.s];
const pip = (s, c = '') => `<svg class="${c}" viewBox="0 0 24 24"><path d="${PIP[s]}" fill="currentColor"/></svg>`;
export function cardEl(c, { down = false, anim = true } = {}) {
  const el = h('div.cd' + (down ? '.down' : '') + (anim ? '.in' : ''), { role: 'img', 'aria-label': down ? 'Face-down card' : `${NAMES[c.r]} of ${SUITS[c.s]}`, html: '<div><i class="fc"></i><i class="bk"></i></div>' });
  el.show = () => { el.classList.toggle('rd', c.s === 1 || c.s === 2); $('.fc', el).innerHTML = `<b>${RANK[c.r]}</b>${pip(c.s, 'sm')}${pip(c.s)}`; el.setAttribute('aria-label', `${NAMES[c.r]} of ${SUITS[c.s]}`); el.classList.remove('down'); };
  if (!down) el.show(); return el;
}

const cache = {};
export const sprite = n => cache[n] ||= Object.assign(new Image(), { src: `img/${n}.webp` });
/** A canvas that follows its box at device resolution. */
export function surface(host, draw) {
  const cv = h('canvas', { 'aria-hidden': 'true' }), g = cv.getContext('2d'); host.append(cv);
  const s = { w: 0, h: 0, live: false, draw() { if (s.w) { g.setTransform(s.d, 0, 0, s.d, 0, 0); g.clearRect(0, 0, s.w, s.h); draw(g, s.w, s.h, performance.now()); } }, run() { if (!s.live) { s.live = true; requestAnimationFrame(loop); } }, stop() { s.live = false; s.draw(); }, kill() { s.live = false; ro.disconnect(); } };
  const loop = () => { if (s.live) { s.draw(); requestAnimationFrame(loop); } };
  const ro = new ResizeObserver(() => { const r = cv.getBoundingClientRect(); s.d = Math.min(2, devicePixelRatio || 1); s.w = r.width; s.h = r.height; cv.width = Math.round(s.w * s.d); cv.height = Math.round(s.h * s.d); s.draw(); }); ro.observe(cv); return s;
}
