import { store } from './store.js';
import { $, h, fill, icon, usd, coin, toast, dialog } from './ui.js';
import { sfx } from './sound.js';
import { byId } from './games/index.js';
import * as V from './vip.js';

export const span = ms => { const m = Math.max(0, Math.ceil(ms / 6e4)), d = Math.floor(m / 1440), hr = Math.floor(m % 1440 / 60); return d ? `${d}d ${hr}h` : hr ? `${hr}h ${m % 60}m` : `${m}m`; };
const paid = n => { if (!n) return; sfx('big'); toast(`${usd(n)} in demo coins added`); };
export const claimDaily = () => paid(store.claimDaily(V.rank().daily));
const medal = (r, cls = '') => h('img.medal' + cls, { src: `img/rank-${r.id}.webp`, alt: '' });

export function taskCard(t) {
  const g = byId[t.g], act = t.state === 'ready' ? h('button.btn.cash', { type: 'button', onclick: () => paid(V.claimTask(t)) }, 'Claim') : t.state === 'claimed' ? h('span.done', 'Claimed') : h('a.btn', { href: '#/' + g.id }, 'Play');
  return h('article.task.' + t.state, { style: `--glow:${g.glow}` }, h('span.mini', h('img.bk', { src: `img/k-${g.id}.webp`, alt: '' }), h('img.ob', { src: `img/s-${g.id}.webp`, alt: '' })), h('div', h('b', g.name), h('p', `Win ${t.x}× or more`), h('span.val', coin(), usd(t.prize))), act);
}
export function rankUp(r) { sfx('rankup');
  dialog('Rank up', 'crown', [h('div.rankup', medal(r), h('h3', `You reached ${r.name}`), h('p', `Your daily drop is now ${usd(r.daily)} and your rakeback is ${r.rake}%.`)), h('button.btn.red', { type: 'button', style: 'height:50px', onclick: () => { paid(V.claimRank()); $('dialog[open]')?.close(); } }, `Collect ${usd(V.rankPrize())}`)]);
}
export function rewardsPage() {
  const page = h('div.rewards'); $('#main').append(page);
  const paint = () => {
    const r = V.rank(), wait = store.dailyIn(), rake = Math.floor(store.state.rake * 100) / 100, prize = V.rankPrize(), list = V.challenges(), won = list.filter(t => t.state !== 'open').length;
    const card = (ic, title, amount, text, label, off, fn) => h('article.claim', h('header', icon(ic), title), h('b', coin(), amount), h('p', text), h('button.btn' + (off ? '' : '.red'), { type: 'button', disabled: off, onclick: fn }, label));
    fill(page, h('section.vip', h('i.blade'), h('div', h('small', 'Your rank'), h('h1', r.name), h('div.bar', h('i', { style: `width:${Math.max(1.5, r.part * 100)}%` })), h('p', r.next ? `Wager ${usd(r.left)} more to reach ${r.next.name}` : 'You’ve reached the top rank')), medal(r)),
      h('div.claims', card('gift', 'Daily drop', usd(r.daily), 'Free, once a day. Grows with your rank.', wait ? `Ready in ${span(wait)}` : 'Claim', wait > 0, claimDaily), card('percent', 'Rakeback', usd(rake), `You get back ${r.rake}% of a 1% house edge on every bet.`, rake < 1 ? 'Collect from $1' : 'Claim', rake < 1, () => paid(V.claimRake())), card('crown', 'Rank-up prize', usd(prize || r.next?.prize || 0), prize ? 'You’ve earned this by ranking up.' : r.next ? `Waiting for you at ${r.next.name}.` : 'You’ve collected them all.', prize ? 'Claim' : 'Keep playing', !prize, () => paid(V.claimRank()))),
      h('div.shelf-h.sp', h('i.mark'), h('h2', 'Weekly challenges'), h('span.tag', icon('clock'), 'New set in ' + span(V.weekLeft())), h('span.count', `${won} of ${list.length} done`)), h('p.mute.sub', `Bets of $${V.MIN_BET} or more count.`), h('div.tasks', list.map(taskCard)),
      h('div.shelf-h.sp', h('i.mark'), h('h2', 'All ranks')), h('ol.ladder', V.RANKS.map((x, i) => h('li' + (i === r.i ? '.on' : i < r.i ? '.past' : ''), medal(x), h('b', x.name), h('small', x.from ? `${usd(x.from)} wagered` : 'Start here'), h('dl', h('dt', 'Daily'), h('dd', usd(x.daily)), h('dt', 'Rakeback'), h('dd', x.rake + '%'), h('dt', 'Prize'), h('dd', x.prize ? usd(x.prize) : 'None'))))));
  };
  paint(); const off = store.on(k => { if (k !== 'set') paint(); }), iv = setInterval(paint, 6e4); return () => { off(); clearInterval(iv); };
}
