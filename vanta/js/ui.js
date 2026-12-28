import { icon } from './icons.js';
import { store } from './store.js';
import { inCoin } from './core/coins.js';
export { icon };
export const $ = (q, r = document) => r.querySelector(q);

/** Tiny element builder: h('div.a.b', { onclick, value }, child, 'text', [more]) */
export function h(tag, props, ...kids) {
  if (props instanceof Node || Array.isArray(props) || props === null || typeof props !== 'object') {
    kids.unshift(props);
    props = {};
  }
  const [name, ...cls] = tag.split('.'),
    el = document.createElement(name || 'div');
  if (cls.length) el.className = cls.join(' ');
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k === 'value') el.value = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...tidy(kids));
  return el;
}
const tidy = kids => kids.flat(4).filter(k => k != null && k !== false);
export const fill = (el, ...kids) => el.replaceChildren(...tidy(kids));

const nf0 = new Intl.NumberFormat('en-GB'),
  nf2 = new Intl.NumberFormat('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const money = x => (Number.isInteger(x) ? nf0.format(x) : nf2.format(x));
export const short = x =>
  x >= 1e6 ? +(x / 1e6).toFixed(1) + 'M' : x >= 1e3 ? +(x / 1e3).toFixed(1) + 'K' : String(+x.toFixed(2));
export const times = x => (x >= 1000 ? nf0.format(Math.round(x * 100) / 100) : x.toFixed(2)) + '×';
export const calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
export const usd = x => '$' + money(x);
/** The coin in play, or the one a past bet used. */
export const coin = (id = store.state.coin) => h('img.coin', { src: `img/c-${id}.webp`, alt: '' });
/** An amount the way the player chose to see it: demo dollars, or the coin itself. */
export const amt = (x, id = store.state.coin) => (store.state.set.unit === 'coin' ? inCoin(x, id) : usd(x));
export const val = (x, id) => h('span.val', coin(id), amt(x, id));

export function toast(text) {
  const t = h('div.toast', text);
  const box = $('#toasts');
  if (box.showPopover) {
    // shown again each time, so it always sits above an open dialog
    box.popover = 'manual';
    if (box.matches(':popover-open')) box.hidePopover();
    box.showPopover();
  }
  box.append(t);
  while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
  setTimeout(() => t.remove(), 3400);
}
/** A pop-up on big screens, a sheet that slides up and can be swiped away on phones. */
export function dialog(title, ic, body, wide) {
  const head = h(
      'div.dh',
      icon(ic),
      h('h2', title),
      h('button.ib', { type: 'button', 'aria-label': 'Close', onclick: () => shut() }, icon('close')),
    ),
    d = h('dialog' + (wide ? '.wide' : ''), { 'aria-label': title }, h('i.grab'), head, h('div.db', body)),
    sheet = () => matchMedia('(max-width:640px)').matches;
  let leaving = false;
  const shut = () => {
    if (leaving) return;
    if (!sheet() || calm()) return d.close();
    leaving = true;
    d.classList.add('bye');
    setTimeout(() => d.close(), 210);
  };
  d.shut = shut;
  let y0 = null,
    dy = 0,
    t0 = 0;
  const down = e => {
      if (!sheet() || e.target.closest('button')) return;
      y0 = e.clientY;
      dy = 0;
      t0 = e.timeStamp;
      d.setPointerCapture?.(e.pointerId);
      d.style.transition = 'none';
    },
    move = e => {
      if (y0 == null) return;
      dy = Math.max(0, e.clientY - y0);
      d.style.translate = `0 ${dy}px`;
    },
    up = e => {
      if (y0 == null) return;
      y0 = null;
      d.style.transition = '';
      if (dy > 110 || dy / Math.max(1, e.timeStamp - t0) > 0.6) return shut();
      d.style.translate = '';
    };
  for (const el of [head, d.firstChild]) el.addEventListener('pointerdown', down);
  d.addEventListener('pointermove', move);
  d.addEventListener('pointerup', up);
  d.addEventListener('pointercancel', up);
  d.addEventListener('click', e => {
    if (e.target === d) shut();
  });
  d.addEventListener('cancel', e => {
    e.preventDefault();
    shut();
  });
  d.addEventListener('close', () => d.remove());
  (document.fullscreenElement || document.body).append(d);
  d.showModal();
  return d;
}
export const field = (label, control, side) => h('label.f', h('span', label, side), control);
export function seg(options, value, onchange, cls = '') {
  const box = h('div.seg' + cls, { role: 'group' });
  const paint = () =>
    [...box.children].forEach((b, i) => {
      b.classList.toggle('on', options[i][0] === value);
      b.setAttribute('aria-pressed', options[i][0] === value);
    });
  options.forEach(([v, t]) =>
    box.append(
      h(
        'button',
        {
          type: 'button',
          onclick: () => {
            if (v === value) return;
            value = v;
            paint();
            onchange(v);
          },
        },
        t,
      ),
    ),
  );
  paint();
  box.lock = on =>
    [...box.children].forEach(b => {
      b.disabled = on;
    });
  box.pick = v => {
    value = v;
    paint();
    const on = box.querySelector('.on');
    if (on && box.scrollWidth > box.clientWidth)
      box.scrollLeft = on.offsetLeft - (box.clientWidth - on.offsetWidth) / 2;
  };
  return box;
}
export function range(min, max, value, oninput) {
  const out = h('b', String(value)),
    i = h('input.rng', { type: 'range', min, max, step: 1, value }),
    at = () => i.style.setProperty('--at', ((i.value - min) / (max - min)) * 100 + '%');
  i.addEventListener('input', () => {
    out.textContent = i.value;
    at();
    oninput(+i.value);
  });
  at();
  i.set = v => {
    i.value = v;
    out.textContent = v;
    at();
  };
  return [i, out];
}
export const toggle = (text, on, onchange, name) => {
  const b = h(
    'button.sw',
    {
      type: 'button',
      role: 'switch',
      'aria-label': name,
      'aria-checked': String(on),
      onclick: () => {
        on = !on;
        b.setAttribute('aria-checked', on);
        onchange(on);
      },
    },
    text,
    h('i'),
  );
  return b;
};

/** Line chart of running profit. */
export function chart(line, w = 460, H = 130) {
  const lo = Math.min(0, ...line),
    hi = Math.max(0, ...line),
    y = v => H - 10 - ((v - lo) / (hi - lo || 1)) * (H - 20),
    pts = line.map((v, i) => `${((i / Math.max(1, line.length - 1)) * w).toFixed(1)},${y(v).toFixed(1)}`),
    col = line.at(-1) < 0 ? '#ff2b47' : '#1fe08a';
  return h('div', {
    html: `<svg class="chart" viewBox="0 0 ${w} ${H}" preserveAspectRatio="none" width="100%" role="img" aria-label="Running result, round by round"><defs><linearGradient id="cg" x2="0" y2="1"><stop stop-color="${col}" stop-opacity=".45"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></linearGradient></defs><polygon points="0,${y(0)} ${pts.join(' ')} ${w},${y(0)}" fill="url(#cg)"/><path d="M0 ${y(0)}H${w}" stroke="#55555f" stroke-dasharray="4 5" vector-effect="non-scaling-stroke"/><polyline points="${pts.join(' ')}" fill="none" stroke="${col}" stroke-width="2.500" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`,
  });
}

/** The row of figures under a game: figures('Payout now', 'Next') gives [element, setter, cells]. */
export function figures(...names) {
  const v = names.map(() => h('b'));
  return [
    h(
      'div.trio',
      names.map((n, i) => h('div', h('small', n), v[i])),
    ),
    (...x) =>
      x.forEach((t, i) => {
        if (t != null) v[i].textContent = t;
      }),
    v,
  ];
}

// ---- playing cards, as text ----
const RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'],
  NAMES = ['', 'Ace', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Jack', 'Queen', 'King'],
  SUITS = ['spades', 'hearts', 'diamonds', 'clubs'];
export const cardText = c => RANK[c.r] + '♠♥♦♣'[c.s],
  cardName = c => `${NAMES[c.r]} of ${SUITS[c.s]}`;
