import { store, session } from './store.js';
import { $, h, fill, icon, coin, money, toast, calm } from './ui.js';
import { GAMES, byId } from './games/index.js';
import { lobby } from './lobby.js';
import { gamePage } from './game.js';
import * as D from './dialogs.js';
import { rank, ready, onReward, taskText } from './vip.js';
import { rewardsPage, rankUp, span } from './rewards.js';

const app = $('#app'), rail = $('#rail'), shade = $('#shade'), narrow = matchMedia('(max-width:980px)');
let leave = null, engine = null, ticket = 0;
/** The 3D engine is only fetched when a game needs it, or once the lobby is idle. */
const load3d = () => engine ||= Promise.all([import('./3d/index.js'), document.fonts?.load('900 40px Archivo')]).then(([m]) => m).catch(e => { engine = null; throw e; });
(window.requestIdleCallback || (f => setTimeout(f, 1500)))(() => load3d().catch(() => {}));
const go = hash => { drawer(false); if (location.hash === hash) route(); else location.hash = hash; };
function drawer(on) { if (!narrow.matches && on) return; rail.classList.toggle('open', on); shade.hidden = !on; if (on) $('button', rail).focus(); }
shade.addEventListener('click', () => drawer(false)); addEventListener('keydown', e => { if (e.key === 'Escape') drawer(false); if (!$('dialog[open]') && ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !/INPUT|SELECT/.test(e.target.tagName)))) { e.preventDefault(); search(); } });
const menu = () => { if (narrow.matches) return drawer(!rail.classList.contains('open')); store.set('slim', !store.state.set.slim); app.classList.toggle('slim', store.state.set.slim); }; app.classList.toggle('slim', store.state.set.slim);
const search = () => { drawer(false); D.search(); };
const act = fn => () => { drawer(false); fn(); };

// ---- sidebar ----
const item = (ic, text, fn, id, tag) => h('button', { type: 'button', 'data-id': id, title: text, onclick: fn }, icon(ic), h('span', text), tag && h('em', tag));
const duo = [h('button', { type: 'button', onclick: () => go('#/') }, 'Casino'), h('button', { type: 'button', onclick: () => go('#/tables') }, 'Tables')];
const card = h('a.rankcard', { href: '#/rewards', onclick: () => drawer(false) });
rail.append(h('div.rail-top', h('button.ib', { type: 'button', 'aria-label': 'Menu', onclick: menu }, icon('menu')), h('div.duo', duo)), card,
  h('nav.nav', { 'aria-label': 'Main' }, item('home', 'Home', () => go('#/'), 'home'), item('search', 'Search', search)),
  h('nav.nav', { 'aria-label': 'Games' }, h('h4', 'Games'), item('vanta', 'Vanta Originals', () => go('#/originals'), 'originals'), GAMES.map(g => item(g.id, g.name, () => go('#/' + g.id), g.id)), item('table', 'Vanta Tables', () => go('#/tables'), 'tables')),
  h('nav.nav', { 'aria-label': 'Rewards' }, h('h4', 'Rewards'), item('gift', 'Rewards', () => go('#/rewards'), 'rewards', '1'), item('target', 'Challenges', () => { go('#/rewards'); setTimeout(() => $('.tasks')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80); }, 'tasks')),
  h('nav.nav', { 'aria-label': 'More' }, h('h4', 'More'), item('shield', 'Provably fair', act(() => D.fairness())), item('chart', 'Session stats', act(() => D.stats())), item('gear', 'Settings', act(() => D.settings()))));

// ---- top bar ----
const amount = h('span'), badge = h('img.medal', { alt: '' }), tierName = h('span');
$('#top').append(h('div', h('a.logo', { href: '#/', 'aria-label': 'Vanta home' }, h('img', { src: 'img/logo.svg', alt: '' }), h('span', 'VANTA')), h('div.purse', h('span', coin(), amount), h('button.btn.red', { type: 'button', onclick: D.wallet }, 'Wallet')), h('a.me', { href: '#/rewards', 'aria-label': 'Your rank and rewards' }, tierName, badge)));
let shown = store.state.balance, raf = 0;
function purse() { cancelAnimationFrame(raf); const from = shown, to = store.state.balance, t0 = performance.now(), f = () => { const t = calm() ? 1 : Math.min(1, (performance.now() - t0) / 380); shown = t < 1 ? Math.round(from + (to - from) * (1 - (1 - t) ** 3)) : to; amount.textContent = money(shown); if (t < 1) raf = requestAnimationFrame(f); }; f(); }
function me() {
  const r = rank(), n = ready(), em = $('[data-id=rewards] em'); tierName.textContent = r.name; badge.src = `img/rank-${r.id}.webp`; em.textContent = n || span(store.dailyIn()); em.classList.toggle('quiet', !n); $('[data-dock=rewards]')?.classList.toggle('dot', n > 0);
  fill(card, h('img.medal', { src: badge.src, alt: '' }), h('div', h('span', h('b', r.name), r.next ? Math.floor(r.part * 100) + '%' : 'Max'), h('div.bar', h('i', { style: `width:${Math.max(2, r.part * 100)}%` })), h('small', r.next ? `${money(Math.ceil(r.left))} to ${r.next.name}` : 'Top rank')));
}
onReward((what, x) => what === 'rank' ? setTimeout(() => rankUp(x), 900) : toast(`Challenge done: ${taskText(x)}. Claim it in Rewards`)); setInterval(me, 6e4);

$('#dock').append(...[['menu', 'Menu', () => drawer(true)], ['search', 'Search', search], ['home', 'Casino', () => go('#/'), 'casino'], ['gift', 'Rewards', () => go('#/rewards'), 'rewards'], ['chart', 'Stats', () => D.stats()]].map(([i, t, f, id]) => h('button', { type: 'button', 'data-dock': id, onclick: f }, icon(i), t)));
store.on(() => { purse(); me(); }); purse(); me();
$('#foot').append(h('div', h('div', h('b', h('i', '18+'), 'Play for fun'), h('p', 'Vanta uses free credits only. They have no cash value, and nothing here can be bought or won. If gambling is causing you harm, ', h('a', { href: 'https://www.gamcare.org.uk/', rel: 'noopener' }, 'GamCare'), ' offers free, confidential support in the UK.')), h('p', 'Fifteen original games, all provably fair.')));
let hour = 1; setInterval(() => { if (session.rounds && Date.now() - session.since > hour * 36e5) { toast(`You’ve been playing for ${hour} hour${hour > 1 ? 's' : ''}. Good time for a break?`); hour++; } }, 3e4);

async function route() {
  const mine = ++ticket;
  leave?.(); leave = null; $('dialog[open]')?.close(); $('#main').replaceChildren(); scrollTo(0, 0); drawer(false);
  const [path, sub] = location.hash.replace(/^#\/?/, '').split('/'), g = byId[path], tab = ['originals', 'tables'].includes(path) ? path : 'lobby';
  const prizes = path === 'rewards'; if (!g) leave = prizes ? rewardsPage() : lobby(tab);
  document.title = (g ? g.name + ' | ' : prizes ? 'Rewards | ' : '') + 'Vanta Casino'; const on = g ? (sub ? 'tables' : g.id) : prizes ? 'rewards' : tab === 'lobby' ? 'home' : tab; rail.querySelectorAll('[data-id]').forEach(b => { b.classList.toggle('on', b.dataset.id === on); b.dataset.id === on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }); duo.forEach((b, i) => b.classList.toggle('on', (on === 'tables') === !!i)); $('[data-dock=casino]').classList.toggle('on', !g && !prizes); $('[data-dock=rewards]').classList.toggle('on', prizes);
  if (!g) return; const wait = h('div.loading', h('img', { src: 'img/logo.svg', alt: '' }), h('p', `Setting up ${g.name}`)); $('#main').append(wait);
  try { const V = await load3d(); if (mine !== ticket) return; wait.remove(); leave = gamePage(g, sub, V); } catch (e) { if (mine === ticket) fill(wait, h('p', 'The game didn’t load. Check your connection.'), h('button.btn.red', { type: 'button', onclick: route }, 'Try again')); console.error(e); }
}
addEventListener('hashchange', route); route();
