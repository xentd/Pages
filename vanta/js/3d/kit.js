/* The 3D engine: one WebGL renderer shared by every game, studio lighting, cameras that always frame
   the table inside the free space on screen, tweens, particles and text labels pinned to 3D points. */
import * as T from '../vendor/three.js';
import { calm } from '../ui.js';
export { T };
export const V3 = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z);
export const TAU = Math.PI * 2,
  rand = (a = 1, b) => (b == null ? Math.random() * a : a + Math.random() * (b - a)),
  clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
  mix = (a, b, t) => a + (b - a) * t;

// ---- easing ----
export const ease = {
  lin: t => t,
  in2: t => t * t,
  in3: t => t ** 3,
  out2: t => 1 - (1 - t) ** 2,
  out3: t => 1 - (1 - t) ** 3,
  out4: t => 1 - (1 - t) ** 4,
  io: t => (t < 0.5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2),
  back: t => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2,
  spring: t => (t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(11 * t)),
  bounce: t => {
    const n = 7.5625,
      d = 2.75;
    return t < 1 / d
      ? n * t * t
      : t < 2 / d
        ? n * (t -= 1.5 / d) * t + 0.75
        : t < 2.5 / d
          ? n * (t -= 2.25 / d) * t + 0.9375
          : n * (t -= 2.625 / d) * t + 0.984375;
  },
};

// ---- renderer ----
let R,
  env,
  failed = false;
const KEEP = new Set(); /** Marks something as shared, so closing a game doesn't free it. */
export const keep = x => {
  KEEP.add(x);
  return x;
};
function studio() {
  // softboxes in a dark room: these are what the metal, glass and lacquer reflect
  const s = new T.Scene(),
    box = (w, h, x, y, z, v, tint = '#fff') => {
      const m = new T.Mesh(
        new T.PlaneGeometry(w, h),
        new T.MeshBasicMaterial({ color: new T.Color(tint).multiplyScalar(v), side: T.DoubleSide }),
      );
      m.position.set(x, y, z);
      m.lookAt(0, 0, 0);
      s.add(m);
    };
  s.add(new T.Mesh(new T.SphereGeometry(30, 24, 16), new T.MeshBasicMaterial({ color: '#6b6a78', side: T.BackSide })));
  box(12, 7, -5, 13, 5, 8);
  box(10, 8, 0, 3, 17, 1.7, '#fff4e4');
  box(7, 7, -11, -4, 9, 1.5);
  box(3, 13, -14, 3, 3, 6, '#dfe8ff');
  box(3, 13, 14, 4, 2, 5, '#fff0dc');
  box(16, 2.2, 0, 6, 15, 3.4);
  box(9, 9, 4, 9, -13, 2.6, '#ffe9f2');
  box(20, 5, 0, -13, 4, 0.8, '#9db2ff');
  box(2, 5, -8, 7, 12, 9);
  const g = new T.PMREMGenerator(R),
    t = g.fromScene(s, 0.025).texture;
  g.dispose();
  return t;
}
export function ready() {
  if (R || failed) return !failed;
  try {
    R = new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    R.outputColorSpace = T.SRGBColorSpace;
    R.toneMapping = T.NeutralToneMapping;
    R.toneMappingExposure = 1.06;
    R.shadowMap.enabled = true;
    R.shadowMap.type = T.PCFShadowMap;
    R.domElement.className = 'gl';
    R.domElement.setAttribute('aria-hidden', 'true');
    R.domElement.addEventListener('webglcontextlost', e => e.preventDefault());
    env = studio();
  } catch {
    failed = true;
  }
  return !failed;
}

// ---- materials and textures ----
/** Smooth moulded plastic by default: a soft highlight, no glare. */
export const mat = (color, o = {}) =>
  new T.MeshPhysicalMaterial({
    color,
    metalness: 0,
    clearcoatRoughness: 0.2,
    ...o,
    roughness: Math.max(o.metalness >= 0.9 ? 0.2 : 0.26, o.roughness ?? 0.34),
    clearcoat: Math.min(0.5, o.clearcoat ?? 0.35),
    emissiveIntensity: (o.emissiveIntensity ?? 1) * 0.45,
  });
export const gold = (o = {}) =>
  mat('#e6b04a', { metalness: 1, roughness: 0.24, emissive: '#5a3a08', emissiveIntensity: 1, ...o });
export const chrome = (o = {}) => mat('#dfe3ea', { metalness: 1, roughness: 0.2, ...o });
export const lamp = (color, v = 1) => {
  const c = new T.Color(color).multiplyScalar(Math.min(1, v)),
    m = new T.MeshBasicMaterial({ color: c });
  m.toneMapped = false;
  return m;
};
export function tex(w, h, draw, o = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.colorSpace = o.data ? '' : T.SRGBColorSpace;
  t.anisotropy = 8;
  t.redraw = f => {
    f(c.getContext('2d'), w, h);
    t.needsUpdate = true;
  };
  if (o.repeat) {
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(...o.repeat);
  }
  return t;
}
/** A light that only adds: it never darkens the picture behind the canvas. */
export function glow(color, size = 1, v = 1) {
  const m = new T.ShaderMaterial({
    uniforms: { c: { value: new T.Color(color) }, a: { value: v } },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    premultipliedAlpha: true,
    vertexShader:
      'varying vec2 p;void main(){p=uv*2.-1.;vec4 q=modelViewMatrix*vec4(0.,0.,0.,1.);vec2 s=vec2(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz));q.xy+=position.xy*s;gl_Position=projectionMatrix*q;}',
    fragmentShader:
      'varying vec2 p;uniform vec3 c;uniform float a;void main(){float d=max(0.,1.-length(p));gl_FragColor=vec4(c*a*(d*d*.75+pow(d,7.)*1.3),0.);}',
  });
  const s = new T.Mesh(new T.PlaneGeometry(size, size), m);
  s.set = (k, col) => {
    m.uniforms.a.value = k * 0.4;
    if (col) m.uniforms.c.value.set(col);
    s.visible = k > 0.002;
  };
  s.set(v);
  s.renderOrder = 5;
  return s;
}

// ---- geometry ----
export const rbox = (w, h, d, r = 0.08, s = 4) => new T.RoundedBoxGeometry(w, h, d, s, r);
export const lathe = (pts, seg = 64) =>
  new T.LatheGeometry(
    pts.map(([x, y]) => new T.Vector2(x, y)),
    seg,
  );
export function slab(pts, depth, bevel = 0.03, seg = 3, holes = []) {
  const s = pts instanceof T.Shape ? pts : new T.Shape(pts.map(([x, y]) => new T.Vector2(x, y)));
  holes.forEach(p => s.holes.push(new T.Path(p.map(([x, y]) => new T.Vector2(x, y)))));
  const g = new T.ExtrudeGeometry(s, {
    depth: depth - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: seg,
    curveSegments: 24,
  });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return g;
}
export const rrect = (w, h, r) => {
  const s = new T.Shape(),
    x = -w / 2,
    y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0);
  s.lineTo(x + w, y + h - r);
  s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h);
  s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
};
/** The mark: a wide blade and a narrower one. */
export const V_MARK = [
  [-0.56, 0.5],
  [-0.22, 0.5],
  [0.05, -0.2],
  [0.31, 0.5],
  [0.56, 0.5],
  [0.19, -0.5],
  [-0.13, -0.5],
];
export const CROWN = [
  [-0.5, -0.4],
  [0.5, -0.4],
  [0.6, 0.28],
  [0.28, 0.02],
  [0, 0.46],
  [-0.28, 0.02],
  [-0.6, 0.28],
];
export function mesh(g, m, o = {}) {
  const x = new T.Mesh(g, m);
  x.castShadow = o.cast !== false;
  x.receiveShadow = o.receive !== false;
  if (o.at) x.position.set(...o.at);
  if (o.rot) x.rotation.set(...o.rot);
  if (o.scale) typeof o.scale === 'number' ? x.scale.setScalar(o.scale) : x.scale.set(...o.scale);
  return x;
}
export const group = (...kids) => {
  const g = new T.Group();
  g.add(...kids.flat());
  return g;
};
/** Many copies of one shape in a single draw call. */
export class Many extends T.InstancedMesh {
  constructor(g, m, n, o = {}) {
    super(g, m, n);
    this.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.castShadow = o.cast !== false;
    this.receiveShadow = o.receive !== false;
    this.frustumCulled = false;
    this.o = new T.Object3D();
    for (let i = 0; i < n; i++) this.put(i, 0, 0, 0, 0);
  }
  put(i, x, y, z, s = 1, rx = 0, ry = 0, rz = 0) {
    const o = this.o;
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    Array.isArray(s) ? o.scale.set(...s) : o.scale.setScalar(s);
    o.updateMatrix();
    this.setMatrixAt(i, o.matrix);
    this.instanceMatrix.needsUpdate = true;
  }
  tint(i, c) {
    this.setColorAt(i, c instanceof T.Color ? c : new T.Color(c));
    this.instanceColor.needsUpdate = true;
  }
}

// ---- particles ----
class Sparks extends T.Points {
  constructor(max = 700) {
    const g = new T.BufferGeometry(),
      at = (n, k) => {
        const a = new T.BufferAttribute(new Float32Array(max * k), k);
        a.setUsage(T.DynamicDrawUsage);
        g.setAttribute(n, a);
        return a;
      };
    const P = at('position', 3),
      C = at('col', 4),
      S = at('size', 1);
    super(
      g,
      new T.ShaderMaterial({
        uniforms: { h: { value: 500 } },
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
        premultipliedAlpha: true,
        vertexShader:
          'attribute vec4 col;attribute float size;uniform float h;varying vec4 c;void main(){c=col;vec4 q=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*q;gl_PointSize=size*h/max(.1,-q.z);}',
        fragmentShader:
          'varying vec4 c;void main(){float d=max(0.,1.-length(gl_PointCoord*2.-1.));gl_FragColor=vec4(c.rgb*c.a*(d*d+pow(d,6.)*2.),0.);}',
      }),
    );
    this.frustumCulled = false;
    this.renderOrder = 6;
    Object.assign(this, { P, C, S, max, l: [] });
  }
  add(p) {
    if (this.l.length < this.max) this.l.push(p);
  }
  /** Throws n sparks out of a point. */
  burst(at, n, o = {}) {
    if (calm()) n = Math.min(n, 6);
    const cols = (o.colors || ['#fff']).map(c => new T.Color(c));
    for (let i = 0; i < n; i++) {
      const a = rand(TAU),
        z = rand(-1, 1),
        r = Math.sqrt(1 - z * z),
        v = (o.speed ?? 3) * rand(0.25, 1),
        q = o.spread || [1, 1, 1],
        d = o.dir || [0, 0, 0];
      this.add({
        x: at.x + rand(-1, 1) * (o.box || 0),
        y: at.y + rand(-1, 1) * (o.box || 0),
        z: at.z + rand(-1, 1) * (o.box || 0),
        vx: Math.cos(a) * r * v * q[0] + d[0],
        vy: Math.sin(a) * r * v * q[1] + d[1],
        vz: z * v * q[2] + d[2],
        g: o.gravity ?? 5,
        drag: o.drag ?? 1.2,
        s: (o.size ?? 0.16) * rand(0.4, 1.3),
        t: 0,
        l: (o.life ?? 0.9) * rand(0.5, 1.2),
        c: cols[(Math.random() * cols.length) | 0],
        a: o.alpha ?? 1,
        grow: o.grow || 0,
      });
    }
  }
  step(dt, h) {
    this.material.uniforms.h.value = h;
    let n = 0;
    const { P, C, S } = this;
    this.l = this.l.filter(p => {
      p.t += dt;
      if (p.t >= p.l) return false;
      const k = Math.exp(-p.drag * dt),
        f = p.t / p.l;
      p.vx *= k;
      p.vy = p.vy * k - p.g * dt;
      p.vz *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      P.setXYZ(n, p.x, p.y, p.z);
      C.setXYZW(n, p.c.r, p.c.g, p.c.b, p.a * (1 - f) ** 1.4);
      S.setX(n++, p.s * (1 + p.grow * f));
      return true;
    });
    this.geometry.setDrawRange(0, n);
    this.visible = n > 0;
    if (n) P.needsUpdate = C.needsUpdate = S.needsUpdate = true;
  }
}

// ---- quality: starts sharp, and steps down by itself on a phone that can't keep up ----
export const quality = {
  level: 0,
  steps: [2, 1.6, 1.25, 1],
  fps: 0,
  avg: 16,
  n: 0,
  auto: true,
  get dpr() {
    return Math.min(devicePixelRatio || 1, this.steps[this.level]);
  },
  watch(ms, busy) {
    if (ms > 250) return false;
    this.avg += (ms - this.avg) * 0.06;
    this.fps = 1000 / this.avg;
    if (!this.auto || !busy) {
      this.n = 0;
      return false;
    }
    this.n = this.avg > 25 ? this.n + 1 : Math.max(0, this.n - 2);
    if (this.n > 40 && this.level < this.steps.length - 1) {
      this.level++;
      this.n = 0;
      this.avg = 16;
      return true;
    }
    return false;
  },
};

// ---- stage ----
export class Stage {
  /** host fills with the picture; view is the empty box inside it that the 3D scene must fit. */
  constructor(host, view, o = {}) {
    this.host = host;
    this.view = view;
    this.o = { fov: 30, shadow: 9, ...o };
    this.ticks = new Set();
    this.jobs = new Set();
    this.pins = [];
    this.time = 0;
    this.dead = false;
    this.kick = 0;
    this.speed = () => 1;
    this.ok = ready();
    if (!this.ok) {
      host.append(
        Object.assign(document.createElement('p'), {
          className: 'nogl',
          textContent:
            'This game needs 3D graphics. Turn on hardware acceleration in your browser settings, then reload.',
        }),
      );
    }
    const s = (this.scene = new T.Scene());
    this.cam = new T.PerspectiveCamera(this.o.fov, 1, 0.1, 200);
    if (!this.ok) return;
    s.environment = env;
    s.environmentIntensity = this.o.env ?? 0.62;
    host.querySelector('.bgi')?.after(R.domElement);
    const k = (this.key = new T.DirectionalLight('#fff8f0', this.o.key ?? 2.6));
    k.position.set(...(this.o.sun || [-3.5, 8, 6]));
    k.castShadow = true;
    k.shadow.mapSize.set(1536, 1536);
    k.shadow.radius = 5;
    k.shadow.bias = -0.0004;
    k.shadow.normalBias = 0.025;
    const c = k.shadow.camera,
      q = this.o.shadow;
    c.left = c.bottom = -q;
    c.right = c.top = q;
    c.near = 0.5;
    c.far = 40;
    s.add(k, k.target);
    for (const [x, y, z, v] of [
      [-7, 2, -4, 60],
      [7, 3, -3, 60],
    ]) {
      const l = new T.PointLight('#fff6ec', v * 0.35 * (this.o.rim ?? 1), 0, 2);
      l.position.set(x, y, z);
      s.add(l);
    }
    this.fx = new Sparks();
    s.add(this.fx);
    this.ro = new ResizeObserver(() => this.size());
    this.ro.observe(host);
    this.ro.observe(view);
    this.io = new IntersectionObserver(e => {
      this.seen = e.at(-1).isIntersecting;
      if (this.seen) this.wake();
    });
    this.io.observe(host);
    this.seen = true;
    this.size();
    this.wake();
  }
  add(...x) {
    this.scene.add(...x);
    return x[0];
  }
  on(f) {
    this.ticks.add(f);
    return () => this.ticks.delete(f);
  }
  /** Keeps every point in view, whatever the shape of the screen. dir is where the camera looks from. */
  frame(points, dir, pad = 0) {
    this.shot = { points: points.map(p => V3(...p)), dir: V3(...dir).normalize(), pad };
    this.aim();
  }
  box(w, h, d = 0, y = 0) {
    const o = [];
    for (const a of [-w / 2, w / 2])
      for (const b of [y - h / 2, y + h / 2]) for (const c of [-d / 2, d / 2]) o.push([a, b, c]);
    return o;
  }
  size() {
    if (this.dead || !this.ok) return;
    const a = this.host.getBoundingClientRect(),
      b = this.view.getBoundingClientRect();
    if (!a.width || !a.height) return;
    this.w = a.width;
    this.h = a.height;
    this.reg = { x: b.left - a.left, y: b.top - a.top, w: Math.max(20, b.width), h: Math.max(20, b.height) };
    const dpr = quality.dpr;
    if (this.cw !== this.w || this.ch !== this.h || this.dpr !== dpr) {
      this.cw = this.w;
      this.ch = this.h;
      this.dpr = dpr;
      R.setPixelRatio(dpr);
      R.setSize(this.w, this.h, false);
    }
    this.cam.aspect = this.w / this.h;
    this.aim();
    this.draw();
  }
  solve(points, dir, pad) {
    const at = V3();
    points.forEach(p => at.add(p));
    at.divideScalar(points.length);
    const c = this.cam;
    c.position.copy(at).add(dir);
    c.up.set(0, 1, 0);
    if (Math.abs(dir.y) > 0.995) c.up.set(0, 0, -1);
    c.lookAt(at);
    c.updateMatrixWorld();
    const q = c.quaternion.clone().invert(),
      L = points.map(p => p.clone().sub(at).applyQuaternion(q)),
      k = this.h / 2 / Math.tan((c.fov * Math.PI) / 360),
      W = this.reg.w * (1 - pad),
      H = this.reg.h * (1 - pad);
    let lo = 0.5,
      hi = 160,
      box;
    const see = d => {
      let a = 1e9,
        b = -1e9,
        e = 1e9,
        f = -1e9;
      for (const p of L) {
        const z = d - p.z;
        if (z < 0.15) return null;
        const x = (p.x / z) * k,
          y = (p.y / z) * k;
        a = Math.min(a, x);
        b = Math.max(b, x);
        e = Math.min(e, y);
        f = Math.max(f, y);
      }
      return [a, b, e, f];
    };
    for (let i = 0; i < 34; i++) {
      const d = (lo + hi) / 2,
        s = see(d);
      if (s && s[1] - s[0] <= W && s[3] - s[2] <= H) {
        hi = d;
        box = s;
      } else lo = d;
    }
    box ||= see(hi) || [0, 0, 0, 0];
    return {
      pos: at.clone().addScaledVector(dir, hi),
      quat: c.quaternion.clone(),
      ox: (box[0] + box[1]) / 2 - (this.reg.x + this.reg.w / 2 - this.w / 2),
      oy: -(box[2] + box[3]) / 2 - (this.reg.y + this.reg.h / 2 - this.h / 2),
    };
  }
  aim() {
    if (!this.shot || !this.w) return;
    this.put((this.pose = this.solve(this.shot.points, this.shot.dir, this.shot.pad)));
  }
  put(p) {
    const c = this.cam;
    c.position.copy(p.pos);
    c.quaternion.copy(p.quat);
    c.setViewOffset(this.w, this.h, p.ox, p.oy, this.w, this.h);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    this.pin();
  }
  /** Glides to a new framing. */
  async move(points, dir, ms = 600, pad = 0) {
    const a = this.pose;
    this.shot = { points: points.map(p => V3(...p)), dir: V3(...dir).normalize(), pad };
    if (!this.w || !a) return this.aim();
    const b = (this.pose = this.solve(this.shot.points, this.shot.dir, pad));
    this.put(a);
    await this.tween(
      ms,
      t =>
        this.put({
          pos: a.pos.clone().lerp(b.pos, t),
          quat: a.quat.clone().slerp(b.quat, t),
          ox: mix(a.ox, b.ox, t),
          oy: mix(a.oy, b.oy, t),
        }),
      ease.io,
    );
  }
  /** Screen position of a 3D point, in pixels inside the host. */
  px(v) {
    const p = v.clone().project(this.cam);
    return [((p.x + 1) / 2) * this.w, ((1 - p.y) / 2) * this.h];
  }
  /** Sticks an element to a 3D point. at can be a vector or a function that returns one. */
  label(el, at, o = {}) {
    el.classList.add('pin');
    this.host.append(el);
    const p = { el, at, o };
    this.pins.push(p);
    this.pin(p);
    p.drop = () => {
      el.remove();
      this.pins = this.pins.filter(q => q !== p);
    };
    return p;
  }
  /** Lays an element over a flat rectangle, so it can be tapped. */
  cover(el, a, b) {
    el.classList.add('pad');
    this.host.append(el);
    const p = { el, a, b };
    this.pins.push(p);
    this.pin(p);
    return p;
  }
  pin(one) {
    if (!this.w) return;
    for (const p of one ? [one] : this.pins) {
      if (p.a) {
        const A = this.px(p.a),
          B = this.px(p.b),
          s = p.el.style;
        s.left = Math.min(A[0], B[0]) + 'px';
        s.top = Math.min(A[1], B[1]) + 'px';
        s.width = Math.abs(B[0] - A[0]) + 'px';
        s.height = Math.abs(B[1] - A[1]) + 'px';
        continue;
      }
      const [x, y] = this.px(typeof p.at === 'function' ? p.at() : p.at),
        m = p.o.keep ? p.el.offsetWidth / 2 + 6 : 0,
        X = m ? clamp(x, m, Math.max(m, this.w - m)) : x;
      p.el.style.transform = `translate(${p.o.right ? '-100%' : '-50%'},-50%) translate(${X.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
  }
  tween(ms, f, e = ease.out3) {
    return new Promise(done => {
      if (this.dead) return done();
      ms = calm() ? 1 : ms * this.speed();
      const j = { t: 0, ms, f, e, done };
      this.jobs.add(j);
      f(e(0));
      if (!this.ok) {
        f(1);
        this.jobs.delete(j);
        done();
      }
      this.wake();
    });
  }
  wait(ms) {
    return this.tween(ms, () => {});
  }
  shake(v = 0.2) {
    if (!calm()) this.kick = Math.max(this.kick, v);
  }
  /** Gold coins thrown up and falling through the picture. */
  coins(n = 34, y = 0) {
    if (calm() || !this.ok) return;
    const p = this.pose?.pos || V3(0, 0, 10),
      look = V3(0, 0, -1).applyQuaternion(this.cam.quaternion),
      at = p.clone().addScaledVector(look, 7),
      up = V3(0, 1, 0).applyQuaternion(this.cam.quaternion),
      rt = V3(1, 0, 0).applyQuaternion(this.cam.quaternion),
      m = new Many(COIN(), COINM(), n, { cast: false }),
      l = Array.from({ length: n }, (_, i) => ({
        x: rand(-0.4, 0.4),
        y: -1.6 + y,
        z: rand(-1, 0.8),
        vx: rand(-2.4, 2.4),
        vy: rand(3.6, 6.8),
        r: rand(6),
        q: rand(6),
        w: rand(4, 13),
        d: i * 0.012,
        s: rand(0.13, 0.22),
      }));
    this.add(m);
    let t = 0;
    const v = V3(),
      off = this.on(dt => {
        t += dt;
        l.forEach((c, i) => {
          if (t < c.d) return;
          c.vy -= 9 * dt;
          c.x += c.vx * dt;
          c.y += c.vy * dt;
          c.r += c.w * dt;
          v.copy(at).addScaledVector(rt, c.x).addScaledVector(up, c.y).addScaledVector(look, -c.z);
          m.put(i, v.x, v.y, v.z, c.s, c.r, c.q, c.r * 0.6);
        });
        if (t > 2.6) {
          off();
          this.scene.remove(m);
          m.dispose();
        }
      });
  }
  wake() {
    if (!this.live && !this.dead && this.ok) {
      this.live = true;
      this.last = performance.now();
      this.raf = requestAnimationFrame(n => this.loop(n));
    }
  }
  loop(now) {
    if (this.dead) return;
    if (!this.seen && !this.jobs.size) {
      this.live = false;
      return;
    }
    this.raf = requestAnimationFrame(n => this.loop(n));
    this.calmFor = this.jobs.size || this.fx.l.length ? 0 : (this.calmFor || 0) + 1;
    if (this.calmFor > 240 && this.calmFor & 1) return; // half rate while nothing is happening, to save battery
    const dt = Math.min(0.05, (now - this.last) / 1000),
      real = Math.min(400, now - this.last);
    if (quality.watch(now - this.last, this.calmFor < 200)) {
      if (quality.level === 2) {
        this.key.shadow.mapSize.set(768, 768);
        this.key.shadow.map?.dispose();
        this.key.shadow.map = null;
      }
      this.size();
    }
    this.last = now;
    this.time += dt;
    for (const j of [...this.jobs]) {
      j.t += real;
      const t = Math.min(1, j.t / j.ms);
      j.f(j.e(t));
      if (t >= 1) {
        this.jobs.delete(j);
        j.done();
      }
    }
    for (const f of [...this.ticks]) f(dt, this.time);
    this.fx.step(dt, (this.h * this.dpr) / Math.tan((this.cam.fov * Math.PI) / 360) / 2);
    const k = this.kick;
    if (k > 0.002) {
      this.kick *= Math.exp(-7 * dt);
      this.cam.position.add(V3(rand(-k, k), rand(-k, k), 0).applyQuaternion(this.cam.quaternion));
      this.cam.updateMatrixWorld();
      this.draw();
      if (this.pose && !this.free) this.cam.position.copy(this.pose.pos);
    } else this.draw();
    if (this.follow) this.pin();
  }
  /** Stops drawing while another picture covers this one. Everything else carries on. */
  hide(on) {
    this.hidden = on;
    if (!on) this.draw();
  }
  draw() {
    if (this.ok && !this.dead && !this.hidden && this.w) R.render(this.scene, this.cam);
  }
  kill() {
    if (this.dead) return;
    this.dead = true;
    cancelAnimationFrame(this.raf);
    this.ro?.disconnect();
    this.io?.disconnect();
    const j = [...this.jobs];
    this.jobs.clear();
    j.forEach(x => x.done());
    if (!this.ok) return;
    R.domElement.remove();
    this.scene.traverse(o => {
      if (o.isInstancedMesh) o.dispose();
      if (o.geometry && !KEEP.has(o.geometry)) o.geometry.dispose();
      [o.material].flat().forEach(m => {
        if (!m || KEEP.has(m)) return;
        for (const k in m) if (m[k]?.isTexture && m[k] !== env && !KEEP.has(m[k])) m[k].dispose();
        m.dispose();
      });
    });
    this.key.shadow.map?.dispose();
    R.renderLists.dispose();
  }
}

// ---- shared coin ----
let coinG, coinM;
export const COIN = () =>
  (coinG ||= keep(
    lathe(
      [
        [0, 0.06],
        [0.78, 0.06],
        [0.82, 0.1],
        [0.95, 0.1],
        [1, 0.06],
        [1, -0.06],
        [0.95, -0.1],
        [0.82, -0.1],
        [0.78, -0.06],
        [0, -0.06],
      ],
      36,
    ),
  ));
export const COINM = () => (coinM ||= keep(gold({ emissive: '#d07f00', emissiveIntensity: 0.62, roughness: 0.24 })));
