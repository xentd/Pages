/* Night Race. It acts out a finishing order that was drawn before the green light. */
import { T, V3, TAU, Many, rand, mix, clamp, ease, mat, chrome, lamp, tex, rbox, slab, mesh, group } from './kit.js';
import { calm } from '../ui.js';

const smooth = t => t * t * (3 - 2 * t);

const LEN = 330;
const ROAD = 4.3;
const bend = s => Math.sin(s * 0.021) * 9 + Math.sin(s * 0.047 + 1.3) * 2.6;
const lean = s => Math.cos(s * 0.021) * 9 * 0.021 + Math.cos(s * 0.047 + 1.3) * 2.6 * 0.047;
/** A strip that follows the road, from `a` to `b` across it. */
function ribbon(a, b, y0, y1, from, to, step, tile) {
  const pos = [];
  const uv = [];
  const nor = [];
  const idx = [];
  const n = Math.ceil((to - from) / step);
  for (let i = 0; i <= n; i++) {
    const s = from + i * step;
    const yaw = Math.atan(lean(s));
    const [c, q] = [Math.cos(yaw), Math.sin(yaw)];
    for (const [d, y, u] of [
      [a, y0, 0],
      [b, y1, 1],
    ]) {
      pos.push(bend(s) + d * c, y, -s + d * q);
      uv.push(u, s / tile);
      if (y0 === y1) nor.push(0, 1, 0);
      else nor.push(-Math.sign(a) * c, 0, -Math.sign(a) * q);
    }
    if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2));
  g.setAttribute('normal', new T.BufferAttribute(new Float32Array(nor), 3));
  g.setIndex(idx);
  return g;
}
export function race(S, sfx, cars) {
  const FROM = -40;
  const TO = LEN + 90;
  const strip = (...a) => ribbon(...a);
  const flat = (g, m) => S.add(mesh(g, m, { cast: false }));
  // sky
  S.add(
    mesh(
      new T.SphereGeometry(170, 32, 16),
      new T.MeshBasicMaterial({
        side: T.BackSide,
        map: tex(8, 256, (g, w, h) => {
          const q = g.createLinearGradient(0, 0, 0, h);
          q.addColorStop(0, '#050816');
          q.addColorStop(0.38, '#0d1740');
          q.addColorStop(0.49, '#4a2a6e');
          q.addColorStop(0.52, '#1a1230');
          q.addColorStop(1, '#07070d');
          g.fillStyle = q;
          g.fillRect(0, 0, w, h);
        }),
        toneMapped: false,
      }),
      { cast: false, receive: false },
    ),
  );
  const dome = S.scene.children.at(-1);
  const road = tex(
    512,
    512,
    (g, w, h) => {
      g.fillStyle = '#12141b';
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 14000; i++) {
        g.fillStyle = Math.random() < 0.5 ? '#ffffff0c' : '#00000026';
        g.fillRect(Math.random() * w, Math.random() * h, 2, 3);
      }
      g.fillStyle = '#ffffff';
      for (const x of [0.03, 0.97]) g.fillRect(x * w - 4, 0, 8, h);
      g.fillStyle = '#ffffffa0';
      for (const x of [1 / 3, 2 / 3]) g.fillRect(x * w - 3, 0, 6, h * 0.42);
    },
    { repeat: [1, 1] },
  );
  const kerb = tex(
    8,
    128,
    (g, w, h) => {
      g.fillStyle = '#f2f4f8';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#d3152f';
      g.fillRect(0, 0, w, h / 2);
    },
    { repeat: [1, 1] },
  );
  const wall = tex(
    1024,
    128,
    (g, w, h) => {
      g.fillStyle = '#151a28';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#e8203a';
      g.fillRect(0, h - 16, w, 16);
      g.fillStyle = '#fff';
      g.font = '900 84px Archivo';
      g.textBaseline = 'middle';
      g.textAlign = 'center';
      g.fillText('VANTA', w * 0.25, h * 0.46);
      g.fillStyle = '#3a4668';
      g.fillRect(w * 0.55, h * 0.3, w * 0.4, h * 0.3);
    },
    { repeat: [1, 1] },
  );
  const smoothM = (map, o = {}) => mat('#fff', { map, roughness: 0.5, clearcoat: 0.3, side: T.DoubleSide, ...o });
  flat(new T.PlaneGeometry(700, 900), mat('#0a0c14', { roughness: 0.9, clearcoat: 0 })).rotation.x = -Math.PI / 2;
  S.scene.children.at(-1).position.set(0, -0.06, -LEN / 2);
  flat(
    strip(-ROAD, ROAD, 0, 0, FROM, TO, 2, 9),
    smoothM(road, { roughness: 0.3, clearcoat: 0.5, envMapIntensity: 0.55 }),
  );
  for (const s of [-1, 1]) {
    flat(strip(s * ROAD, s * (ROAD + 0.5), 0.02, 0.02, FROM, TO, 2, 2.4), smoothM(kerb));
    // the lettering runs along the wall, so its picture is turned on its side
    const g = strip(s * (ROAD + 1.1), s * (ROAD + 1.1), 0.95, 0, FROM, TO, 2, 9);
    const u = g.attributes.uv;
    for (let i = 0; i < u.count; i++) u.setXY(i, s < 0 ? u.getY(i) : -u.getY(i), 1 - u.getX(i));
    flat(g, new T.MeshBasicMaterial({ map: wall, side: T.DoubleSide }));
  }
  const spot = (s, d) => {
    const yaw = Math.atan(lean(s));
    return [bend(s) + d * Math.cos(yaw), -s + d * Math.sin(yaw), -yaw];
  };
  // the city
  const lit = tex(512, 1024, (g, w, h) => {
    g.fillStyle = '#070a14';
    g.fillRect(0, 0, w, h);
    const C = ['#ffd48a', '#ffe9c0', '#7fb4ff', '#ff9a6a'];
    for (let y = 12; y < h - 10; y += 21) {
      const dark = Math.random() < 0.2;
      for (let x = 12; x < w - 10; x += 21)
        if (!dark && Math.random() < 0.3) {
          g.fillStyle = C[(Math.random() * 4) | 0] + (Math.random() < 0.35 ? 'd0' : '48');
          g.fillRect(x, y, 9, 13);
        }
    }
  });
  const B = 150;
  const city = S.add(
    new Many(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial({ map: lit }), B, { cast: false, receive: false }),
  );
  for (let i = 0; i < B; i++) {
    const s = FROM + (i / B) * (TO + 90 - FROM);
    const side = i % 2 ? 1 : -1;
    const [x, z, yaw] = spot(s, side * rand(13, 34));
    const tall = rand(8, 34);
    city.put(i, x, tall / 2 - 0.1, z, [rand(5, 9), tall, rand(5, 9)], 0, yaw, 0);
  }
  // lights along the road
  const P = 44;
  const poles = S.add(new Many(new T.CylinderGeometry(0.06, 0.09, 6, 8), mat('#39415a'), P, { cast: false }));
  const heads = S.add(new Many(rbox(1.5, 0.1, 0.36, 0.04, 2), lamp('#fff2d0'), P, { cast: false, receive: false }));
  const pools = S.add(
    new Many(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        map: tex(128, 128, (g, w) => {
          const q = g.createRadialGradient(64, 64, 2, 64, 64, 64);
          q.addColorStop(0, '#ffe3a860');
          q.addColorStop(1, '#ffe3a800');
          g.fillStyle = q;
          g.fillRect(0, 0, w, w);
        }),
      }),
      P,
      { cast: false, receive: false },
    ),
  );
  for (let i = 0; i < P; i++) {
    const s = FROM + i * 9.6;
    const side = i % 2 ? 1 : -1;
    const [x, z, yaw] = spot(s, side * (ROAD + 1.7));
    poles.put(i, x, 3, z);
    const [hx, hz] = spot(s, side * (ROAD + 0.9));
    heads.put(i, hx, 6, hz, 1, 0, yaw, 0);
    const [px, pz] = spot(s, side * 2.2);
    pools.put(i, px, 0.03, pz, 9, -Math.PI / 2, 0, 0);
  }
  // start and finish
  const check = tex(256, 64, (g, w, h) => {
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < 16; x++) {
        g.fillStyle = (x + y) % 2 ? '#fff' : '#101218';
        g.fillRect((x * w) / 16, (y * h) / 4, w / 16, h / 4);
      }
  });
  for (const [s, text, ahead] of [
    [-21, 'START', 23],
    [LEN, 'FINISH', 0],
  ]) {
    const [x, z, yaw] = spot(s, 0);
    const line = mesh(new T.PlaneGeometry(ROAD * 2, 1.5), new T.MeshBasicMaterial({ map: check }), {
      rot: [-Math.PI / 2, 0, 0],
      at: [0, 0.035, -ahead],
      cast: false,
    });
    const sign = tex(1024, 128, (g, w, h) => {
      g.fillStyle = '#d3152f';
      g.fillRect(0, 0, w, h);
      g.fillStyle = '#fff';
      g.font = '900 92px Archivo';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(text, w / 2, h * 0.54);
    });
    const face = new T.MeshBasicMaterial({ map: sign });
    const arch = group(
      line,
      mesh(rbox(0.34, 5, 0.34, 0.08, 3), mat('#20273a'), { at: [-ROAD - 0.7, 2.5, 0] }),
      mesh(rbox(0.34, 5, 0.34, 0.08, 3), mat('#20273a'), { at: [ROAD + 0.7, 2.5, 0] }),
      mesh(rbox(ROAD * 2 + 1.8, 1.1, 0.3, 0.08, 3), mat('#20273a'), { at: [0, 4.9, 0] }),
      mesh(new T.PlaneGeometry(8, 1), face, { at: [0, 4.9, 0.17], cast: false }),
      mesh(new T.PlaneGeometry(8, 1), face, { at: [0, 4.9, -0.17], rot: [0, Math.PI, 0], cast: false }),
    );
    arch.position.set(x, 0, z);
    arch.rotation.y = yaw;
    S.add(arch);
  }
  // the cars: each part is one shape drawn eight times
  const N = cars.length;
  const parts = [];
  const add = (geo, m, at, o = {}) => {
    const n = o.at?.length || 1;
    const p = S.add(new Many(geo, m, N * n, { cast: o.cast }));
    parts.push({ p, spots: o.at || [at], spin: o.spin, turn: o.turn });
    return p;
  };
  const side = (pts, wide, bevel) => slab(pts, wide, bevel, 3).rotateY(Math.PI / 2);
  const shell = add(
    side(
      [
        [-1.04, 0.2],
        [-0.9, 0.17],
        [0.92, 0.16],
        [1.08, 0.2],
        [1.1, 0.27],
        [0.98, 0.33],
        [0.72, 0.38],
        [0.36, 0.415],
        [-0.3, 0.45],
        [-0.74, 0.475],
        [-1.0, 0.45],
        [-1.1, 0.38],
      ],
      1.04,
      0.075,
    ),
    mat('#fff', { roughness: 0.26, clearcoat: 1, metalness: 0.35, envMapIntensity: 1.7 }),
    [0, 0, 0],
  );
  add(
    side(
      [
        [-0.86, 0.47],
        [0.44, 0.43],
        [0.3, 0.52],
        [0.12, 0.62],
        [-0.06, 0.675],
        [-0.34, 0.68],
        [-0.6, 0.62],
      ],
      0.78,
      0.06,
    ),
    mat('#0b0e16', { roughness: 0.06, clearcoat: 1 }),
    [0, 0, 0],
  );
  const roof = add(rbox(0.6, 0.03, 0.42, 0.014, 2), mat('#fff', { roughness: 0.22, clearcoat: 1 }), [0, 0.745, 0.17]);
  const stripe = add(rbox(0.2, 0.02, 0.5, 0.008, 2), mat('#fff'), [0, 0.478, -0.66]);
  const wing = add(rbox(1.04, 0.04, 0.22, 0.015, 2), mat('#fff', { roughness: 0.3 }), [0, 0.74, 1.08]);
  add(rbox(0.04, 0.22, 0.12, 0.01, 2), mat('#12151d'), null, {
    at: [
      [-0.36, 0.62, 1.06],
      [0.36, 0.62, 1.06],
    ],
  });
  add(rbox(1.12, 0.05, 0.3, 0.02, 2), mat('#12151d'), [0, 0.12, -1.12]);
  // flared arches over the wheels
  const arches = add(
    new T.CylinderGeometry(0.27, 0.27, 0.2, 28, 1, false, Math.PI / 2, Math.PI).rotateZ(Math.PI / 2),
    mat('#fff', { roughness: 0.26, clearcoat: 1, metalness: 0.35, envMapIntensity: 1.7 }),
    null,
    {
      at: [
        [-0.5, 0.22, -0.7],
        [0.5, 0.22, -0.7],
        [-0.5, 0.22, 0.72],
        [0.5, 0.22, 0.72],
      ],
    },
  );
  const W4 = [
    [-0.52, 0.2, -0.7],
    [0.52, 0.2, -0.7],
    [-0.52, 0.2, 0.72],
    [0.52, 0.2, 0.72],
  ];
  add(new T.CylinderGeometry(0.2, 0.2, 0.2, 24).rotateZ(Math.PI / 2), mat('#0d0f14', { roughness: 0.7 }), null, {
    at: W4,
  });
  add(new T.CylinderGeometry(0.115, 0.115, 0.215, 6).rotateZ(Math.PI / 2), chrome(), null, { at: W4, spin: true });
  add(rbox(0.26, 0.06, 0.05, 0.02, 2), lamp('#ffffff'), null, {
    cast: false,
    at: [
      [-0.36, 0.3, -1.165],
      [0.36, 0.3, -1.165],
    ],
  });
  add(rbox(0.9, 0.05, 0.03, 0.012, 2), lamp('#ff2036'), [0, 0.42, 1.19], { cast: false });
  const beams = S.add(
    new Many(
      new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        map: tex(64, 128, (g, w, h) => {
          const px = g.createImageData(w, h);
          for (let y = 0; y < h; y++)
            for (let x = 0; x < w; x++) {
              const far = 1 - y / h; // 0 at the car
              const wide = 0.16 + far * 0.55;
              const d = Math.min(Math.abs(x / w - 0.36), Math.abs(x / w - 0.64));
              const v =
                Math.max(0, 1 - (d / wide) ** 2) *
                (1 - far) ** 1.6 *
                Math.min(1, far * 9) *
                Math.min(1, x / 9, (w - x) / 9);
              px.data.set([255, 244, 214, v * 150], (y * w + x) * 4);
            }
          g.putImageData(px, 0, 0);
        }),
      }),
      N,
      { cast: false, receive: false },
    ),
  );
  parts.push({ p: beams, spots: [[0, 0.045, -3.4]], scale: [2.6, 1, 4.6] });
  cars.forEach((c, i) => {
    shell.tint(i, c.paint);
    roof.tint(i, c.paint);
    for (let n = 0; n < 4; n++) arches.tint(i * 4 + n, c.paint);
    stripe.tint(i, c.trim);
    wing.tint(i, c.trim);
  });
  const field = cars.map((_, i) => ({ s: -4 - i * 1.75, d: i % 2 ? 1.2 : -1.2, v: 0, roll: 0 }));
  const place = () =>
    field.forEach((c, i) => {
      const [x, z, yaw] = spot(c.s, c.d);
      const a = yaw - (c.v || 0) * 0.09;
      const [q, k] = [Math.cos(a), Math.sin(a)];
      for (const { p, spots, spin, scale } of parts)
        spots.forEach(([ox, oy, oz], n) => {
          p.put(
            i * spots.length + n,
            x + ox * q + oz * k,
            oy,
            z - ox * k + oz * q,
            scale || 1,
            spin ? -c.s / 0.2 : 0,
            a,
            0,
          );
        });
    });
  // ---- camera: moves with the cars, always centred on the empty part of the stage ----
  const eye = V3();
  const at = V3();
  const cam = new T.Object3D();
  const look = (s, from, height, ahead, aimAt = 0, up = 0.5) => {
    const [ex, ez] = spot(s + ahead, from);
    const [tx, tz] = spot(s + aimAt, 0);
    eye.set(ex, height, ez);
    at.set(tx, up, tz);
    const m = new T.Matrix4().lookAt(eye, at, V3(0, 1, 0));
    cam.quaternion.setFromRotationMatrix(m);
    const r = S.reg;
    if (!r) return;
    // a narrow screen gets a wider lens, so the same cars fit without leaving the road
    S.cam.fov = clamp(38 * Math.sqrt(1.5 / (r.w / S.h)), 34, 60);
    dome.position.set(eye.x, 0, eye.z);
    S.key.position.set(at.x - 5, 12, at.z + 6);
    S.key.target.position.copy(at);
    S.pose = {
      pos: eye.clone(),
      quat: cam.quaternion.clone(),
      ox: -(r.x + r.w / 2 - S.w / 2),
      oy: -(r.y + r.h / 2 - S.h / 2),
    };
    S.put(S.pose);
  };
  /** The shots, as [when, metres to the side, height, metres ahead of the pack, where it looks]. */
  const SHOTS = [
    [0, 4.4, 1.5, 9, 0],
    [0.13, 5.6, 2.2, 10, 1],
    [0.3, 1.5, 5.4, -15, 4],
    [0.52, -2.6, 4.2, -12, 5],
    [0.68, -6.4, 3.4, 7, 0],
    [0.86, 3.4, 2.4, 13, 1],
    [1, 2.4, 2.1, 11, 1],
  ];
  const shot = (t, s) => {
    let i = 0;
    while (i < SHOTS.length - 2 && t >= SHOTS[i + 1][0]) i++;
    const [a, b] = [SHOTS[i], SHOTS[i + 1]];
    const f = smooth(clamp((t - a[0]) / (b[0] - a[0]), 0, 1));
    look(s, ...[1, 2, 3, 4].map(n => mix(a[n], b[n], f)));
  };
  const idle = () => look(-9.5, 4.2, 1.7, 13.5, 1.5, 0.35);
  place();
  let running = false;
  S.aim = () => running || idle(); // the stage asks for this whenever its size changes
  S.aim();
  S.on((dt, t) => {
    if (running || calm()) return;
    look(-9.5, 4.2 + Math.sin(t * 0.35) * 0.9, 1.7, 13.5, 1.5, 0.35);
  });
  return {
    reset() {
      field.forEach((c, i) => Object.assign(c, { s: -4 - i * 1.75, d: i % 2 ? 1.2 : -1.2, v: 0 }));
      place();
      running = false;
      idle();
    },
    /** Runs the race. `order` is the finish, first to last, and `onOrder` is told the running order. */
    async run(order, ms, onOrder) {
      running = true;
      let gap = 0;
      const plan = field.map(() => ({}));
      order.forEach((car, n) => {
        if (n) gap += rand(1.7, 3.1);
        Object.assign(plan[car], {
          end: -gap,
          start: field[car].s,
          a: rand(1.2, 3.4),
          b: rand(0.6, 1.8),
          p: rand(TAU),
          q: rand(TAU),
          lane: rand(-3, 3),
        });
      });
      for (let i = 3; i; i--) {
        sfx('beep');
        await S.wait(420);
      }
      sfx('beep', 1);
      let before = 0;
      let lastTop = '';
      const T_END = 1.1; // the leader crosses the line at 1/1.1 of the way through
      await S.tween(
        ms,
        q => {
          const t = q * T_END;
          const dt = clamp(((q - before) * ms) / 1000, 0, 0.06);
          before = q;
          // away from the line, then flat out
          const base = (LEN + 1.2) * (t < 0.12 ? (t * t) / 0.24 / 0.94 : (t - 0.06) / 0.94);
          const settle = smooth(clamp(t / 0.9, 0, 1));
          const wild = Math.sin(Math.PI * clamp(t / 0.92, 0, 1));
          field.forEach((c, i) => {
            const p = plan[i];
            c.s =
              base + mix(p.start, p.end, settle) + wild * (Math.sin(t * 9 + p.p) * p.a + Math.sin(t * 17 + p.q) * p.b);
            c.want = clamp(p.lane + Math.sin(t * 7 + p.q) * 1.2, -3.4, 3.4);
          });
          for (let k = 0; k < 3; k++)
            for (let a = 0; a < N; a++)
              for (let b = a + 1; b < N; b++) {
                const [A, B] = [field[a], field[b]];
                const near = 1 - Math.abs(A.s - B.s) / 3;
                if (near <= 0) continue;
                const d = B.want - A.want;
                const need = 1.32 * Math.min(1, near * 2.4) - Math.abs(d);
                if (need <= 0) continue;
                const push = ((d < 0 ? -1 : 1) * need) / 2;
                A.want = clamp(A.want - push, -3.6, 3.6);
                B.want = clamp(B.want + push, -3.6, 3.6);
              }
          field.forEach(c => {
            const d = mix(c.d, c.want, 1 - Math.exp(-(t < 0.1 ? 2 : 6) * dt));
            c.v = dt ? mix(c.v, clamp((d - c.d) / dt / 3, -1, 1), 0.2) : 0;
            c.d = d;
          });
          const now = field.map((_, i) => i).sort((a, b) => field[b].s - field[a].s);
          if (now.join() !== lastTop && t > 0.03) {
            lastTop = now.join();
            onOrder(t > 0.9 ? order : now);
          }
          if (q === 1) field.forEach((c, i) => ((c.d = c.want), (c.v = 0), (c.s = base + plan[i].end)));
          place();
          const mid = now.slice(0, 5).reduce((a, i) => a + field[i].s, 0) / 5;
          shot(Math.min(1, t / T_END), mix(mid, field[now[0]].s - 1.5, 0.4));
          if (S.ok && Math.random() < 0.3 && dt)
            S.fx.burst(
              V3(
                spot(field[now[0]].s - 1.1, field[now[0]].d)[0],
                0.12,
                spot(field[now[0]].s - 1.1, field[now[0]].d)[1],
              ),
              3,
              {
                colors: ['#ffb03a', '#fff'],
                speed: 2,
                life: 0.4,
                size: 0.07,
                gravity: 6,
              },
            );
        },
        ease.lin,
      );
      onOrder(order);
      const w = field[order[0]];
      const [x, z] = spot(w.s, w.d);
      S.fx.burst(V3(x, 1, z), 90, {
        colors: ['#fff', '#ffe08a', '#ff6a7a', '#7ab8ff'],
        speed: 6,
        dir: [0, 3, 0],
        life: 1.4,
        size: 0.16,
      });
    },
  };
}
