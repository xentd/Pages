/* One scene per game. A scene only shows what happened: every result is decided in js/games before it moves. */
import {
  T,
  V3,
  TAU,
  rand,
  clamp,
  mix,
  ease,
  mat,
  gold,
  lamp,
  tex,
  glow,
  rbox,
  lathe,
  slab,
  rrect,
  mesh,
  group,
  Many,
  V_MARK,
} from './kit.js';
import * as M from './models.js';
import { calm } from '../ui.js';
const GREEN = '#1fc98b',
  RED = '#e8274a',
  UP = V3(0, 1, 0);
const neon = c => lamp(c),
  hueSet = (m, c) => m.color.set(c);
/** An invisible floor that only catches shadows, so objects sit in the room behind them. */
const ground = (S, y = 0, a = 0.5) => {
  const m = mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: a }), {
    cast: false,
    rot: [-Math.PI / 2, 0, 0],
    at: [0, y, 0],
  });
  S.add(m);
  return m;
};
/** A plain plinth in the room's colour, with one inlaid line that shows how the round went. */
function plinth(r, y, c, body = '#12151d') {
  const ring = lamp(c),
    g = group(
      mesh(
        lathe(
          [
            [0, 0],
            [r - 0.05, 0],
            [r, -0.05],
            [r, -0.46],
            [0, -0.46],
          ].reverse(),
          80,
        ),
        mat(body, { roughness: 0.5 }),
      ),
      mesh(new T.TorusGeometry(r - 0.02, 0.035, 12, 120), gold(), { rot: [Math.PI / 2, 0, 0], at: [0, -0.05, 0] }),
      mesh(new T.TorusGeometry(r - 0.005, 0.03, 12, 120), gold(), { rot: [Math.PI / 2, 0, 0], at: [0, -0.42, 0] }),
      mesh(new T.RingGeometry(r * 0.84, r * 0.865, 96), ring, {
        rot: [-Math.PI / 2, 0, 0],
        at: [0, 0.004, 0],
        cast: false,
      }),
    );
  g.position.y = y;
  g.ring = v => ring.color.set(v);
  return g;
}

// ---------------------------------------------------------------- Dice
export function dice(S, sfx) {
  ground(S, 0, 0.42);
  const pad = S.add(plinth(1.75, 0, '#ffffff', '#0d1a42')),
    d = S.add(M.die('#f8f8fb', '#2456e6')),
    Z = 1.18,
    rest = Z / 2 + 0.005,
    halo = S.add(glow('#5a9bff', 7, 0.0));
  d.scale.setScalar(Z);
  d.position.y = rest;
  d.quaternion.copy(M.facing(5, UP, 0.5));
  halo.position.set(0, 0.7, -1.2);
  S.frame(
    [
      [-1.9, -0.46, 0],
      [1.9, -0.46, 0],
      [0, -0.46, 1.9],
      [-1.2, 1.72, 0],
      [1.2, 1.72, 0],
    ],
    [0, 0.46, 1],
  );
  let id = 0;
  return {
    async roll(v, ms) {
      const me = ++id,
        face = 1 + Math.min(5, Math.floor((v / 100) * 6)),
        end = M.facing(face, UP, rand(-0.75, 0.75)),
        side = Math.random() < 0.5 ? -1 : 1,
        axis = V3(rand(-0.5, 0.5), rand(-0.3, 0.3), -side).normalize(),
        turns = TAU * (ms > 500 ? 2.2 : 1.2) * side * side,
        q = new T.Quaternion(),
        z0 = rand(-0.6, 0.3);
      pad.ring('#ffffff');
      halo.set(0);
      let hits = 0;
      await S.tween(
        ms,
        t => {
          if (me !== id) return;
          const e = ease.out2(t),
            y =
              t < 0.38
                ? 2.5 * (1 - (t / 0.38) ** 2)
                : t < 0.68
                  ? 0.92 * (1 - ((t - 0.53) / 0.15) ** 2)
                  : t < 0.88
                    ? 0.26 * (1 - ((t - 0.78) / 0.1) ** 2)
                    : 0,
            h = t < 0.38 ? 0 : t < 0.68 ? 1 : t < 0.88 ? 2 : 3;
          if (h > hits) {
            hits = h;
            sfx('dice', 1 - h * 0.24);
            S.fx.burst(V3(d.position.x, 0.06, d.position.z), (14 / h) | 0, {
              colors: ['#8fb8ff', '#fff'],
              speed: 2.6 / h,
              spread: [1, 0.35, 1],
              life: 0.5,
              size: 0.13,
              gravity: 3,
            });
          }
          d.position.set(mix(-side * 3.6, 0, e), rest + Math.max(0, y), mix(z0, 0, e));
          d.quaternion.copy(q.setFromAxisAngle(axis, turns * (1 - e))).multiply(end);
        },
        ease.lin,
      );
    },
    done(win) {
      pad.ring(win ? GREEN : RED);
      halo.set(0.55, win ? GREEN : RED);
      if (win)
        S.fx.burst(V3(0, 0.5, 0), 44, {
          colors: [GREEN, '#fff', '#bfe3d3'],
          speed: 5,
          dir: [0, 2.4, 0],
          life: 1,
          size: 0.16,
        });
    },
  };
}

// ---------------------------------------------------------------- Coinflip
export function coinflip(S, sfx) {
  ground(S, -1.72, 0.4);
  const base = S.add(plinth(1.15, -1.62, '#ffffff', '#141833')),
    c = S.add(M.coin()),
    halo = S.add(glow('#e6b04a', 7, 0.28));
  halo.position.z = -1.6;
  c.position.y = -0.12;
  let rot = 0,
    idle = 1;
  S.frame(
    [
      [-1.3, -2.08, 0],
      [1.3, -2.08, 0],
      [0, -2.08, 1.25],
      [-1.1, 1.6, 0],
      [1.1, 1.6, 0],
    ],
    [0, 0.14, 1],
  );
  S.on((dt, t) => {
    if (idle && !calm()) {
      c.rotation.y = Math.sin(t * 1.1) * 0.3;
      c.position.y = -0.12 + Math.sin(t * 1.7) * 0.035;
    }
  });
  return {
    async flip(side, ms) {
      idle = 0;
      base.ring('#ffffff');
      halo.set(0.28, '#e6b04a');
      const want = side === 'tails' ? Math.PI : 0,
        from = rot,
        y0 = c.rotation.y,
        sway = rand(-0.28, 0.28),
        to = Math.floor(from / TAU) * TAU + want + TAU * (ms > 700 ? 6 : 3) + (want <= from % TAU ? TAU : 0);
      sfx('coin');
      await S.tween(
        ms * 0.76,
        t => {
          c.position.y = -0.12 + 4 * 0.72 * t * (1 - t) * 1;
          c.rotation.set(mix(from, to, t), mix(y0, sway, t), Math.sin(t * Math.PI) * 0.22);
          if (!calm() && Math.random() < 0.5)
            S.fx.add({
              x: c.position.x + rand(-0.8, 0.8),
              y: c.position.y + rand(-0.6, 0.6),
              z: rand(-0.3, 0.3),
              vx: 0,
              vy: 0,
              vz: 0,
              g: 0.6,
              drag: 1,
              s: 0.1,
              t: 0,
              l: 0.5,
              c: new T.Color('#ffe0a0'),
              a: 0.9,
              grow: 0,
            });
        },
        ease.lin,
      );
      rot = to;
      sfx('coinland');
      await S.tween(
        ms * 0.24,
        t => {
          c.rotation.x = to + Math.sin(t * 14) * 0.2 * (1 - t);
          c.rotation.y = sway * (1 - t);
          c.position.y = -0.12 + Math.abs(Math.sin(t * 9)) * 0.1 * (1 - t);
        },
        ease.lin,
      );
      idle = 1;
    },
    done(win) {
      const k = win ? GREEN : RED;
      base.ring(k);
      halo.set(0.42, k);
      S.fx.burst(V3(0, -0.1, 0.4), win ? 54 : 16, {
        colors: win ? ['#ffe0a0', '#fff', GREEN] : [RED, '#e58a95'],
        speed: win ? 5.5 : 2.4,
        life: 1,
        size: 0.15,
      });
    },
  };
}

// ---------------------------------------------------------------- Tiles: Mines, Tower and Keno
export function tiles(S, o) {
  const { cols, rows, w = 1, h = 1, gap = 0.13, face = '#5a4bd8', open = '#160b18' } = o,
    D = 0.34,
    W = cols * w + (cols - 1) * gap,
    H = rows * h + (rows - 1) * gap,
    geo = rbox(w, h, D, Math.min(0.13, h * 0.28), 4),
    X = i => -W / 2 + w / 2 + i * (w + gap),
    Y = j => -H / 2 + h / 2 + j * (h + gap),
    root = S.add(new T.Group());
  /** A tile's face: polished stone, lighter in the middle, with a thin gold inlay and the mark. */
  const stone = (colour, ink = '#f2d49a') =>
    tex(256, 256, g => {
      const c = new T.Color(colour);
      const css = v => '#' + c.clone().multiplyScalar(v).getHexString();
      const light = g.createRadialGradient(110, 84, 10, 128, 128, 190);
      light.addColorStop(0, css(1.5));
      light.addColorStop(0.55, css(1));
      light.addColorStop(1, css(0.6));
      g.fillStyle = light;
      g.fillRect(0, 0, 256, 256);
      const rx = 22 * (h < w ? h / w : 1);
      g.strokeStyle = ink + '8c';
      g.lineWidth = 4;
      g.beginPath();
      g.roundRect(rx, 22, 256 - rx * 2, 212, [18]);
      g.stroke();
      if (o.mark === false) return;
      g.fillStyle = ink + 'd9';
      g.beginPath();
      const k = h < w ? 256 * 0.34 : 92,
        kx = h < w ? (k * h) / w : k;
      V_MARK.forEach(([x, y]) => g.lineTo(128 + x * kx, 128 - y * k));
      g.fill();
    });
  const cut = stone(face);
  const m = {
    idle: mat('#fff', { map: cut, roughness: 0.24, clearcoat: 0.5 }),
    off: mat('#7d7d86', { map: cut, roughness: 0.34 }),
    live: mat('#fff', {
      map: stone(o.live || '#17b57c', '#eafff5'),
      roughness: 0.16,
      clearcoat: 1,
      emissive: o.live || '#1fd694',
      emissiveIntensity: 0.22,
    }),
    open: mat(open, { roughness: 0.3, metalness: 0.3 }),
    gem: mat('#0a5a40', { roughness: 0.22, emissive: '#2fe0b0', emissiveIntensity: 0.16 }),
    hot: mat('#a30a22', { roughness: 0.22, emissive: '#e8274a', emissiveIntensity: 0.75 }),
    pick: mat(o.pick || '#e8274a'),
    miss: mat('#2b1016', { roughness: 0.4 }),
    got: mat('#0fae72', { roughness: 0.16, clearcoat: 1, emissive: GREEN, emissiveIntensity: 0.55 }),
  };
  const base = mesh(
      slab(rrect(W + 0.5, H + 0.5, 0.26), 0.3, 0.06, 4),
      mat(o.base || '#1a0f20', { roughness: 0.16, metalness: 0.4, clearcoat: 1 }),
      { at: [0, 0, -0.42] },
    ),
    edgeM = gold({ color: '#d9ae62', roughness: 0.3 }),
    edge = mesh(
      slab(rrect(W + 0.56, H + 0.56, 0.29), 0.05, 0.01, 1, [
        rrect(W + 0.46, H + 0.46, 0.25)
          .getPoints(12)
          .map(p => [p.x, p.y]),
      ]),
      edgeM,
      { at: [0, 0, -0.27], cast: false },
    );
  root.add(base, edge);
  const cells = Array.from({ length: cols * rows }, (_, i) => {
    const x = X(i % cols),
      y = Y(rows - 1 - ((i / cols) | 0)),
      cap = mesh(geo, m.idle),
      g = group(cap);
    g.position.set(x, y, 0);
    root.add(g);
    let item = null,
      seq = 0;
    const s = Math.min(w, h);
    const cell = {
      x,
      y,
      g,
      cap,
      a: V3(x - w / 2, y + h / 2, D / 2),
      b: V3(x + w / 2, y - h / 2, D / 2),
      state: 'idle',
      set(k) {
        cell.state = k;
        cap.material = m[k];
      },
      lift(v) {
        if (cell.busy) return;
        const z0 = g.position.z;
        S.tween(110, t => {
          g.position.z = mix(z0, v, t);
        });
      },
      clear() {
        seq++;
        if (item) g.remove(item);
        item = null;
        cell.busy = false;
        g.position.z = 0;
        g.rotation.set(0, 0, 0);
        cap.position.z = 0;
        cap.scale.setScalar(1);
        cell.set('idle');
      },
      async show(kind, q = {}) {
        // the cap sinks, then the prize springs out of it
        const me = ++seq;
        cell.busy = true;
        if (q.wait) await S.wait(q.wait);
        if (me !== seq || S.dead) return;
        if (item) g.remove(item);
        item = kind === 'gem' ? M.gem(q.color || '#2fe0b0', q.deep || '#0a7a5a') : M.mine();
        const z = s * (kind === 'gem' ? 0.37 : 0.36) * (q.size || 1) * (q.dim ? 0.8 : 1),
          tilt = kind === 'gem' ? 1.02 : 0.3;
        item.scale.setScalar(0.001);
        g.add(item);
        cell.set(q.hot ? 'hot' : q.got ? 'got' : kind === 'gem' && !q.dim ? 'gem' : 'open');
        if (q.dim) item.lit(0.22);
        if (!q.dim && !calm())
          S.fx.burst(V3(x, y, 0.4), kind === 'gem' ? 22 : 0, {
            colors: ['#2fe0b0', '#d8efe6', '#fff'],
            speed: 3.2 * s,
            life: 0.6,
            size: 0.15 * s,
            gravity: 2,
          });
        const spin = q.dim ? 0.8 : 5.4;
        await S.tween(
          q.dim ? 260 : 460,
          t => {
            if (me !== seq) return;
            const e = ease.back(t);
            cap.position.z = -D * 0.42 * Math.min(1, t * 3);
            item.scale.setScalar(Math.max(0.001, z * e));
            item.position.z = mix(-0.1, q.dim ? 0.12 : 0.34, e);
            item.rotation.set(tilt, 0, 0);
            item.rotateY(kind === 'gem' ? spin * (1 - ease.out3(t)) + 0.35 : spin * 0.4 * (1 - t));
          },
          ease.lin,
        );
      },
      get item() {
        return item;
      },
    };
    return cell;
  });
  S.on(dt => {
    if (!calm()) for (const c of cells) if (c.item && c.state === 'gem') c.item.rotateY(dt * 0.7);
  });
  S.frame(
    [
      [-W / 2 - 0.3, -H / 2 - 0.3, -0.3],
      [W / 2 + 0.3, -H / 2 - 0.3, -0.3],
      [-W / 2 - 0.3, H / 2 + 0.3, -0.3],
      [W / 2 + 0.3, H / 2 + 0.3, -0.3],
      ...(o.extra || []),
    ],
    o.dir || [0, -0.13, 1],
  );
  return {
    cells,
    W,
    H,
    edge: c => hueSet(edgeM, c, 1.5),
    boom(c) {
      const at = V3(c.x, c.y, 0.6),
        k = Math.min(w, h),
        f = S.add(glow('#ffb35a', 7 * k, 1.6)),
        ring = S.add(
          mesh(
            new T.RingGeometry(0.86, 1, 64),
            new T.MeshBasicMaterial({
              color: '#ffd9a0',
              transparent: true,
              blending: T.AdditiveBlending,
              depthWrite: false,
            }),
            { cast: false },
          ),
        );
      f.position.copy(at);
      ring.position.copy(at);
      S.shake(0.16 * k);
      S.fx.burst(at, 90, {
        colors: ['#fff', '#ffcf5a', '#ff7a2b', '#e8274a'],
        speed: 8 * k,
        life: 0.9,
        size: 0.3 * k,
        gravity: 5,
      });
      S.fx.burst(at, 26, {
        colors: ['#6a2a20', '#4a2a4a'],
        speed: 2.2 * k,
        life: 1.3,
        size: 0.9 * k,
        gravity: -1.4,
        alpha: 0.5,
        grow: 1.4,
      });
      S.tween(620, t => {
        f.set(1.6 * (1 - t) ** 2);
        ring.scale.setScalar(0.3 + 3.4 * k * t);
        ring.material.opacity = 1 - t;
      }).then(() => {
        S.scene.remove(f, ring);
      });
    },
  };
}

// ---------------------------------------------------------------- Plinko
export function plinko(S, sfx) {
  const pegM = mat('#fff', {
      metalness: 0.55,
      roughness: 0.12,
      clearcoat: 1,
      emissive: '#ff9cc6',
      emissiveIntensity: 0.12,
    }),
    pegs = S.add(new Many(new T.SphereGeometry(0.13, 20, 14), pegM, 168)),
    balls = S.add(new Many(new T.SphereGeometry(0.31, 32, 22), gold({ roughness: 0.14 }), 14)),
    lit = new Map(),
    live = [];
  let board,
    slots = [],
    rows = 12;
  const white = new T.Color('#fff'),
    X = (r, i) => i - (r + 2) / 2,
    DY = 0.92,
    py = r => (rows - r) * DY;
  function build(n, values, colour) {
    if (board) {
      S.scene.remove(board);
      board.traverse(x => {
        if (x.geometry) {
          x.geometry.dispose();
          [x.material].flat().forEach(q => {
            q.map?.dispose();
            q.dispose();
          });
        }
      });
    }
    rows = n;
    lit.clear();
    let k = 0;
    for (let r = 0; r < 16; r++)
      for (let i = 0; i < r + 3; i++, k++) {
        if (r < n) {
          pegs.put(k, X(r, i), py(r), 0);
          pegs.tint(k, white);
        } else pegs.put(k, 0, 0, -50, 0);
      }
    const a = 2.0,
      b = n / 2 + 1.0,
      top = py(0) + 1.25,
      low = -0.15,
      back = new T.Shape(
        [
          [-a, top],
          [a, top],
          [b, low],
          [b, low - 1.1],
          [-b, low - 1.1],
          [-b, low],
        ].map(p => new T.Vector2(...p)),
      );
    board = group(
      mesh(slab(back, 0.3, 0.1, 4), mat('#34102a', { roughness: 0.7, clearcoat: 0 }), {
        at: [0, 0, -0.5],
        cast: false,
      }),
    );
    const line = (x0, y0, x1, y1) => {
      const L = Math.hypot(x1 - x0, y1 - y0),
        m = mesh(new T.CylinderGeometry(0.045, 0.045, L, 10), gold({ roughness: 0.28 }), {
          cast: false,
          at: [(x0 + x1) / 2, (y0 + y1) / 2, -0.28],
          rot: [0, 0, Math.atan2(y1 - y0, x1 - x0) - Math.PI / 2],
        });
      board.add(m);
    };
    line(-a, top, -b, low);
    line(a, top, b, low);
    line(-a, top, a, top);
    const g = rbox(0.93, 0.86, 0.62, 0.13, 4);
    slots = values.map((v, i) => {
      const [c, t] = colour(v),
        body = mesh(g, mat(c, { roughness: 0.2, clearcoat: 1, emissive: c, emissiveIntensity: 0.28 }), {
          at: [i - n / 2, -0.62, 0.05],
        }),
        lab = M.sign(String(v), 0.88, 0.6, {
          px: 160,
          color: t,
          size: String(v).length > 3 ? 0.62 : 0.86,
          weight: 640,
        });
      lab.position.set(0, 0, 0.316);
      body.add(lab);
      board.add(body);
      return body;
    });
    S.add(board);
    S.frame(
      [
        [-b, low - 1.1, 0],
        [b, low - 1.1, 0],
        [-a, top + 0.1, 0],
        [a, top + 0.1, 0],
      ],
      [0, -0.09, 1],
    );
  }
  const index = (r, i) => (r * (r + 5)) / 2 + i;
  S.on(dt => {
    for (const [k, v] of lit) {
      const n = v - dt * 2.6;
      if (n <= 0) lit.delete(k);
      else lit.set(k, n);
      const r = Math.max(0, n),
        q = [...Array(16).keys()].find(j => k < index(j + 1, 0)),
        i = k - index(q, 0);
      pegs.tint(k, new T.Color(1 + r * 0.5, 1 - r * 0.45, 1 - r * 0.1));
      pegs.put(k, X(q, i), py(q), 0, 1 + r * 0.5);
    }
    for (let i = 0; i < 14; i++) {
      const b = live[i];
      b ? balls.put(i, b.x, b.y, 0.06, 1, b.r, 0, b.r * 0.7) : balls.put(i, 0, 0, -60, 0);
      if (b && !calm())
        S.fx.add({
          x: b.x,
          y: b.y,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          g: 0,
          drag: 0,
          s: 0.34,
          t: 0,
          l: 0.22,
          c: new T.Color('#e6b04a'),
          a: 0.42,
          grow: -0.6,
        });
    }
  });
  return {
    build,
    async drop(sum, step) {
      const b = { x: 0, y: py(0) + 1.4, r: 0 };
      live.push(b);
      let row = 0;
      const at = n => sum[clamp(n, 0, rows)] - clamp(n, 0, rows) / 2;
      await S.tween(
        ((rows + 0.9) * step) / S.speed(),
        p => {
          p *= rows + 0.9;
          const n = Math.floor(p),
            f = p - n;
          if (n > row && n <= rows) {
            row = n;
            lit.set(index(n - 1, sum[n - 1] + 1), 1);
            sfx('peg', sum[n - 1]);
          }
          const rest = py(n - 1) + 0.44;
          b.x = n < 1 ? 0 : mix(at(n - 1), at(n), Math.min(1, f * 1.04));
          b.y = n < 1 ? mix(py(0) + 1.4, py(0) + 0.44, f * f) : rest - DY * (f * f * 1.55 - f * 0.55);
          b.r += 0.13;
        },
        ease.lin,
      );
      live.splice(live.indexOf(b), 1);
      const s = slots[sum[rows]];
      if (s && !S.dead) {
        S.fx.burst(V3(s.position.x, -0.1, 0.4), 20, {
          colors: [`#${s.material.color.getHexString()}`, '#fff'],
          speed: 4,
          dir: [0, 2.4, 0],
          life: 0.7,
          size: 0.2,
        });
        S.tween(
          360,
          t => {
            s.position.y = -0.62 - Math.sin(t * Math.PI) * 0.26;
            s.material.emissiveIntensity = 0.28 + (1 - t) * 0.9;
          },
          ease.lin,
        );
      }
    },
  };
}

// ---------------------------------------------------------------- Wheel
export function wheel(S, sfx) {
  const RIM = 2.3,
    spin = S.add(new T.Group()),
    t = tex(1024, 1024, () => {}),
    face = mesh(
      new T.CircleGeometry(2.06, 128),
      mat('#fff', { map: t, roughness: 0.26, clearcoat: 1, emissive: '#fff', emissiveMap: t, emissiveIntensity: 0.22 }),
      { cast: false },
    ),
    pins = new Many(new T.CylinderGeometry(0.028, 0.036, 0.2, 12).rotateX(Math.PI / 2), gold(), 50),
    on = neon('#ffffff'),
    dim = lamp('#a8731f'),
    N = 32;
  spin.add(face, pins);
  S.add(
    mesh(
      lathe(
        [
          [2.02, 0.12],
          [2.06, 0.2],
          [2.2, 0.27],
          [2.42, 0.25],
          [2.52, 0.1],
          [2.52, -0.22],
          [2.02, -0.22],
        ].reverse(),
        128,
      ),
      gold({ roughness: 0.16 }),
      { rot: [Math.PI / 2, 0, 0] },
    ),
    mesh(new T.CircleGeometry(2.4, 96), mat('#17181d'), { at: [0, 0, -0.2] }),
  );
  const bulbs = Array.from({ length: N }, (_, i) => {
    const a = (i / N) * TAU,
      b = mesh(new T.SphereGeometry(0.058, 14, 10), dim, {
        cast: false,
        at: [Math.cos(a) * RIM, Math.sin(a) * RIM, 0.27],
      });
    S.add(b);
    return b;
  });
  const hub = group(
      mesh(
        lathe(
          [
            [0, 0.5],
            [0.5, 0.44],
            [0.86, 0.24],
            [0.96, 0.08],
            [0.96, 0],
          ].reverse(),
          80,
        ),
        mat('#17181d'),
        { rot: [Math.PI / 2, 0, 0] },
      ),
      mesh(new T.TorusGeometry(0.95, 0.055, 14, 90), gold(), { at: [0, 0, 0.06] }),
    ),
    v = mesh(
      slab(
        V_MARK.map(([x, y]) => [x * 0.8, y * 0.8]),
        0.12,
        0.03,
        4,
      ),
      mat('#e8274a', { roughness: 0.15, emissive: '#8a0014', emissiveIntensity: 0.5 }),
      { at: [0, 0, 0.52] },
    );
  hub.add(v);
  S.add(hub);
  const ptr = S.add(
    group(
      mesh(
        slab(
          [
            [-0.24, 0.32],
            [0.24, 0.32],
            [0.07, -0.36],
            [-0.07, -0.36],
          ],
          0.2,
          0.05,
          4,
        ),
        gold({ roughness: 0.2 }),
      ),
      mesh(
        new T.SphereGeometry(0.13, 24, 16),
        mat('#e8274a', { roughness: 0.1, emissive: '#7a0014', emissiveIntensity: 0.6 }),
        { at: [0, 0.15, 0.12] },
      ),
    ),
  );
  ptr.position.set(0, 2.52, 0.42);
  let n = 20,
    flick = 0,
    busy = false,
    last = 0;
  const halo = S.add(glow('#ff8a3a', 9, 0.22));
  halo.position.z = -1;
  S.add(mesh(new T.BoxGeometry(0.5, 1.6, 0.3), mat('#17181d'), { at: [0, -2.7, -0.5] }));
  S.frame(
    [
      [-2.56, -2.56, 0],
      [2.56, -2.56, 0],
      [-2.56, 2.86, 0.2],
      [2.56, 2.86, 0.2],
    ],
    [0, 0.16, 1],
  );
  S.on((dt, now) => {
    const k = calm() ? 0 : Math.floor(now * (busy ? 12 : 3));
    if (k !== last) {
      last = k;
      bulbs.forEach((b, i) => {
        b.material = (i + k) % 4 < 2 ? on : dim;
      });
    }
    flick *= Math.exp(-16 * dt);
    ptr.rotation.z = flick;
  });
  return {
    hub: () => V3(0, 0, 0.56),
    logo: x => {
      v.visible = x;
    },
    paint(slots, hue, hit = -1) {
      n = slots.length;
      const A = TAU / n;
      t.redraw((g, W) => {
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, W, W);
        g.translate(W / 2, W / 2);
        const R = W / 2;
        slots.forEach((q, i) => {
          const a = i * A - Math.PI / 2;
          g.globalAlpha = hit < 0 || hit === i ? 1 : 0.32;
          const l = g.createRadialGradient(0, 0, R * 0.4, 0, 0, R);
          l.addColorStop(0, hue(q)[1]);
          l.addColorStop(1, hue(q)[0]);
          g.fillStyle = l;
          g.beginPath();
          g.moveTo(0, 0);
          g.arc(0, 0, R, a - A / 2, a + A / 2);
          g.fill();
          g.strokeStyle = '#ffe0a0';
          g.lineWidth = n > 30 ? 2 : 4;
          g.stroke();
          if (n <= 30) {
            g.save();
            g.rotate(a + Math.PI / 2);
            g.fillStyle = q ? '#fff' : '#a8a5b8';
            g.font = `800 ${n > 20 ? 40 : n > 10 ? 56 : 82}px Archivo`;
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText(q + '×', 0, -R * (n > 20 ? 0.86 : 0.8));
            g.restore();
          }
        });
        g.globalAlpha = 1;
      });
      for (let i = 0; i < 50; i++) {
        const a = (i + 0.5) * A;
        i < n ? pins.put(i, Math.sin(a) * 1.96, Math.cos(a) * 1.96, 0.1) : pins.put(i, 0, 0, -50, 0);
      }
    },
    async spin(from, to, ms) {
      busy = true;
      const A = TAU / n;
      let q = Math.floor(from / A + 0.5);
      await S.tween(
        ms,
        p => {
          const r = mix(from, to, 1 - (1 - p) ** 3.4);
          spin.rotation.z = -r;
          const m = Math.floor(r / A + 0.5);
          if (m !== q) {
            q = m;
            flick = Math.min(0.42, 0.2 + (1 - p) * 0.3);
            sfx('tick', p);
          }
        },
        ease.lin,
      );
      busy = false;
    },
    done(win, big) {
      halo.set(win ? 0.6 : 0.22, win ? GREEN : '#ff8a3a');
      if (win)
        S.fx.burst(V3(0, 2, 0.6), big ? 90 : 44, {
          colors: ['#ffe0a0', GREEN, '#fff'],
          speed: big ? 8 : 5,
          life: 1.1,
          size: 0.2,
        });
    },
  };
}

// ---------------------------------------------------------------- Roulette
export function roulette(S, order, hue) {
  const A = TAU / 37,
    wood = mat('#5a2114', {
      roughness: 0.3,
      map: tex(
        512,
        64,
        g => {
          g.fillStyle = '#fff';
          g.fillRect(0, 0, 512, 64);
          for (let i = 0; i < 150; i++) {
            g.strokeStyle = `rgba(40,10,0,${rand(0.04, 0.22)})`;
            g.lineWidth = rand(1, 4);
            g.beginPath();
            const y = rand(64);
            g.moveTo(0, y);
            g.bezierCurveTo(170, y + rand(-9, 9), 340, y + rand(-9, 9), 512, y);
            g.stroke();
          }
        },
        { repeat: [6, 1] },
      ),
    }),
    g = gold({ roughness: 0.16 });
  S.add(
    mesh(
      lathe(
        [
          [2.02, -0.1],
          [2.1, 0.08],
          [2.3, 0.26],
          [2.56, 0.4],
          [2.8, 0.42],
          [2.96, 0.32],
          [3.0, 0.1],
          [2.96, -0.4],
          [0, -0.4],
        ].reverse(),
        128,
      ),
      wood,
    ),
    mesh(new T.TorusGeometry(2.8, 0.03, 10, 128), g, { rot: [Math.PI / 2, 0, 0], at: [0, 0.42, 0] }),
    mesh(new T.TorusGeometry(2.05, 0.03, 10, 128), g, { rot: [Math.PI / 2, 0, 0], at: [0, -0.02, 0] }),
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU,
      d = mesh(new T.IcosahedronGeometry(0.1, 0), g, {
        at: [Math.cos(a) * 2.42, 0.35, Math.sin(a) * 2.42],
        scale: i % 2 ? [1.7, 0.5, 0.5] : [0.55, 0.5, 1.5],
      });
    d.rotation.y = -a;
    S.add(d);
  }
  const map = tex(2048, 2048, (c, W) => {
      c.translate(W / 2, W / 2);
      const R = W / 2,
        k = r => (r / 2.02) * R;
      order.forEach((n, i) => {
        const a = (i * TAU) / 37 - Math.PI / 2;
        const col = { g: ['#14a86c', '#0c7a4d'], r: ['#e01f3f', '#a51f38'], k: ['#1b1e27', '#0d0f14'] }[hue(n)],
          l = c.createRadialGradient(0, 0, k(1.2), 0, 0, R);
        l.addColorStop(0, col[1]);
        l.addColorStop(0.6, col[1]);
        l.addColorStop(0.62, col[0]);
        l.addColorStop(1, col[0]);
        c.fillStyle = l;
        c.beginPath();
        c.arc(0, 0, R, a - A / 2, a + A / 2);
        c.arc(0, 0, k(1.1), a + A / 2, a - A / 2, true);
        c.fill();
        c.strokeStyle = '#e6b04a';
        c.lineWidth = 5;
        c.stroke();
        c.save();
        c.rotate(a + Math.PI / 2);
        c.fillStyle = '#fff';
        c.font = '780 97px Archivo';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        c.fillText(n, 0, -k(1.81));
        c.restore();
      });
    }),
    rotor = S.add(new T.Group());
  const cone = (r0, y0, r1, y1) => {
    const v = [],
      uv = [],
      ix = [],
      n = 148;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * TAU;
      for (const [r, y] of [
        [r0, y0],
        [r1, y1],
      ]) {
        const x = Math.cos(a) * r,
          z = Math.sin(a) * r;
        v.push(x, y, z);
        uv.push(0.5 + x / 4.04, 0.5 - z / 4.04);
      }
      if (i < n) {
        const j = i * 2;
        ix.push(j, j + 2, j + 1, j + 1, j + 2, j + 3);
      }
    }
    const b = new T.BufferGeometry();
    b.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    b.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    b.setIndex(ix);
    b.computeVertexNormals();
    return b;
  };
  const pm = mat('#fff', { map, roughness: 0.24, clearcoat: 1, side: T.DoubleSide });
  rotor.add(
    mesh(cone(1.62, -0.1, 2.02, -0.03), pm),
    mesh(cone(1.18, -0.2, 1.62, -0.2), pm),
    mesh(cone(1.62, -0.2, 1.62, -0.1), g),
  );
  const fr = new Many(new T.BoxGeometry(0.025, 0.13, 0.44), g, 37);
  for (let i = 0; i < 37; i++) {
    const a = (i + 0.5) * A;
    fr.put(i, Math.sin(a) * 1.4, -0.14, -Math.cos(a) * 1.4, 1, 0, -a, 0);
  }
  rotor.add(fr);
  rotor.add(
    mesh(
      lathe(
        [
          [1.2, -0.2],
          [1.17, -0.1],
          [1.0, 0],
          [0.62, 0.16],
          [0.34, 0.26],
          [0, 0.28],
        ].reverse(),
        96,
      ),
      mat('#17181d', { roughness: 0.36, side: T.DoubleSide }),
    ),
    mesh(new T.TorusGeometry(1.18, 0.03, 10, 96), g, { rot: [Math.PI / 2, 0, 0], at: [0, -0.12, 0] }),
    mesh(
      lathe(
        [
          [0.36, 0.24],
          [0.38, 0.3],
          [0.28, 0.38],
          [0.16, 0.46],
          [0.11, 0.66],
          [0.18, 0.78],
          [0.14, 0.92],
          [0, 0.98],
        ].reverse(),
        48,
      ),
      g,
    ),
  );
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU;
    rotor.add(
      mesh(new T.CylinderGeometry(0.036, 0.036, 0.62, 12), g, {
        at: [Math.cos(a) * 0.4, 0.5, Math.sin(a) * 0.4],
        rot: [0, -a, Math.PI / 2],
      }),
      mesh(new T.SphereGeometry(0.085, 20, 14), g, { at: [Math.cos(a) * 0.72, 0.5, Math.sin(a) * 0.72] }),
    );
  }
  const ball = S.add(mesh(new T.SphereGeometry(0.105, 28, 20), mat('#fff', { roughness: 0.06, clearcoat: 1 }))),
    halo = S.add(glow('#ffe0a0', 1.3, 0));
  S.frame(
    [
      [-3, 0.1, 0],
      [3, 0.1, 0],
      [0, 0.42, -2.9],
      [0, -0.4, 3.05],
    ],
    [0, 1.18, 1],
    0.03,
  );
  return {
    set(rot, ang, d) {
      // d: 0 on the outer track, 1 resting in a pocket
      rotor.rotation.y = -rot;
      const r = mix(2.62, 1.4, d),
        y =
          d <= 0
            ? 0.46
            : d >= 1
              ? -0.1
              : Math.max(
                  mix(0.46, -0.1, d),
                  (r > 2.05 ? mix(0.02, 0.4, (r - 2.05) / 0.6) : r > 1.62 ? mix(-0.1, -0.02, (r - 1.62) / 0.4) : -0.2) +
                    0.1,
                ) +
                Math.abs(Math.sin(d * 13)) * 0.3 * (1 - d);
      ball.position.set(Math.sin(ang) * r, y, -Math.cos(ang) * r);
      halo.position.copy(ball.position);
    },
    ball: () => ball.position.clone(),
    win(on, c) {
      halo.set(on ? 0.9 : 0, c || '#ffe0a0');
      if (on)
        S.fx.burst(ball.position, 26, {
          colors: ['#ffe0a0', '#fff'],
          speed: 3,
          dir: [0, 1.6, 0],
          life: 0.8,
          size: 0.14,
        });
    },
  };
}

// ---------------------------------------------------------------- Crash
export function crash(S) {
  const W = 10,
    H = 5.4,
    N = 70,
    ship = S.add(M.rocket()),
    strip = (m, o) => {
      const g = new T.BufferGeometry(),
        p = new T.BufferAttribute(new Float32Array((N + 1) * 6), 3),
        u = new Float32Array((N + 1) * 4),
        ix = [];
      p.setUsage(T.DynamicDrawUsage);
      for (let i = 0; i <= N; i++) {
        u.set([i / N, 0, i / N, 1], i * 4);
        if (i < N) {
          const j = i * 2;
          ix.push(j, j + 1, j + 2, j + 1, j + 3, j + 2);
        }
      }
      g.setAttribute('position', p);
      g.setAttribute('uv', new T.BufferAttribute(u, 2));
      g.setIndex(ix);
      const x = mesh(g, m, { cast: false, receive: false });
      x.frustumCulled = false;
      x.renderOrder = o;
      return S.add(x);
    };
  const shade = frag =>
    new T.ShaderMaterial({
      uniforms: { c: { value: new T.Color('#b9a8ea') } },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      premultipliedAlpha: true,
      blending: T.AdditiveBlending,
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec2 v;uniform vec3 c;void main(){${frag}}`,
    });
  const line = strip(
      shade(
        'float d=1.-abs(v.y*2.-1.);float k=.25+.75*v.x;gl_FragColor=vec4((c*pow(d,1.3)*1.2+vec3(1.)*pow(d,6.))*k,0.);',
      ),
      2,
    ),
    area = strip(shade('float k=v.y*v.y*(.15+.85*v.x);gl_FragColor=vec4(c*k*.55,0.);'), 1),
    stars = S.add(new Many(new T.SphereGeometry(0.03, 6, 5), lamp('#cfc4f0'), 70, { cast: false, receive: false })),
    st = Array.from({ length: 70 }, () => [rand(-3, W + 3), rand(-1, H + 2), rand(-6, -1), rand(0.4, 1.6)]);
  for (const i of [0, 1, 2, 3])
    S.add(
      mesh(
        new T.PlaneGeometry(W + 0.6, 0.014),
        new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: i ? 0.16 : 0.5 }),
        { cast: false, at: [W / 2, (i / 3) * H * 0.94, -0.3] },
      ),
    );
  const boomL = S.add(glow('#ffb35a', 9, 0)),
    ring = S.add(
      mesh(
        new T.RingGeometry(0.9, 1, 80),
        new T.MeshBasicMaterial({
          color: '#ffd9a0',
          transparent: true,
          opacity: 0,
          blending: T.AdditiveBlending,
          depthWrite: false,
        }),
        { cast: false },
      ),
    ),
    junk = S.add(new Many(new T.IcosahedronGeometry(0.16, 0), mat('#e8274a', { roughness: 0.3 }), 22));
  let bits = [],
    speed = 0,
    tip = V3(),
    roll = 0;
  ship.scale.setScalar(0.52);
  S.frame(
    [
      [-0.95, -0.55, 0],
      [W + 0.75, -0.55, 0],
      [-0.95, H + 0.35, 0],
      [W + 0.75, H + 0.35, 0],
    ],
    [0, 0, 1],
  );
  const api = {
    grid: i => V3(-0.42, (i / 3) * H * 0.94, -0.3),
    pose(curve, state) {
      // curve(f) gives [x,y] in 0..1 for f in 0..1
      const pts = Array.from({ length: N + 1 }, (_, i) => {
          const [x, y] = curve(i / N);
          return [x * W * 0.93, y * H * 0.94];
        }),
        a = line.geometry.attributes.position,
        b = area.geometry.attributes.position;
      pts.forEach(([x, y], i) => {
        const q = pts[Math.min(N, i + 1)],
          r = pts[Math.max(0, i - 1)],
          l = Math.hypot(q[0] - r[0], q[1] - r[1]) || 1,
          nx = (-(q[1] - r[1]) / l) * 0.13,
          ny = ((q[0] - r[0]) / l) * 0.13;
        a.setXYZ(i * 2, x - nx, y - ny, 0);
        a.setXYZ(i * 2 + 1, x + nx, y + ny, 0);
        b.setXYZ(i * 2, x, 0, -0.05);
        b.setXYZ(i * 2 + 1, x, y, -0.05);
      });
      a.needsUpdate = b.needsUpdate = true;
      const e = pts[N],
        f = pts[N - 3],
        up = Math.atan2(e[0] - f[0] || 0.4, e[1] - f[1] || 0.001);
      tip.set(e[0], e[1], 0);
      if (state === 'idle') tip.add(V3(1.05, 0.4, 0));
      ship.position.copy(tip);
      ship.rotation.set(0, 0, state === 'idle' ? -0.5 : -up);
      ship.rotateY(roll);
      const c = state === 'bust' ? '#e8274a' : state === 'out' ? '#1fc98b' : '#a998dd';
      line.material.uniforms.c.value.set(c);
      area.material.uniforms.c.value.set(c);
      line.visible = area.visible = state !== 'idle';
      ship.visible = state !== 'bust';
      speed = state === 'fly' ? 1 : state === 'out' ? 0.7 : 0;
    },
    boom() {
      boomL.position.copy(tip);
      ring.position.copy(tip);
      S.shake(0.22);
      bits = Array.from({ length: 22 }, () => ({
        x: tip.x,
        y: tip.y,
        z: 0,
        v: [rand(-6, 6), rand(-3, 7), rand(-3, 3)],
        r: rand(6),
        s: rand(0.5, 1.5),
      }));
      S.fx.burst(tip, 150, {
        colors: ['#fff', '#ffcf5a', '#ff7a2b', '#e8274a'],
        speed: 10,
        life: 1.2,
        size: 0.42,
        gravity: 3,
      });
      S.fx.burst(tip, 40, {
        colors: ['#7a3a5a', '#4a3a7a'],
        speed: 3,
        life: 1.8,
        size: 1.5,
        gravity: -0.8,
        alpha: 0.5,
        grow: 1.5,
      });
      S.tween(800, t => {
        boomL.set(2.4 * (1 - t) ** 2);
        ring.scale.setScalar(0.3 + 4.6 * t);
        ring.material.opacity = 1 - t;
      });
    },
  };
  S.on((dt, t) => {
    roll += dt * (speed ? 1.5 : 0.5);
    ship.fire(speed ? 1 : 0.28, t);
    st.forEach((s, i) => {
      s[0] -= dt * (speed * 5 + 0.25) * s[3];
      s[1] -= dt * speed * 1.6 * s[3];
      if (s[0] < -3.5) s[0] = W + 3;
      if (s[1] < -1.5) s[1] = H + 2;
      stars.put(i, s[0], s[1], s[2], speed ? [1 + 9 * s[3], 0.5, 0.5] : 0.7, 0, 0, 0.3);
    });
    if (speed && !calm()) {
      const d = V3(0, -1, 0).applyQuaternion(ship.quaternion);
      for (let i = 0; i < 2; i++)
        S.fx.add({
          x: tip.x + d.x * 1.15,
          y: tip.y + d.y * 1.15,
          z: 0,
          vx: d.x * rand(2, 5) + rand(-0.6, 0.6),
          vy: d.y * rand(2, 5) + rand(-0.6, 0.6),
          vz: 0,
          g: 0,
          drag: 1.4,
          s: rand(0.25, 0.6),
          t: 0,
          l: rand(0.3, 0.8),
          c: new T.Color(['#e6b04a', '#ff7a2b', '#a998dd'][(Math.random() * 3) | 0]),
          a: 0.6,
          grow: 1,
        });
    }
    if (bits.length)
      bits.forEach((b, i) => {
        b.v[1] -= 7 * dt;
        b.x += b.v[0] * dt;
        b.y += b.v[1] * dt;
        b.z += b.v[2] * dt;
        b.r += dt * 9;
        b.s *= Math.exp(-0.9 * dt);
        junk.put(i, b.x, b.y, b.z, b.y < -6 ? 0 : b.s, b.r, b.r * 0.7, 0);
      });
  });
  api.pose(f => [f * 0.001, 0], 'idle');
  return api;
}

// ---------------------------------------------------------------- Limbo
export function limbo(S) {
  const n = 22,
    L = 44,
    colors = ['#cfe9ff', '#6fb8f0', '#2f7fc4'],
    mats = Array.from({ length: n }, (_, i) => {
      const m = new T.MeshBasicMaterial({
        color: colors[i % 3],
        transparent: true,
        depthWrite: false,
        toneMapped: false,
      });
      return m;
    }),
    g = new T.TorusGeometry(3.1, 0.13, 10, 96),
    rings = mats.map((m, i) => {
      const r = S.add(mesh(g, m, { cast: false, receive: false }));
      r.position.z = (-i * L) / n;
      return r;
    }),
    gems = Array.from({ length: 9 }, (_, i) => {
      const m = mesh(new T.SphereGeometry(1, 32, 22), mat(i % 3 ? '#f8f8fb' : '#e8274a'));
      m.scale.setScalar(i % 3 ? 0.15 : 0.22);
      S.add(m);
      m.userData = { a: (i / 9) * TAU, r: rand(2.1, 2.7), z: (-i * L) / 9 };
      return m;
    });
  let v = 2.4,
    want = 2.4,
    tint = null,
    q = 0;
  S.cam.position.set(0, 0, 5);
  S.shot = null;
  S.aim = () => {
    const c = S.cam;
    c.fov = 62;
    c.position.set(0, 0, 5);
    c.quaternion.identity();
    const r = S.reg;
    if (r) c.setViewOffset(S.w, S.h, -(r.x + r.w / 2 - S.w / 2), -(r.y + r.h / 2 - S.h / 2), S.w, S.h);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    S.pose = { pos: c.position.clone(), quat: c.quaternion.clone() };
  };
  S.on(dt => {
    if (calm()) return;
    v += (want - v) * Math.min(1, dt * 7);
    q = Math.max(0, q - dt * 0.9);
    rings.forEach((r, i) => {
      r.position.z += v * dt;
      if (r.position.z > 4) r.position.z -= L;
      const f = clamp((r.position.z + L) / L);
      r.material.opacity = f * f * f * 0.7;
      r.material.color.set(tint && q > 0 ? tint : colors[i % 3]);
    });
    gems.forEach(m => {
      const u = m.userData;
      u.z += v * dt;
      if (u.z > 5) u.z -= L;
      u.a += dt * 0.18;
      m.position.set(Math.cos(u.a) * u.r * 1.15, Math.sin(u.a) * u.r, u.z);
      m.rotation.x += dt * (1 + v * 0.15);
      m.rotation.y += dt * 1.3;
    });
  });
  return {
    go() {
      want = 46;
      tint = null;
    },
    stop(win) {
      want = 2.4;
      tint = win ? GREEN : RED;
      q = 1.4;
      S.fx.burst(V3(0, 0, 0), win ? 90 : 30, {
        colors: win ? [GREEN, '#fff', '#ffe0a0'] : [RED, '#e58a95'],
        speed: win ? 7 : 3.4,
        life: 1,
        size: 0.22,
        gravity: 1.5,
      });
    },
  };
}

// ---------------------------------------------------------------- Heist
export function heist(S, sfx) {
  const GAP = 2.5,
    world = S.add(new T.Group()),
    b = M.bot(),
    post = mat('#4a5268'),
    dark = mat('#323849'),
    floor = mesh(
      new T.BoxGeometry(80, 0.4, 4.4),
      mat('#3a4156', {
        roughness: 0.5,
        map: tex(
          256,
          256,
          g => {
            g.fillStyle = '#fff';
            g.fillRect(0, 0, 256, 256);
            g.strokeStyle = '#0003';
            g.lineWidth = 6;
            g.strokeRect(0, 0, 256, 256);
          },
          { repeat: [32, 2] },
        ),
      }),
      { at: [30, -0.2, 0] },
    ),
    lip = mesh(new T.BoxGeometry(80, 0.05, 0.05), neon('#e8274a'), { at: [30, -0.02, 2.2], cast: false });
  let gates = [],
    at = 0,
    run = 0,
    dead = false;
  world.add(floor, lip, b);
  b.position.set(0, 0.82, 0.2);
  b.rotation.y = 0.55;
  S.frame(
    [
      [-1.35, -0.3, 2.2],
      [3.75, -0.3, 2.2],
      [-1.35, 3.0, 0],
      [3.75, 3.0, 0],
    ],
    [0, 0.27, 1],
  );
  const plate = (text, x, col = '#1b1e27', ink = '#ffffff') => {
    const m = mat(col, { roughness: 0.3 }),
      p = mesh(rbox(1.45, 0.5, 0.16, 0.1, 4), m, { at: [x, 0.16, 1.72], rot: [-0.5, 0, 0] }),
      s = M.sign(text, 1.4, 0.46, { px: 256, color: ink, size: 0.74 });
    s.position.z = 0.085;
    p.add(s);
    p.paint = (c, i, k) => {
      m.color.set(c);
      m.emissive.set(c);
      m.emissiveIntensity = k;
      if (p.ink !== i) {
        p.ink = i;
        s.material.map.redraw((g, W, H) => {
          g.setTransform(1, 0, 0, 1, 0, 0);
          g.clearRect(0, 0, W, H);
          g.fillStyle = i;
          g.font = `800 ${H * 0.7}px Archivo`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(text, W / 2, H * 0.53, W * 0.92);
        });
      }
    };
    p.ink = ink;
    return p;
  };
  const gate = (text, i) => {
    const x = (i + 1) * GAP,
      g = group(
        mesh(rbox(0.95, 0.34, 1.9, 0.08), post, { at: [0, 2.78, -0.1] }),
        mesh(rbox(0.95, 0.14, 1.9, 0.05), dark, { at: [0, 0.05, -0.1] }),
      ),
      beam = lamp('#ff3355'),
      B = [-0.72, -0.36, 0, 0.36, 0.72].map(z =>
        mesh(new T.CylinderGeometry(0.028, 0.028, 2.6, 10), beam, { at: [z * 0.42, 1.4, z - 0.1], cast: false }),
      ),
      l = glow('#ff3355', 4.4, 0.42);
    l.position.set(0, 1.4, 0);
    g.add(...B, l);
    g.position.x = x;
    const p = plate(text, x);
    world.add(g, p);
    return { g, B, l, p, x, beam };
  };
  S.on((dt, t) => {
    if (calm()) return;
    gates.forEach((g, i) => {
      if (!g.off) g.l.set(0.34 + Math.sin(t * 4 + i) * 0.1);
    });
    if (dead) return;
    const k = run ? Math.sin(t * 22) : 0;
    b.legs[0].rotation.x = k * 0.9;
    b.legs[1].rotation.x = -k * 0.9;
    b.body.position.y = run ? Math.abs(k) * 0.08 : Math.sin(t * 2.4) * 0.035;
    b.body.rotation.z = run ? -0.14 : Math.sin(t * 1.3) * 0.04;
    const bl = t % 3.4 < 0.12 ? 0.1 : 1;
    b.eyes.forEach(e => {
      e.scale.y = 1.25 * bl;
    });
  });
  let start, vault;
  return {
    build(texts) {
      gates.forEach(g => world.remove(g.g, g.p));
      start && world.remove(start);
      vault && world.remove(vault);
      dead = false;
      at = 0;
      world.position.x = 0;
      b.position.set(0, 0.82, 0.2);
      b.rotation.set(0, 0.55, 0);
      b.eye.color.set('#ffffff');
      gates = texts.map(gate);
      start = plate('Start', 0, '#1b1e27', '#a39c91');
      const x = (texts.length + 1) * GAP,
        gm = M.gem();
      gm.scale.setScalar(0.75);
      gm.position.set(0, 1.35, 0);
      vault = group(plinth(0.95, 0.5, GREEN), gm, plate('Vault', 0, '#0fae72'));
      vault.position.x = x;
      world.add(start, vault);
      vault.gem = gm;
    },
    mark(i) {
      gates.forEach((g, k) =>
        g.p.paint(
          k < at ? '#1fc98b' : k === i ? '#ffffff' : '#1b1e27',
          k < at ? '#06170f' : k === i ? '#0d0f14' : '#ffffff',
          0,
        ),
      );
    },
    /** Stands the bot past the gates it has already cleared. */
    place(n) {
      at = n;
      const x0 = gates[0].x - GAP;
      b.position.x = x0 + n * GAP;
      world.position.x = -b.position.x;
      gates.slice(0, n).forEach(g => {
        g.off = 1;
        g.B.forEach(q => (q.visible = false));
        g.l.set(0);
      });
    },
    async go(ok, last) {
      const g = gates[at],
        x0 = b.position.x,
        x1 = g.x,
        w0 = world.position.x,
        w1 = -(at + 1) * GAP;
      run = 1;
      b.rotation.y = 1.25;
      sfx('dash');
      if (ok) {
        S.tween(200, t => {
          g.B.forEach(q => {
            q.scale.y = Math.max(0.001, 1 - t);
            q.position.y = 1.4 + t * 1.2;
          });
          g.l.set(0.34 * (1 - t));
        });
        g.off = 1;
      }
      await S.tween(
        ok ? 480 : 420,
        t => {
          b.position.x = mix(x0, x1, t);
          b.position.y = 0.82 + Math.sin(t * Math.PI) * 0.42;
          world.position.x = mix(w0, w1, t);
        },
        ease.io,
      );
      run = 0;
      at++;
      if (ok) {
        b.rotation.y = 0.55;
        S.fx.burst(V3(x1 + world.position.x, 0.5, 0.3), 26, {
          colors: [GREEN, '#fff'],
          speed: 3.4,
          life: 0.7,
          size: 0.16,
          dir: [0, 1.5, 0],
        });
        if (last) {
          const y0 = b.position.x;
          run = 1;
          b.rotation.y = 1.2;
          await S.tween(520, t => {
            b.position.x = mix(y0, y0 + GAP * 0.62, t);
            world.position.x = mix(w1, w1 - GAP * 0.5, t);
          });
          run = 0;
          S.fx.burst(V3(1.4, 1.6, 0.4), 100, {
            colors: ['#2fe0b0', '#fff', '#ffe0a0'],
            speed: 7,
            life: 1.3,
            size: 0.22,
          });
        }
        return;
      }
      dead = true;
      sfx('zap');
      S.shake(0.14);
      const p = V3(x1 + world.position.x, 1.1, 0.3),
        f = S.add(glow('#ff5a7a', 9, 1.8));
      f.position.copy(p);
      g.beam.color.set('#fff').multiplyScalar(3);
      S.fx.burst(p, 90, { colors: ['#fff', '#e58a95', '#ff2b57', '#ffe0a0'], speed: 6.5, life: 0.9, size: 0.2 });
      b.eye.color.set('#3a1018');
      g.p.paint('#e8274a', '#fff', 0.6);
      await S.tween(
        560,
        t => {
          f.set(1.8 * (1 - t) ** 2);
          const e = ease.bounce(t);
          b.rotation.set(0, 0.55, -1.45 * e);
          b.position.y = mix(1.1, 0.62, e);
          b.position.x = x1 - 0.5 * t;
        },
        ease.lin,
      );
      S.scene.remove(f);
      g.beam.color.set('#ff2b57').multiplyScalar(2.6);
    },
  };
}

// ---------------------------------------------------------------- The card table
export function table(S, sfx, o = {}) {
  const felt = tex(
      1024,
      1024,
      (g, W) => {
        const c = new T.Color(o.felt || '#0b6a45'),
          rgb = [c.clone().convertLinearToSRGB()].map(q => [q.r, q.g, q.b].map(v => Math.round(v * 255)))[0],
          im = g.createImageData(W, W);
        for (let i = 0; i < im.data.length; i += 4) {
          const n = rand(-11, 11),
            x = (i / 4) % W,
            y = (i / 4 / W) | 0,
            w = ((x + y) & 3) === 0 ? 5 : 0;
          for (let k = 0; k < 3; k++) im.data[i + k] = clamp(rgb[k] + n + w, 0, 255);
          im.data[i + 3] = 255;
        }
        g.putImageData(im, 0, 0);
        // woven into the cloth: a fine diamond trellis with the mark in every other diamond
        const step = W / 4;
        g.lineWidth = 2;
        g.strokeStyle = '#fff0c414';
        g.beginPath();
        for (let k = -4; k <= 8; k++) {
          g.moveTo(k * step, 0);
          g.lineTo(k * step + W / 2, W);
          g.moveTo(k * step, 0);
          g.lineTo(k * step - W / 2, W);
        }
        g.stroke();
        for (let y = 0; y <= 4; y++)
          for (let x = 0; x <= 4; x++) {
            const at = [x * step + (y % 2 ? step / 2 : 0), y * step + step / 2];
            g.fillStyle = '#fff0c412';
            g.beginPath();
            V_MARK.forEach(([a, b]) => g.lineTo(at[0] + a * 30, at[1] - b * 30));
            g.fill();
          }
      },
      { repeat: [9, 9] },
    ),
    fm = mat('#fff', { map: felt, roughness: 0.96, clearcoat: 0 });
  S.add(mesh(new T.PlaneGeometry(34, 34), fm, { rot: [-Math.PI / 2, 0, 0], cast: false }));
  const pool = S.add(
    mesh(
      new T.PlaneGeometry(15, 15),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader:
          'varying vec2 v;void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'varying vec2 v;void main(){float d=length(v*vec2(1.,1.12)-vec2(0.,.02));float w=1.-smoothstep(0.,.34,d);gl_FragColor=vec4(vec3(1.,.88,.62)*w,.10*w+.78*smoothstep(.10,.62,d));}',
      }),
      { rot: [-Math.PI / 2, 0, 0], at: [0, 0.004, 0], cast: false, receive: false },
    ),
  );
  pool.renderOrder = 1;
  /** Lettering printed on the cloth. The table itself is crossed by the house's cut of light. */
  const print = (w, h, draw, x = 0, z = 0, px = 1400) => {
    const m = mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshStandardMaterial({
        map: tex(px, Math.round((px * h) / w), draw),
        transparent: true,
        roughness: 0.8,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
      { rot: [-Math.PI / 2, 0, 0], at: [x, 0.006, z], cast: false },
    );
    m.renderOrder = 2;
    return S.add(m);
  };
  /** Lettering that follows the curve of the table. `r` is the distance from the dealer's side, where the curve is centred. */
  const arc = (text, r, size, colour = '#ffffff', stretch = 'normal') => {
    const { cz } = o.rail;
    const W = 7;
    const D = 2.2;
    print(
      W,
      D,
      (g, w, tall) => {
        const u = w / W;
        g.translate(w / 2, (cz - (cz + r - D / 2)) * u);
        g.fillStyle = colour;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fontStretch = stretch;
        g.font = `800 ${size * u}px Archivo`;
        const gap = size * 0.05;
        const wide = [...text].map(c => g.measureText(c).width / u + gap);
        let a = wide.reduce((x, y) => x + y, 0) / r / 2;
        [...text].forEach((c, i) => {
          a -= wide[i] / r / 2;
          g.save();
          g.rotate(a);
          g.fillText(c, 0, r * u);
          g.restore();
          a -= wide[i] / r / 2;
        });
        return tall;
      },
      0,
      cz + r,
    );
  };
  if (o.rail) {
    // a curved, padded rail along the player's side, with dark floor beyond it
    const { cz, r } = o.rail;
    const floor = mesh(new T.RingGeometry(r, 40, 160, 1, Math.PI, Math.PI), mat('#0c0e13', { roughness: 0.95 }), {
      rot: [-Math.PI / 2, 0, 0],
      at: [0, 0.012, cz],
      cast: false,
    });
    const pad = mesh(
      new T.TorusGeometry(r + 0.2, 0.24, 18, 200, Math.PI),
      mat('#1b1e27', { roughness: 0.62, clearcoat: 0.12 }),
      { rot: [Math.PI / 2, 0, 0], at: [0, 0.04, cz] },
    );
    const line = mesh(
      new T.TorusGeometry(r - 0.06, 0.022, 8, 200, Math.PI),
      mat(o.trim || '#ffffff', { roughness: 0.35, metalness: 0.4 }),
      { rot: [Math.PI / 2, 0, 0], at: [0, 0.03, cz], cast: false },
    );
    floor.renderOrder = 3;
    S.add(floor, pad, line);
    for (const [d, a] of [
      [0.34, 0.5],
      [-0.34, 0.5],
    ]) {
      const m = mesh(
        new T.RingGeometry(o.rail.text + d, o.rail.text + d + 0.022, 160, 1, Math.PI * 1.25, Math.PI * 0.5),
        new T.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: a * 0.7 }),
        { rot: [-Math.PI / 2, 0, 0], at: [0, 0.007, cz], cast: false, receive: false },
      );
      m.renderOrder = 2;
      S.add(m);
    }
    const t = S.add(M.tray());
    t.position.set(0, 0, o.rail.tray ?? -3.4);
    const box = S.add(M.shoe());
    box.position.set(o.shoe[0], 0, o.shoe[2] - 0.5);
    box.rotation.y = -0.42;
  }
  if (o.ring) {
    // printed gold rings, with the house's lettering between them
    const { cz, r, text, size = 0.24 } = o.ring;
    for (const [d, w, a] of [
      [0.36, 0.03, 0.75],
      [0.29, 0.01, 0.5],
      [-0.29, 0.01, 0.5],
      [-0.36, 0.03, 0.75],
    ]) {
      const m = mesh(
        new T.RingGeometry(r + d, r + d + w, 200, 1, Math.PI, Math.PI),
        new T.MeshBasicMaterial({ color: '#e9c98a', transparent: true, opacity: a }),
        { rot: [-Math.PI / 2, 0, 0], at: [0, 0.007, cz], cast: false, receive: false },
      );
      m.renderOrder = 2;
      S.add(m);
    }
    o.rail = { cz };
    if (text) arc(text, r, size, '#f3dcae');
    delete o.rail;
  }
  if (o.tray) {
    const t = S.add(M.tray());
    t.position.set(0, 0, o.tray);
  }
  const shoe = V3(...(o.shoe || [3.6, 0.5, -2.6])),
    live = new Set();
  const api = {
    print,
    arc,
    live,
    shoe,
    /** Slides a card in from the shoe, just off the table, to a place on the table, turning it over on the way unless down is set. */
    async deal(c, to, q = {}) {
      const k = M.card(q.down ? null : c),
        s = to.s || 1,
        a = q.from ? V3(...q.from) : shoe.clone(),
        d = q.down ? 1 : 0;
      k.down = !!q.down;
      k.home = to;
      live.add(k);
      S.add(k);
      k.scale.setScalar(s);
      sfx('card');
      const r0 = rand(-1.4, -0.5);
      k.position.copy(a);
      k.rotation.set(0, r0, Math.PI);
      const p = S.tween(
        q.ms || 380,
        t => {
          const e = ease.out3(t),
            h = k.home,
            f = clamp((t - 0.3) / 0.6);
          k.position.set(
            mix(a.x, h.x, e),
            h.y + mix(a.y, 0, e) + Math.sin(Math.min(1, t * 1.05) * Math.PI) * 0.62,
            mix(a.z, h.z, e),
          );
          k.rotation.set(0, mix(r0, h.r || 0, e), d ? Math.PI : Math.PI * (1 - ease.io(f)));
        },
        ease.lin,
      );
      k.busy = p;
      await p;
      k.busy = null;
      return k;
    },
    async flip(k, c, ms = 420) {
      k.show(c);
      k.down = false;
      sfx('flip');
      await S.tween(
        ms,
        t => {
          k.rotation.z = Math.PI * (1 - t);
          k.position.y = k.home.y + Math.sin(t * Math.PI) * 0.75 * (k.home.s || 1);
        },
        ease.io,
      );
    },
    move(k, to, ms = 260) {
      const p0 = k.position.clone(),
        s0 = k.scale.x,
        r0 = k.rotation.y;
      k.home = to;
      if (k.busy) return;
      return S.tween(ms, t => {
        if (k.home !== to) return;
        k.position.set(mix(p0.x, to.x, t), to.y + Math.sin(t * Math.PI) * 0.12, mix(p0.z, to.z, t));
        k.scale.setScalar(mix(s0, to.s || 1, t));
        k.rotation.y = mix(r0, to.r || 0, t);
      });
    },
    /** Lays face-down cards out before the first round. They're blank inside: no round exists yet, so there's nothing to see. */
    dress(places) {
      if (live.size) return;
      for (const to of places) {
        const k = M.card(null);
        k.down = true;
        k.home = to;
        k.scale.setScalar(to.s || 1);
        k.position.set(to.x, to.y, to.z);
        k.rotation.set(0, to.r || 0, Math.PI);
        live.add(k);
        S.add(k);
      }
    },
    /** Stacks of chips that are only there to dress the table. */
    piles(list) {
      for (const [x, z, n] of list) {
        const g = M.stack(n);
        g.position.set(x, 0, z);
        S.add(g);
      }
    },
    /** Sweeps every card off to the side. */
    async sweep(ms = 300) {
      const l = [...live];
      live.clear();
      if (!l.length) return;
      sfx('sweep');
      await Promise.all(
        l.map((k, i) => {
          const p = k.position.clone();
          return S.tween(
            ms + i * 18,
            t => {
              k.position.set(mix(p.x, -7, t), p.y + 0.1, mix(p.z, -3.6, t));
              k.rotation.y = -t * 1.2;
            },
            ease.in2,
          ).then(() => S.scene.remove(k));
        }),
      );
    },
    chips(n, x, z, s = 1) {
      const g = M.stack(n),
        y0 = 1.2;
      g.scale.setScalar(s);
      g.position.set(x, y0, z);
      S.add(g);
      sfx('chip');
      S.tween(
        240,
        t => {
          g.position.y = y0 * (1 - ease.bounce(t));
        },
        ease.lin,
      );
      return g;
    },
    async slide(g, x, z, ms = 380, gone) {
      const p = g.position.clone();
      await S.tween(
        ms,
        t => {
          g.position.set(mix(p.x, x, t), 0, mix(p.z, z, t));
        },
        ease.io,
      );
      if (gone) S.scene.remove(g);
    },
    drop(g) {
      S.scene.remove(g);
    },
    spark(x, z, big) {
      S.fx.burst(V3(x, 0.2, z), big ? 90 : 34, {
        colors: ['#ffe0a0', '#fff', GREEN],
        speed: big ? 6 : 3.6,
        dir: [0, 2, 0],
        life: 1,
        size: 0.15,
      });
    },
  };
  return api;
}
/** Where card i of n sits in a fanned hand. */
export const fan = (i, n, x, z, s = 1, step = n === 2 ? 1.05 : 0.46) => ({
  x: x + (i - (n - 1) / 2) * step * s,
  y: 0.012 + i * 0.02 * s,
  z: z + i * 0.012,
  s,
  r: 0,
});
