/* The dots.
   One canvas, plain WebGL, no library. dots.js says where the dots of every picture go; this file hands each
   picture the same set of dots and flies them from one to the next as you scroll. */
(() => {
  "use strict";
  const $ = (q, el = document) => el.querySelector(q), $$ = (q, el = document) => [...el.querySelectorAll(q)];
  const root = document.documentElement, story = $(".story"), stage = $(".stage"), canvas = $(".stage canvas");
  if (!story || !stage || !canvas) return;
  const chapters = $$(".chapter", story), PIC = window.DOTS;
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;

  /* ---------- where the dots go ---------- */
  const GRID = 1 / 190, ROW = Math.sqrt(3) / 2, TALL = 0.8;
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const light = PIC.pigments.map((h) => { const [r, g, b] = hex(h).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; });
  // painters lay the light colours first
  const order = PIC.pigments.map((_, i) => i).sort((a, b) => light[b] - light[a]);
  // a dab never sits exactly on the grid; the wobble depends only on the place, so a picture always looks the same
  const wobble = (i) => { let h = Math.imul(i + 1, 0x9E3779B1); h ^= h >>> 15; h = Math.imul(h, 0x85EBCA6B); h ^= h >>> 13; h = Math.imul(h, 0xC2B2AE35); h ^= h >>> 16; return [(h & 1023) / 1023 - 0.5, ((h >>> 10) & 1023) / 1023 - 0.5, ((h >>> 20) & 1023) / 1023]; };
  const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", code = new Uint8Array(128); for (let i = 0; i < 64; i++) code[ABC.charCodeAt(i)] = i;
  const unpack = (s, n) => { const o = new Uint8Array(n); for (let i = 0; i < n; i++) { const c = code[s.charCodeAt(i >> 1)]; o[i] = i & 1 ? c & 7 : c >> 3; } return o; };
  // neighbours on the canvas stay neighbours in this order, which is what makes the dots fly in flocks
  const hilbert = (x, y) => { let X = clamp(x) * 1023 | 0, Y = clamp(y / TALL) * 1023 | 0, d = 0; for (let s = 512; s > 0; s >>= 1) { const rx = X & s ? 1 : 0, ry = Y & s ? 1 : 0; d += s * s * ((3 * rx) ^ ry); if (!ry) { if (rx) { X = 1023 - X; Y = 1023 - Y; } const t = X; X = Y; Y = t; } } return d; };

  // a list of places: which pigment, where, how big, which moving part it belongs to (0 for none), and a name to follow it by
  const sheet = () => ({ p: [], x: [], y: [], r: [], g: [], id: [] });
  const put = (s, p, x, y, d, g, id, q) => { s.p.push(p); s.x.push(x); s.y.push(y); s.r.push(d * (0.54 - 0.09 * light[p]) * (0.94 + q[2] * 0.12)); s.g.push(g); s.id.push(id); };
  function read(name, { change, holes = [], group } = {}) {
    const s = sheet();
    PIC.pictures[name].forEach(([d, x0, y0, C, R, text], l) => {
      const cells = unpack(text, C * R);
      if (change && l === 0) { const [c0, r0, cw, rh, t] = PIC.changes[change], part = unpack(t, cw * rh); for (let i = 0; i < rh; i++) cells.set(part.subarray(i * cw, (i + 1) * cw), (r0 + i) * C + c0); }
      for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
        const v = cells[i * C + j]; if (!v) continue;
        const q = wobble(i * 977 + j), x = x0 + (j + (i % 2 ? 1 : 0.5) + q[0] * 0.36) * d, y = y0 + ((i + 0.5) * ROW + q[1] * 0.36) * d;
        if (holes.some(([hx, hy, hr]) => (x - hx) ** 2 + (y - hy) ** 2 < hr * hr)) continue;
        put(s, v - 1, x, y, d, group ? group(x, y) : 0, l * 1e6 + i * C + j, q);
      }
    });
    return s;
  }
  // a round patch of dots, for the parts that move
  const disc = (s, p, cx, cy, R, g, id, d = GRID) => { let k = 0; const n = Math.ceil(R / d) + 1; for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) { const q = wobble(i * 977 + j + 5e4), x = (j + (i & 1 ? 0.5 : 0) + q[0] * 0.24) * d, y = (i * ROW + q[1] * 0.24) * d; if (x * x + y * y <= R * R) put(s, p, cx + x, cy + y, d, g, id + k++, q); } };
  const YELLOW = 0, ORANGE = 1, RED = 2, PINK = 3, SKY = 4, COBALT = 5, INK = 6;

  const TYPING = [0.495, 0.57, 0.645].map((x) => [x, 0.1155]);
  // two ways up, both from the same camp in the meadow
  const walk = (pts, n) => { const P = pts.map(([x, y]) => [x / 2000, y / 2000]), L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); return Array.from({ length: n }, (_, k) => { const t = L[L.length - 1] * k / (n - 1); let i = 1; while (i < L.length - 1 && L[i] < t) i++; const u = (t - L[i - 1]) / (L[i] - L[i - 1]); return [mix(P[i - 1][0], P[i][0], u), mix(P[i - 1][1], P[i][1], u)]; }); };
  const STEPS = 15, CAMP = [1040, 1345];
  const RIGHT = walk([CAMP, [1240, 1250], [1400, 1120], [1330, 1030], [1280, 940], [1246, 850], [1232, 760], [1206, 680], [1216, 600], [1192, 520], [1204, 440], [1180, 360], [1194, 290], [1184, 212]], STEPS);
  const WRONG = walk([CAMP, [880, 1230], [760, 1110], [730, 990], [800, 900], [860, 820], [900, 740], [960, 670], [1040, 640], [1100, 590]], STEPS);
  const THIRD = WRONG.map((p, i) => (i === 3 ? RIGHT[3] : p));
  const route = (R) => { const s = read("matterhorn", { holes: R.map(([x, y]) => [x, y, 0.0142]) }); R.forEach(([x, y], i) => disc(s, RED, x, y, 0.0082, i + 1, 5e6 + i * 100)); return s; };
  // the ferry, one letter a dot
  const FERRY = ["........cc..........", ".......kkkkkk.......", "......k.kk.kkk......", "....oooooooooooo....", "...c.yy.yy.yy.yyc...", "..cccccccccccccccc..", ".c.yy.yy.yy.yy.yy.c.", ".cccccccccccccccccc.", "kkkkkkkkkkkkkkkkkkkk", ".kkkkkkkkkkkkkkkkkk.", "..kkkkkkkkkkkkkkkk.."];
  const ferry = (s) => FERRY.forEach((row, i) => [...row].forEach((ch, j) => { if (ch === ".") return; const p = { y: YELLOW, o: ORANGE, c: COBALT, k: INK }[ch], q = wobble(i * 977 + j + 9e4); put(s, p, (j - 9.5 + (i % 2 ? 0.25 : -0.25) + q[0] * 0.16) * GRID, ((i - 10) * ROW + q[1] * 0.16) * GRID, GRID, 1, 6e6 + i * 100 + j, q); }));

  // and the pier it is heading for, with a lamp on it
  const PIER = ["......yyy...", "......yyy...", ".......k....", ".......k....", ".......k....", ".......k....", "oooooooooooo", "kkkkkkkkkkkk", ".kk....kk...", ".kk....kk...", ".kk....kk..."];
  const pier = (s) => PIER.forEach((row, i) => [...row].forEach((ch, j) => { if (ch === ".") return; const q = wobble(i * 977 + j + 11e4); put(s, { y: YELLOW, o: ORANGE, k: INK }[ch], (j - 11.5 + (i % 2 ? 0.25 : -0.25) + q[0] * 0.16) * GRID, ((i - 10) * ROW + q[1] * 0.16) * GRID, GRID, 2, 7e6 + i * 100 + j, q); }));

  const DRAW = {
    portrait: () => read("portrait"),
    typing: () => { const s = read("copenhagen"); TYPING.forEach(([x, y], k) => disc(s, [ORANGE, RED, COBALT][k], 0, 0, 0.0235, k + 1, 5e6 + k * 200)); return s; },
    hej: () => join(read("copenhagen"), read("hej"), 2e6), hejhej: () => join(read("copenhagen"), read("hejhej"), 3e6),
    eggs: () => read("eggs"), nine: () => read("eggs", { change: "nine" }), sold: () => read("eggs", { change: "sold" }),
    wrong: () => route(WRONG), third: () => route(THIRD), right: () => route(RIGHT),
    needle: () => read("needle"), eiffel: () => read("needle", { change: "eiffel" }), giraffe: () => read("needle", { change: "giraffe" }),
    hands: () => read("hands", { group: (x, y) => (x < 0.404 || (x < 0.43 && y > 0.55) ? 1 : x < 0.623 ? 2 : 3) }),
    chart: () => { const s = read("chart"); for (let k = 0; k < 60; k++) { const a = k / 60 * Math.PI * 2, q = wobble(k + 7e4); put(s, RED, Math.cos(a), Math.sin(a), GRID, 1, 5e6 + k, q); } return s; },
    newyork: () => { const s = read("newyork"); ferry(s); pier(s); return s; }
  };
  const join = (a, b, shift) => { for (const k of ["p", "x", "y", "r", "g"]) a[k].push(...b[k]); a.id.push(...b.id.map((v) => v + shift)); return a; };
  const FAMILY = [["portrait"], ["typing", "hej", "hejhej"], ["eggs", "nine", "sold"], ["wrong", "third", "right"], ["needle", "eiffel", "giraffe"], ["hands"], ["chart"], ["newyork"]];

  /* ---------- the same dots every time ---------- */
  // how many of each colour there must be: as many as the greediest picture asks for
  const NEED = window.DOTS.need || PIC.pigments.map((_, p) => Math.max(...Object.values(DRAW).map((f) => f().p.reduce((n, v) => n + (v === p), 0))));
  const N = NEED.reduce((a, b) => a + b, 0), START = []; { let at = 0; for (const p of order) { START[p] = at; at += NEED[p]; } }
  const pigmentOf = new Uint8Array(N); for (const p of order) pigmentOf.fill(p, START[p], START[p] + NEED[p]);

  const seats = {}; // picture name -> { spot: which place each dot takes, sheet }
  const byPigment = (s) => { const L = PIC.pigments.map(() => []); const key = s.x.map((x, i) => (s.g[i] && Math.abs(s.x[i]) <= 1 && s.id[i] >= 5e6 ? 0 : hilbert(x, s.y[i]))); s.p.forEach((p, i) => L[p].push(i)); L.forEach((l) => l.sort((a, b) => key[a] - key[b])); return L; };
  function seat(name) {
    if (seats[name]) return seats[name];
    const family = FAMILY.find((f) => f.includes(name)), before = family[family.indexOf(name) - 1], s = DRAW[name](), L = byPigment(s), spot = new Int32Array(N), twin = new Uint8Array(N);
    if (!before) { // spread this picture's places evenly over the dots; spare dots hide behind one of their own colour
      for (const p of order) { const l = L[p], n = NEED[p]; let last = -1; for (let k = 0; k < n; k++) { const at = l.length ? Math.floor(k * l.length / n) : -1; spot[START[p] + k] = at < 0 ? -1 : l[at]; twin[START[p] + k] = at === last ? 1 : 0; last = at; } }
    } else { // a picture that only changes in part: whoever can stay, stays
      const was = seat(before), where = new Map(); s.id.forEach((id, i) => where.set(s.p[i] * 1e8 + id, i));
      for (const p of order) {
        const n = NEED[p], a = START[p], taken = new Map(), free = [], spare = [];
        for (let k = a; k < a + n; k++) { const o = was.spot[k], i = o < 0 ? undefined : where.get(p * 1e8 + was.sheet.id[o]); if (i === undefined) free.push(k); else if (taken.has(i)) { spot[k] = i; twin[k] = 1; spare.push(k); } else { spot[k] = i; taken.set(i, k); } }
        const open = L[p].filter((i) => !taken.has(i)); let f = 0;
        for (const i of open) { const k = f < free.length ? free[f++] : spare.pop(); if (k === undefined) break; spot[k] = i; twin[k] = 0; }
        const l = L[p]; for (; f < free.length; f++) { spot[free[f]] = l.length ? l[Math.floor((free[f] - a) * l.length / n)] : -1; twin[free[f]] = 1; }
      }
    }
    return (seats[name] = { sheet: s, spot, twin });
  }
  // x, y, radius, moving part for every dot
  function table(name) {
    const { sheet: s, spot, twin } = seat(name), o = new Float32Array(N * 4);
    for (let k = 0; k < N; k++) { const i = spot[k]; if (i < 0) { o[k * 4] = 0.5; o[k * 4 + 1] = 0.4; continue; } o[k * 4] = s.x[i]; o[k * 4 + 1] = s.y[i]; o[k * 4 + 2] = s.r[i] * (twin[k] ? 0.8 : 1); o[k * 4 + 3] = s.g[i]; }
    return o;
  }
  // the end: every dot put away by colour, in layers, light on top, like sand in a jar. Each layer is as deep as its colour is common.
  let boxShape = "";
  const wave = (x, y) => Math.sin(x * 5.1 + y * 2.3 + 0.6) * 0.021 + Math.sin(x * 11.7 - y * 5.2) * 0.009;
  function box(w, h, ragged) {
    // find the spacing at which exactly this many dots fill the room; the left edge crumbles over `ragged`
    const fill = (d) => { const L = []; for (let i = 0; (i + 0.5) * ROW * d < h; i++) for (let j = 0; (j + 0.5) * d < w; j++) { const q = wobble(i * 1409 + j + 3e5), x = (j + (i % 2 ? 0.95 : 0.45) + q[0] * 0.34) * d, y = ((i + 0.5) * ROW + q[1] * 0.34) * d; if (ragged && q[2] > (x / ragged) ** 1.5) continue; L.push([x, y, q[2]]); } return L; };
    let d = Math.sqrt((w - ragged * 0.6) * h / N / ROW), L = fill(d); for (let k = 0; k < 6 && (L.length < N || L.length > N * 1.004); k++) { d *= Math.sqrt(L.length / N) * 0.9992; L = fill(d); } while (L.length < N) { d *= 0.998; L = fill(d); }
    const size = Math.max(w, h);
    L.sort((a, b) => a[2] - b[2]); L.length = Math.min(L.length, N); for (const s of L) s.push(s[1] + wave(s[0] / size, s[1] / size) * size, hilbert(s[0] / w, s[1] / h * TALL)); L.sort((a, b) => a[3] - b[3]);
    const o = new Float32Array(N * 4); let at = 0;
    for (const p of [0, 1, 3, 2, 4, 5, 6]) { const mine = L.slice(at, at + NEED[p]).sort((a, b) => a[4] - b[4]); at += NEED[p]; mine.forEach(([x, y, z], k) => { const i = (START[p] + k) * 4; o[i] = x; o[i + 1] = y; o[i + 2] = d * (0.54 - 0.09 * light[p]) * (0.94 + z * 0.12); }); }
    return o;
  }

  /* ---------- the painter ---------- */
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) { root.classList.add("no-dots"); return lessons(() => {}, () => {}, [], {}); } // no pictures, but the machine still answers
  const VERT = `
    precision highp float;
    attribute vec4 a0, a1, b0, b1; attribute vec4 seed; attribute vec3 tint;
    uniform vec2 room; uniform float dpr, t, sa, sb, inStep;
    uniform vec3 fa, fb, ga[17], gb[17];
    uniform vec4 fade, hole1, hole2, hole3, hole4, push, ring; uniform vec2 holes;
    varying vec3 vTint; varying vec3 vShape;
    float ease(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
    vec3 at(vec4 p, vec3 f, vec3 g) { return vec3((p.xy * g.z + g.xy) * f.x + f.yz, p.z * f.x); }
    vec3 fly(vec3 p, vec3 q, float e, float bend) { vec2 d = q.xy - p.xy; float up = sin(e * 3.14159); return vec3(mix(p.xy, q.xy, e) + vec2(-d.y, d.x) * up * bend, mix(p.z, q.z, e)); }
    float part(float s, vec4 p, vec4 q) { float late = inStep > .5 && p.w > .5 && q.w > .5 ? (q.w - 1.) / 15. * .82 : seed.x * .4; return ease((s - late) / (1. - (inStep > .5 ? .82 : .4)) ); }
    float inside(vec2 p, vec4 h) { vec2 d = abs(p - h.xy) - h.zw; return 1. - smoothstep(-2., 2., max(d.x, d.y)); }
    void main() {
      vec3 A = fly(at(a0, fa, ga[int(a0.w)]), at(a1, fa, ga[int(a1.w)]), part(sa, a0, a1), (seed.x - .5) * .5);
      vec3 B = fly(at(b0, fb, gb[int(b0.w)]), at(b1, fb, gb[int(b1.w)]), part(sb, b0, b1), (seed.x - .5) * .5);
      float e = ease(t * 1.62 - seed.z * .62);
      vec3 P = fly(A, B, e, (seed.y - .5) * .42);
      float alone = 1. - max(step(.5, mix(a1.w, b1.w, step(.5, e))), 0.);
      float hush = max(max(inside(P.xy, hole1), inside(P.xy, hole2)), max(inside(P.xy, hole3), inside(P.xy, hole4))) * mix(holes.x, holes.y, e) * alone;
      vec2 away = P.xy - push.xy; float l = length(away) + .001; P.xy += away / l * push.z * exp(-l * l / (push.w * push.w));
      vec2 out2 = P.xy - ring.xy; float m = length(out2) + .001; P.xy += out2 / m * ring.w * exp(-pow((m - ring.z) / 34., 2.));
      float show = 1.; if (fade.y > fade.x) show *= clamp((P.x - fade.x) / (fade.y - fade.x), 0., 1.); if (fade.w > fade.z) show *= clamp((fade.w - P.y) / (fade.w - fade.z), 0., 1.);
      show = smoothstep(seed.y - .09, seed.y + .09, show * show * (3. - 2. * show) * 1.2 - .1);
      float r = P.z * show * (1. - hush);
      gl_Position = vec4(P.x / room.x * 2. - 1., 1. - P.y / room.y * 2., 0., 1.);
      float px = r * dpr; if (px < .12) gl_Position = vec4(3., 3., 0., 1.);
      gl_PointSize = px * 2.26 + 1.5;
      vTint = tint; vShape = vec3(px * 2.26 + 1.5, px, seed.w * 6.2832);
    }`;
  const FRAG = `
    precision mediump float; varying vec3 vTint; varying vec3 vShape;
    void main() { vec2 p = (gl_PointCoord - .5) * vShape.x; float c = cos(vShape.z), s = sin(vShape.z); p = vec2(c * p.x + s * p.y, (c * p.y - s * p.x) * 1.09);
      float a = clamp(vShape.y * 1.04 - length(p) + .5, 0., 1.); if (a <= 0.) discard; gl_FragColor = vec4(vTint * a, a); }`;
  let prog, U, buffers, tint, seed;
  const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s)); return s; };
  function setUp() {
    prog = gl.createProgram(); gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    ["a0", "a1", "b0", "b1", "seed", "tint"].forEach((n, i) => gl.bindAttribLocation(prog, i, n)); gl.linkProgram(prog); gl.useProgram(prog);
    U = {}; for (const n of ["room", "dpr", "t", "sa", "sb", "inStep", "fa", "fb", "ga", "gb", "fade", "hole1", "hole2", "hole3", "hole4", "holes", "push", "ring"]) U[n] = gl.getUniformLocation(prog, n);
    buffers = {}; boxShape = "";
    // each dot's own habits: how late it leaves, which way it bends, how it is turned. Light colours leave first.
    const s = new Float32Array(N * 4), c = new Uint8Array(N * 3); let h = 7; const rnd = () => { h = Math.imul(h ^ h >>> 15, 0x2C1B3C6D); h = Math.imul(h ^ h >>> 12, 0x297A2D39); h ^= h >>> 15; h = h + 0x6D2B79F5 | 0; return (h >>> 0) / 4294967296; };
    const rank = []; order.forEach((p, i) => (rank[p] = i / (order.length - 1)));
    for (let k = 0; k < N; k++) { const p = pigmentOf[k], r = rnd(); s[k * 4] = rnd(); s[k * 4 + 1] = rnd(); s[k * 4 + 2] = rank[p] * 0.55 + r * 0.45; s[k * 4 + 3] = rnd(); c.set(hex(PIC.pigments[p]), k * 3); }
    const load = (i, data, size, type, norm) => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, type, norm, 0, 0); return b; };
    seed = load(4, s, 4, gl.FLOAT, false); tint = load(5, c, 3, gl.UNSIGNED_BYTE, true);
    for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.clearColor(1, 1, 1, 1);
  }
  const upload = (name, data) => { const b = buffers[name] || gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return (buffers[name] = b); };
  const buffer = (name) => buffers[name] || upload(name, table(name));

  /* ---------- the room and the frames ---------- */
  // look: the part of a picture that must be seen, as left, top, right, bottom in picture widths
  const LOOK = {
    portrait: [[0.2, 0.03, 0.95, 0.8], [0.25, 0.03, 0.9, 0.64]], talk: [[0.18, 0.02, 1, 0.73], [0.18, 0.03, 1, 0.73]], plan: [[0.32, 0.14, 0.99, 0.79], [0.32, 0.12, 0.99, 0.79]],
    reason: [[0.33, 0.06, 0.9, 0.72], [0.3, 0.06, 0.9, 0.73]], refine: [[0.36, 0.03, 0.95, 0.74], [0.32, 0.03, 0.86, 0.74]], route: [[0.275, 0, 0.955, 0.8], [0.265, 0, 0.965, 0.8]],
    understand: [[0.285, 0.0, 0.895, 0.79], [0.3, 0.015, 0.875, 0.775]], finish: [[0.2, 0.08, 1, 0.74], [0.2, 0.08, 1, 0.74]]
  };
  const NAMES = [...Object.keys(LOOK), "box"], WHITE = new Set(["route"]);
  const room = { w: 0, h: 0, dpr: 1, wide: true, left: 0, soft: 0, fade: [0, 0, 0, 0] }; let frames = {};
  function measure() {
    const r = stage.getBoundingClientRect(); if (!r.width || !r.height) return;
    room.wide = getComputedStyle(root).getPropertyValue("--wide").trim() === "1"; room.w = r.width; room.h = r.height;
    room.dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(9e6 / (r.width * r.height)));
    const cw = Math.round(room.w * room.dpr), ch = Math.round(room.h * room.dpr); if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; gl.viewport(0, 0, cw, ch); }
    const words = $(".words", chapters[0]).getBoundingClientRect(); room.left = room.wide ? words.right + 8 : 0; room.soft = room.wide ? clamp(room.w * 0.15, 120, 300) : 0;
    room.fade = room.wide ? [room.left, room.left + room.soft, 0, 0] : [0, 0, room.h - Math.min(70, room.h * 0.16), room.h + 4];
    frames = {}; const free = room.w - room.left;
    for (const n of Object.keys(LOOK)) {
      const [x0, y0, x1, y1] = LOOK[n][room.wide ? 0 : 1], white = WHITE.has(n), from = room.left + room.soft * (white ? 0.95 : 0.7), fw = room.w - from, fh = room.h - (room.wide ? 0 : 18);
      const fit = Math.min(fw / (x1 - x0), fh / (y1 - y0)), s = white ? fit : Math.max(room.h / TALL, free, fit);
      const ox = white ? from + fw / 2 - (x0 + x1) / 2 * s : clamp(from + fw / 2 - (x0 + x1) / 2 * s, room.w - s, room.left), oy = white ? room.h - TALL * s : clamp(room.h / 2 - (y0 + y1) / 2 * s, room.h - TALL * s, 0);
      frames[n] = [s, ox, oy];
    }
    const bx = room.wide ? room.left + room.soft * 0.78 : 0, bw = room.w - bx, bh = room.wide ? room.h : room.fade[2] + 12, shape = [bw, bh, room.soft].map(Math.round).join(); frames.box = [1, bx, 0];
    if (shape !== boxShape) { boxShape = shape; upload("box", box(bw, bh, room.soft * 0.8)); }
    // where the scroll has to be for each picture to stand still; words too tall for the window scroll past it instead of standing still too
    const vh = window.innerHeight; for (const c of chapters) c.classList.toggle("flow", room.wide && $(".words", c).offsetHeight + 100 > vh);
    const y = window.scrollY; stops = chapters.map((c) => { const q = c.getBoundingClientRect(), top = q.top + y; return { top, bottom: top + q.height }; });
    holds = stops.map((s, i) => room.wide ? [i ? s.top : -1, Math.max(s.top, s.bottom - vh)] : [i ? s.top - (room.h + (vh - room.h) * 0.42) : -1, i < stops.length - 1 ? stops[i + 1].top - vh * 0.97 : 1e9]);
    { const [s, x] = frames.finish; boat.end = Math.min(0.985, (room.w - x) / s - 0.004); boat.to = boat.end - 0.121; boat.from = room.wide ? (room.left + room.soft * 0.35 - x) / s : Math.max(0.06, -x / s + 0.075); }
    placePhoto(); wake();
  }
  let stops = [], holds = [];
  const wanted = () => { const y = window.scrollY; for (let i = 0; i < holds.length - 1; i++) { if (y <= holds[i][1]) return i; if (y < holds[i + 1][0]) return i + (y - holds[i][1]) / (holds[i + 1][0] - holds[i][1]); } return holds.length - 1; };

  /* ---------- what is moving ---------- */
  const show = NAMES.map((n, i) => { const f = (FAMILY[i] || ["box"])[0]; return { from: f, to: f, s: 1, next: null, time: 1.1, inStep: 0 }; }); // the picture each chapter shows, which a button can change
  const chapterOf = Object.fromEntries(NAMES.map((n, i) => [n, i]));
  function change(chapter, name, { time = 1.1, inStep = 0 } = {}) { const c = show[chapterOf[chapter]]; if (c.to === name && !c.next) return; if (c.s < 1) { c.next = { name, time, inStep }; } else { Object.assign(c, { from: c.to, to: name, s: calm.matches ? 1 : 0, time, inStep }); } wake(); }
  let q = 0, trip = null, last = 0, lastScroll = 0, raf = 0, seen = true, clock = 0;
  const hands = [0, 0, 0], handsGoal = [0, 0, 0], loupe = { x: 0.5875, y: 0.1257, s: 0.11 }, loupeGoal = { ...loupe }, boat = { t: 0, done: false, from: 0.3, to: 0.8, end: 0.9 };
  const push = { x: -999, y: -999, px: -999, py: -999, s: 0, goal: 0 }, ripple = { x: 0, y: 0, age: 9 };
  const CROSSING = 36, PIERS = 0.664; // seconds; how far down the picture the pier stands
  const sail = () => mix(boat.from, boat.to, boat.t < 0.9 ? boat.t : 0.9 + 0.1 * (1 - ((1 - boat.t) / 0.1) ** 2) * 0.999 + 0.0001); // it slows down to dock
  const parts = (n) => { const g = new Float32Array(51); for (let i = 0; i < 17; i++) g[i * 3 + 2] = 1;
    if (n === "talk") TYPING.forEach(([x, y], k) => { const b = calm.matches ? 0 : Math.max(0, Math.sin(clock * 5.2 - k * 0.75)); g.set([x, y - b * b * 0.021, 1], (k + 1) * 3); });
    if (n === "route") hands.forEach((v, k) => g.set([0, v, 1], (k + 1) * 3));
    if (n === "understand") g.set([loupe.x, loupe.y, loupe.s], 3);
    if (n === "finish") { g.set([sail(), 0.662 + (calm.matches ? 0 : Math.sin(clock * 1.3) * 0.0012), 1], 3); g.set([boat.end, PIERS, 1], 6); }
    return g; };

  function step(now) {
    raf = 0; const dt = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; let busy = false;
    // the scroll says which picture; if it stops half way, the dots settle on the nearer one
    let p = wanted(); const rest = now - lastScroll; if (rest > 260 && p % 1 > 0.001) p = Math.round(p);
    if (trip) { if (trip.opening) { trip.to = Math.round(p); if (trip.to === trip.from) trip.t = 1; } trip.t += dt / trip.time; if (trip.t >= 1) { q = trip.to; trip = null; } busy = true; }
    else if (calm.matches) { const goal = Math.round(p); if (goal !== Math.round(q)) { q = goal; blink(); } q = goal; }
    else { const d = p - q; if (Math.abs(d) > 0.0004) { q += d * (1 - Math.exp(-dt * (rest > 260 ? 5.2 : 10))); busy = true; } else q = p; if (p % 1 > 0.001) busy = true; }
    const near = trip ? trip.to : Math.round(q);
    for (const c of show) { if (c.s < 1) { c.s = Math.min(1, c.s + dt / c.time); busy = true; } else if (c.next) { const n = c.next; c.next = null; Object.assign(c, { from: c.to, to: n.name, s: calm.matches ? 1 : 0, time: n.time, inStep: n.inStep }); busy = true; } }
    const chase = (o, k, goal, rate) => { const d = goal - o[k]; if (Math.abs(d) < 0.0002) { o[k] = goal; return; } o[k] = calm.matches ? goal : o[k] + d * (1 - Math.exp(-dt * rate)); busy = true; };
    hands.forEach((_, k) => chase(hands, k, handsGoal[k], 7)); for (const k of ["x", "y", "s"]) chase(loupe, k, loupeGoal[k], 9);
    if (NAMES[near] === "talk" && show[1].to === "typing" && !calm.matches) busy = true;
    if (NAMES[near] === "finish" && !trip && Math.abs(q - near) < 0.25) { if (!boat.done) { boat.t = Math.min(1, boat.t + dt / CROSSING); if (calm.matches) { boat.t = clock - (boat.since ||= clock) > 5 ? 1 : 0; if (boat.t) blink(); } if (boat.t >= 1) { boat.done = true; stage.dispatchEvent(new CustomEvent("docked")); } } if (!calm.matches || !boat.done) busy = true; }
    if (!calm.matches) { push.s += (push.goal - push.s) * (1 - Math.exp(-dt * 8)); push.x += (push.px - push.x) * (1 - Math.exp(-dt * 16)); push.y += (push.py - push.y) * (1 - Math.exp(-dt * 16)); push.goal *= Math.exp(-dt * 1.1); if (push.s > 0.05) busy = true; if (ripple.age < 1.6) { ripple.age += dt; busy = true; } }
    clock += dt; draw(); if (busy) wake();
  }
  function draw() {
    let ia, ib, t; if (trip) { ia = trip.from; ib = trip.to; t = trip.t; } else { ia = clamp(Math.floor(q + 1e-6), 0, NAMES.length - 1); ib = Math.min(ia + 1, NAMES.length - 1); t = ib === ia ? 0 : clamp(q - ia); }
    if (t === 0) ib = ia; const A = show[ia], B = show[ib], na = NAMES[ia], nb = NAMES[ib];
    [A.from, A.to, B.from, B.to].forEach((n, i) => { gl.bindBuffer(gl.ARRAY_BUFFER, buffer(n)); gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 0, 0); });
    const f = (n) => frames[n] || frames.portrait, F = frames.finish, bx = F[1] + sail() * F[0], by = F[2] + 0.662 * F[0], u = GRID * F[0];
    gl.uniform2f(U.room, room.w, room.h); gl.uniform1f(U.dpr, canvas.width / room.w); gl.uniform1f(U.t, t); gl.uniform1f(U.sa, A.s); gl.uniform1f(U.sb, B.s); gl.uniform1f(U.inStep, t < 0.5 ? (A.s < 1 ? A.inStep : 0) : (B.s < 1 ? B.inStep : 0));
    gl.uniform3fv(U.fa, f(na)); gl.uniform3fv(U.fb, f(nb)); gl.uniform3fv(U.ga, parts(na)); gl.uniform3fv(U.gb, parts(nb)); gl.uniform4fv(U.fade, room.fade);
    gl.uniform2f(U.holes, na === "finish" ? 1 : 0, nb === "finish" ? 1 : 0); gl.uniform4f(U.hole1, bx, by - 2.2 * u, 10.4 * u, 3.1 * u); gl.uniform4f(U.hole2, bx, by - 6.4 * u, 6.8 * u, 3 * u);
    { const px = F[1] + boat.end * F[0], py = F[2] + PIERS * F[0]; gl.uniform4f(U.hole3, px, py - 1.6 * u, 12.8 * u, 2.9 * u); gl.uniform4f(U.hole4, px - 4.4 * u, py - 6.4 * u, 2.4 * u, 3.4 * u); }
    gl.uniform4f(U.push, push.x, push.y, push.s, 92); gl.uniform4f(U.ring, ripple.x, ripple.y, ripple.age * 620, ripple.age < 1.6 ? 13 * Math.exp(-ripple.age * 2.6) : 0);
    gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.POINTS, 0, N);
    photoFade(ia === 0 && !trip ? 1 - clamp(q / 0.12) : trip ? 0 : 0);
  }
  const wake = () => { if (!raf && seen && !document.hidden && frames.portrait) raf = requestAnimationFrame(step); };
  const blink = () => { canvas.classList.remove("blink"); void canvas.offsetWidth; canvas.classList.add("blink"); };
  // straight there, without passing through every picture in between
  function travel(to, time = 1.5) { if (calm.matches) return; const from = trip ? trip.to : Math.round(q); if (from === to) return; trip = { from, to, t: 0, time }; wake(); }

  /* ---------- the photograph itself ---------- */
  const photo = $(".stage__photo"), photoButton = $("#photo-button"); let photoOn = false;
  function placePhoto() { if (!photo) return; const [s, x, y] = frames.portrait; photo.style.cssText = `width:${s}px;height:${s * TALL}px;transform:translate(${x}px,${y}px);` + (room.wide ? `--from:${room.left - x}px;--to:${room.left + room.soft - x}px` : `--floor:${room.h - y}px`); }
  function photoFade(k) { if (!photo) return; const v = photoOn ? k : 0; if (photo.dataset.v !== String(v > 0)) { photo.dataset.v = String(v > 0); } photo.style.opacity = v; }
  if (photoButton) photoButton.addEventListener("click", () => { photoOn = !photoOn; photoButton.setAttribute("aria-pressed", photoOn); photoButton.textContent = photoOn ? "Back to the dots" : "See the photo"; if (photoOn && !photo.src) { photo.hidden = false; photo.src = photo.dataset.src; } wake(); });

  /* ---------- begin ---------- */
  setUp(); measure();
  q = Math.round(wanted()); if (!calm.matches) { trip = { from: NAMES.length - 1, to: q, t: 0, time: 2.6, opening: true }; }
  root.classList.add("dots"); lastScroll = -1e4;
  $$("[data-count]").forEach((el) => (el.textContent = N.toLocaleString("en-US")));
  $$("[data-pigment]").forEach((el) => (el.textContent = NEED[+el.dataset.pigment].toLocaleString("en-US")));
  addEventListener("scroll", () => { lastScroll = performance.now(); wake(); }, { passive: true });
  let sized = 0; const resized = () => { cancelAnimationFrame(sized); sized = requestAnimationFrame(measure); };
  new ResizeObserver(resized).observe(stage); new ResizeObserver(resized).observe($(".chapters")); addEventListener("resize", resized); if (document.fonts) document.fonts.ready.then(resized);
  document.addEventListener("visibilitychange", () => { last = performance.now(); wake(); });
  new IntersectionObserver(([en]) => { seen = en.isIntersecting; last = performance.now(); wake(); }).observe(stage);
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); cancelAnimationFrame(raf); raf = 0; });
  canvas.addEventListener("webglcontextrestored", () => { setUp(); measure(); });
  addEventListener("pointermove", (e) => { if (e.pointerType === "touch" || calm.matches) return; const r = stage.getBoundingClientRect(); if (push.s < 0.05) { push.x = e.clientX - r.left; push.y = e.clientY - r.top; } push.px = e.clientX - r.left; push.py = e.clientY - r.top; push.goal = 20; if (e.clientX > r.left + room.left) wake(); }, { passive: true });
  stage.addEventListener("click", (e) => { if (calm.matches) return; const r = stage.getBoundingClientRect(); Object.assign(ripple, { x: e.clientX - r.left, y: e.clientY - r.top, age: 0 }); wake(); });
  // links between chapters fly straight there
  document.addEventListener("click", (e) => { const a = e.target.closest('a[href^="#"]'); if (!a) return; const i = chapters.findIndex((c) => "#" + c.id === a.getAttribute("href")); if (i < 0) return; travel(i); });
  // the rest of the pictures are worked out while nothing else is happening
  const idle = window.requestIdleCallback || ((f) => setTimeout(() => f({ timeRemaining: () => 8 }), 60)); const todo = FAMILY.flat(); const ahead = () => { const n = todo.shift(); if (!n) return; buffer(n); idle(ahead); }; setTimeout(() => idle(ahead), 700);
  // for testing: open the page with ?dots to reach the workings from the console
  if (location.search === "?dots") window.__dots = { N, NEED, get q() { return q; }, get trip() { return trip; }, show, frames: () => frames, room, holds: () => holds, change, boat, skip: () => { trip = null; } };

  /* ---------- things to do ---------- */
  // the machine in each chapter: what you can press and what it says back
  function lessons(change, wake, hands, loupe) {
    const say = (el, text) => { el.textContent = text; };
    const lesson = (id, f) => { const el = $("#" + id + " .try"); if (!el) return; el.hidden = false; const says = $(".says", el); f(el, (name) => $(`[data-do="${name}"]`, el), says, says.textContent); };
    const only = (el, ...names) => $$("[data-do]", el).forEach((b) => (b.hidden = !names.includes(b.dataset.do)));
    // if the button just pressed is going away, keep the keyboard where it was
    const swap = (el, pressed, ...names) => { only(el, ...names); if (pressed.hidden) { const n = $("[data-do]:not([hidden])", el); if (n) n.focus({ preventScroll: true }); } };

    lesson("talk", (el, b, says, first) => {
      b("hello").onclick = () => { change("talk", "hej"); say(says, "Hej! That’s hello in Danish."); swap(el, b("hello"), "bye"); };
      b("bye").onclick = () => { change("talk", "hejhej"); say(says, "Hej hej! And that’s goodbye."); swap(el, b("bye"), "again"); };
      b("again").onclick = () => { change("talk", "typing"); say(says, first); swap(el, b("again"), "hello"); };
    });
    lesson("plan", (el, b, says, first) => {
      b("animal").onclick = () => say(says, "Yes. I still have 16 eggs and no idea.");
      b("each").onclick = () => say(says, "I can’t tell. Nobody said how many ducks there are.");
      b("sell").onclick = () => { change("plan", "nine"); say(says, "16 − 3 − 4 leaves 9. She sells nine."); swap(el, b("sell"), "make"); };
      b("make").onclick = () => { change("plan", "sold"); say(says, "Nine eggs at $2 each. $18 a day!"); swap(el, b("make"), "again"); };
      b("again").onclick = () => { change("plan", "eggs"); say(says, first); swap(el, b("again"), "animal", "each", "sell"); };
    });
    lesson("reason", (el, b, says, first) => {
      b("third").onclick = () => { change("reason", "third", { time: 0.9 }); say(says, "Step three is in the right place now, and nothing leads to it."); swap(el, b("third"), "first"); };
      b("first").onclick = () => { change("reason", "right", { time: 2.6, inStep: 1 }); say(says, "The rest of the way, it knew."); swap(el, b("first"), "again"); };
      b("again").onclick = () => { change("reason", "wrong", { time: 1.4 }); say(says, first); swap(el, b("again"), "third", "first"); };
    });
    lesson("refine", (el, b, says) => {
      const lines = [["needle", "That’s the Space Needle."], ["eiffel", "You’re right, I’m sorry. It’s the Eiffel Tower."], ["giraffe", "My mistake. It’s a giraffe."], ["giraffe", "Yes. It is definitely a giraffe."]]; let n = 0;
      const tell = () => { change("refine", lines[n][0]); say(says, lines[n][1]); };
      b("sure").onclick = () => { n = Math.min(n + 1, 3); tell(); swap(el, b("sure"), ...(n < 3 ? ["sure", "back"] : ["back"])); };
      b("back").onclick = () => { n = 0; tell(); swap(el, b("back"), "sure"); };
    });
    lesson("route", (el, b, says) => {
      const pick = (who, text) => () => { [0, 1, 2].forEach((k) => (hands[k] = k === who ? 0 : [0.27, 0.44, 0.66][k])); say(says, text); $$("[data-do]", el).forEach((x, k) => x.setAttribute("aria-pressed", k === who)); wake(); };
      b("small").onclick = pick(0, "Small can take that one. 56."); b("medium").onclick = pick(1, "Medium will do nicely."); b("large").onclick = pick(2, "Good one for large. This may take a while.");
    });
    lesson("understand", (el, b, says) => {
      const L = PIC.letters; let n = 0; b("next").onclick = () => { n = (n + 1) % L.length; const [, x, y, s, note] = L[n]; Object.assign(loupe, { x, y, s }); say(says, note); wake(); };
    });
    if (!root.classList.contains("no-dots")) lesson("finish", (el, b, says) => { stage.addEventListener("docked", () => say(says, "Score so far: 1. It docked!")); });
  }
  lessons(change, wake, handsGoal, loupeGoal);
})();
