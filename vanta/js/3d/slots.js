/* The reels. Symbols are flat pictures drawn by one small shader that also does the motion blur, the glow and the edges
   of the window, so forty of them cost very little. Positions are in cells, with the middle of the reels at 0,0. */
import { T, V3, TAU, rand, clamp, mix, ease, glow } from './kit.js';
import { calm } from '../ui.js';

const VERT =
  'varying vec2 v;varying float y;uniform float tall;void main(){v=vec2(uv.x,(uv.y-.5)*tall+.5);vec4 w=modelMatrix*vec4(position,1.);y=w.y;gl_Position=projectionMatrix*viewMatrix*w;}';
const FRAG = `varying vec2 v;varying float y;uniform sampler2D map;uniform float blur,lo,hi,lit,dim,a;
vec4 at(float o){vec2 p=vec2(v.x,v.y+o);if(p.y<0.||p.y>1.)return vec4(0.);vec4 c=texture2D(map,p);c.rgb*=c.a;return c;}
void main(){vec4 c;
if(blur<.02)c=at(0.);else{c=vec4(0.);for(int i=0;i<9;i++)c+=at((float(i)/8.-.5)*blur);c/=9.;}
c.rgb*=mix(1.,.34,dim);c.rgb+=c.rgb*lit*.55+vec3(1.)*lit*.16*c.a;
float e=smoothstep(lo,lo+.07,y)*(1.-smoothstep(hi-.07,hi,y));
gl_FragColor=c*a*e;}`;
const TALL = 1.7;
const geo = () => new T.PlaneGeometry(1, TALL);

/** `high` is how tall the window is, in cells. Reels can hold different numbers of symbols, which then share it. */
export function reels(S, { art, cols, rows, high = rows, size = 0.96, sfx, colour = '#ffcf7a' }) {
  const load = new T.TextureLoader();
  const maps = {};
  const loading = Object.entries(art).map(
    ([k, src]) =>
      new Promise(done => {
        maps[k] = load.load(src, done, undefined, done);
        maps[k].anisotropy = 4;
      }),
  );
  const g = geo();
  const lo = -high / 2;
  const hi = high / 2;
  let grid = [];
  const count = c => grid[c]?.length || rows;
  const X = c => c - (cols - 1) / 2;
  const Y = (r, c = 0) => hi - ((r + 0.5) * high) / count(c);
  const fit = c => size * Math.min(1.12, Math.max(0.3, (high / count(c)) * (count(c) > rows / 2 ? 1 : 0.9)));
  const cell = () => {
    const m = new T.Mesh(
      g,
      new T.ShaderMaterial({
        uniforms: {
          map: { value: null },
          blur: { value: 0 },
          lo: { value: lo },
          hi: { value: hi },
          lit: { value: 0 },
          dim: { value: 0 },
          a: { value: 1 },
          tall: { value: TALL },
        },
        vertexShader: VERT,
        fragmentShader: FRAG,
        transparent: true,
        depthWrite: false,
        depthTest: false,
        blending: T.NormalBlending,
        premultipliedAlpha: true,
      }),
    );
    m.base = size;
    m.scale.setScalar(size);
    m.renderOrder = 3;
    m.frustumCulled = false;
    m.u = m.material.uniforms;
    return S.add(m);
  };
  const show = (m, sym) => {
    m.sym = sym;
    m.u.map.value = maps[sym];
    m.visible = true;
  };
  // every reel keeps two spare cells, for what is sliding in and out of the window
  const reel = Array.from({ length: cols }, (_, c) =>
    Array.from({ length: rows + 2 }, () => {
      const m = cell();
      m.position.x = X(c);
      m.visible = false;
      return m;
    }),
  );
  const put = (c, r) => reel[c][r + 1];
  const rest = m => {
    m.u.blur.value = m.u.lit.value = m.u.dim.value = 0;
    m.u.a.value = 1;
    m.scale.setScalar(m.base);
    m.rotation.z = 0;
  };
  const set = g2 => {
    grid = g2.map(c => [...c]);
    grid.forEach((col, c) =>
      reel[c].forEach((m, i) => {
        const r = i - 1;
        m.base = fit(c);
        rest(m);
        m.visible = r >= 0 && r < col.length;
        m.position.set(X(c), Y(r, c), 0);
        if (m.visible) show(m, col[r]);
      }),
    );
  };

  // ---- the line that joins a win ----
  const ribbon = S.add(
    new T.Mesh(
      new T.BufferGeometry(),
      new T.ShaderMaterial({
        uniforms: { c: { value: new T.Color(colour) }, a: { value: 0 }, t: { value: 0 } },
        vertexShader:
          'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader:
          'varying vec2 v;uniform vec3 c;uniform float a,t;void main(){float d=abs(v.y*2.-1.);float k=exp(-d*d*7.)*.55+(1.-smoothstep(.10,.2,d));k*=smoothstep(0.,.05,t*1.1-v.x);gl_FragColor=vec4((c+vec3(.5)*(1.-smoothstep(.0,.16,d)))*k*a,0.);}',
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: T.AdditiveBlending,
        premultipliedAlpha: true,
      }),
    ),
  );
  ribbon.renderOrder = 2;
  ribbon.frustumCulled = false;
  const along = rowsOf => {
    const p = rowsOf.map((r, c) => [X(c), Y(r)]);
    p.unshift([p[0][0] - 0.52, p[0][1]]);
    p.push([p.at(-1)[0] + 0.52, p.at(-1)[1]]);
    const v = [];
    const uv = [];
    const ix = [];
    const W = 0.13;
    p.forEach(([x, y], i) => {
      const a = p[Math.max(0, i - 1)];
      const b = p[Math.min(p.length - 1, i + 1)];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / len;
      const ny = (b[0] - a[0]) / len;
      v.push(x + nx * W, y + ny * W, 0, x - nx * W, y - ny * W, 0);
      uv.push(i / (p.length - 1), 1, i / (p.length - 1), 0);
      if (i) ix.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    });
    ribbon.geometry.dispose();
    ribbon.geometry = new T.BufferGeometry();
    ribbon.geometry.setAttribute('position', new T.Float32BufferAttribute(v, 3));
    ribbon.geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    ribbon.geometry.setIndex(ix);
  };

  const all = f => reel.forEach((col, c) => col.forEach((m, i) => f(m, c, i - 1)));
  let shine = [];
  let beat = 0;
  const off = S.on(dt => {
    if (!shine.length || calm()) return;
    beat += dt;
    const k = 0.5 + 0.5 * Math.sin(beat * 7);
    for (const m of shine) {
      m.scale.setScalar(m.base * (1.05 + 0.05 * k));
      m.u.lit.value = 0.25 + 0.45 * k;
    }
  });
  const calmDown = () => {
    shine = [];
    ribbon.material.uniforms.a.value = 0;
    all(m => {
      m.u.dim.value = m.u.lit.value = 0;
      m.scale.setScalar(m.base);
    });
  };
  const halo = Array.from({ length: cols }, (_, c) => {
    const h = S.add(glow(colour, 1, 0));
    h.scale.set(1.9, high * 1.5, 1);
    h.position.set(X(c), 0, -0.1);
    h.renderOrder = 1;
    return h;
  });

  S.frame(
    [
      [-cols / 2, lo, 0],
      [cols / 2, lo, 0],
      [-cols / 2, hi, 0],
      [cols / 2, hi, 0],
    ],
    [0, 0, 1],
    0,
  );

  return {
    ready: Promise.all(loading),
    set,
    X,
    Y,
    get grid() {
      return grid;
    },
    /** Spins the reels to a new screen. `strips` are the real reels, so what flies past is what is really on them. */
    async spin(next, { strips, only = null, slow = () => false, landed } = {}) {
      calmDown();
      let hold = 0;
      const landing = [];
      const run = c => {
        const from = grid[c];
        const long = hold;
        const n = 13 + c * 4 + long * 16;
        const strip = strips[c];
        const at = (Math.random() * strip.length) | 0;
        // read from the bottom up: the new screen, what flies past, then the old one
        const roll = [
          ...next[c],
          ...Array.from({ length: n - rows }, (_, i) => strip[(at + i) % strip.length]),
          ...from,
        ];
        const col = reel[c];
        let was = 0;
        const draw = t => {
          const p = n * (1 - t); // how many cells are still to pass
          const top = Math.floor(p) - 1;
          const speed = Math.abs(p - was);
          was = p;
          col.forEach((m, i) => {
            const k = top + i;
            const sym = roll[k];
            m.visible = !!sym;
            if (!sym) return;
            show(m, sym);
            m.position.y = Y(k - p);
            m.u.blur.value = calm() ? 0 : clamp((speed - 0.12) * 0.9, 0, 0.62);
          });
        };
        was = n;
        const settle = t => {
          // up to speed, along, and down with a little give at the end
          const a = 0.14;
          const q = t < a ? (t * t) / (2 * a) : t - a / 2;
          const w = q / (1 - a / 2);
          return w < 0.62
            ? w * 1.18
            : mix(0.7316, 1, 1 - (1 - (w - 0.62) / 0.38) ** 3) + Math.sin(((w - 0.62) / 0.38) * Math.PI) * 0.012;
        };
        return S.tween(820 + c * 190 + long * 900, draw, settle).then(() => {
          grid[c] = [...next[c]];
          col.forEach((m, i) => {
            const r = i - 1;
            rest(m);
            m.visible = r >= 0 && r < rows;
            m.position.y = Y(r);
            if (m.visible) show(m, grid[c][r]);
          });
          halo[c].set(0);
          sfx('land', 1);
          landed?.(c);
        });
      };
      for (let c = 0; c < cols; c++) {
        if (only !== null && c !== only) continue;
        if (slow(c)) {
          // enough is already showing for a feature: the reels still to stop take longer, and light up
          await Promise.all(landing);
          hold = 1;
          halo[c].set(0.9);
          await run(c);
          hold = 0;
          continue;
        }
        landing.push(run(c));
      }
      await Promise.all(landing);
    },
    /** Lights the cells of a win and quietens the rest. */
    async light(cells, { line, burst = true } = {}) {
      const on = new Set(cells.map(([c, r]) => put(c, r)));
      all(m => {
        m.u.dim.value = on.has(m) ? 0 : 0.75;
        if (!on.has(m)) {
          m.u.lit.value = 0;
          m.scale.setScalar(m.base);
        }
        m.renderOrder = on.has(m) ? 4 : 3;
      });
      shine = [...on];
      beat = 0;
      if (calm()) shine.forEach(m => (m.u.lit.value = 0.3));
      if (burst)
        for (const m of on)
          S.fx.burst(m.position, 5, {
            colors: [colour, '#fff'],
            speed: 1.6,
            gravity: 0.6,
            life: 0.7,
            size: 0.09,
            box: 0.3,
          });
      if (line) {
        along(line);
        const u = ribbon.material.uniforms;
        u.a.value = 0.9;
        await S.tween(320, t => (u.t.value = t), ease.out2);
      } else ribbon.material.uniforms.a.value = 0;
    },
    clear: calmDown,
    /** Falling symbols: what won sinks away, what is left drops, and new ones follow. */
    async fall(gone, fresh, tint) {
      const dead = gone.map(([c, r]) => put(c, r));
      shine = [];
      all(m => (m.u.dim.value = 0));
      for (const m of dead)
        S.fx.burst(m.position, 9, {
          colors: [tint, '#fff'],
          speed: 2.4,
          gravity: -1.2,
          life: 0.8,
          size: 0.13,
          box: 0.25,
        });
      sfx('gem', Math.min(11, 1 + gone.length / 3));
      await S.tween(
        230,
        t =>
          dead.forEach(m => {
            m.scale.setScalar(m.base * (1 + 0.35 * t));
            m.u.a.value = 1 - t;
            m.u.lit.value = 1 - t;
          }),
        ease.out2,
      );
      const drops = [];
      for (let c = 0; c < cols; c++) {
        const lost = new Set(gone.filter(x => x[0] === c).map(x => x[1]));
        if (!lost.size) continue;
        const stay = grid[c].map((sym, r) => ({ sym, r })).filter(x => !lost.has(x.r));
        const n = lost.size;
        const col = [
          ...fresh[c].map((sym, i) => ({ sym, y: Y(i - n, c) + 0.25 * (n - i) })),
          ...stay.map(x => ({ sym: x.sym, y: Y(x.r, c) })),
        ];
        grid[c] = col.map(x => x.sym);
        col.forEach((x, r) => {
          const m = put(c, r);
          rest(m);
          show(m, x.sym);
          m.position.y = x.y;
          const to = Y(r, c);
          if (Math.abs(to - x.y) > 0.01) drops.push([m, x.y, to, c]);
        });
      }
      await Promise.all(
        drops.map(([m, a, b, c]) =>
          S.tween(
            300 + (a - b) * 45 + c * 22,
            t => (m.position.y = mix(a, b, t)),
            t => (t < 0.72 ? (t / 0.72) ** 2 : 1 - Math.sin(((t - 0.72) / 0.28) * Math.PI) * 0.03),
          ),
        ),
      );
      sfx('land', 1);
    },
    /** A whole new screen, dropped in from above. */
    async drop(next) {
      calmDown();
      if (grid.length)
        await Promise.all(
          reel.map((col, c) =>
            S.tween(
              220 + c * 30,
              t =>
                col.forEach((m, i) => {
                  if (i > 0 && i <= count(c)) m.position.y = Y(i - 1, c) - t * (high + 0.6);
                }),
              ease.in2,
            ),
          ),
        );
      set(next);
      all(m => (m.position.y += high + 1));
      await Promise.all(
        reel.map((col, c) =>
          S.tween(
            430 + c * 55,
            t => col.forEach((m, i) => (m.position.y = Y(i - 1, c) + (high + 1 + (count(c) - i) * 0.25) * (1 - t))),
            t => (t < 0.8 ? (t / 0.8) ** 2 : 1 - Math.sin(((t - 0.8) / 0.2) * Math.PI) * 0.015),
          ).then(() => {
            col.forEach((m, i) => (m.position.y = Y(i - 1, c)));
            sfx('land', 1);
          }),
        ),
      );
    },
    at: (c, r) => V3(X(c), Y(r, c), 0),
    /** Locks some cells and puts everything else away. */
    async lock(cells) {
      calmDown();
      const on = new Set(cells.map(([c, r]) => put(c, r)));
      const off = [];
      all((m, c, r) => r >= 0 && r < rows && !on.has(m) && off.push(m));
      await S.tween(380, t =>
        off.forEach(m => {
          m.u.a.value = 1 - t;
          m.scale.setScalar(m.base * (1 - 0.3 * t));
        }),
      );
      off.forEach(m => (m.visible = false));
    },
    /** One go at the open cells: they blur past, then most come up empty and some land. add: [[column, row, symbol]] */
    async respin(open, add, passing) {
      const land = new Map(add.map(([c, r, sym]) => [put(c, r), sym]));
      const cells = open.map(([c, r]) => [put(c, r), c, r, Math.random()]);
      for (const [m] of cells) {
        rest(m);
        m.visible = true;
        m.u.a.value = 0.5;
        m.u.blur.value = calm() ? 0 : 0.6;
      }
      const t0 = cells.map(() => -1);
      await S.tween(
        720,
        t =>
          cells.forEach(([m, c, r, q], i) => {
            const at = Math.floor(t * 11 + q * 5);
            if (at !== t0[i]) show(m, passing[(t0[i] = at) % passing.length]);
            m.position.y = Y(r, c) + (0.5 - ((t * 11 + q * 5) % 1)) * 0.25;
            m.u.a.value = 0.5 * (1 - Math.max(0, t - 0.75) * 4);
          }),
        t => t,
      );
      for (const [m, c, r] of cells) {
        m.position.y = Y(r, c);
        m.visible = land.has(m);
        rest(m);
        if (m.visible) {
          show(m, land.get(m));
          grid[c][r] = land.get(m);
        }
      }
      if (!add.length) return;
      sfx('land', 1);
      for (const [c, r] of add)
        S.fx.burst(V3(X(c), Y(r, c), 0), 16, {
          colors: [colour, '#fff'],
          speed: 2.6,
          gravity: 1.5,
          life: 0.8,
          size: 0.11,
          box: 0.3,
        });
      const m = [...land.keys()];
      await S.tween(300, t => m.forEach(x => x.scale.setScalar(x.base * (1 + 0.45 * (1 - t) ** 2))));
    },
    pulse(c, r) {
      const m = put(c, r);
      return S.tween(420, t => {
        m.scale.setScalar(m.base * (1 + 0.28 * Math.sin(t * Math.PI)));
        m.u.lit.value = Math.sin(t * Math.PI) * 0.8;
      });
    },
    bubbles(n = 14, tint = '#9fe8ff') {
      for (let i = 0; i < n; i++)
        S.fx.burst(V3(rand(-cols / 2, cols / 2), lo, 0), 1, {
          colors: [tint],
          speed: 0.4,
          dir: [0, rand(1, 3), 0],
          gravity: -0.8,
          life: 2.2,
          size: 0.09,
        });
    },
    kill: off,
    /** Things that drift across the front of the reels: petals, embers, dust. */
    drift(n, { colors, up = false, size: k = 0.1, side = 0.5, life = 4 }) {
      for (let i = 0; i < n; i++)
        S.fx.burst(V3(rand(-cols * 0.75, cols * 0.75), up ? lo - 0.4 : hi + 0.4, 0.2), 1, {
          colors,
          speed: 0.25,
          dir: [rand(-side, side), up ? rand(0.6, 1.8) : rand(-1.6, -0.7), 0],
          gravity: 0,
          life,
          size: k * rand(0.6, 1.4),
        });
    },
    TAU,
  };
}
