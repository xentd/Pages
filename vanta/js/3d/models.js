/* Everything you see on a table: dice, coins, gems, mines, the rocket, the bot, chips and cards. All built in code. */
import {
  T,
  V3,
  TAU,
  rand,
  mat,
  gold,
  chrome,
  lamp,
  tex,
  glow,
  rbox,
  lathe,
  slab,
  rrect,
  mesh,
  group,
  V_MARK,
  CROWN,
  keep,
} from './kit.js';
const memo = {},
  once = (k, f) => (memo[k] ||= keep(f()));
const turn = (g, x = 0, y = 0, z = 0) => {
  g.rotateX(x);
  g.rotateY(y);
  g.rotateZ(z);
  return g;
};

// ---- die: the face pointing at the viewer is chosen by its quaternion ----
const PIPS = {
  1: [[0, 0]],
  2: [
    [-1, 1],
    [1, -1],
  ],
  3: [
    [-1, 1],
    [0, 0],
    [1, -1],
  ],
  4: [
    [-1, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
  ],
  5: [
    [-1, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [0, 0],
  ],
  6: [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [1, -1],
    [1, 0],
    [1, 1],
  ],
};
const FACES = { 1: [0, 0, 1], 6: [0, 0, -1], 2: [0, 1, 0], 5: [0, -1, 0], 3: [1, 0, 0], 4: [-1, 0, 0] };
export function die(color = '#f7f8ff', pip = '#e8274a', o = {}) {
  const g = group(
      mesh(
        once('dieG', () => rbox(1, 1, 1, 0.15, 7)),
        mat(color, { roughness: 0.12, clearcoat: 1, ...o }),
      ),
    ),
    dot = once('pipG', () => {
      const s = new T.SphereGeometry(0.098, 20, 14);
      s.scale(1, 1, 0.22);
      return s;
    }),
    pm = mat(pip, { roughness: 0.25 });
  for (const n in FACES) {
    const f = V3(...FACES[n]),
      q = new T.Quaternion().setFromUnitVectors(V3(0, 0, 1), f);
    for (const [a, b] of PIPS[n]) {
      const m = mesh(dot, pm, { cast: false });
      m.position.set(a * 0.25, b * 0.25, 0.497).applyQuaternion(q);
      m.quaternion.copy(q);
      g.add(m);
    }
  }
  return g;
}
/** Rotation that turns face n towards the direction d. */
export const facing = (n, d, spin = 0) =>
  new T.Quaternion().setFromAxisAngle(d, spin).multiply(new T.Quaternion().setFromUnitVectors(V3(...FACES[n]), d));

// ---- coin: a V on one side, a crown on the other ----
export function coin() {
  const g = gold({ roughness: 0.17 }),
    dark = mat('#ffc24a', { metalness: 0.55, roughness: 0.4, emissive: '#7a4a00', emissiveIntensity: 0.8 }),
    silver = chrome({ roughness: 0.18 }),
    sdark = mat('#e3e7ef', { metalness: 0.55, roughness: 0.4, emissive: '#5a6070', emissiveIntensity: 0.8 }),
    half = m =>
      mesh(
        lathe(
          [
            [0, 0],
            [1, 0],
            [1, 0.075],
            [0.965, 0.11],
            [0.86, 0.11],
            [0.835, 0.075],
            [0, 0.075],
          ].reverse(),
          96,
        ),
        m,
      ),
    up = half(g),
    dn = half(silver);
  up.rotation.x = Math.PI / 2;
  dn.rotation.x = -Math.PI / 2;
  const sun = k =>
    tex(512, 512, g => {
      const c = g.createConicGradient(0, 256, 256);
      for (let i = 0; i <= 48; i++) c.addColorStop(i / 48, i % 2 ? '#ffffff' : k);
      g.fillStyle = c;
      g.fillRect(0, 0, 512, 512);
      const r = g.createRadialGradient(256, 256, 40, 256, 256, 256);
      r.addColorStop(0, '#fff');
      r.addColorStop(0.6, '#fff0');
      r.addColorStop(1, '#0003');
      g.fillStyle = r;
      g.fillRect(0, 0, 512, 512);
      g.fillStyle = '#fff';
      for (let i = 0; i < 40; i++) {
        const a = (i / 40) * TAU;
        g.beginPath();
        g.arc(256 + Math.cos(a) * 246, 256 + Math.sin(a) * 246, 6, 0, 7);
        g.fill();
      }
    });
  dark.map = sun('#d9d9d9');
  sdark.map = sun('#dcdcdc');
  const disc = (m, z) =>
      mesh(new T.CircleGeometry(0.835, 72), m, {
        at: [0, 0, z],
        cast: false,
        rot: z < 0 ? [0, Math.PI, 0] : [0, 0, 0],
      }),
    vm = mesh(
      slab(
        V_MARK.map(([x, y]) => [x * 0.92, y * 0.92]),
        0.1,
        0.025,
        4,
      ),
      mat('#e8274a', { roughness: 0.16, metalness: 0.35, emissive: '#8a0014', emissiveIntensity: 0.5 }),
      { at: [0, -0.02, 0.1] },
    ),
    cr = mesh(
      slab(
        CROWN.map(([x, y]) => [x * 0.88, y * 0.88]),
        0.1,
        0.025,
        4,
      ),
      gold({ roughness: 0.2 }),
      { at: [0, 0, -0.1] },
    );
  cr.rotation.y = Math.PI;
  const reeds = new T.InstancedMesh(new T.BoxGeometry(0.03, 0.19, 0.03), dark, 96),
    d = new T.Object3D();
  for (let i = 0; i < 96; i++) {
    const a = (i / 96) * TAU;
    d.position.set(Math.cos(a) * 1.002, Math.sin(a) * 1.002, 0);
    d.rotation.set(Math.PI / 2, 0, 0);
    d.rotateY(-a);
    d.updateMatrix();
    reeds.setMatrixAt(i, d.matrix);
  }
  const ring = (m, z) => mesh(new T.TorusGeometry(0.76, 0.012, 8, 80), m, { at: [0, 0, z], cast: false });
  const c = group(up, dn, disc(dark, 0.078), disc(sdark, -0.078), vm, cr, reeds, ring(g, 0.083), ring(silver, -0.083));
  cr.rotation.set(Math.PI, 0, 0);
  return c;
}

// ---- cut gem ----
function gemGeo() {
  const n = 8,
    v = [],
    ring = (r, y, o) =>
      Array.from({ length: n }, (_, i) => [r * Math.cos(((i + o) / n) * TAU), y, r * Math.sin(((i + o) / n) * TAU)]),
    A = ring(0.55, 0.42, 0.5),
    B = ring(0.84, 0.22, 0),
    C = ring(1, 0.02, 0.5),
    D = ring(1, -0.05, 0.5),
    top = [0, 0.42, 0],
    tip = [0, -0.92, 0],
    M = ring(0.62, -0.38, 0),
    tri = (...p) => p.forEach(q => v.push(...q));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n,
      h = (i + n - 1) % n;
    tri(top, A[i], A[h]);
    tri(A[h], A[i], B[i]);
    tri(A[i], B[j], B[i]);
    tri(B[i], C[i], C[h]);
    tri(B[i], B[j], C[i]);
    tri(C[h], C[i], D[i]);
    tri(C[h], D[i], D[h]);
    tri(D[h], D[i], M[i]);
    tri(D[i], M[j], M[i]);
    tri(M[i], M[j], tip);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
export function gem(color = '#2fe0b0', deep = '#0a7a5a') {
  const g = once('gemG', gemGeo),
    inside = new T.MeshPhysicalMaterial({
      color: deep,
      roughness: 0.08,
      metalness: 0.35,
      emissive: color,
      emissiveIntensity: 0.2,
      flatShading: true,
      side: T.BackSide,
      envMapIntensity: 2.6,
    }),
    out = new T.MeshPhysicalMaterial({
      color,
      roughness: 0.02,
      metalness: 0.3,
      emissive: color,
      emissiveIntensity: 0.1,
      flatShading: true,
      transparent: true,
      opacity: 0.72,
      clearcoat: 1,
      clearcoatRoughness: 0,
      envMapIntensity: 2.6,
      iridescence: 0.5,
      iridescenceIOR: 1.5,
    });
  const a = mesh(g, inside),
    b = mesh(g, out, { cast: false });
  b.renderOrder = 2;
  const r = group(a, b);
  r.lit = k => {
    inside.emissiveIntensity = 0.2 * k;
    out.emissiveIntensity = 0.1 * k;
    out.envMapIntensity = 2.6 * k;
    inside.envMapIntensity = 2.6 * k;
  };
  return r;
}

// ---- mine ----
const DIRS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
  ...[1, -1].flatMap(a => [1, -1].flatMap(b => [1, -1].map(c => [a, b, c]))),
].map(d => V3(...d).normalize());
export function mine() {
  const body = mat('#23262f', { roughness: 0.3, metalness: 0.3 }),
    tip = lamp('#ff4a3a'),
    g = group(
      mesh(
        once('mineG', () => new T.SphereGeometry(0.68, 40, 28)),
        body,
      ),
      mesh(
        once('mineB', () =>
          lathe(
            [
              [0.68, -0.07],
              [0.715, -0.05],
              [0.715, 0.05],
              [0.68, 0.07],
            ],
            48,
          ),
        ),
        mat('#e8274a', { roughness: 0.2 }),
      ),
    ),
    sp = once('mineS', () =>
      lathe(
        [
          [0, 0.3],
          [0.045, 0.29],
          [0.07, 0.06],
          [0.15, 0],
        ].reverse(),
        14,
      ),
    ),
    tp = once('mineT', () => new T.SphereGeometry(0.068, 12, 10));
  for (const d of DIRS) {
    const s = mesh(sp, body);
    s.position.copy(d).multiplyScalar(0.66);
    s.quaternion.setFromUnitVectors(V3(0, 1, 0), d);
    const t = mesh(tp, tip, { cast: false });
    t.position.copy(d).multiplyScalar(0.97);
    g.add(s, t);
  }
  g.lit = k => {
    body.envMapIntensity = k;
    body.color.set(k < 1 ? '#1a1c23' : '#23262f');
    tip.color.set('#ff4a3a').multiplyScalar(k * k);
  };
  return g;
}

// ---- rocket, nose up ----
export function rocket() {
  const w = mat('#f8f8fb', { roughness: 0.16, clearcoat: 1 }),
    r = mat('#f02a4b'),
    dk = mat('#1b1822', { metalness: 0.8, roughness: 0.28 }),
    cr = chrome(),
    L = (p, m) => mesh(lathe(p.slice().reverse(), 48), m),
    g = group(
      L(
        [
          [0, 2.5],
          [0.06, 2.46],
          [0.21, 2.19],
          [0.37, 1.84],
          [0.5, 1.44],
        ],
        r,
      ),
      L(
        [
          [0.5, 1.45],
          [0.525, 1.42],
          [0.525, 1.34],
          [0.5, 1.31],
        ],
        cr,
      ),
      L(
        [
          [0.5, 1.32],
          [0.59, 0.9],
          [0.64, 0.35],
          [0.62, -0.25],
          [0.53, -0.8],
          [0.44, -1.05],
        ],
        w,
      ),
      L(
        [
          [0.632, -0.36],
          [0.625, -0.42],
          [0.585, -0.6],
          [0.572, -0.64],
        ],
        r,
      ),
      L(
        [
          [0.44, -1.05],
          [0.4, -1.1],
          [0.27, -1.12],
          [0.42, -1.44],
          [0.36, -1.44],
          [0.2, -1.12],
        ],
        dk,
      ),
    );
  const fin = slab(
    [
      [0.45, 0.12],
      [0.72, -0.25],
      [1.14, -0.95],
      [1.22, -1.52],
      [0.98, -1.36],
      [0.7, -1.12],
      [0.4, -1.0],
    ],
    0.13,
    0.04,
    4,
  );
  for (let i = 0; i < 3; i++) g.add(mesh(fin, r, { rot: [0, (i * TAU) / 3 + 0.52, 0] }));
  const win = group(
    mesh(new T.TorusGeometry(0.215, 0.05, 14, 40), cr),
    mesh(new T.SphereGeometry(0.2, 28, 18), mat('#2fa0ff', { roughness: 0.1, emissive: '#0a4a9a' }), {
      scale: [1, 1, 0.4],
    }),
  );
  win.position.set(0, 0.74, 0.575);
  g.add(win);
  const flame = [
    [0.4, 1.5, '#ff4a14', 0.5],
    [0.27, 1.15, '#ffa51f', 0.7],
    [0.15, 0.75, '#fff6d0', 1],
  ].map(([R, H, c, a]) => {
    const m = new T.ShaderMaterial({
      uniforms: { c: { value: new T.Color(c) }, a: { value: a } },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      premultipliedAlpha: true,
      side: T.DoubleSide,
      vertexShader:
        'varying float y;varying float f;void main(){y=uv.y;vec4 q=modelViewMatrix*vec4(position,1.);f=abs(dot(normalize(normalMatrix*normal),normalize(-q.xyz)));gl_Position=projectionMatrix*q;}',
      fragmentShader:
        'varying float y;varying float f;uniform vec3 c;uniform float a;void main(){float k=smoothstep(0.,.75,y)*pow(f,1.4);gl_FragColor=vec4(c*k*a*1.6,0.);}',
    });
    const e = mesh(
      lathe(
        [
          [0, -H],
          [R * 0.3, -H * 0.82],
          [R * 0.74, -H * 0.5],
          [R, -H * 0.16],
          [R * 0.8, 0],
        ],
        24,
      ),
      m,
      { cast: false, receive: false, at: [0, -1.36, 0] },
    );
    e.renderOrder = 4;
    return e;
  });
  const fl = group(flame, glow('#ff7a2b', 3.2, 0.8));
  fl.children[3].position.y = -1.7;
  g.add(fl);
  g.fire = (k, t = 0) => {
    fl.visible = k > 0.01;
    flame.forEach((f, i) =>
      f.scale.set(
        1 + 0.06 * Math.sin(t * 41 + i),
        k * (1 + 0.13 * Math.sin(t * 33 + i * 2) + 0.07 * Math.sin(t * 71)),
        1 + 0.06 * Math.cos(t * 37 + i),
      ),
    );
    fl.children[3].set(0.7 * k + 0.1 * Math.sin(t * 50));
  };
  g.fire(0);
  return g;
}

// ---- Heist's bot ----
export function bot() {
  const k = mat('#f02a4b', { roughness: 0.26 }),
    r = mat('#1b1e27'),
    eye = lamp('#ffffff'),
    cr = chrome(),
    body = group(
      mesh(new T.SphereGeometry(0.62, 44, 32), k),
      mesh(new T.TorusGeometry(0.622, 0.035, 12, 60), r, { rot: [Math.PI / 2, 0, 0], at: [0, -0.12, 0] }),
    );
  const visor = mesh(
    new T.SphereGeometry(0.6, 40, 24, 0, TAU, 0.95, 0.62),
    mat('#08080c', { roughness: 0.03, clearcoat: 1 }),
    { scale: 1.045 },
  );
  body.add(visor);
  const eyes = [-1, 1].map(s =>
    mesh(new T.SphereGeometry(0.082, 20, 14), eye, { cast: false, at: [s * 0.2, 0.16, 0.585], scale: [1, 1.25, 0.5] }),
  );
  body.add(
    ...eyes,
    mesh(new T.CylinderGeometry(0.02, 0.026, 0.34, 12), cr, { at: [0, 0.77, 0] }),
    mesh(new T.SphereGeometry(0.075, 20, 14), r, { at: [0, 0.97, 0] }),
  );
  for (const s of [-1, 1])
    body.add(
      mesh(new T.CylinderGeometry(0.13, 0.15, 0.1, 28), r, { at: [s * 0.625, 0.05, 0], rot: [0, 0, Math.PI / 2] }),
    );
  const leg = () =>
      group(
        mesh(new T.CylinderGeometry(0.055, 0.055, 0.26, 14), cr, { at: [0, -0.12, 0] }),
        mesh(new T.SphereGeometry(0.155, 24, 16), r, { at: [0, -0.27, 0.05], scale: [1, 0.62, 1.4] }),
      ),
    legs = [-1, 1].map(s => {
      const l = leg(s);
      l.position.set(s * 0.24, -0.54, 0);
      return l;
    }),
    g = group(body, ...legs);
  g.body = body;
  g.legs = legs;
  g.eyes = eyes;
  g.eye = eye;
  return g;
}

// ---- chips ----
const CHIP = {
  10: ['#2456e6', '#ffffff'],
  50: ['#13a067', '#ffffff'],
  100: ['#e01f3f', '#ffffff'],
  500: ['#0f8799', '#ffffff'],
  1000: ['#7a4be0', '#ffffff'],
  5000: ['#c98a1b', '#ffffff'],
  25000: ['#17181d', '#e6b04a'],
};
const chipParts = v =>
  once('chip' + v, () => {
    const [c, w] = CHIP[v],
      face = tex(256, 256, g => {
        g.fillStyle = c;
        g.fillRect(0, 0, 256, 256);
        g.translate(128, 128);
        g.fillStyle = w;
        for (let i = 0; i < 8; i++) {
          g.save();
          g.rotate((i * TAU) / 8);
          g.fillRect(-17, -128, 34, 32);
          g.restore();
        }
        g.lineWidth = 5;
        g.strokeStyle = w;
        g.beginPath();
        g.arc(0, 0, 86, 0, 7);
        g.stroke();
        g.setLineDash([9, 8]);
        g.lineWidth = 3;
        g.beginPath();
        g.arc(0, 0, 76, 0, 7);
        g.stroke();
        g.setLineDash([]);
        g.font = `820 ${v >= 25000 ? 54 : v >= 1000 ? 74 : 66}px Archivo`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(v >= 1000 ? v / 1000 + 'K' : v, 0, 5);
      }),
      side = tex(512, 32, g => {
        g.fillStyle = c;
        g.fillRect(0, 0, 512, 32);
        g.fillStyle = w;
        for (let i = 0; i < 8; i++) g.fillRect(i * 64 + 14, 0, 36, 32);
      });
    const o = { roughness: 0.36, clearcoat: 0.45, color: '#fff' };
    return [
      keep(mat('#fff', { ...o, map: keep(side) })),
      keep(mat('#fff', { ...o, map: keep(face) })),
      keep(mat('#fff', { ...o, map: keep(face) })),
    ];
  });
const R = 0.34,
  H = 0.075;
export const CHIP_H = H;
export const chip = v => {
  const m = mesh(
    once('chipG', () => new T.CylinderGeometry(R, R, H, 48)),
    chipParts(v),
  );
  return m;
};
/** The fewest chips that make up an amount, biggest at the bottom. */
export function breakdown(n, most = 9) {
  const o = [];
  for (const v of [25000, 5000, 1000, 500, 100, 50, 10])
    while (n >= v - 1e-9 && o.length < most) {
      o.push(v);
      n -= v;
    }
  return o.length ? o : [10];
}
export function stack(n) {
  const g = group(
    breakdown(n).map((v, i) => {
      const c = chip(v);
      c.position.set(rand(-0.012, 0.012), H / 2 + i * H, rand(-0.012, 0.012));
      c.rotation.y = rand(-0.35, 0.35) + Math.PI / 2;
      return c;
    }),
  );
  g.top = g.children.length * H;
  return g;
}

/** The dealer's tray: seven rows of chips standing on edge. */
export function tray() {
  const VALUES = [10, 50, 100, 500, 1000, 5000, 25000];
  const g = group(
    mesh(rbox(5.5, 0.2, 1.3, 0.09), mat('#14171f', { roughness: 0.42, clearcoat: 0.5 }), { at: [0, 0.1, 0] }),
    mesh(rbox(5.62, 0.1, 1.42, 0.05), mat('#2a2f3c', { roughness: 0.3, metalness: 0.5 }), { at: [0, 0.05, 0] }),
  );
  VALUES.forEach((v, i) => {
    const [ink, mark] = CHIP[v];
    const side = tex(256, 256, c => {
      c.fillStyle = ink;
      c.fillRect(0, 0, 256, 256);
      for (let k = 0; k < 11; k++) {
        c.fillStyle = mark;
        for (let b = 0; b < 4; b++) c.fillRect(((b * 64 + k * 23) % 256) + 8, k * 23.3, 26, 23);
        c.fillStyle = '#0007';
        c.fillRect(0, k * 23.3 + 21, 256, 2.4);
      }
    });
    const row = mesh(
      new T.CylinderGeometry(R, R, 1.02, 40),
      mat('#fff', { map: side, roughness: 0.4, clearcoat: 0.4 }),
      { at: [(i - 3) * 0.75, 0.24, 0], rot: [Math.PI / 2, 0, 0] },
    );
    g.add(row);
  });
  return g;
}
/** The shoe the cards come out of. */
export function shoe() {
  const dark = mat('#14171f', { roughness: 0.34, clearcoat: 0.7 });
  return group(
    mesh(rbox(1.5, 0.95, 2.1, 0.12), dark, { at: [0, 0.48, -0.35] }),
    mesh(rbox(1.08, 0.3, 0.34, 0.05), mat('#c21f3e', { roughness: 0.55 }), { at: [0, 0.24, 0.62], rot: [-0.7, 0, 0] }),
    mesh(rbox(1.5, 0.16, 0.7, 0.07), dark, { at: [0, 0.08, 0.85] }),
    mesh(rbox(1.3, 0.04, 1.6, 0.02), mat('#2a2f3c', { roughness: 0.3, metalness: 0.5 }), { at: [0, 0.96, -0.4] }),
  );
}

// ---- cards: 1 wide, 1.42 long, lying flat with the face up ----
export const CW = 1,
  CH = 1.42;
const RANK = ['', 'A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const PIP = [
  'M12 1c.6 5 9.5 8.5 9.5 14.3 0 4.2-5.2 5.5-8.1 2.2.2 2.7 1.3 4.3 3.4 5.5H7.200c2.100-1.200 3.200-2.800 3.400-5.500-2.900 3.300-8.100 2-8.100-2.200C2.500 9.500 11.400 6 12 1z',
  'M12 22.500C10 17.300 1.800 13.800 1.800 7.600 1.800 1.200 10 .8 12 6.300c2-5.500 10.200-5.100 10.200 1.300 0 6.200-8.200 9.700-10.200 14.900z',
  'M12 .8L20.300 12 12 23.200 3.700 12z',
  'M12 1.200a4.900 4.900 0 013.900 7.900 5 5 0 11-2.600 8.600c.2 2.500 1.300 4.100 3.500 5.300H7.200c2.200-1.200 3.300-2.800 3.500-5.300A5 5 0 118.100 9.100 4.900 4.900 0 0112 1.200z',
];
const suit = (g, s, x, y, z) => {
    g.save();
    g.translate(x - z / 2, y - z / 2);
    g.scale(z / 24, z / 24);
    g.fill(new Path2D(PIP[s]));
    g.restore();
  },
  path = (g, p, x, y, s) => {
    g.beginPath();
    p.forEach(([a, b]) => g.lineTo(x + a * s, y - b * s));
    g.closePath();
    g.fill();
  };
const PAPER = '#f8f8fb',
  paper = g => {
    g.fillStyle = PAPER;
    g.fillRect(0, 0, 400, 568);
  },
  star = Array.from({ length: 10 }, (_, i) => [
    Math.sin((i * Math.PI) / 5) * (i % 2 ? 0.24 : 0.58),
    Math.cos((i * Math.PI) / 5) * (i % 2 ? 0.24 : 0.58),
  ]),
  diadem = [
    [-0.52, -0.36],
    [0.52, -0.36],
    [0.62, 0.2],
    [0.34, 0.02],
    [0.2, 0.4],
    [0, 0.08],
    [-0.2, 0.4],
    [-0.34, 0.02],
    [-0.62, 0.2],
  ];
const faceTex = c =>
  once(`f${c.r}-${c.s}`, () =>
    tex(400, 568, g => {
      // a big index and one large emblem, so it reads at phone size. The emblem starts where the next card in a fan covers it
      paper(g);
      const ink = c.s === 1 || c.s === 2 ? '#e01f3f' : '#141212';
      g.fillStyle = ink;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '850 150px Archivo';
      g.letterSpacing = c.r === 10 ? '-10px' : '0px';
      g.fillText(RANK[c.r], c.r === 10 ? 92 : 82, 104, 172);
      g.letterSpacing = '0px';
      suit(g, c.s, 82, 234, 84);
      if (c.r > 10) {
        g.beginPath();
        g.roundRect(190, 262, 182, 276, 22);
        g.fill();
        g.fillStyle = PAPER;
        path(g, c.r === 11 ? star : c.r === 13 ? CROWN : diadem, 281, 362, 112);
        suit(g, c.s, 281, 478, 56);
      } else suit(g, c.s, 284, 408, 190);
    }),
  );
const backTex = () =>
  once('back', () =>
    tex(400, 568, g => {
      paper(g);
      g.fillStyle = '#e01f3f';
      g.beginPath();
      g.roundRect(22, 22, 356, 524, 26);
      g.fill();
      g.strokeStyle = PAPER;
      g.lineWidth = 5;
      g.beginPath();
      g.roundRect(40, 40, 320, 488, 14);
      g.stroke();
      g.fillStyle = PAPER;
      path(g, V_MARK, 200, 284, 170);
    }),
  );
const cardGeo = () =>
  once('cardG', () => {
    // one shape with separate faces for front, back and edge
    const s = rrect(CW, CH, 0.085),
      f = new T.ShapeGeometry(s, 10),
      uv = f.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / CW + 0.5, uv.getY(i) / CH + 0.5);
    const e = new T.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: false, curveSegments: 10 });
    e.translate(0, 0, -0.008);
    return { f: keep(f), e: keep(e) };
  });
const edge = () => once('cardE', () => mat('#e9e9f0', { roughness: 0.6, clearcoat: 0 })),
  faceMat = c =>
    once(`m${c.r}-${c.s}`, () =>
      mat('#fff', { map: faceTex(c), roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.2 }),
    ),
  backMat = () =>
    once('mb', () => mat('#fff', { map: backTex(), roughness: 0.34, clearcoat: 0.55, clearcoatRoughness: 0.2 }));
/** A card in the x,z plane. Its face is painted only when shown, so a face-down card can't be read. */
export function card(c) {
  const { f, e } = cardGeo(),
    inner = group(
      mesh(e, edge()),
      mesh(f, c ? faceMat(c) : edge(), { cast: false, at: [0, 0, 0.0085] }),
      mesh(f, backMat(), { cast: false, at: [0, 0, -0.0085], rot: [0, Math.PI, 0] }),
    );
  inner.rotation.x = -Math.PI / 2;
  const g = group(inner);
  g.inner = inner;
  g.show = k => {
    inner.children[1].material = faceMat(k);
  };
  return g;
}

// ---- crown ----
export function crown() {
  const g = gold(),
    band = mesh(
      lathe(
        [
          [0.9, -0.2],
          [1.02, -0.18],
          [1.02, 0.14],
          [0.9, 0.16],
        ],
        64,
      ),
      g,
    ),
    r = group(band),
    n = 5,
    seg = 120,
    v = [],
    idx = [];
  for (let j = 0; j <= seg; j++) {
    const a = (j / seg) * TAU,
      x = ((j / seg) * n) % 1,
      y = 0.4 + 0.8 * (1 - Math.abs(2 * x - 1)) ** 1.2,
      q = 1 + 0.16 * y;
    for (const [k, yy] of [
      [0.97, 0],
      [0.97 * q, y],
      [0.9 * q, y],
      [0.9, 0],
    ])
      v.push(Math.cos(a) * k, yy, Math.sin(a) * k);
    if (j < seg)
      for (let i = 0; i < 4; i++) {
        const A = j * 4 + i,
          B = j * 4 + ((i + 1) % 4);
        idx.push(A, B, A + 4, B, B + 4, A + 4);
      }
  }
  const b = new T.BufferGeometry();
  b.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  b.setIndex(idx);
  b.computeVertexNormals();
  r.add(mesh(b, gold({ side: T.DoubleSide })));
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) / n) * TAU;
    r.add(
      mesh(
        new T.SphereGeometry(0.12, 20, 14),
        mat('#e8274a', { roughness: 0.05, emissive: '#a00018', emissiveIntensity: 0.6 }),
        { at: [Math.cos(a) * 1.16, 1.28, Math.sin(a) * 1.16] },
      ),
    );
  }
  return r;
}
/** A flat label with text painted on it. */
export function sign(text, w, h, o = {}) {
  const t = tex(o.px || 256, Math.round(((o.px || 256) * h) / w), (g, W, H) => {
    if (o.fill) {
      g.fillStyle = o.fill;
      g.fillRect(0, 0, W, H);
    }
    g.fillStyle = o.color || '#fff';
    g.font = `${o.weight || 800} ${H * (o.size || 0.6)}px Archivo`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, W / 2, H * 0.53, W * 0.92);
  });
  const m = new T.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false });
  return mesh(new T.PlaneGeometry(w, h), m, { cast: false, receive: false });
}
export { turn };
