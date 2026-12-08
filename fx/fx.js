// pnlpro.fit 3D scroll effect, shared by every page (homepage, encyclopedia, blog, app).
//
// A fixed WebGL canvas behind the page draws a cloud of particles. Any element
// with a data-fx attribute declares the shape the cloud should form while that
// element is in the middle of the screen; scrolling between elements morphs the
// cloud from one shape to the next, scattering it on the way.
//
//   <section data-fx="candles" data-fx-side="right" data-fx-label="Markets">
//
// Shapes: logo, candles, book, network, globe, shield, ring, wave, cloud, text:<WORD>
// data-fx-side: left | right | center (default center), where the shape sits.
// data-fx-label: adds the section to the numbered index rail (when <body data-fx-rail>).
// <body data-fx-dim="0.35">: fainter particles for reading pages.
// <div data-ticker>: filled with live crypto prices.
//
// Respects prefers-reduced-motion (no morph animation, no smooth scroll) and
// stays off when WebGL is unavailable.
import Lenis from 'lenis';

(() => {
  if (window.__pnlFx) return;
  window.__pnlFx = true;

  // Pages prerendered with this script already running contain a snapshot of
  // its canvas, rail and ticker. Remove them so this run starts clean.
  document.querySelectorAll('canvas.pnl-fx, nav.pnl-rail').forEach((el) => el.remove());
  document.querySelectorAll('.pnl-ticker').forEach((el) => { el.classList.remove('pnl-ticker'); el.innerHTML = ''; });

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const small = matchMedia('(max-width: 768px)').matches;
  const N = small ? 6000 : 14000;
  const ACCENT = '#2be88c';

  // ------------------------------------------------------------ shapes ----
  const rnd = (a = -1, b = 1) => a + Math.random() * (b - a);
  const out = () => new Float32Array(N * 3);

  function fromPoints2D(pts, depth = 0.12, scale = 1) {
    const a = out();
    for (let i = 0; i < N; i++) {
      const p = pts[(Math.random() * pts.length) | 0];
      a[i * 3] = (p[0] + rnd(-0.004, 0.004)) * scale;
      a[i * 3 + 1] = (p[1] + rnd(-0.004, 0.004)) * scale;
      a[i * 3 + 2] = rnd(-depth, depth);
    }
    return a;
  }

  // Sample filled pixels of something drawn on a canvas into points in [-1.6, 1.6].
  function sampleCanvas(draw, w = 400, h = 200, span = 3.2) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    draw(g, w, h);
    const d = g.getImageData(0, 0, w, h).data;
    const pts = [];
    for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (d[(y * w + x) * 4 + 3] > 128) pts.push([((x / w) - 0.5) * span, (0.5 - y / h) * span * (h / w)]);
    return pts;
  }

  const shapes = {
    cloud() {
      const a = out();
      for (let i = 0; i < N; i++) {
        const r = 2.2 * Math.cbrt(Math.random());
        const t = rnd(0, Math.PI * 2), u = Math.acos(rnd());
        a[i * 3] = r * Math.sin(u) * Math.cos(t) * 1.4;
        a[i * 3 + 1] = r * Math.cos(u) * 0.8;
        a[i * 3 + 2] = r * Math.sin(u) * Math.sin(t) * 0.8;
      }
      return a;
    },
    globe() {
      const a = out();
      for (let i = 0; i < N; i++) {
        const lat = Math.random() < 0.5;
        const k = (Math.random() * 12) | 0;
        let th, ph;
        if (lat) { ph = (k / 12) * Math.PI; th = rnd(0, Math.PI * 2); } else { th = (k / 12) * Math.PI * 2; ph = rnd(0, Math.PI); }
        const r = 1.35 + rnd(-0.01, 0.01);
        a[i * 3] = r * Math.sin(ph) * Math.cos(th);
        a[i * 3 + 1] = r * Math.cos(ph);
        a[i * 3 + 2] = r * Math.sin(ph) * Math.sin(th);
      }
      return a;
    },
    ring() {
      const a = out();
      for (let i = 0; i < N; i++) {
        const t = rnd(0, Math.PI * 2), p = rnd(0, Math.PI * 2);
        const R = 1.15, r = 0.32 * Math.sqrt(Math.random());
        a[i * 3] = (R + r * Math.cos(p)) * Math.cos(t);
        a[i * 3 + 1] = (R + r * Math.cos(p)) * Math.sin(t);
        a[i * 3 + 2] = r * Math.sin(p);
      }
      return a;
    },
    wave() {
      const a = out();
      for (let i = 0; i < N; i++) {
        const x = rnd(-2.6, 2.6), z = rnd(-1.6, 1.6);
        a[i * 3] = x;
        a[i * 3 + 1] = 0.28 * Math.sin(x * 1.6) * Math.cos(z * 1.3) - 0.2;
        a[i * 3 + 2] = z;
      }
      return a;
    },
    candles() {
      // A random-walk candlestick chart: bodies are filled boxes, wicks are lines.
      const n = 16, cs = [];
      let p = 0;
      for (let k = 0; k < n; k++) {
        const o = p, c = p + rnd(-0.35, 0.42);
        cs.push({ o, c, hi: Math.max(o, c) + rnd(0.05, 0.22), lo: Math.min(o, c) - rnd(0.05, 0.22) });
        p = c;
      }
      const lo = Math.min(...cs.map((x) => x.lo)), hi = Math.max(...cs.map((x) => x.hi));
      const sy = (v) => ((v - lo) / (hi - lo) - 0.5) * 2.2;
      const a = out();
      for (let i = 0; i < N; i++) {
        const k = (Math.random() * n) | 0, c = cs[k];
        const x = ((k + 0.5) / n - 0.5) * 3.4;
        if (Math.random() < 0.8) {
          a[i * 3] = x + rnd(-0.065, 0.065);
          a[i * 3 + 1] = sy(rnd(Math.min(c.o, c.c), Math.max(c.o, c.c) + 0.01));
          a[i * 3 + 2] = rnd(-0.065, 0.065);
        } else {
          a[i * 3] = x + rnd(-0.006, 0.006);
          a[i * 3 + 1] = sy(rnd(c.lo, c.hi));
          a[i * 3 + 2] = rnd(-0.006, 0.006);
        }
      }
      return a;
    },
    book() {
      // An open book seen from the front: two pages curving up from the spine, with depth.
      const a = out();
      for (let i = 0; i < N; i++) {
        const side = Math.random() < 0.5 ? -1 : 1;
        const u = Math.random(), v = rnd(-1, 1);
        const edge = Math.random() < 0.12; // denser page edges and spine
        const uu = edge ? (Math.random() < 0.5 ? 0.02 : 0.99) : u;
        a[i * 3] = side * (0.04 + uu * 1.1);
        a[i * 3 + 1] = 0.5 * Math.sin(uu * Math.PI * 0.55) - 0.1 - (Math.random() < 0.2 ? Math.random() * 0.1 : 0);
        a[i * 3 + 2] = v * 0.8;
      }
      return a;
    },
    network() {
      const nodes = [];
      for (let k = 0; k < 46; k++) {
        const t = rnd(0, Math.PI * 2), ph = Math.acos(rnd()), r = 1.25 * (0.75 + 0.25 * Math.random());
        nodes.push([r * Math.sin(ph) * Math.cos(t) * 1.25, r * Math.cos(ph), r * Math.sin(ph) * Math.sin(t)]);
      }
      const edges = [];
      nodes.forEach((n, i) => {
        nodes.map((m, j) => [j, Math.hypot(n[0] - m[0], n[1] - m[1], n[2] - m[2])]).filter(([j]) => j !== i).sort((x, y) => x[1] - y[1]).slice(0, 3).forEach(([j]) => edges.push([i, j]));
      });
      const a = out();
      for (let i = 0; i < N; i++) {
        if (Math.random() < 0.35) {
          const n = nodes[(Math.random() * nodes.length) | 0], r = 0.06 * Math.cbrt(Math.random());
          a[i * 3] = n[0] + rnd(-r, r); a[i * 3 + 1] = n[1] + rnd(-r, r); a[i * 3 + 2] = n[2] + rnd(-r, r);
        } else {
          const [p, q] = edges[(Math.random() * edges.length) | 0], t = Math.random();
          for (let d = 0; d < 3; d++) a[i * 3 + d] = nodes[p][d] + (nodes[q][d] - nodes[p][d]) * t + rnd(-0.008, 0.008);
        }
      }
      return a;
    },
    shield() {
      const pts = sampleCanvas((g, w, h) => {
        g.fillStyle = '#fff';
        g.beginPath();
        const cx = w / 2, top = h * 0.06, bot = h * 0.95, hw = h * 0.42;
        g.moveTo(cx, top);
        g.quadraticCurveTo(cx + hw * 0.6, top + h * 0.1, cx + hw, top + h * 0.12);
        g.lineTo(cx + hw * 0.95, h * 0.5);
        g.quadraticCurveTo(cx + hw * 0.7, h * 0.82, cx, bot);
        g.quadraticCurveTo(cx - hw * 0.7, h * 0.82, cx - hw * 0.95, h * 0.5);
        g.lineTo(cx - hw, top + h * 0.12);
        g.quadraticCurveTo(cx - hw * 0.6, top + h * 0.1, cx, top);
        g.fill();
        g.globalCompositeOperation = 'destination-out';
        g.lineWidth = h * 0.07;
        g.beginPath();
        g.moveTo(cx - hw * 0.42, h * 0.5);
        g.lineTo(cx - hw * 0.08, h * 0.66);
        g.lineTo(cx + hw * 0.5, h * 0.32);
        g.stroke();
      }, 400, 400, 2.6);
      return fromPoints2D(pts, 0.1);
    },
    text(word) {
      const pts = sampleCanvas((g, w, h) => {
        g.fillStyle = '#fff';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        let size = h * 0.8;
        g.font = `900 ${size}px Archivo, Inter, Arial, sans-serif`;
        while (g.measureText(word).width > w * 0.92 && size > 10) { size -= 4; g.font = `900 ${size}px Archivo, Inter, Arial, sans-serif`; }
        g.fillText(word, w / 2, h / 2);
      }, 600, 240, 3.6);
      return pts.length ? fromPoints2D(pts, 0.14) : shapes.cloud();
    },
    logo() {
      return logoPts ? fromPoints2D(logoPts, 0.16) : shapes.text('PnL');
    },
  };

  // The logo is an image; sample it once it loads.
  let logoPts = null;
  let current = null;
  let morphTo = () => {};
  const logoImg = new Image();
  logoImg.onload = () => {
    logoPts = sampleCanvas((g, w, h) => {
      const s = Math.min(w, h) * 0.9;
      g.drawImage(logoImg, (w - s) / 2, (h - s) / 2, s, s);
    }, 300, 300, 2.7);
    cache.delete('logo');
    if (current === 'logo') morphTo('logo', true);
  };
  logoImg.src = '/logo-mark.png';

  const cache = new Map();
  function shape(name) {
    if (!cache.has(name)) {
      const [kind, arg] = name.split(':');
      const fn = shapes[kind];
      cache.set(name, fn ? fn(arg) : shapes.cloud());
    }
    return cache.get(name);
  }

  // ------------------------------------------------------------- WebGL ----
  // Raw WebGL (no 3D library): one point cloud, one shader, a few kilobytes.
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { alpha: true, antialias: false, premultipliedAlpha: true });
  if (!gl) return; // no WebGL: the page simply has no particles
  canvas.setAttribute('aria-hidden', 'true');
  canvas.className = 'pnl-fx';
  Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', zIndex: '-1', pointerEvents: 'none' });
  document.body.prepend(canvas);
  const DPR = Math.min(devicePixelRatio || 1, small ? 1.25 : 1.75);

  const VS = `
    attribute vec3 aFrom, aTo, aSeed;
    uniform mat4 uMV, uP;
    uniform float uProgress, uScatter, uTime, uSize, uPixel;
    varying float vGlow, vFade;
    void main() {
      float e = uProgress * uProgress * (3.0 - 2.0 * uProgress);
      vec3 p = mix(aFrom, aTo, e);
      float burst = sin(uProgress * 3.14159);
      p += (aSeed - 0.5) * (burst * 2.2 + uScatter);
      p += 0.025 * vec3(sin(uTime * 0.7 + aSeed.x * 40.0), cos(uTime * 0.6 + aSeed.y * 40.0), sin(uTime * 0.5 + aSeed.z * 40.0));
      vec4 mv = uMV * vec4(p, 1.0);
      gl_PointSize = uSize * (0.35 + aSeed.x * 0.9) * uPixel / -mv.z;
      gl_Position = uP * mv;
      vGlow = step(0.92, aSeed.y);
      vFade = 0.55 + 0.45 * aSeed.z;
    }`;
  const FS = `
    precision mediump float;
    uniform vec3 uBase, uAccent;
    uniform float uOpacity;
    varying float vGlow, vFade;
    void main() {
      vec2 c = gl_PointCoord - 0.5;
      float d = length(c);
      if (d > 0.5) discard;
      float a = 1.0 - smoothstep(0.0, 0.5, d);
      float alpha = a * uOpacity * vFade * (0.55 + vGlow * 0.9);
      gl_FragColor = vec4(mix(uBase, uAccent, vGlow) * alpha, alpha);
    }`;
  const compile = (type, src) => { const sh = gl.createShader(type); gl.shaderSource(sh, src); gl.compileShader(sh); return sh; };
  const prog = gl.createProgram();
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.remove(); return; }
  gl.useProgram(prog);
  const U = {};
  for (const n of ['uMV', 'uP', 'uProgress', 'uScatter', 'uTime', 'uSize', 'uPixel', 'uBase', 'uAccent', 'uOpacity']) U[n] = gl.getUniformLocation(prog, n);

  const from = new Float32Array(N * 3), to = new Float32Array(N * 3), seed = new Float32Array(N * 3);
  for (let i = 0; i < N * 3; i++) seed[i] = Math.random();
  const buf = (data, name, usage) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    const loc = gl.getAttribLocation(prog, name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
    return b;
  };
  const bFrom = buf(from, 'aFrom', gl.DYNAMIC_DRAW);
  const bTo = buf(to, 'aTo', gl.DYNAMIC_DRAW);
  buf(seed, 'aSeed', gl.STATIC_DRAW);
  const upload = () => {
    gl.bindBuffer(gl.ARRAY_BUFFER, bFrom); gl.bufferSubData(gl.ARRAY_BUFFER, 0, from);
    gl.bindBuffer(gl.ARRAY_BUFFER, bTo); gl.bufferSubData(gl.ARRAY_BUFFER, 0, to);
  };

  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const dim = parseFloat(document.body.dataset.fxDim || '1') || 1;
  gl.uniform3fv(U.uBase, hex('#d9dee5'));
  gl.uniform3fv(U.uAccent, hex(ACCENT));
  gl.uniform1f(U.uOpacity, 0.85 * dim * (small ? 0.6 : 1));
  gl.uniform1f(U.uSize, small ? 26 : 22);
  gl.uniform1f(U.uPixel, DPR);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE); // additive, premultiplied colour
  gl.disable(gl.DEPTH_TEST);

  // Column-major 4x4 matrices.
  const perspective = (fovy, aspect, near, far) => {
    const f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  };
  const modelView = (rx, ry, tx, tz) => {
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry);
    // T(tx,0,tz) * Rx(rx) * Ry(ry)
    return new Float32Array([cy, sx * sy, -cx * sy, 0, 0, cx, sx, 0, sy, -sx * cy, cx * cy, 0, tx, 0, tz, 1]);
  };
  let aspect = 1;

  // ------------------------------------------------------------- morph ----
  let side = 0, sideTarget = 0;
  let progress = 1, start = 0;
  const DURATION = reduce ? 0 : 1300;

  function snapshot() {
    // Where every particle is right now (without the burst), to morph onward from.
    const e = progress * progress * (3 - 2 * progress);
    for (let i = 0; i < N * 3; i++) from[i] = from[i] + (to[i] - from[i]) * e;
  }

  morphTo = function (name, force = false) {
    if (name === current && !force) return;
    current = name;
    snapshot();
    to.set(shape(name));
    upload();
    progress = DURATION ? 0 : 1;
    start = performance.now();
  };

  // Initial shape, formed from a wide cloud.
  from.set(shapes.cloud());
  to.set(from);
  upload();

  // --------------------------------------------------- sections & scroll ----
  let sections = [];
  const sideOf = (el) => ({ left: -1, right: 1 }[el.dataset.fxSide] ?? 0);
  function scan() {
    findTicker();
    sections = [...document.querySelectorAll('[data-fx]')];
    buildRail();
    pick();
  }
  function pick() {
    if (!sections.length) { if (!current) morphTo('cloud'); return; }
    const mid = innerHeight * 0.5;
    let best = sections[0], bestD = Infinity;
    for (const el of sections) {
      const r = el.getBoundingClientRect();
      if (r.height === 0) continue;
      const d = r.top <= mid && r.bottom >= mid ? 0 : Math.min(Math.abs(r.top - mid), Math.abs(r.bottom - mid));
      if (d < bestD) { bestD = d; best = el; }
    }
    sideTarget = small ? 0 : sideOf(best);
    morphTo(best.dataset.fx || 'cloud');
    updateRail(best);
  }

  let lenis = null;
  if (!reduce) {
    lenis = new Lenis({ anchors: { offset: -80 }, lerp: 0.1, wheelMultiplier: 0.9 });
    const style = document.createElement('style');
    style.textContent = 'html.lenis,html.lenis body{height:auto}.lenis.lenis-smooth{scroll-behavior:auto!important}.lenis.lenis-stopped{overflow:hidden}';
    document.head.appendChild(style);
  }

  let scrollVel = 0;
  addEventListener('scroll', () => pick(), { passive: true });
  addEventListener('resize', resize);
  let mo;
  const rescan = () => { clearTimeout(mo); mo = setTimeout(scan, 120); };
  new MutationObserver(rescan).observe(document.body, { childList: true, subtree: true });

  let mx = 0, my = 0;
  addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; }, { passive: true });

  // ------------------------------------------------------------- rail ----
  let rail = null;
  function buildRail() {
    if (!document.body.hasAttribute('data-fx-rail')) return;
    const labelled = sections.filter((s) => s.dataset.fxLabel);
    if (!labelled.length) return;
    if (!rail) {
      rail = document.createElement('nav');
      rail.className = 'pnl-rail';
      rail.setAttribute('aria-label', 'Sections');
      document.body.appendChild(rail);
    }
    rail.innerHTML = labelled
      .map((s, i) => `<a href="#" data-i="${i}"><span class="n">${String(i + 1).padStart(2, '0')}</span><span class="l">${s.dataset.fxLabel.replace(/[<>&]/g, '')}</span></a>`)
      .join('');
    rail.querySelectorAll('a').forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      const el = labelled[+a.dataset.i];
      if (lenis) lenis.scrollTo(el, { offset: -70 }); else el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    }));
  }
  function updateRail(active) {
    if (!rail) return;
    const labelled = sections.filter((s) => s.dataset.fxLabel);
    rail.querySelectorAll('a').forEach((a, i) => a.classList.toggle('on', labelled[i] === active));
  }
  const railCss = document.createElement('style');
  railCss.textContent = `.pnl-rail{position:fixed;right:22px;top:50%;transform:translateY(-50%);z-index:30;display:flex;flex-direction:column;gap:10px;font:600 10px/1 'JetBrains Mono',ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase}
.pnl-rail a{position:relative;display:block;text-align:right;color:rgba(255,255,255,.32);text-decoration:none}
.pnl-rail a .l{position:absolute;right:calc(100% + 10px);top:0;white-space:nowrap;opacity:0;transform:translateX(6px);transition:all .25s}
.pnl-rail a:hover .l,.pnl-rail a.on .l{opacity:1;transform:none}
.pnl-rail a.on{color:${ACCENT}}
.pnl-rail a.on .n::after{content:' ◆'}
@media (max-width:1100px){.pnl-rail{display:none}}`;
  document.head.appendChild(railCss);

  // ----------------------------------------------------------- ticker ----
  // The page (React) may replace the ticker element after we attach; follow it.
  let tickerEl = null, tickerStarted = false, tickerRender = () => {};
  function findTicker() {
    const el = document.querySelector('[data-ticker]');
    if (!el || el === tickerEl) return;
    tickerEl = el;
    el.classList.add('pnl-ticker');
    if (!tickerStarted) { tickerStarted = true; ticker(); } else tickerRender();
  }
  function ticker() {
    const syms = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'ADA', 'AVAX', 'LINK', 'TON', 'SUI', 'PEPE'];
    const last = {};
    const css = document.createElement('style');
    css.textContent = `.pnl-ticker{overflow:hidden;white-space:nowrap;border-bottom:1px solid rgba(255,255,255,.07);background:rgba(8,8,10,.72);backdrop-filter:blur(10px);font:600 11px/1 'JetBrains Mono',ui-monospace,monospace;letter-spacing:.04em;color:rgba(255,255,255,.55);height:30px;display:flex;align-items:center}
.pnl-ticker .tr{display:inline-flex;gap:34px;padding-left:34px;animation:pnl-tk 60s linear infinite}
.pnl-ticker b{color:#f2f2f4;font-weight:600;margin-left:8px}.pnl-ticker .up{color:${ACCENT}}.pnl-ticker .dn{color:#ff6b7a}
.pnl-ticker .live{color:${ACCENT};padding:0 14px;border-right:1px solid rgba(255,255,255,.08);flex-shrink:0}
@keyframes pnl-tk{to{transform:translateX(-50%)}}
@media (prefers-reduced-motion:reduce){.pnl-ticker .tr{animation:none}}`;
    document.head.appendChild(css);
    const render = () => {
      const el = tickerEl;
      if (!el) return;
      const items = syms.map((s) => {
        const d = last[s];
        if (!d) return `<span>${s}<b>…</b></span>`;
        const up = d.c >= d.o;
        const px = d.c >= 100 ? d.c.toLocaleString('en-US', { maximumFractionDigits: 1 }) : d.c >= 1 ? d.c.toFixed(3) : d.c.toPrecision(4);
        return `<span>${s}<b>${px}</b> <i class="${up ? 'up' : 'dn'}">${up ? '▲' : '▼'} ${(((d.c - d.o) / d.o) * 100).toFixed(2)}%</i></span>`;
      }).join('');
      el.innerHTML = `<span class="live">● LIVE</span><div class="tr">${items}${items}</div>`;
    };
    tickerRender = render;
    render();
    let dirty = false;
    const streams = syms.map((s) => (s === 'PEPE' ? 'pepeusdt' : s.toLowerCase() + 'usdt') + '@miniTicker').join('/');
    const connect = () => {
      const ws = new WebSocket(`wss://data-stream.binance.vision/stream?streams=${streams}`);
      ws.onmessage = (m) => {
        try {
          const d = JSON.parse(m.data).data;
          const s = d.s.replace('USDT', '');
          last[s] = { c: +d.c, o: +d.o };
          dirty = true;
        } catch { /* ignore */ }
      };
      ws.onclose = () => setTimeout(connect, 5000);
    };
    connect();
    setInterval(() => { if (dirty && !document.hidden) { dirty = false; render(); } }, 2000);
  }

  // ------------------------------------------------------------- loop ----
  function resize() {
    const w = innerWidth, h = innerHeight;
    canvas.width = Math.round(w * DPR);
    canvas.height = Math.round(h * DPR);
    gl.viewport(0, 0, canvas.width, canvas.height);
    aspect = w / h;
    gl.uniformMatrix4fv(U.uP, false, perspective((35 * Math.PI) / 180, aspect, 0.1, 50));
  }
  resize();

  const FLAT = new Set(['logo', 'text', 'candles', 'book', 'shield', 'wave']);
  let lastY = scrollY, rot = 0, t0 = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    if (lenis) lenis.raf(now);
    if (document.hidden) return;
    const dt = Math.min(0.05, (now - t0) / 1000);
    t0 = now;
    if (progress < 1) progress = DURATION ? Math.min(1, (now - start) / DURATION) : 1;

    const y = scrollY;
    scrollVel += ((y - lastY) - scrollVel) * 0.1;
    lastY = y;
    side += (sideTarget - side) * 0.05;

    gl.uniform1f(U.uProgress, progress);
    gl.uniform1f(U.uScatter, reduce ? 0 : Math.min(0.5, Math.abs(scrollVel) * 0.004));
    gl.uniform1f(U.uTime, reduce ? 0 : now / 1000);

    // 3D shapes spin; flat ones (logo, text, charts) sway so they never turn edge-on.
    const kind = (current || '').split(':')[0];
    const flat = FLAT.has(kind);
    const tgt = flat ? Math.sin(now / 4000) * 0.32 + scrollVel * 0.002 : rot + dt * 0.12 + scrollVel * 0.0006;
    if (flat) {
      const near = tgt + Math.round((rot - tgt) / (Math.PI * 2)) * Math.PI * 2;
      rot += (near - rot) * (reduce ? 1 : 0.06);
    } else if (!reduce) rot = tgt;
    gl.uniformMatrix4fv(U.uMV, false, modelView(0.12 + my * 0.2, rot + mx * 0.35, side * Math.min(1.45, aspect * 0.78), -6.2));
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.POINTS, 0, N);
  }

  scan();
  requestAnimationFrame(frame);
})();
