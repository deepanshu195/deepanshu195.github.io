(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fine = matchMedia('(hover:hover) and (pointer:fine)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a + (b - a) * t;
const smooth = t => (t = clamp(t), t * t * (3 - 2 * t));

/* Runs fn(dt, now) every frame, only while el is on screen and the tab is visible. */
function loop(el, fn) {
  let on = false, id = 0, last = 0;
  const tick = now => { const dt = Math.min(.05, (now - last) / 1000); last = now; fn(dt, now / 1000); id = on ? requestAnimationFrame(tick) : 0; };
  new IntersectionObserver(e => {
    on = e[e.length - 1].isIntersecting;
    if (on && !id) { last = performance.now(); id = requestAnimationFrame(tick); }
  }).observe(el);
}

/* ---------- Guilloche rosette (WebGL lines, all geometry in the vertex shader) ---------- */
const BANDS = 5;
function Rosette(canvas, palette, curves, steps) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true });
  if (!gl) return null;
  const vs = `precision highp float;attribute vec3 a;uniform vec4 A[${BANDS}],B[${BANDS}];uniform vec3 C[4];
  uniform float M,T,D,S,O;uniform vec2 P,R;varying vec4 c;
  float rad(vec4 b,float h,float k){return b.x+b.y*sin(b.z*h+k*6.28318)*cos(b.w*h+k*3.14159+T*.35);}
  void main(){int i=int(a.z+.5);float h=a.x*6.283185,k=a.y;
  float r=mix(rad(A[i],h,k),rad(B[i],h,k),M);
  float sp=h+T*.05*(mod(a.z,2.)*2.-1.);
  vec3 p=vec3(cos(sp)*r,sin(sp)*r,0.);
  vec2 d=p.xy-P;p.xy+=normalize(d+1e-4)*.09*exp(-dot(d,d)*9.);p.z=.22*exp(-dot(d,d)*5.);
  float x=cos(R.x),y=sin(R.x);p=vec3(p.x*x+p.z*y,p.y,p.z*x-p.x*y);
  x=cos(R.y);y=sin(R.y);p=vec3(p.x,p.y*x-p.z*y,p.y*y+p.z*x);
  float w=1.-p.z*.28;gl_Position=vec4(p.xy*S,0.,w);
  float q=(.5+.5*sin(sp*1.+k*1.4+r*3.+R.x*3.+T*.25))*2.999;
  vec3 col=q<1.?mix(C[0],C[1],q):q<2.?mix(C[1],C[2],q-1.):mix(C[2],C[3],q-2.);
  float al=O*smoothstep(0.,.06,D*1.1-a.x)*(.55+.45*sin(k*6.283+a.z));
  c=vec4(col*al,al);}`;
  const fs = 'precision mediump float;varying vec4 c;void main(){gl_FragColor=c;}';
  const pr = gl.createProgram();
  for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { console.warn(gl.getShaderInfoLog(sh)); return null; }
    gl.attachShader(pr, sh);
  }
  gl.linkProgram(pr); gl.useProgram(pr);
  const n = BANDS * curves * steps * 2, v = new Float32Array(n * 3); let o = 0;
  for (let b = 0; b < BANDS; b++) for (let k = 0; k < curves; k++) for (let s = 0; s < steps; s++)
    for (const e of [s, s + 1]) { v[o++] = e / steps; v[o++] = k / curves; v[o++] = b; }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, v, gl.STATIC_DRAW);
  const at = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 3, gl.FLOAT, false, 0, 0);
  const u = x => gl.getUniformLocation(pr, x), U = {}; for (const x of ['A', 'B', 'C', 'M', 'T', 'D', 'S', 'O', 'P', 'R']) U[x] = u(x);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const size = () => {
    const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * d), h = Math.round(canvas.clientHeight * d);
    if (w && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  };
  return {
    draw(s) {
      size(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform3fv(U.C, palette()); gl.uniform4fv(U.A, s.a.flat()); gl.uniform4fv(U.B, s.b.flat());
      gl.uniform1f(U.M, s.m); gl.uniform1f(U.T, s.t); gl.uniform1f(U.D, s.d); gl.uniform1f(U.S, s.s); gl.uniform1f(U.O, s.o);
      gl.uniform2f(U.P, s.px, s.py); gl.uniform2f(U.R, s.rx, s.ry);
      gl.drawArrays(gl.LINES, 0, n);
    }
  };
}
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);

/* ---------- Theme: canvases read their inks from here ---------- */
const THEMES = {
  dark: { bar: '#0b1017', seal: ['#5b95ff', '#7f8cf5', '#45cdbd', '#9db4d0'], lanes: ['#8b9cff', '#6aa5ff', '#56b9f2', '#45cdbd', '#7fdcae', '#b3c2d6'], line: 'rgba(200,215,235,.2)', gate: '#e9eef5', closed: '#45cdbd', open: '#ff7b6b', half: '#f0b84f' },
  light: { bar: '#f8fafc', seal: ['#1d5bd0', '#4a56c9', '#0c7d72', '#5b6b80'], lanes: ['#4a56c9', '#1d5bd0', '#0b76b0', '#0c7d72', '#2b8a57', '#5b6b80'], line: 'rgba(17,25,39,.2)', gate: '#111927', closed: '#0c7d72', open: '#c9392b', half: '#b06f00' }
};
for (const t of Object.values(THEMES)) t.seal = t.seal.flatMap(hex);
const root = document.documentElement; let ink = THEMES[root.dataset.theme];
{
  const b = $('#theme'), apply = t => {
    root.dataset.theme = t; ink = THEMES[t]; $('meta[name=theme-color]').content = ink.bar;
    b.setAttribute('aria-label', `Switch to ${t === 'dark' ? 'light' : 'dark'} theme`); dispatchEvent(new Event('themechange'));
  };
  b.addEventListener('click', () => { const t = root.dataset.theme === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('theme', t); } catch {} apply(t); });
  apply(root.dataset.theme);
}

/* Pointer, shared */
const ptr = { x: -9999, y: -9999, seen: false };
if (fine) addEventListener('pointermove', e => { ptr.x = e.clientX; ptr.y = e.clientY; ptr.seen = true; }, { passive: true });

/* Hero seal */
{
  const cv = $('#seal'), g = Rosette(cv, () => ink.seal, 16, 540);
  const shape = [[.2, .13, 6, 3], [.4, .13, 12, 5], [.58, .1, 24, 7], [.74, .09, 18, 11], [.86, .05, 48, 13]];
  const s = { a: shape, b: shape, m: 0, t: 0, d: calm ? 1 : 0, s: .98, o: .75, px: 9, py: 9, rx: 0, ry: 0 };
  const render = dt => {
    const r = cv.getBoundingClientRect(), k = 1 - Math.pow(.002, dt);
    if (!calm) { s.t += dt; s.d = Math.min(1, s.d + dt / 2.2); }
    const px = ptr.seen ? ((ptr.x - r.left) / r.width) * 2 - 1 : 9, py = ptr.seen ? 1 - ((ptr.y - r.top) / r.height) * 2 : 9;
    if (ptr.seen && !calm) { if (s.px === 9) { s.px = px; s.py = py; } s.px = mix(s.px, px, k); s.py = mix(s.py, py, k); }
    const p = calm ? 0 : clamp(scrollY / (innerHeight * .8));
    const tx = ptr.seen && !calm ? clamp(px, -1.5, 1.5) * .28 : 0, ty = ptr.seen && !calm ? clamp(-py, -1.5, 1.5) * .22 : 0;
    s.tx = mix(s.tx || 0, tx, k); s.ty = mix(s.ty || 0, ty, k);
    s.rx = s.tx + p * 2.6; s.ry = s.ty; s.s = .98 * (1 - smooth(p) * .96);   /* spins down into the travelling coin */
    g.draw(s);
  };
  if (g) calm ? (addEventListener('load', () => render(0)), addEventListener('resize', () => render(0)), addEventListener('themechange', () => render(0)), render(0)) : loop(cv, render);
}

/* Summary words ink in as you scroll */
const words = [];
if (!calm) {
  const walk = n => [...n.childNodes].forEach(c => {
    if (c.nodeType === 1) return walk(c);
    const f = document.createDocumentFragment();
    c.textContent.split(/(\s+)/).forEach(t => {
      if (!t.trim()) return f.append(t);
      const e = document.createElement('span'); e.className = 'w'; e.textContent = t; words.push(e); f.append(e);
    });
    c.replaceWith(f);
  });
  walk($('[data-words]'));
}

/* ---------- Route: one transaction through the whole page ---------- */
const main = $('#main'), token = $('.token'), done = $('.route-done');
let pts = [], sections = [], docH = 0;
function layout() {
  const W = main.clientWidth, H = main.offsetHeight, top = main.getBoundingClientRect().top;
  docH = document.documentElement.scrollHeight;
  pts = $$('main .wp').filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top - top]; }).sort((a, b) => a[1] - b[1]);
  const d = pts.map(([x, y], i) => { if (!i) return `M${x} ${y}`; const [a, b] = pts[i - 1], m = (b + y) / 2; return `C${a} ${m} ${x} ${m} ${x} ${y}`; }).join('');
  $$('.route svg').forEach(s => { s.setAttribute('width', W); s.setAttribute('height', H); });
  $$('.route svg > path').forEach(p => p.setAttribute('d', d));
  sections = $$('main > section').map(e => ({ top: e.offsetTop, nav: e.dataset.nav, key: e.className }));
  onScroll();
}
function xAt(y) {
  let i = 1; while (i < pts.length - 1 && pts[i][1] < y) i++;
  const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; if (y1 === y0) return x1;
  let lo = 0, hi = 1; const v = clamp((y - y0) / (y1 - y0));
  for (let k = 0; k < 18; k++) { const t = (lo + hi) / 2, u = 1 - t; (1.5 * u * u * t + 1.5 * u * t * t + t * t * t < v) ? lo = t : hi = t; }
  return mix(x0, x1, lo * lo * (3 - 2 * lo));
}
const big = $('.big'), track = $('.stage-track'), rate = $('#rate'), navLinks = $$('#nav a[href^="#"]');
let rateOwned = calm, curNav = null, queued = false, aim = 0, curSec = 'hero', wake = () => {};
function onScroll() {
  queued = false; if (!pts.length) return;
  const y = scrollY, vh = innerHeight, p = clamp(y / Math.max(1, docH - vh));
  const probe = y + vh * (.5 + .35 * smooth((p - .85) / .15)), start = pts[0][1];
  const ty = clamp(mix(start, probe, smooth(y / (vh * .4))), start, pts[pts.length - 1][1]);
  token.style.transform = `translate(${xAt(ty)}px,${ty}px) scale(${calm ? 1 : clamp((y / vh - .3) / .35)})`;
  aim = ty; if (innerWidth <= 760) done.style.height = ty + 'px';
  let cur = sections[0]; for (const s of sections) if (s.top <= probe) cur = s;
  curSec = cur.key; wake();
  if (cur.nav !== curNav) { curNav = cur.nav; navLinks.forEach(a => a.classList.toggle('on', a.hash === '#' + curNav)); }
  if (words.length) {
    const r = big.getBoundingClientRect();
    if (r.top < vh && r.bottom > 0) {
      const q = clamp((vh * .82 - r.top) / (r.height + vh * .22)) * (words.length + 6);
      words.forEach((w, i) => w.style.setProperty('--o', mix(.16, 1, clamp((q - i) / 6)).toFixed(2)));
    } else if (r.bottom <= 0) words.forEach(w => w.style.setProperty('--o', 1));
  }
  if (!rateOwned) {
    const r = track.getBoundingClientRect(), q = clamp(-r.top / (r.height - vh));
    setRate(Math.round(mix(15, 90, smooth((q - .12) / .6))));
  }
}
const ask = () => { if (!queued) { queued = true; requestAnimationFrame(onScroll); } };
addEventListener('scroll', ask, { passive: true });

/* ---------- Throughput stage ---------- */
let rps = 90; const rpsEl = $('#rps');
function setRate(v) { if (v === rps && +rate.value === v) return; rps = v; rate.value = v; rpsEl.textContent = v; }
rate.addEventListener('input', () => { rateOwned = true; setRate(+rate.value); });
{
  /* Request > load balancer > validate > downstream call (breaker + retry) > outbox commit.
     The commit returns the response; a relay then publishes the outbox rows to Kafka. */
  const cv = $('#flow'), c = cv.getContext('2d'), say = $('#breaker'), trip = $('#trip');
  const LANES = 6, LB = .13, VAL = .29, BRK = .42, DOWN = .53, OUT = .69;
  const SAY = { closed: 'Closed: calls go through', failing: 'Downstream failing: retrying each call', open: 'Open: failing fast, no calls sent downstream', half: 'Half-open: a few calls test the service' };
  let W = 0, H = 0, dots = [], due = 0, lane = 0, state = 'closed', timer = 0, probe = 0, lever = 0, glow = 0, rows = [], relay = 0;
  const mid = () => H * .4, resY = () => H * .93, R = () => clamp(W / 400, 2.2, 3.6);
  const yOf = (x, l) => mid() + (l - (LANES - 1) / 2) * (H * .62 / (LANES - 1)) *
    (x < OUT ? smooth((x - LB) / .08) * (1 - smooth((x - DOWN - .03) / (OUT - DOWN - .05))) : smooth((x - OUT - .02) / .1));
  const size = () => { const d = Math.min(devicePixelRatio || 1, 2); W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; c.setTransform(d, 0, 0, d, 0, 0); };
  const set = s => { state = s; timer = 0; say.textContent = SAY[s]; trip.disabled = s !== 'closed'; dispatchEvent(new CustomEvent('breaker', { detail: s })); };
  const box = (x, y, w, h, r, col) => { c.fillStyle = col; c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, r); c.fill(); };
  function base() {
    const m = mid(), tall = H * .7, ry = resY(); c.clearRect(0, 0, W, H); c.lineWidth = 1; c.strokeStyle = ink.line;
    for (let l = 0; l < LANES; l++) for (const [a, b] of [[0, OUT], [OUT, 1]]) { c.beginPath(); for (let i = 0; i <= 60; i++) { const x = a + (b - a) * i / 60; c.lineTo(x * W, yOf(Math.min(x, b === OUT ? OUT - .0001 : 1), l)); } c.stroke(); }
    c.beginPath(); c.moveTo(OUT * W, m); c.lineTo(OUT * W, ry); c.lineTo(0, ry); c.stroke();
    c.fillStyle = ink.gate; c.font = `500 ${W < 760 ? 12 : 14}px Geist, system-ui, sans-serif`; c.fillText('Response', Math.max(30, W * .06), ry - 12); c.fillText('Request', W < 760 ? 20 : W * .06, W < 760 ? H * .09 : m - H * .22);
    c.beginPath(); c.arc(LB * W, m, W < 760 ? 9 : 13, 0, 7); c.fill();
    box(VAL * W, m, 5, tall, 3, ink.gate);
    box(DOWN * W, m, W < 760 ? 9 : 14, tall, 5, state === 'failing' || state === 'open' ? ink.open : ink.gate);
    const len = tall; c.save(); c.translate(BRK * W, m + len / 2); c.rotate(lever * Math.min(.55, Math.asin(Math.min(1, (DOWN - BRK) * .8 * W / len))));
    c.fillStyle = state === 'closed' ? ink.closed : state === 'open' ? ink.open : ink.half;
    c.beginPath(); c.roundRect(-3, -len, 6, len, 3); c.fill(); c.beginPath(); c.arc(0, 0, 7, 0, 7); c.fill(); c.restore();
    if (glow > .01) { const g = c.createRadialGradient(W, m, 0, W, m, H * .6); g.addColorStop(0, `rgba(90,150,245,${.35 * glow})`); g.addColorStop(1, 'rgba(90,150,245,0)'); c.fillStyle = g; c.fillRect(W * .7, 0, W * .3, H); }
  }
  /* The outbox: a small table whose rows fill until the relay publishes them */
  function outbox() {
    const w = W < 760 ? 24 : 40, h = Math.min(84, H * .36), n = 6, x = OUT * W, y = mid(), rh = (h - 10) / n;
    box(x, y, w, h, 6, ink.bar); c.strokeStyle = ink.closed; c.lineWidth = 2; c.stroke();
    for (let i = 0; i < n; i++) { c.globalAlpha = i < rows.length / 5 ? 1 : .18; box(x, y + h / 2 - 5 - rh * (i + .5), w - 10, rh - 3, 1.5, ink.closed); }
    c.globalAlpha = 1;
  }
  const at = d => {
    if (d.k === 'res') { const drop = resY() - d.y0; return d.s < drop ? [d.x0, d.y0 + d.s] : [d.x0 - (d.s - drop), resY()]; }
    if (d.back >= 0) return [mix(DOWN, BRK - .02, d.back) * W, yOf(d.x, d.l) - Math.sin(Math.PI * d.back) * H * .09];
    return [d.x * W, yOf(d.x, d.l) + (d.j || 0) * (1 - smooth((d.x - .02) / (LB - .04)))];
  };
  function dot(d) { const [x, y] = at(d); c.fillStyle = d.bad ? ink.open : d.back >= 0 ? ink.half : ink.lanes[d.l]; c.beginPath(); c.arc(x, y, R(), 0, 7); c.fill(); }
  function still() {
    if (!W) return; const stop = state === 'closed' ? 1 : BRK; base();
    for (let i = 0; i < 130; i++) { const x = (i * .618) % 1; if (x < stop) dot({ k: 'req', x, l: i % LANES, back: -1 }); }
    for (let i = 0; i < 40; i++) dot({ k: 'res', x0: Math.min(OUT, stop) * W, y0: mid(), s: resY() - mid() + ((i * .618) % 1) * Math.min(OUT, stop) * W, l: i % LANES, bad: state !== 'closed' });
    outbox();
  }
  new ResizeObserver(() => { size(); if (calm) still(); }).observe(cv);
  trip.addEventListener('click', () => {
    if (!calm) return set('failing');
    set('open'); lever = 1; still(); setTimeout(() => { set('closed'); lever = 0; still(); }, 3000);
  });
  const reply = (d, x, bad) => { const y0 = yOf(Math.min(x, OUT - .0001), d.l); d.k = 'res'; d.x0 = x * W; d.y0 = y0; d.s = 0; d.bad = bad; d.back = -1; };
  if (calm) addEventListener('themechange', still);
  if (!calm) loop(cv, dt => {
    if (!W) return;
    due += dt * rps; while (due >= 1) { due--; dots.push({ k: 'req', x: -.01 - Math.random() * .012, l: lane = (lane + 1 + (Math.random() * 3 | 0)) % LANES, j: (Math.random() - .5) * H * .3, v: .2 + Math.random() * .025, tries: 0, back: -1 }); }
    timer += dt;
    if (state === 'failing' && timer > 2.2) set('open');
    else if (state === 'open' && timer > 2.8) { probe = 6; set('half'); }
    else if (state === 'half' && timer > 2) set('closed');
    lever = mix(lever, state === 'open' ? 1 : state === 'half' ? .45 : 0, 1 - Math.pow(.001, dt));
    let sent = 0;
    for (const d of dots) {
      if (d.k === 'res') { d.s += dt * W * .3; continue; }
      if (d.k === 'evt') { d.x += dt * .22; if (d.x > 1.02) sent++; continue; }
      if (d.back >= 0) { d.back += dt / .55; if (d.back >= 1) { d.back = -1; d.x = BRK - .02; } continue; }
      const nx = d.x + d.v * dt;
      if (d.x < BRK && nx >= BRK && (state === 'open' || (state === 'half' && probe-- <= 0))) { reply(d, BRK, true); continue; }
      if (d.x < DOWN && nx >= DOWN) {
        const down = state === 'failing' || state === 'open', fail = down || (state === 'closed' && !d.tries && Math.random() < .04);
        if (fail && d.tries < 2) { d.tries++; d.x = DOWN; d.back = 0; continue; }
        if (fail) { reply(d, DOWN, true); continue; }
      }
      d.x = nx;
      if (d.x >= OUT) { rows.push(d.l); reply(d, OUT, false); d.y0 = mid(); }
    }
    relay += dt;
    if (relay > .4) { relay = 0; rows.forEach((l, i) => dots.push({ k: 'evt', x: OUT + .012 - i * .088 / rows.length, l, back: -1 })); rows = []; }
    dots = dots.filter(d => d.k === 'res' ? at(d)[0] > -8 : d.x < 1.02);
    glow = mix(glow, clamp(sent / dt / 90), .06);
    base(); for (const d of dots) if (d.k !== 'evt' || d.x > OUT) dot(d); outbox();
  });
}

/* ---------- Card management router ---------- */
{
  const box = $('#router'), svg = $('svg', box), pk = $('.packet', box), say = $('#router-say'), btns = $$('[data-svc]', box);
  const chain = [$('.n-npci'), $('.n-iserv'), $('.n-int')]; let links = {}, run = 0, auto = !calm, seen = false;
  const draw = () => {
    const o = box.getBoundingClientRect(), tall = innerWidth <= 760; svg.textContent = '';
    const at = e => { let x = e.offsetWidth / 2, y = e.offsetHeight / 2; for (let n = e; n && n !== box; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; } return [x, y]; };
    const add = (a, b) => { const [x, y] = at(a), [u, v] = at(b), p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); const mx = (x + u) / 2, my = (y + v) / 2;
      p.setAttribute('d', tall ? `M${x} ${y}C${x} ${my + 14} ${u} ${my - 14} ${u} ${v}` : `M${x} ${y}C${mx + 50} ${y} ${mx} ${v} ${u} ${v}`); svg.append(p); return p; };
    links = { a: add(chain[0], chain[1]), b: add(chain[1], chain[2]) }; btns.forEach(b => links[b.dataset.svc] = add(chain[2], b));
  };
  new ResizeObserver(draw).observe(box); document.fonts?.ready.then(draw);
  const go = (path, back, ms, id) => new Promise(res => {
    const len = path.getTotalLength(), t0 = performance.now(); path.classList.add('on');
    const f = now => {
      if (id !== run) { path.classList.remove('on'); return res(false); }
      const t = clamp((now - t0) / ms), q = path.getPointAtLength(len * (back ? 1 - smooth(t) : smooth(t)));
      pk.style.transform = `translate(${q.x}px,${q.y}px) translate(-50%,-50%)`;
      t < 1 ? requestAnimationFrame(f) : (path.classList.remove('on'), res(true));
    }; requestAnimationFrame(f);
  });
  const hit = e => { e.classList.add('hit'); setTimeout(() => e.classList.remove('hit'), 220); };
  const form = open => { pk.classList.toggle('open', open); pk.style.setProperty('--g', open ? '6px' : '0px'); };
  async function send(btn) {
    const id = ++run, name = btn.dataset.svc; btns.forEach(b => b.classList.toggle('on', b === btn));
    if (calm) { say.textContent = `NPCI to iServU to the integration layer, which routes the request to ${name}.`; Object.entries(links).forEach(([k, p]) => p.classList.toggle('on', k.length === 1 || k === name)); return; }
    form(false); pk.style.opacity = 1; say.textContent = 'A serialized request arrives from NPCI through iServU.';
    if (!await go(links.a, 0, 750, id)) return; hit(chain[1]);
    if (!await go(links.b, 0, 850, id)) return; hit(chain[2]); form(true); say.textContent = `The integration layer deserializes it and routes it to ${name}.`;
    if (!await go(links[name], 0, 950, id)) return; hit(btn);
    if (!await go(links[name], 1, 800, id)) return; hit(chain[2]); form(false); say.textContent = 'The response is serialized and sent back.';
    if (!await go(links.b, 1, 700, id)) return; if (!await go(links.a, 1, 650, id)) return;
    pk.style.opacity = 0; say.textContent = 'Choose a service to route a request to it.'; btn.classList.remove('on');
    if (auto && seen) setTimeout(() => { if (auto && seen && id === run) send(btns[(btns.indexOf(btn) + 1) % 3]); }, 900);
  }
  btns.forEach(b => b.addEventListener('click', () => { auto = false; send(b); }));
  new IntersectionObserver(([e]) => { const was = seen; seen = e.isIntersecting; if (seen && !was && auto) send(btns[0]); }, { threshold: .5 }).observe(box);
}

/* ---------- Repayment: idempotency, retry, fan-out ---------- */
{
  const till = $('#till'), well = $('.till-well'), say = $('#till-say'), tapsEl = $('#taps'), paidEl = $('#paid');
  let taps = 0, phase = 'idle', timers = [];
  const later = (f, ms) => timers.push(setTimeout(f, ms));
  const coin = dup => {
    if (calm) return; const e = document.createElement('i'); e.className = 'coin' + (dup ? ' dup' : ''); well.append(e);
    const side = (Math.random() < .5 ? -1 : 1) * (70 + Math.random() * 70);
    const a = e.animate(dup
      ? [{ transform: 'translate(0,-10px)', opacity: 0 }, { transform: 'translate(0,68px)', opacity: 1, offset: .4, easing: 'cubic-bezier(.2,.6,.4,1)' }, { transform: `translate(${side}px,24px) rotate(${side}deg)`, opacity: 0 }]
      : [{ transform: 'translate(0,-10px)', opacity: 0 }, { transform: 'translate(0,20px)', opacity: 1, offset: .3 }, { transform: 'translate(0,88px) scaleY(.15)', opacity: 1, offset: .95 }, { transform: 'translate(0,92px) scaleY(.05)', opacity: 0 }],
      { duration: dup ? 750 : 600, easing: 'ease-in' }); a.onfinish = () => e.remove();
  };
  $('#pay').addEventListener('click', () => {
    tapsEl.textContent = ++taps;
    if (phase !== 'idle') { coin(true); if (phase === 'done') say.textContent = 'Same payment, already made. This tap was safely ignored.'; return; }
    phase = 'busy'; coin(false); const gw = $('input[name=gw]:checked').value; $$('input[name=gw]').forEach(i => i.disabled = true);
    say.textContent = `Sending to ${gw}…`;
    later(() => say.textContent = `No reply from ${gw}. Retrying the same payment…`, 1100);
    later(() => {
      phase = 'done'; till.classList.add('done'); paidEl.textContent = 1;
      say.textContent = 'Paid once. Notifications fan out to the customer.';
      if (!calm) $$('.fan i').forEach((e, i) => { const an = (-160 + i * 35) * Math.PI / 180; e.animate([{ transform: 'none', opacity: 1 }, { transform: `translate(${Math.cos(an) * 150}px,${Math.sin(an) * 95}px)`, opacity: 0 }], { duration: 1100, delay: i * 60, easing: 'cubic-bezier(.1,.7,.3,1)' }); });
    }, 2700);
  });
  $('#reset').addEventListener('click', () => { timers.forEach(clearTimeout); timers = []; taps = 0; phase = 'idle'; tapsEl.textContent = paidEl.textContent = 0; till.classList.remove('done'); $$('input[name=gw]').forEach(i => i.disabled = false); say.textContent = 'Ready'; });
}

/* ---------- Experience: strip and rows highlight each other ---------- */
$$('.tenure a').forEach(a => {
  const row = document.getElementById(a.dataset.row), f = on => () => { a.classList.toggle('on', on); row.classList.toggle('on', on); };
  for (const e of [a, row]) { e.addEventListener('pointerenter', f(true)); e.addEventListener('pointerleave', f(false)); }
});

/* ---------- Skills: each group gets its own rosette ---------- */
{
  const rows = $$('#kit > div'), cv = $('#seal2'), name = $('#seal-name');
  const shapes = rows.map((r, i) => { const n = $$('dd span', r).length, q = i % 4; return [[.44, .05, n * 6, 3 + q], [.54, .1, n * 3, 2 + q], [.66, .12 - q * .015, n * 4, 5 + q], [.78, .1, n * 2, 7 - q], [.86, .06, n * 9, 4 + q]]; });
  const s = { a: shapes[0], b: shapes[0], m: 1, t: 0, d: 1, s: .95, o: .8, px: 9, py: 9, rx: 0, ry: 0 };
  let cur = -1, g = null, hover = -1;
  const pick = i => {
    if (i === cur || i < 0) return; rows[cur]?.classList.remove('on'); rows[i].classList.add('on'); cur = i;
    name.textContent = $('dt', rows[i]).textContent; s.a = s.m > .5 ? s.b : s.a; s.b = shapes[i]; s.m = 0; if (calm) { s.m = 1; g?.draw(s); }
  };
  const near = () => { if (hover >= 0) return pick(hover); let b = 0, bd = 1e9; rows.forEach((r, i) => { const q = r.getBoundingClientRect(), d = Math.abs(q.top + q.height / 2 - innerHeight * .5); if (d < bd) { bd = d; b = i; } }); pick(b); };
  rows.forEach((r, i) => { if (fine) { r.addEventListener('pointerenter', () => { hover = i; near(); }); r.addEventListener('pointerleave', () => hover = -1); } });
  if (getComputedStyle($('.skill-seal')).display !== 'none') g = Rosette(cv, () => ink.seal, 12, 480);
  near(); addEventListener('scroll', () => { const r = $('#skills').getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) near(); }, { passive: true });
  if (g && !calm) loop(cv, dt => { s.t += dt; s.m = Math.min(1, s.m + dt / .9); const m = s.m; s.m = smooth(m); s.rx = Math.sin(s.t * .4) * .25; s.ry = Math.cos(s.t * .33) * .2; g.draw(s); s.m = m; });
  else if (g) { g.draw(s); addEventListener('themechange', () => g.draw(s)); }
}

/* ---------- Reveals ---------- */
if (!calm) {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.remove('wait'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
  $$('.rise,.tenure').forEach(e => { e.classList.add('wait'); io.observe(e); });
  const paper = $('#paper'); paper.classList.add('wait');
  new IntersectionObserver(([e], o) => { if (e.isIntersecting) { paper.classList.remove('wait'); o.disconnect(); } }, { rootMargin: '0px 0px -25% 0px' }).observe($('.mouth'));
}

/* ---------- Menu, copy ---------- */
{
  const b = $('.menu-btn'), n = $('#nav'), set = o => { n.classList.toggle('open', o); b.setAttribute('aria-expanded', o); b.textContent = o ? 'Close' : 'Menu'; };
  b.addEventListener('click', () => set(!n.classList.contains('open')));
  n.addEventListener('click', e => e.target.closest('a') && set(false));
  addEventListener('keydown', e => { if (e.key === 'Escape' && n.classList.contains('open')) { set(false); b.focus(); } });
  document.addEventListener('click', e => { if (!e.target.closest('.bar')) set(false); });
  const cp = $('#copy'); cp.setAttribute('aria-live', 'polite');
  cp.addEventListener('click', async () => {
    let ok = true; const t = 'deepanshugarg195@gmail.com';
    try { await navigator.clipboard.writeText(t); } catch { const a = document.createElement('textarea'); a.value = t; document.body.append(a); a.select(); ok = document.execCommand('copy'); a.remove(); cp.focus(); }
    cp.textContent = ok ? 'Copied' : 'Copy failed'; setTimeout(() => cp.textContent = 'Copy address', 2000);
  });
}

/* ---------- The guide: rides the route, explains each section, shares facts when you pause ---------- */
{
  const EXPLAIN = {
    hero: 'Hi, I’m your guide. Scroll down and I’ll fly along and explain each part.',
    about: 'The short version: 7+ years building backend systems for fintech products.',
    platform: 'This platform checks and processes payments. It went from 15 to 90 requests a second. Try failing the downstream!',
    cms: 'Cards live here. Requests come from NPCI through iServU and get routed. Pick a service and watch one travel.',
    repay: 'This is how customers pay back. Tap Pay as fast as you like, you’ll still only pay once.',
    exp: 'The journey so far: Globussoft, then MountBlue, then Slice, growing from Software Engineer to Senior.',
    skills: 'The toolbox: Java and Spring Boot, plus the databases, Kafka and cloud tools that keep things moving.',
    contact: 'Last stop! Email, LinkedIn and the full resume are all on this receipt.'
  };
  /* Add or edit facts here. They play in random order without repeats. */
  const FACTS = [
    'Java was first called Oak, after a tree outside its creator’s office. Then a trademark got in the way. Trees have good lawyers.',
    'Every compiled Java class starts with the hex word CAFEBABE. Yes, on purpose. Yes, still.',
    'Kafka is named after writer Franz Kafka because it is “optimized for writing”. Turning into a giant bug is not a feature.',
    'MySQL is named after its co-founder’s daughter, My. MariaDB is named after her younger sister, Maria. No pressure, kids.',
    'MongoDB is short for “humongous”. So is the query you forgot to index.',
    'Spring got its name as the fresh start after the “winter” of J2EE. Some XML files never thawed.',
    'Docker’s whale is called Moby Dock. The community voted, and for once the internet chose well.',
    'Kubernetes is Greek for helmsman. Its logo has seven spokes because the project was code-named after Seven of Nine from Star Trek.',
    'Amazon SQS was previewed in 2004, before S3 and EC2. Even the cloud began by standing in a queue.',
    'Grafana began as a fork of Kibana. So the dashboards in this toolbox are basically cousins.',
    'PostgreSQL’s name goes back to “post-Ingres”, the database it followed. Naming things: solved by adding “post”.',
    'HTTP 418 means “I’m a teapot”. It began as an April Fools’ joke in 1998 and is now officially reserved.',
    'Node.js creator Ryan Dahl gave a famous talk on what he regrets about Node, and unveiled Deno in it. Same letters, second try.'
  ];
  const g = $('#guide'), body = $('.g-body', g), eyes = $('.g-eyes', g), bub = $('#bubble'), tag = $('#bubble-tag'), txt = $('#bubble-text');
  const wide = matchMedia('(min-width:761px)'), told = new Set(); let hushed = false; try { hushed = sessionStorage.getItem('hush') === '1'; } catch {}
  let Y = null, X = 0, tilt = 0, thrust = 1, raf = 0, last = 0, moved = performance.now(), shownAt = 0, hideAt = 0, kind = '', facts = 0, deck = [], drop = null, trouble = false;

  const place = () => {
    const end = pts[pts.length - 1][1], lift = wide.matches ? 40 * smooth((Y - end + 180) / 180) : 0, y = Y - lift, W = main.clientWidth;
    g.style.transform = `translate(${X}px,${y}px)`;
    if (bub.hidden) return;
    if (!wide.matches) { bub.style.transform = ''; return; }
    const left = X > W / 2, w = bub.offsetWidth, h = bub.offsetHeight, x = clamp(left ? X - 34 - w : X + 34, 12, W - w - 12);
    if (drop === null) {   /* once per message: the nearby height that covers the least text */
      const solid = $$('main :is(h1,h2,h3,p,dt,dd,.node,.btn,.rps,.rate,.flow,.till,.line,.tenure)').filter(e => !bub.contains(e)).map(e => { const q = e.getBoundingClientRect(); return { top: q.top, bottom: q.bottom, left: q.left, right: q.right, k: e.matches('.node,.btn,.till,.rate') ? 6 : 1 }; }).filter(q => q.bottom > 0 && q.top < innerHeight);
      let best = Infinity;
      for (const o of [-h + 4, -h / 2, -16, 30, -h - 40, 90, 125]) {
        const t = y + o - scrollY; if (t < 78 || t + h > innerHeight - 10) continue;
        const cost = solid.reduce((s, q) => s + Math.max(0, Math.min(q.right, x + w) - Math.max(q.left, x)) * Math.max(0, Math.min(q.bottom, t + h) - Math.max(q.top, t)) * q.k, 0);
        if (cost < best - 200) { best = cost; drop = o; }
      }
      if (drop === null) drop = -h + 4;
    }
    bub.classList.toggle('left', left); bub.classList.toggle('low', drop > -h / 2);
    bub.style.transform = `translate(${x}px,${Math.max(scrollY + 78, y + drop)}px)`;
  };
  const step = now => {
    const dt = Math.min(.05, (now - last) / 1000) || .016; last = now;
    const was = Y, wasX = X;
    if (Y === null || calm || !wide.matches) Y = aim; else { Y = mix(Y, aim, 1 - Math.pow(.0006, dt)); Y = aim + clamp(Y - aim, -60, 60); }
    X = xAt(Y);
    const vy = was === null ? 0 : (Y - was) / dt, vx = was === null ? 0 : (X - wasX) / dt, k = 1 - Math.pow(.004, dt);
    if (!calm) {
      const side = X > main.clientWidth / 2 ? -1 : 1;
      tilt = mix(tilt, clamp(vx / 22, -34, 34) + side * clamp(vy / 45, -12, 24), k); thrust = mix(thrust, clamp(1 - vy / 700, .35, 2.1), k);
      body.style.transform = `rotate(${tilt.toFixed(1)}deg)`; g.style.setProperty('--thrust', thrust.toFixed(2));
      g.classList.toggle('fall', vy > 160); g.classList.toggle('rise-up', vy < -160);
    }
    if (wide.matches) done.style.height = Y + 'px';
    place();
    raf = was === null || Math.abs(aim - Y) > .3 || Math.abs(tilt) > .3 || Math.abs(thrust - 1) > .02 ? requestAnimationFrame(step) : 0;
  };
  wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); } };

  const hide = () => { bub.classList.remove('in'); g.classList.remove('talk', 'wave'); kind = ''; hideAt = 0; setTimeout(() => { if (!kind) bub.hidden = true; }, calm ? 0 : 220); };
  const speak = (k, text, ms, label = '') => {
    kind = k; tag.textContent = label; tag.hidden = !label; txt.textContent = text; bub.hidden = false; drop = null; place(); void bub.offsetWidth; bub.classList.add('in');
    shownAt = performance.now(); hideAt = shownAt + ms; g.classList.add('talk'); setTimeout(() => g.classList.remove('talk'), 2200);
  };
  const explain = s => { told.add(s); speak('explain', s === 'hero' && !wide.matches ? 'Hi, I’m your guide. As you scroll, tap the glowing coin and I’ll explain what you’re looking at.' : EXPLAIN[s], 6500); if (s === 'hero') g.classList.add('wave'); };
  const fact = () => { if (!deck.length) deck = FACTS.slice().sort(() => Math.random() - .5); speak('fact', deck.pop(), 8500, 'Fun fact'); };

  addEventListener('scroll', () => { moved = performance.now(); facts = 0; if (kind === 'fact') hide(); }, { passive: true });
  for (const e of ['pointerdown', 'keydown', 'input']) addEventListener(e, ev => { if (!g.contains(ev.target)) moved = performance.now(); }, { passive: true });
  g.addEventListener('click', () => {
    hushed = false; try { sessionStorage.removeItem('hush'); } catch {}
    bub.setAttribute('aria-live', 'polite'); facts = 0; moved = performance.now();
    kind === 'explain' || kind === 'fact' ? fact() : explain(curSec);
  });
  $('#hush').addEventListener('click', () => { hushed = true; try { sessionStorage.setItem('hush', '1'); } catch {} bub.removeAttribute('aria-live'); hide(); g.focus({ preventScroll: true }); });
  /* Reacts to the circuit breaker demo */
  addEventListener('breaker', e => {
    const s = e.detail; trouble = s === 'failing' || s === 'open';
    if (hushed || curSec !== 'platform') return;
    if (s === 'failing') speak('react', 'Uh-oh. Retrying…', 2000); else if (s === 'open') speak('react', 'Breaker open. No more calls!', 2400); else if (s === 'closed') speak('react', 'Phew. All good again.', 2400);
  });
  setInterval(() => {
    const now = performance.now(), idle = now - moved;
    g.classList.toggle('slip', curSec === 'contact'); g.classList.toggle('alarm', trouble && curSec === 'platform');
    if (hideAt && now > hideAt) { hide(); if (idle > 5000) moved = now; return; }   /* a fresh 5 second wait before the next one */
    if (hushed || document.hidden || g.classList.contains('alarm') || $('#nav').classList.contains('open')) return;
    if (!told.has(curSec) && idle > 450 && kind !== 'react') return explain(curSec);
    if (idle > 5000 && facts < 3 && kind !== 'react' && kind !== 'fact' && (!kind || now - shownAt > 5000)) { facts++; fact(); }
  }, 250);
  if (fine && !calm) addEventListener('pointermove', e => {
    const r = g.getBoundingClientRect(), dx = e.clientX - r.left - r.width / 2, dy = e.clientY - r.top - r.height * .35, d = Math.hypot(dx, dy) || 1, m = Math.min(3, d / 30);
    eyes.style.transform = `translate(${(dx / d * m).toFixed(1)}px,${(dy / d * m).toFixed(1)}px)`;
  }, { passive: true });
}

if (calm) setRate(90);
new ResizeObserver(layout).observe(main); addEventListener('resize', layout); document.fonts?.ready.then(layout); layout();
})();
