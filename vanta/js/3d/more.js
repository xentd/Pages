/* Scenes for the newer originals: Gems, Cases, Balloon and Sic Bo. As in scenes.js, they only act out a result that has
   already been decided. */
import { T, V3, TAU, rand, mix, clamp, ease, mat, gold, lamp, tex, glow, rbox, lathe, mesh, group } from './kit.js';
import * as M from './models.js';
import { calm } from '../ui.js';

const GREEN = '#1fc98b';
const RED = '#e8274a';
const UP = V3(0, 1, 0);
const floor = (S, y, a) =>
  S.add(
    mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: a }), {
      cast: false,
      rot: [-Math.PI / 2, 0, 0],
      at: [0, y, 0],
    }),
  );
const boxFrame = (S, w, lo, hi, z, view) =>
  S.frame(
    [
      [-w, lo, z],
      [w, lo, z],
      [-w, hi, 0],
      [w, hi, 0],
    ],
    view,
  );

// ---------------------------------------------------------------- Gems
/** The seven stones: [name, colour]. Each is cut in its own shape, so colour is never the only clue. */
export const STONES = [
  ['ruby', '#ff2d4f'],
  ['sapphire', '#2f7bff'],
  ['emerald', '#1fd68a'],
  ['topaz', '#ffc02e'],
  ['amethyst', '#a85cff'],
  ['aqua', '#5fe6ff'],
  ['heart', '#ff6cc0'],
];
export const stonePic = k => `img/gem-${STONES[k][0]}.webp`;
export function gems(S, sfx) {
  floor(S, 0, 0.45);
  const X = i => (i - 2) * 1.18;
  const HOME = 1.02;
  const FULL = 1.12;
  const stand = lathe(
    [
      [0, 0],
      [0.5, 0],
      [0.5, 0.05],
      [0.36, 0.1],
      [0.36, 0.2],
      [0.44, 0.24],
      [0.44, 0.3],
      [0.4, 0.34],
      [0, 0.34],
    ],
    56,
  );
  const load = new T.TextureLoader();
  const maps = STONES.map((_, k) => {
    const m = load.load(stonePic(k));
    m.colorSpace = T.SRGBColorSpace;
    m.anisotropy = 4;
    return m;
  });
  const flat = new T.PlaneGeometry(1, 1);
  const spots = Array.from({ length: 5 }, (_, i) => {
    const ring = lamp('#ffffff', 0.5);
    const face = new T.MeshBasicMaterial({ transparent: true, side: T.DoubleSide, toneMapped: false });
    const stone = mesh(flat, face, { cast: false, receive: false });
    stone.renderOrder = 3;
    const shine = glow('#ffffff', 2.2, 0);
    const g = group(
      mesh(stand, mat('#17131f', { roughness: 0.3, clearcoat: 0.6 })),
      mesh(new T.TorusGeometry(0.42, 0.018, 10, 80), gold(), { rot: [Math.PI / 2, 0, 0], at: [0, 0.32, 0] }),
      mesh(new T.RingGeometry(0.26, 0.31, 64), ring, { rot: [-Math.PI / 2, 0, 0], at: [0, 0.345, 0], cast: false }),
      shine,
      stone,
    );
    shine.position.set(0, HOME, -0.25);
    shine.renderOrder = 2;
    g.position.set(X(i), 0, 0.22 * (Math.abs(i - 2) - 1));
    S.add(g);
    return { g, ring, stone, face, shine, kind: 0, lift: 0, turn: 0, busy: false };
  });
  const put = (i, k) => {
    const p = spots[i];
    p.kind = k;
    p.face.map = maps[k];
    p.face.needsUpdate = true;
    p.stone.position.y = HOME;
    p.stone.scale.setScalar(FULL);
    p.shine.set(0.16, STONES[k][1]);
  };
  [0, 1, 3, 2, 4].forEach((k, i) => put(i, k));
  let lit = null;
  boxFrame(S, 2.95, 0, 1.75, 0.6, [0, 0.34, 1]);
  S.on((dt, t) => {
    spots.forEach((p, i) => {
      if (p.busy) return;
      p.turn += dt * (lit?.has(i) ? 3 : 1.1);
      p.stone.rotation.y = calm() ? 0 : Math.sin(p.turn + i * 0.9) * (lit?.has(i) ? 0.55 : 0.34);
      const up = lit?.has(i) ? 0.2 : 0;
      p.lift = mix(p.lift, up, Math.min(1, dt * 7));
      p.stone.position.y = HOME + p.lift + (calm() ? 0 : Math.sin(t * 1.6 + i) * 0.03);
    });
  });
  return {
    async drop(stones, ms) {
      lit = null;
      spots.forEach(p => p.ring.color.set('#ffffff'));
      const each = ms * 0.42;
      const gap = (ms - each) / 4;
      const hit = [];
      const set = [];
      sfx('sweep');
      await S.tween(
        ms,
        t => {
          const now = t * ms;
          stones.forEach((k, i) => {
            const q = clamp((now - i * gap) / each, 0, 1);
            const p = spots[i];
            if (q <= 0) return;
            p.busy = q < 1;
            if (q < 0.28) {
              // the old stone sinks into its stand
              if (!set[i]) p.stone.scale.setScalar(FULL * (1 - q / 0.28));
              return;
            }
            if (!set[i]) {
              set[i] = true;
              put(i, k);
              p.lift = 0;
            }
            const f = (q - 0.28) / 0.72;
            const y = f < 0.6 ? 2.4 * (1 - (f / 0.6) ** 2) : 0.24 * (1 - ((f - 0.8) / 0.2) ** 2);
            p.stone.position.y = HOME + Math.max(0, y);
            p.stone.rotation.y = (1 - ease.out2(f)) * TAU * 1.5;
            if (f >= 0.6 && !hit[i]) {
              hit[i] = true;
              sfx('gem', 1 + i * 2);
              p.ring.color.set(STONES[k][1]);
              S.fx.burst(V3(p.g.position.x, HOME, p.g.position.z), 12, {
                colors: [STONES[k][1], '#fff'],
                speed: 2.6,
                life: 0.6,
                size: 0.11,
                gravity: 3,
              });
            }
          });
        },
        ease.lin,
      );
      spots.forEach(p => (p.busy = false));
    },
    /** Raises the stones that made the pattern. */
    show(which, won) {
      lit = new Set(which);
      for (const i of which) {
        spots[i].ring.color.set(won ? GREEN : '#ffffff');
        spots[i].shine.set(won ? 0.6 : 0.3, STONES[spots[i].kind][1]);
        if (won)
          S.fx.burst(V3(spots[i].g.position.x, HOME + 0.2, 0.3), 16, {
            colors: [STONES[spots[i].kind][1], '#fff'],
            speed: 3.6,
            dir: [0, 2, 0],
            life: 0.9,
            size: 0.13,
          });
      }
    },
  };
}

// ---------------------------------------------------------------- Cases
export function cases(S, sfx) {
  floor(S, 0, 0.5);
  const body = mat('#1a1e27', { roughness: 0.42, metalness: 0.5, clearcoat: 0.4 });
  const steel = mat('#8f99ab', { roughness: 0.3, metalness: 0.9 });
  const edge = lamp('#ff8a2a', 1.4);
  const W = 2.7;
  const D = 1.5;
  const badge = tex(512, 256, g => {
    g.clearRect(0, 0, 512, 256);
    g.strokeStyle = g.fillStyle = '#ff9a44';
    g.lineWidth = 7;
    g.beginPath();
    g.roundRect(14, 14, 484, 228, 34);
    g.stroke();
    // the V from the logo
    g.beginPath();
    g.moveTo(166, 62);
    g.lineTo(222, 62);
    g.lineTo(256, 140);
    g.lineTo(290, 62);
    g.lineTo(346, 62);
    g.lineTo(276, 200);
    g.lineTo(236, 200);
    g.fill();
  });
  const bar = (w, h, d, x, y, z, m = edge) => mesh(rbox(w, h, d, 0.02, 2), m, { at: [x, y, z], cast: false });
  const base = group(
    mesh(rbox(W, 0.72, D, 0.1, 4), body, { at: [0, 0.38, 0] }),
    mesh(rbox(W - 0.26, 0.05, D - 0.26, 0.02, 2), lamp('#ffd9a0', 0.4), { at: [0, 0.74, 0], cast: false }),
    bar(W + 0.02, 0.035, 0.03, 0, 0.6, D / 2),
    bar(W + 0.02, 0.035, 0.03, 0, 0.16, D / 2),
    ...[-0.95, 0.95].map(x => mesh(rbox(0.3, 0.3, 0.12, 0.03, 3), steel, { at: [x, 0.62, D / 2 + 0.02] })),
    ...[-1, 1].flatMap(a =>
      [-1, 1].map(b =>
        mesh(rbox(0.26, 0.78, 0.26, 0.05, 3), steel, { at: [a * (W / 2 - 0.09), 0.39, b * (D / 2 - 0.09)] }),
      ),
    ),
  );
  const lid = group(
    mesh(rbox(W, 0.34, D, 0.1, 4), body, { at: [0, 0.17, D / 2] }),
    bar(W + 0.02, 0.035, 0.03, 0, 0.12, D),
    mesh(rbox(0.62, 0.09, 0.09, 0.04, 3), steel, { at: [0, 0.3, D + 0.05] }),
    mesh(new T.PlaneGeometry(1.5, 0.75), new T.MeshBasicMaterial({ map: badge, transparent: true }), {
      rot: [-Math.PI / 2, 0, 0],
      at: [0, 0.343, D / 2],
      cast: false,
    }),
  );
  lid.position.set(0, 0.76, -D / 2);
  const root = S.add(group(base, lid));
  const halo = S.add(glow('#ff8a2a', 7, 0.12));
  halo.position.set(0, 1, -1.4);
  const beam = mesh(
    new T.CylinderGeometry(1.7, 0.95, 3.2, 40, 1, true),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
      uniforms: { c: { value: new T.Color('#ff8a2a') }, a: { value: 0 } },
      vertexShader: 'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 v;uniform vec3 c;uniform float a;void main(){gl_FragColor=vec4(c,a*pow(1.-v.y,1.7)*.75);}',
    }),
    { at: [0, 2.3, 0], cast: false, receive: false },
  );
  beam.scale.z = 0.5;
  S.add(beam);
  const light = beam.material.uniforms;
  // the prize itself, which rises out of the light
  const load = new T.TextureLoader();
  const pics = new Map();
  const prize = mesh(
    new T.PlaneGeometry(1.25, 1.25),
    new T.MeshBasicMaterial({ transparent: true, depthWrite: false }),
    {
      at: [0, 1.7, 0.2],
      cast: false,
      receive: false,
    },
  );
  prize.visible = false;
  prize.renderOrder = 6;
  S.add(prize);
  boxFrame(S, 1.95, 0, 2.1, 0.9, [0, 0.5, 1]);
  S.on((dt, t) => {
    if (prize.visible && light.a.value === 1 && !calm()) prize.position.y = 1.72 + Math.sin(t * 2.2) * 0.03;
    if (!calm() && !light.a.value) root.position.y = Math.abs(Math.sin(t * 0.9)) * 0.012;
  });
  return {
    /** Fetches the prize pictures before they're needed. */
    prizes(list) {
      for (const src of list) if (!pics.has(src)) pics.set(src, load.load(src));
    },
    /** Shuts the lid and rattles while the reel runs. `t` runs from 0 to 1. */
    shake(t) {
      root.rotation.z = calm() ? 0 : Math.sin(t * 90) * 0.012 * (0.3 + t);
      root.rotation.y = calm() ? 0 : Math.sin(t * 61) * 0.02 * (0.3 + t);
      halo.set(0.12 + t * 0.3, '#ff8a2a');
    },
    async shut() {
      const from = lid.rotation.x;
      if (!from) return;
      const a = light.a.value;
      prize.visible = false;
      await S.tween(220, t => {
        lid.rotation.x = mix(from, 0, t);
        light.a.value = a * (1 - t);
      });
      halo.set(0.12, '#ff8a2a');
    },
    async open(colour, big, src) {
      root.rotation.set(0, 0, 0);
      light.c.value.set(colour);
      halo.set(0.5, colour);
      prize.material.map = pics.get(src);
      prize.material.needsUpdate = true;
      sfx('open');
      let sent = false;
      await S.tween(
        620,
        t => {
          lid.rotation.x = -1.95 * t;
          light.a.value = t;
          prize.visible = t > 0.2;
          const up = clamp((t - 0.2) / 0.8, 0, 1);
          prize.scale.setScalar(0.3 + 0.7 * up);
          prize.position.y = 0.8 + 0.92 * up;
          if (t > 0.35 && !sent) {
            sent = true;
            S.fx.burst(V3(0, 1, 0), big ? 90 : 34, {
              colors: [colour, '#fff', '#ffe0a0'],
              speed: big ? 6.5 : 4,
              dir: [0, big ? 4.6 : 3, 0.6],
              life: 1.3,
              size: 0.15,
              gravity: 5,
            });
            if (big) S.coins(30);
          }
        },
        ease.out2,
      );
    },
  };
}

// ---------------------------------------------------------------- Balloon
export function balloon(S, sfx) {
  floor(S, -0.02, 0.45);
  const skin = new T.MeshPhysicalMaterial({
    color: '#ff1f3f',
    roughness: 0.12,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    transparent: true,
    opacity: 0.94,
    emissive: '#ff1f3f',
    emissiveIntensity: 0.1,
    envMapIntensity: 1.5,
  });
  // a balloon's outline, from the knot at the bottom to the crown
  const line = Array.from({ length: 40 }, (_, i) => {
    const a = (i / 39) * Math.PI;
    const r = Math.sin(a) * (0.86 + 0.14 * Math.cos(a - 2.1));
    return [Math.max(0.001, r), -Math.cos(a) * 1.16 + (a < 0.5 ? -(0.5 - a) * 0.24 : 0)];
  });
  const ball = group(
    mesh(lathe(line, 72), skin),
    mesh(new T.CylinderGeometry(0.001, 0.1, 0.16, 20), skin, { at: [0, -1.36, 0] }),
    mesh(new T.TorusGeometry(0.075, 0.03, 10, 24), skin, { at: [0, -1.43, 0], rot: [Math.PI / 2, 0, 0] }),
  );
  const pivot = S.add(group(ball));
  const NECK = 0.95;
  ball.position.y = 1.43;
  pivot.position.set(0, NECK, 0);
  const brass = gold({ color: '#d9a04a', roughness: 0.26 });
  const dark = mat('#1b2030', { roughness: 0.4, clearcoat: 0.5 });
  const handle = group(
    mesh(new T.CylinderGeometry(0.035, 0.035, 0.62, 20), mat('#dfe3ea', { metalness: 1, roughness: 0.2 }), {
      at: [0, 0.31, 0],
    }),
    mesh(rbox(0.56, 0.1, 0.12, 0.045, 3), mat('#d3152f', { roughness: 0.3, clearcoat: 0.8 }), { at: [0, 0.64, 0] }),
  );
  handle.position.set(1.02, 0.7, 0);
  S.add(
    mesh(rbox(2.9, 0.16, 1.1, 0.07, 4), dark, { at: [0.12, 0.08, 0] }),
    mesh(new T.CylinderGeometry(0.2, 0.22, 0.62, 40), brass, { at: [1.02, 0.45, 0] }),
    mesh(new T.CylinderGeometry(0.24, 0.24, 0.07, 40), dark, { at: [1.02, 0.75, 0] }),
    mesh(new T.CylinderGeometry(0.1, 0.17, 0.72, 32), brass, { at: [0, 0.5, 0] }),
    mesh(new T.CylinderGeometry(0.07, 0.07, 0.12, 24), dark, { at: [0, 0.9, 0] }),
    // the hose, laid in a curve from the pump round to the nozzle
    mesh(new T.TorusGeometry(0.44, 0.045, 12, 48, Math.PI), dark, { at: [0.52, 0.24, 0.12], rot: [Math.PI / 2, 0, 0] }),
    handle,
  );
  const halo = S.add(glow('#ff4a63', 8, 0.14));
  halo.position.set(0, 2.4, -1.8);
  const SMALL = 0.4;
  const FULL = 1.22;
  const size = f => mix(SMALL, FULL, Math.sqrt(clamp(f, 0, 1)));
  let at = SMALL;
  let wob = 0;
  let gone = false;
  boxFrame(S, 1.9, 0, 4.3, 0.6, [0, 0.12, 1]);
  const colour = f => {
    skin.color.set('#ff1f3f').lerp(new T.Color('#ff7a1a'), f * 0.7);
    skin.emissive.copy(skin.color);
    skin.emissiveIntensity = 0.1 + f * 0.22;
    skin.opacity = 0.95 - f * 0.16; // rubber thins as it stretches
  };
  const fit = (s, squash = 0) => pivot.scale.set(s * (1 + squash), s * (1 - squash), s * (1 + squash));
  S.on((dt, t) => {
    if (gone) return;
    wob = Math.max(0, wob - dt * 1.7);
    const w = calm() ? 0 : Math.sin(t * 26) * wob * 0.045;
    fit(at, w);
    pivot.rotation.z = calm() ? 0 : Math.sin(t * 1.15) * 0.045;
    pivot.rotation.x = calm() ? 0 : Math.cos(t * 0.9) * 0.03;
  });
  const stroke = () =>
    S.tween(
      260,
      t => {
        handle.position.y = 0.7 - Math.sin(t * Math.PI) * 0.34;
      },
      ease.lin,
    );
  return {
    /** `f` is how full it is, from 0 to 1. */
    set(f) {
      gone = false;
      pivot.visible = true;
      at = size(f);
      colour(f);
      halo.set(0.14 + f * 0.2, '#ff4a63');
    },
    async pump(f) {
      sfx('pump', f);
      const from = at;
      const to = size(f);
      stroke();
      await S.tween(
        300,
        t => {
          at = mix(from, to, t);
        },
        ease.out2,
      );
      colour(f);
      wob = 1;
      halo.set(0.14 + f * 0.24, '#ff4a63');
    },
    async pop() {
      sfx('pump', 1);
      const from = at;
      stroke();
      await S.tween(
        210,
        t => {
          at = from * (1 + 0.13 * t);
        },
        ease.lin,
      );
      gone = true;
      pivot.visible = false;
      sfx('pop');
      const y = NECK + 1.43 * at;
      S.fx.burst(V3(0, y, 0), 80, {
        colors: ['#ff1f3f', '#ff6a4a', '#fff'],
        speed: 8 * at,
        life: 0.9,
        size: 0.2,
        gravity: 7,
        box: at * 0.7,
      });
      halo.set(0.5, '#ffffff');
      await S.tween(260, t => halo.set(0.5 * (1 - t), '#ffffff'));
    },
    /** Tied off and let go: it floats away with the winnings. */
    async bank() {
      halo.set(0.45, GREEN);
      S.fx.burst(V3(0, NECK + at, 0.4), 50, {
        colors: [GREEN, '#fff', '#ffe0a0'],
        speed: 5,
        dir: [0, 2, 0],
        life: 1.1,
        size: 0.15,
      });
      S.coins(20);
      await S.tween(
        620,
        t => {
          pivot.position.y = NECK + t * t * 5.5;
          pivot.position.x = Math.sin(t * 3) * 0.3;
        },
        ease.lin,
      );
      pivot.visible = false;
      pivot.position.set(0, NECK, 0);
    },
  };
}

// ---------------------------------------------------------------- Sic Bo
export function sicbo(S, sfx) {
  floor(S, 0, 0.5);
  const lacquer = mat('#5c0b14', { roughness: 0.14, clearcoat: 1 });
  const plate = tex(512, 512, g => {
    const r = g.createRadialGradient(256, 256, 30, 256, 256, 256);
    r.addColorStop(0, '#1f6b4a');
    r.addColorStop(1, '#0b2e20');
    g.fillStyle = r;
    g.fillRect(0, 0, 512, 512);
    g.strokeStyle = '#e9c27a88';
    g.lineWidth = 5;
    for (const k of [232, 214]) {
      g.beginPath();
      g.arc(256, 256, k, 0, TAU);
      g.stroke();
    }
  });
  S.add(
    mesh(
      lathe(
        [
          [0, 0],
          [2.05, 0],
          [2.12, 0.08],
          [2.02, 0.24],
          [1.86, 0.32],
          [1.8, 0.3],
          [0, 0.3],
        ],
        96,
      ),
      lacquer,
    ),
    mesh(new T.CircleGeometry(1.78, 96), mat('#fff', { map: plate, roughness: 0.9 }), {
      rot: [-Math.PI / 2, 0, 0],
      at: [0, 0.306, 0],
      cast: false,
    }),
    mesh(new T.TorusGeometry(1.86, 0.035, 14, 140), gold(), { rot: [Math.PI / 2, 0, 0], at: [0, 0.33, 0] }),
    mesh(new T.TorusGeometry(2.1, 0.03, 14, 140), gold(), { rot: [Math.PI / 2, 0, 0], at: [0, 0.09, 0] }),
  );
  const dome = mesh(
    new T.SphereGeometry(1.76, 64, 32, 0, TAU, 0, Math.PI / 2),
    new T.MeshPhysicalMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.1,
      roughness: 0.02,
      clearcoat: 1,
      envMapIntensity: 2.2,
      side: T.DoubleSide,
      depthWrite: false,
    }),
    { at: [0, 0.32, 0], cast: false, receive: false },
  );
  dome.scale.y = 1.12;
  dome.renderOrder = 4;
  const knob = mesh(new T.SphereGeometry(0.12, 32, 20), gold(), { at: [0, 2.36, 0] });
  const lid = S.add(group(dome, knob));
  const Z = 0.72;
  const LOW = 0.31 + Z / 2;
  const dice = [0, 1, 2].map(() => {
    const d = S.add(M.die('#e01232', '#ffffff', { roughness: 0.08 }));
    d.scale.setScalar(Z);
    return d;
  });
  const HOME = [V3(-0.62, LOW, 0.36), V3(0.62, LOW, 0.36), V3(0, LOW, -0.62)];
  const rest = faces =>
    dice.forEach((d, i) => {
      d.position.copy(HOME[i]);
      d.quaternion.copy(M.facing(faces[i], UP, i * 0.7 - 0.6));
    });
  rest([5, 6, 4]);
  const halo = S.add(glow('#ff9a5a', 8, 0.16));
  halo.position.set(0, 1.2, -2);
  boxFrame(S, 2.2, 0, 2.3, 1.7, [0, 0.95, 1]);
  return {
    async roll(faces, ms) {
      halo.set(0.16, '#ff9a5a');
      sfx('shake');
      const spin = dice.map(() => V3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize());
      const from = dice.map(d => d.quaternion.clone());
      const end = faces.map(f => M.facing(f, UP, rand(-0.7, 0.7)));
      const to = HOME.map(p => V3(p.x + rand(-0.1, 0.1), LOW, p.z + rand(-0.1, 0.1)));
      const q = new T.Quaternion();
      let taps = 0;
      await S.tween(
        ms,
        t => {
          const loose = t < 0.62;
          const k = loose ? 1 : 1 - (t - 0.62) / 0.38;
          lid.position.x = calm() || !loose ? 0 : Math.sin(t * 70) * 0.05;
          dice.forEach((d, i) => {
            const a = t * (16 + i * 3) + i * 2.1;
            const hop = loose ? Math.abs(Math.sin(a * 1.25)) * 0.95 : 0;
            const land = !loose ? Math.abs(Math.cos((1 - k) * Math.PI * 1.5)) * k * k * 0.9 : 0;
            const r = loose ? 0.62 : 0;
            const e = loose ? 0 : ease.out2(1 - k);
            const wild = V3(Math.cos(a) * 0.72, 0, Math.sin(a * 0.8) * 0.6);
            d.position.set(
              loose ? mix(HOME[i].x, wild.x, Math.min(1, t * 6)) : mix(wild.x, to[i].x, e),
              LOW + hop * (r ? 1 : 0) + land,
              loose ? mix(HOME[i].z, wild.z, Math.min(1, t * 6)) : mix(wild.z, to[i].z, e),
            );
            q.setFromAxisAngle(spin[i], loose ? t * 40 : 24.8 * k * k);
            d.quaternion.copy(loose ? q.multiply(from[i]) : q.multiply(end[i]));
          });
          const n = !loose ? Math.floor((1 - k) * 3) : 0;
          if (n > taps) {
            taps = n;
            sfx('dice', 1 - n * 0.25);
          }
        },
        ease.lin,
      );
      dice.forEach((d, i) => {
        d.position.copy(to[i]);
        d.quaternion.copy(end[i]);
      });
    },
    done(win) {
      halo.set(0.45, win ? GREEN : RED);
      if (win)
        S.fx.burst(V3(0, 1.4, 0.4), 50, {
          colors: ['#ffe0a0', '#fff', GREEN],
          speed: 4.6,
          dir: [0, 2.4, 0],
          life: 1.1,
          size: 0.15,
        });
    },
  };
}
