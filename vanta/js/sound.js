/* Sound. The files in sfx/ were synthesised for Vanta by layering tones, noise and a small room, so nothing is sampled from anyone. */
import { store } from './store.js';
const FILES = [
    'tap',
    'notch',
    'bet',
    'chip',
    'chip2',
    'card',
    'card2',
    'flip',
    'sweep',
    'dice',
    'coin',
    'coinland',
    'peg',
    'land',
    'ball',
    'tick',
    'gem',
    'win',
    'big',
    'lose',
    'push',
    'bust',
    'cash',
    'boom',
    'zap',
    'dash',
    'launch',
    'rise',
    'rankup',
    'pop',
    'pump',
    'thunder',
    'open',
    'shake',
    'cheer',
    'beep',
  ],
  LOOPS = ['rocket', 'roll', 'engine'];
export const SOUND_NAMES = [...FILES.map(n => [n, 'mp3']), ...LOOPS.map(n => [n, 'wav'])];
const raw = new Map(),
  ready = new Map(),
  playing = new Set(),
  last = {};
let ac, bus;
const pull = n => {
  if (!raw.has(n))
    raw.set(
      n,
      fetch(`sfx/${n}.${LOOPS.includes(n) ? 'wav' : 'mp3'}`)
        .then(r => (r.ok ? r.arrayBuffer() : Promise.reject(r.status)))
        .catch(() => {
          raw.delete(n);
          return null;
        }),
    );
  return raw.get(n);
};
async function load(n) {
  const b = await pull(n);
  if (!b || ready.has(n)) return ready.get(n);
  const a = await ac.decodeAudioData(b.slice(0));
  ready.set(n, a);
  return a;
}
/** Browsers only allow sound after a tap, so everything is set up on the first one. */
function wake() {
  if (!store.state.set.sound) return;
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
      const c = ac.createDynamicsCompressor();
      c.threshold.value = -12;
      c.ratio.value = 5;
      c.attack.value = 0.003;
      c.release.value = 0.16;
      bus = ac.createGain();
      bus.gain.value = 0.95;
      bus.connect(c).connect(ac.destination);
      [...FILES, ...LOOPS].forEach(n => load(n).catch(() => {}));
    }
    if (ac.state !== 'running') ac.resume();
  } catch {
    /* no audio on this device */
  }
}
addEventListener('pointerdown', wake, { passive: true });
addEventListener('keydown', wake);
addEventListener('touchend', wake, { passive: true });
const semi = n => 2 ** (n / 12),
  wob = (a = 0.05) => 1 + (Math.random() * 2 - 1) * a,
  SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24],
  PENTA = [0, 2, 4, 7, 9];
/** What each sound does with its extra number: [file, speed, volume]. */
const HOW = {
  bet: () => ['bet', wob(0.04), 0.9],
  chip: () => [Math.random() < 0.5 ? 'chip' : 'chip2', wob(0.09), 0.85],
  card: () => [Math.random() < 0.5 ? 'card' : 'card2', wob(0.08), 0.95],
  flip: () => ['flip', wob(0.05), 1],
  dice: (v = 1) => ['dice', 1.1 - v * 0.12 + Math.random() * 0.08, 0.35 + v * 0.65],
  peg: (n = 0) => ['peg', semi(PENTA[((n % 5) + 5) % 5] + 12 * (Math.floor(n / 5) % 2)) * 0.84, 0.5],
  ball: () => ['ball', wob(0.12), 0.7],
  tick: (t = 0) => ['tick', 0.92 + t * 0.22, 0.55 + t * 0.4],
  gem: (n = 1) => ['gem', semi(SCALE[Math.min(n - 1, SCALE.length - 1)] || 0) * 0.8, 0.9],
  land: (v = 1) => ['land', v >= 5 ? 1.35 : v > 1 ? 1.14 : 0.9, 0.75],
  win: (m = 2) => ['win', m >= 4 ? 1.12 : 1, 0.9],
  dash: () => ['dash', wob(0.06), 0.9],
  cheer: () => ['cheer', wob(0.05), 0.9],
  beep: (go = 0) => ['beep', go ? 1.5 : 1, 0.6],
  pump: (t = 0) => ['pump', 0.94 + t * 0.35, 0.9],
};
const GAP = { tick: 26, peg: 22, notch: 34, chip: 24, card: 30 };
export function sfx(name, arg) {
  if (!store.state.set.sound || !ac) return;
  const now = performance.now();
  if (now - (last[name] || 0) < (GAP[name] || 12)) return;
  last[name] = now;
  const [file, rate, vol] = HOW[name]?.(arg) || [name, 1, 0.9],
    b = ready.get(file);
  if (!b) return;
  try {
    const s = ac.createBufferSource(),
      g = ac.createGain();
    s.buffer = b;
    s.playbackRate.value = rate;
    g.gain.value = vol;
    s.connect(g).connect(bus);
    s.start();
  } catch {
    /* a sound is never worth breaking a game for */
  }
}
/** A sound that runs until it is stopped: loop('rocket').set(speed, volume). */
export function loop(name) {
  const h = { set() {}, stop() {} },
    b = ready.get(name);
  if (!store.state.set.sound || !ac || !b) return h;
  const s = ac.createBufferSource(),
    g = ac.createGain();
  s.buffer = b;
  s.loop = true;
  g.gain.value = 0;
  s.connect(g).connect(bus);
  s.start();
  let on = true;
  h.set = (rate, vol) => {
    if (!on) return;
    const t = ac.currentTime;
    s.playbackRate.setTargetAtTime(rate, t, 0.06);
    g.gain.setTargetAtTime(store.state.set.sound ? vol : 0, t, 0.06);
  };
  h.stop = () => {
    if (!on) return;
    on = false;
    playing.delete(h);
    g.gain.setTargetAtTime(0, ac.currentTime, 0.05);
    s.stop(ac.currentTime + 0.4);
  };
  playing.add(h);
  return h;
}
/** A dealer's spoken line. `done` resolves when it finishes, or after a natural pause when sound is off. */
export function voice(who, line) {
  const quiet = ms => {
    let t;
    return { stop: () => clearTimeout(t), done: new Promise(f => (t = setTimeout(f, ms))) };
  };
  if (!store.state.set.sound || !ac || ac.state !== 'running') return quiet(1600);
  let node = null;
  let over = false;
  const done = (async () => {
    const k = `voice/${who}/${line}`;
    const b = ready.get(k) || (await load(k).catch(() => null));
    if (!b || over) return;
    await new Promise(f => {
      node = ac.createBufferSource();
      const g = ac.createGain();
      node.buffer = b;
      g.gain.value = 1;
      node.connect(g).connect(bus);
      node.onended = f;
      node.start();
      setTimeout(f, b.duration * 1000 + 400); // in case the page is hidden and never hears it end
    });
  })();
  return {
    done,
    stop() {
      over = true;
      try {
        node?.stop();
      } catch {
        /* already finished */
      }
    },
  };
}
/** Fetches lines ahead of time, so the dealer never talks late. */
export const rehearse = (who, lines) => lines.forEach(l => pull(`voice/${who}/${l}`));
export const stopLoops = () => [...playing].forEach(h => h.stop());
document.addEventListener('visibilitychange', () => {
  if (!ac) return;
  document.hidden ? ac.suspend() : store.state.set.sound && ac.resume();
});
// ordinary buttons get a soft tap; game buttons make their own sound
addEventListener('click', e => {
  const b = e.target.closest?.('button,a,[role=switch]');
  if (b && !b.matches('.go,.pad,.cl,.zone,.moves button,.chips button')) sfx('tap');
});
