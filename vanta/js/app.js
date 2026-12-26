import { store, session } from './store.js';
import { $, h, fill, icon, coin, money, toast, calm } from './ui.js';
import { GAMES, byId } from './games/index.js';
import { lobby } from './lobby.js';
import { gamePage } from './game.js';
import * as D from './dialogs.js';
import { tier } from './vip.js';

const app = $('#app'), rail = $('#rail'), shade = $('#shade'), narrow = matchMedia('(max-width:980px)');
let leave = null, home = null;
const go = hash => { drawer(false); if (location.hash === hash) route(); else location.hash = hash; };
function drawer(on) { if (!narrow.matches && on) return; rail.classList.toggle('open', on); shade.hidden = !on; if (on) $('button', rail).focus(); }
shade.addEventListener('click', () => drawer(false)); addEventListener('keydown', e => { if (e.key === 'Escape') drawer(false); if (e.key === '/' && !/INPUT|SELECT/.test(e.target.tagName) && !$('dialog[open]')) { e.preventDefault(); search(); } });
const menu = () => { if (narrow.matches) return drawer(!rail.classList.contains('open')); store.set('slim', !store.state.set.slim); app.classList.toggle('slim', store.state.set.slim); }; app.classList.toggle('slim', store.state.set.slim);
const search = () => { drawer(false); if (home) return home.focus(); location.hash = '#/'; setTimeout(() => home?.focus(), 60); };
const act = fn => () => { drawer(false); fn(); };

// ---- sidebar ----
const item = (ic, text, fn, id, tag) => h('button', { type: 'button', 'data-id': id, title: text, onclick: fn }, icon(ic), h('span', text), tag && h('em', tag));
const duo = [h('button', { type: 'button', onclick: () => go('#/') }, 'Casino'), h('button', { type: 'button', onclick: () => go('#/tables') }, 'Tables')];
rail.append(h('div.rail-top', h('button.ib', { type: 'button', 'aria-label': 'Menu', onclick: menu }, icon('menu')), h('div.duo', duo)),
  h('nav.nav', { 'aria-label': 'Main' }, item('home', 'Home', () => go('#/'), 'home'), item('search', 'Search', search)),
  h('nav.nav', { 'aria-label': 'Games' }, h('h4', 'Games'), item('vanta', 'Vanta Originals', () => go('#/originals'), 'originals'), GAMES.map(g => item(g.id, g.name, () => go('#/' + g.id), g.id)), item('table', 'Vanta Tables', () => go('#/tables'), 'tables')),
  h('nav.nav', { 'aria-label': 'Rewards' }, h('h4', 'Rewards'), item('gift', 'Daily credits', act(D.wallet), 'daily', 'Free'), item('crown', 'VIP Club', act(D.vip))),
  h('nav.nav', { 'aria-label': 'More' }, h('h4', 'More'), item('shield', 'Provably fair', act(() => D.fairness())), item('chart', 'Session stats', act(() => D.stats())), item('gear', 'Settings', act(() => D.settings()))));

// ---- top bar ----
const amount = h('span'), badge = h('i.badge', { style: 'font-style:normal' }), rank = h('span');
$('#top').append(h('div', h('a.logo', { href: '#/', 'aria-label': 'Vanta home' }, h('img', { src: 'img/logo.svg', alt: '' }), h('span', 'VANTA')), h('div.purse', h('span', coin(), amount), h('button.btn.red', { type: 'button', onclick: D.wallet }, 'Wallet')), h('button.me', { type: 'button', 'aria-label': 'VIP level', onclick: D.vip }, rank, badge)));
let shown = store.state.balance, raf = 0;
function purse() { cancelAnimationFrame(raf); const from = shown, to = store.state.balance, t0 = performance.now(), f = () => { const t = calm() ? 1 : Math.min(1, (performance.now() - t0) / 380); shown = t < 1 ? Math.round(from + (to - from) * (1 - (1 - t) ** 3)) : to; amount.textContent = money(shown); if (t < 1) raf = requestAnimationFrame(f); }; f(); }
let level = tier().i; function me() { const t = tier(); rank.textContent = t.name; badge.textContent = t.name[0]; badge.style.setProperty('--tier', t.skin); if (t.i > level) toast(`You reached ${t.name}. Daily credits are now ${money(t.daily)}`); level = t.i; $('[data-id=daily] em').hidden = store.dailyIn() > 0; }
store.on(() => { purse(); me(); }); purse(); me();

$('#dock').append(...[['menu', 'Menu', () => drawer(true)], ['search', 'Search', search], ['home', 'Casino', () => go('#/'), 'casino'], ['gift', 'Rewards', D.wallet], ['chart', 'Stats', () => D.stats()]].map(([i, t, f, id]) => h('button', { type: 'button', 'data-dock': id, onclick: f }, icon(i), t)));
$('#foot').append(h('div', h('div', h('b', h('i', '18+'), 'Play for fun'), h('p', 'Vanta uses free credits only. They have no cash value, and nothing here can be bought or won. If gambling is causing you harm, ', h('a', { href: 'https://www.gamcare.org.uk/', rel: 'noopener' }, 'GamCare'), ' offers free, confidential support in the UK.')), h('p', 'Ten original games, all provably fair.')));
let hour = 1; setInterval(() => { if (session.rounds && Date.now() - session.since > hour * 36e5) { toast(`You’ve been playing for ${hour} hour${hour > 1 ? 's' : ''}. Good time for a break?`); hour++; } }, 3e4);

function route() {
  leave?.(); leave = home = null; $('dialog[open]')?.close(); $('#main').replaceChildren(); scrollTo(0, 0); drawer(false);
  const [path, sub] = location.hash.replace(/^#\/?/, '').split('/'), g = byId[path], tab = ['originals', 'tables'].includes(path) ? path : 'lobby';
  if (g) leave = gamePage(g, sub); else { home = lobby(tab); leave = home.off; }
  document.title = (g ? g.name + ' | ' : '') + 'Vanta Casino'; const on = g ? (sub ? 'tables' : g.id) : tab === 'lobby' ? 'home' : tab; rail.querySelectorAll('[data-id]').forEach(b => { b.classList.toggle('on', b.dataset.id === on); b.dataset.id === on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }); duo.forEach((b, i) => b.classList.toggle('on', (on === 'tables') === !!i)); $('[data-dock=casino]').classList.toggle('on', !g);
}
addEventListener('hashchange', route); route();
