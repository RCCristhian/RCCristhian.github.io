// Portada de acyz.space: un busto hecho de puntos de luz y montañas con una sección en cada cima.
// Código propio en WebGL puro: sin librerías ni empaquetado, para que cargue al instante en el celular.

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const DIST = 7;          // distancia de la cámara al busto
const SCRIPT = 6.4;      // segundos de la animación completa
const BUST_END = 4.7;    // cuando el busto termina y sale la onda
const HEAD_Y = 0.55;

// Azar repetible: la escena sale igual en cada visita
function rng(seed) { let s = seed; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function hash(x, y) { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); }
function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), u = smooth(0, 1, x - xi), v = smooth(0, 1, y - yi);
  return lerp(lerp(hash(xi, yi), hash(xi + 1, yi), u), lerp(hash(xi, yi + 1), hash(xi + 1, yi + 1), u), v);
}
function ridged(x, y) {
  let a = 0.56, f = 1, s = 0, w = 1;
  for (let i = 0; i < 4; i++) { let n = 1 - Math.abs(noise(x * f + i * 17.3, y * f + i * 9.1) * 2 - 1); n *= n * w; s += n * a; w = clamp(n * 1.8); a *= 0.44; f *= 2.05; }
  return s;
}

// ---------- Formas ----------
class Cloud { // por punto: posición, normal y [azar, orden de llegada, extra, extra]
  constructor() { this.d = []; }
  add(p, n, e) { this.d.push(p[0], p[1], p[2], n[0], n[1], n[2], e[0], e[1], e[2], e[3]); }
  get count() { return this.d.length / 10; }
}
const headW = (t) => 0.365 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.5)), 0.5) * (1 - 0.3 * smooth(0.15, -1, t));
const headD = (t) => 0.4 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.5)), 0.5) * (1 - 0.16 * smooth(0.15, -1, t));
const order = (x, y) => clamp(0.5 + x * 0.42 + (y > 0 ? 0.04 : 0));
function headPoint(t, a) {
  const w = headW(t), d = headD(t), e = 0.01, x = Math.sin(a) * w, z = Math.cos(a) * d;
  const wp = (headW(Math.min(0.999, t + e)) - headW(Math.max(-0.999, t - e))) / (2 * e), dp = (headD(Math.min(0.999, t + e)) - headD(Math.max(-0.999, t - e))) / (2 * e);
  let n = [x / (w * w + 1e-6), -((x * x * wp) / (w ** 3 + 1e-6) + (z * z * dp) / (d ** 3 + 1e-6)) / 0.5, z / (d * d + 1e-6)];
  const l = Math.hypot(...n) || 1; n = n.map((v) => v / l);
  return { p: [x, HEAD_Y + t * 0.5, z], n };
}
function makeHead(R) {
  const c = new Cloud(), lines = 64, per = 330;
  for (let i = 0; i < lines; i++) {
    const t = Math.sin(lerp(-1.5, 1.5, i / (lines - 1)));
    for (let j = 0; j < per; j++) {
      const { p, n } = headPoint(t, lerp(-2.2, 2.2, (j + R() * 0.5) / per));
      c.add(p, n, [R(), order(p[0], p[1]), 0, 0]);
    }
  }
  for (let i = 0; i < 9000; i++) { // contorno más denso
    const { p, n } = headPoint(Math.sin(lerp(-1.52, 1.52, R())), (R() < 0.5 ? -1 : 1) * lerp(1.15, 2.0, R()));
    c.add(p, n, [R(), order(p[0], p[1]), 1, 0]);
  }
  return c;
}
// Contorno de medio cuerpo: del hombro izquierdo al cuello
const EDGE = [[-1.06, -1.0], [-1.0, -0.74], [-0.88, -0.53], [-0.66, -0.4], [-0.42, -0.31], [-0.25, -0.21], [-0.185, -0.06], [-0.178, 0.16]];
function edge(s) {
  const f = clamp(s) * (EDGE.length - 1), i = Math.min(EDGE.length - 2, Math.floor(f)), t = f - i;
  const P = (k) => EDGE[clamp(k, 0, EDGE.length - 1)], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
  return [0, 1].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
}
function bodyPoint(s, k) {
  const e = edge(s), q = edge(Math.min(1, s + 0.01)), r = edge(Math.max(0, s - 0.01));
  const neck = smooth(0.5, 0.95, s);
  const inner = [lerp(-0.5, -0.006, smooth(0.45, 0.8, s)), lerp(-1.02, -0.02, smooth(0.62, 1, s))];
  const l = Math.hypot(q[0] - r[0], q[1] - r[1]) || 1, nz = Math.sqrt(1 - (1 - k) ** 2);
  return { p: [lerp(e[0], inner[0], k), lerp(e[1], inner[1], k), nz * lerp(0.3, 0.17, neck)], n: [(-(q[1] - r[1]) / l) * (1 - k), ((q[0] - r[0]) / l) * (1 - k), nz] };
}
function makeBody(R) {
  const c = new Cloud();
  const put = (s, k, extra) => { const { p, n } = bodyPoint(s, k); for (const m of [1, -1]) c.add([p[0] * m, p[1], p[2]], [n[0] * m, n[1], n[2]], [R(), order(p[0] * m, p[1]), extra, 0]); };
  for (let i = 0; i < 24; i++) for (let j = 0; j < 300; j++) put((j + R() * 0.5) / 300, Math.pow(i / 24, 1.25) * 0.97, 0);
  for (let i = 0; i < 5200; i++) put(R(), Math.pow(R(), 2.2) * 0.05, 1);
  return c;
}
function makeHair(R) {
  const c = new Cloud();
  for (let i = 0; i < 4200; i++) {
    const { p, n } = headPoint(lerp(-0.35, 1, Math.pow(R(), 0.55)) * 0.995, lerp(-Math.PI, Math.PI, R()));
    if (Math.abs(n[2]) > 0.62) { i -= 1; continue; }
    c.add(p, n, [R(), order(p[0], p[1]), R(), R()]);
  }
  return c;
}
function makeVeins(R) {
  const c = new Cloud();
  const paths = [[-0.1, 0.02, 0], [0.1, 0.02, 0], [-0.055, 0, 1], [0.055, 0, 1], [0.0, -0.06, 2]];
  paths.forEach(([x0, y0], k) => {
    for (let i = 0; i < 420; i++) {
      const t = i / 420, y = lerp(y0, -0.86, t);
      const pull = Math.pow(1 - smooth(0, 0.62, t), 0.8);
      const x = x0 * pull + (noise(t * 11 + k * 7, k) - 0.5) * 0.06 * (1 - t * 0.7) + (R() - 0.5) * 0.007;
      c.add([x, y, 0.31], [0, 0, 1], [R(), 0.45 + t * 0.2, t, k]);
    }
  });
  for (let i = 0; i < 900; i++) { // núcleo de luz en el pecho
    const a = R() * 6.283, b = Math.acos(R() * 2 - 1), r = 0.055 * Math.cbrt(R());
    c.add([Math.sin(b) * Math.cos(a) * r, -0.82 + Math.cos(b) * r, 0.33], [0, 0, 1], [R(), 0.9, 0, 9]);
  }
  return c;
}

// Terreno: v = 0 lejos, 1 cerca
function terrain(tall, half) {
  const at = (x, v) => {
    if (tall) {
      const h = ridged(x * 1.05 + 3.7, v * 2.9 + 1.4);
      return { p: [x, lerp(-0.98, -3.5, v) + (h - 0.1) * 1.25 * lerp(0.62, 1, v), lerp(0.4, 1.3, v)], h };
    }
    const h = ridged(11.2 - Math.abs(x) * 0.72, v * 1.7 + (x < 0 ? 2.2 : 2.32) + (x < 0 ? 0 : noise(x * 1.3, 4) * 0.3)), side = smooth(0.35, 1.7, Math.abs(x));
    return { p: [x, lerp(-0.5, -1.75, v) + h * lerp(0.3, 1.5, side) * lerp(1, 0.62, v), lerp(-3, 0.1, v)], h };
  };
  return { at, half, fall: tall ? 0.3 : 0.36 };
}
function makeTerrain(T, R, many) {
  const c = new Cloud();
  const put = (x, v, gold, glow) => {
    const { p, h } = T.at(x, v), e = 0.02;
    const crest = clamp((h - (T.at(x - e, v).h + T.at(x + e, v).h) / 2) * 22 + h * 0.55);
    c.add([p[0], p[1] + 0.006, p[2]], [h, crest, v], [R(), R(), gold, glow]);
  };
  for (let i = 0; i < many; i++) { // polvo, más denso en las crestas
    const x = (R() * 2 - 1) * T.half, v = R(), h = T.at(x, v).h;
    if (R() < 0.42 + h * h * 1.5) put(x, v, 0, 0);
  }
  const strand = (gold, n, step, wide) => { // hilos que bajan por las laderas
    let x = (R() * 2 - 1) * T.half, v = Math.pow(R(), 1.2) * 0.85;
    const seed = R() * 50, side = x < 0 ? 1 : -1, lean = (gold ? 0.25 : 0.1) + R() * 0.75, dir = R() < 0.75 ? side : -side;
    for (let i = 0; i < n; i++) {
      const a = lean + (noise(i * step * 7 + seed, seed) - 0.5) * 2.1;
      x += Math.cos(a) * step * dir; v += Math.sin(a) * step * T.fall;
      if (v < 0 || v > 1 || Math.abs(x) > T.half) break;
      const swell = Math.sin((i / n) * Math.PI);
      for (let k = 0; k < (gold ? 3 : 1); k++) put(x + (R() + R() - 1) * wide * swell, clamp(v + (R() + R() - 1) * wide * 0.3), gold, swell);
    }
  };
  const f = T.half / 3;
  for (let i = 0; i < many / 150; i++) strand(0, 130, 0.0085, 0.006);
  for (let i = 0; i < 26 * Math.max(0.6, f); i++) strand(1, 230, 0.0062, 0.028);
  return c;
}

// ---------- Programas ----------
const POINTS_V = `
precision highp float;
attribute vec3 aP, aN; attribute vec4 aE;
uniform float uT, uB, uKind, uUnit, uDpr, uHalo, uReveal, uTalk, uPick;
uniform vec2 uLook, uCam, uHalf; uniform vec3 uSpot, uAc;
varying vec3 vC;
vec3 turn(vec3 p, float k){
  float a = uLook.x * k, b = uLook.y * k; vec3 q = p - vec3(0., .12, 0.);
  q = vec3(q.x * cos(a) + q.z * sin(a), q.y, q.z * cos(a) - q.x * sin(a));
  q = vec3(q.x, q.y * cos(b) + q.z * sin(b), q.z * cos(b) - q.y * sin(b));
  return q + vec3(0., .12, 0.);
}
vec3 spin(vec3 n){ vec3 o = vec3(0., .12, 0.); return turn(n + o, 1.); }
float h1(float n){ return fract(sin(n * 91.7) * 4375.85); }
void main(){
  vec3 p = aP, n = aN, col = vec3(0.); float size = 1.6, s = aE.x;
  vec3 blue = vec3(.04, .47, 1.), ice = vec3(.4, .87, 1.), gold = vec3(1., .55, .13);
  if (uKind < .5) { // cabeza
    vec3 l = aP - vec3(0., ${HEAD_Y.toFixed(2)}, 0.);
    float face = smoothstep(.37, .04, length(vec2(l.x * 1.1, (l.y + .1) * .86))) * step(0., l.z) * (1. - aE.z);
    p.y += face * (sin(l.x * 21. + uT * 3.4 + l.y * 9.) * .008 + sin(l.x * 9. - uT * 2.1) * .007) * (.7 + uTalk);
    p = turn(p, 1.); n = spin(n);
    float rim = pow(clamp(1. - abs(n.z), 0., 1.), 3.);
    float front = smoothstep(-.28, .05, n.z);
    float scan = .5 + .5 * sin(l.y * 7. - uT * 1.3);
    col = mix(blue, ice, rim * .7) * (rim * .8 + (1. - aE.z) * (.27 + .1 * scan)) * front;
    float beat = .82 + .18 * sin(uT * 2.2) + uTalk * .35;
    col = mix(col, mix(gold * vec3(1., .7, .55), vec3(1., .78, .34), face * face * .9) * (.25 + face * 1.1) * beat, face);
    size = 1.5 + rim * .6 + face * 1.7;
  } else if (uKind < 1.5) { // cuello y hombros
    p = turn(p, .55 * smoothstep(-.3, .16, aP.y));
    p.y += sin(uT * 1.1) * .004 * smoothstep(-.1, -.5, aP.y);
    float rim = pow(clamp(1. - n.z, 0., 1.), 2.2);
    float pulse = pow(.5 + .5 * sin(length(aP.xy - vec2(0., -.82)) * 9. - uT * 1.9), 6.);
    col = mix(blue, ice, rim * .62) * (rim * (.55 + .35 * aE.z) + (1. - aE.z) * (.2 + .3 * pulse));
    col *= smoothstep(-1., -.66, aP.y) * .92 + .08;
    size = 1.45 + rim * .8;
  } else if (uKind < 2.5) { // puntos que se desprenden de la cabeza
    float life = fract(uT * (.09 + .1 * aE.w) + s * 7.);
    p += aN * life * (.05 + .13 * aE.z) + vec3(sin(uT * .8 + s * 40.) * .02, life * life * .15 * smoothstep(.2, .9, aN.y + .3), 0.);
    p = turn(p, 1.); n = spin(n);
    col = mix(blue, ice, h1(s)) * (1. - life) * smoothstep(0., .08, life) * .85 * smoothstep(.62, .15, abs(n.z));
    size = 1.1 + 1.1 * h1(s + 3.);
  } else if (uKind < 3.5) { // venas del cuello y núcleo
    if (aE.w > 8.) {
      float a = uT * .7; vec3 q = p - vec3(0., -.82, .33);
      q *= 1. + .16 * sin(uT * 2.4); p = vec3(q.x * cos(a) - q.y * sin(a), q.x * sin(a) + q.y * cos(a), q.z) + vec3(0., -.82, .33);
      col = ice * .5; size = 1.4;
    } else {
      float run = pow(.5 + .5 * sin(aE.z * 16. + uT * 3. + aE.w * 2.), 4.);
      col = gold * (.34 + .9 * run) * smoothstep(0., .1, aE.z) * smoothstep(1., .9, aE.z); size = 1.5 + run;
      p = turn(p, .55 * smoothstep(-.3, .16, aP.y));
    }
  } else { // montañas
    float crest = aN.y, v = aN.z;
    p.y += sin(uT * .9 + aP.x * 3. + s * 6.) * .006;
    float wave = pow(.5 + .5 * sin(aP.x * 2.2 * sign(aP.x) - uT * 1.05 + aP.z * 1.5), 10.);
    float tw = .7 + .3 * sin(uT * (1. + 3. * s) + s * 50.);
    vec3 cool = mix(blue, ice, clamp(crest * .75 + wave * .3, 0., 1.)) * (.3 + crest * crest * 1.15 + aE.w * .3 + wave * .4);
    vec3 warm = mix(gold, vec3(1., .82, .5), h1(s)) * (.22 + aE.w * .62 + wave * .5);
    col = mix(cool, warm, aE.z) * tw;
    size = 1.35 + crest * 1.15 + aE.z * .35 + step(.985, s) * 2.4;
    float near = exp(-dot(aP - uSpot, aP - uSpot) * 9.) * uPick;
    col = mix(col, uAc * (length(col) * 1.5 + .25), near); size += near * .9;
    float d = length(vec2(aP.x, aP.y - ${HEAD_Y.toFixed(2)}));
    float on = smoothstep(0., .5, uReveal - d + s * .25);
    p.y += (1. - on) * (.25 + s * .5); col *= on * (1. + 2. * (1. - smoothstep(.3, 1.3, uReveal - d)) * step(uReveal, 20.));
  }
  if (uKind < 3.5) { // vuelo desde la luz hasta su lugar
    float f = clamp((uB - aE.y * 2.75 - s * .45) / 1.45, 0., 1.); f = f * f * (3. - 2. * f);
    if (f < 1.) {
      float a = h1(s + .1) - .5, b = h1(s + .2) - .5, g = 1. - f;
      vec3 c0 = vec3(0., -.82, .35), c1 = vec3(1.5 + a * .7, -.6 + b * .5, .5 + a), c2 = vec3(.75 + b * .8, 1.45 + a * .6, .4 + b);
      p = g * g * g * c0 + 3. * g * g * f * c1 + 3. * g * f * f * c2 + f * f * f * p;
      vec3 fly = (length(col - gold) < .55 ? gold : mix(blue, ice, h1(s + .4))) * .75;
      col = f <= 0. ? vec3(0.) : mix(fly, col, smoothstep(.75, 1., f)); size = mix(1.5, size, f);
    }
  }
  float z = ${DIST.toFixed(1)} - p.z, lum = max(col.r, max(col.g, col.b));
  gl_Position = vec4((p.x - uCam.x * (1. + p.z * .0)) * ${DIST.toFixed(1)} / uHalf.x, (p.y - uCam.y) * ${DIST.toFixed(1)} / uHalf.y, (z - 4.) / 8. * 2. * z - z, z);
  float px = size * uDpr * clamp(uUnit / 300., .72, 1.25) * ${DIST.toFixed(1)} / z;
  if (uHalo > .5) { px *= uKind > 3.5 ? 9. : 13.; col = col * (.25 + .75 * col / max(lum, .01)) * smoothstep(.22, .9, lum) * (uKind > 3.5 ? .05 : .021); }
  if (lum < .012) gl_Position = vec4(2., 2., 2., 1.);
  gl_PointSize = px; vC = col;
}`;
const POINTS_F = `
precision highp float; varying vec3 vC; uniform float uHalo;
void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = uHalo > .5 ? pow(max(0., 1. - d), 2.) : smoothstep(1., .35, d); gl_FragColor = vec4(vC * a, 1.); }`;
// Molde invisible: tapa lo que queda detrás del cuerpo y de cada montaña
const MASK_V = `
precision highp float; attribute vec3 aP; uniform vec2 uCam, uHalf, uLook;
void main(){ float a = uLook.x, b = uLook.y; vec3 p = aP - vec3(0., .12, 0.);
  p = vec3(p.x * cos(a) + p.z * sin(a), p.y, p.z * cos(a) - p.x * sin(a)); p = vec3(p.x, p.y * cos(b) + p.z * sin(b) + .12, p.z * cos(b) - p.y * sin(b));
  float z = ${DIST.toFixed(1)} - p.z; gl_Position = vec4((p.x - uCam.x) * ${DIST.toFixed(1)} / uHalf.x, (p.y - uCam.y) * ${DIST.toFixed(1)} / uHalf.y, (z - 4.) / 8. * 2. * z - z, z); }`;
const MASK_F = 'precision lowp float; void main(){ gl_FragColor = vec4(0.); }';
const BACK_V = 'attribute vec3 aP; varying vec2 vU; void main(){ vU = aP.xy; gl_Position = vec4(aP.xy, .999, 1.); }';
const BACK_F = `
precision highp float; varying vec2 vU; uniform vec2 uCam, uHalf; uniform float uT, uB, uReveal, uTalk;
void main(){
  vec2 p = vU * uHalf + uCam, h = p - vec2(0., ${HEAD_Y.toFixed(2)});
  float r = length(h), born = smoothstep(${(BUST_END - 1).toFixed(1)}, ${(BUST_END + 1).toFixed(1)}, uB);
  vec3 c = mix(vec3(.018, .03, .07), vec3(.024, .05, .125), exp(-r * r * .55) * (.35 + .65 * born));
  float out_ = smoothstep(.9, 1.12, length(h / vec2(.37, .5)));
  float lw = .0035 + fwidth_(r);
  for (int i = 0; i < 7; i++) { // anillos que respiran alrededor de la cabeza
    float q = .55 + float(i) * .115;
    float on = pow(max(0., sin(uT * .8 - float(i) * .42)), 3.);
    c += vec3(.05, .42, .8) * (1. - smoothstep(0., lw, abs(r - q))) * on * .42 * out_ * born * (1. - float(i) * .09);
  }
  float d = r - uReveal; // la onda que enciende las montañas
  c += vec3(.03, .38, 1.) * (exp(-d * d * 90.) * .8 + exp(-max(-d, 0.) * 5.) * step(d, 0.) * .12) * step(.01, uReveal) * exp(-uReveal * .42) * out_;
  vec2 k = p - vec2(0., -.82); float l = dot(k, k), seed = smoothstep(0., .4, uB) * (1. - smoothstep(${(BUST_END - 0.2).toFixed(1)}, ${(BUST_END + 1.2).toFixed(1)}, uB) * .86);
  c += (vec3(.02, .3, 1.) * exp(-l * 55.) + vec3(.6, .85, 1.) * exp(-l * 1400.)) * seed * (.9 + .1 * sin(uT * 9.));
  gl_FragColor = vec4(c, 1.);
}`.replace('fwidth_(r)', 'uHalf.y * .0016');

function program(gl, v, f) {
  const p = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) {
    const s = gl.createShader(type); gl.shaderSource(s, src.replace(/\/\/.*$/gm, '')); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  ['aP', 'aN', 'aE'].forEach((n, i) => gl.bindAttribLocation(p, i, n));
  gl.linkProgram(p);
  const u = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name] = gl.getUniformLocation(p, a.name); }
  return { p, u };
}

export function createStage(canvas) {
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('sin WebGL');
  let progs, statics, land = null, buffers = {};

  const buffer = (arr, kind = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(kind, b); gl.bufferData(kind, arr, gl.STATIC_DRAW); return b; };
  const cloud = (c, kind, halo = 0) => ({ b: buffer(new Float32Array(c.d)), n: c.count, kind, halo });
  function maskBody() { // cabeza y torso rellenos
    const v = [];
    const N = 28, M = 24;
    const q = (i, j) => { const { p } = headPoint(Math.sin(lerp(-1.5, 1.5, i / N)) * 0.985, (j / M) * Math.PI * 2); return [p[0] * 0.97, p[1], p[2] * 0.9 - 0.03]; };
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) v.push(...q(i, j), ...q(i + 1, j), ...q(i, j + 1), ...q(i, j + 1), ...q(i + 1, j), ...q(i + 1, j + 1));
    for (let i = 0; i < 40; i++) {
      const a = edge(i / 40), b = edge((i + 1) / 40);
      for (const m of [1, -1]) v.push(a[0] * m, a[1], -0.03, b[0] * m, b[1], -0.03, 0, -1.05, -0.03, b[0] * m, b[1], -0.03, 0, 0.16, -0.03, 0, -1.05, -0.03);
    }
    return { b: buffer(new Float32Array(v)), n: v.length / 3, head: N * M * 6 };
  }
  function init() {
    progs = { pts: program(gl, POINTS_V, POINTS_F), mask: program(gl, MASK_V, MASK_F), back: program(gl, BACK_V, BACK_F) };
    const R = rng(7);
    statics = [cloud(makeHead(R), 0, 1), cloud(makeBody(R), 1, 1), cloud(makeHair(R), 2), cloud(makeVeins(R), 3, 1)];
    buffers.body = maskBody();
    buffers.quad = buffer(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]));
    land = null;
  }
  init();

  // ---------- Encuadre ----------
  let W = 0, H = 0, dpr = 1, half = [1, 1], cy = 0, tall = false, unit = 300, top = 68;
  let items = [], marks = [];
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    W = w; H = h; dpr = Math.min(devicePixelRatio || 1, 2);
    const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
    if (canvas.width !== cw || canvas.height !== ch) { canvas.width = cw; canvas.height = ch; }
    const aspect = W / H;
    tall = aspect < 0.95;
    const view = tall ? Math.max(1.78 / aspect, 2.28 / Math.max(0.3, 0.935 - (top + 215) / H)) /* deja unos 215 px de montaña para los nombres */ : Math.max(2.35, 2.12 / (0.47 * aspect));
    half = [(view * aspect) / 2, view / 2];
    cy = tall ? 1.3 + (top / H + 0.015) * view - view / 2 : -0.93 + view / 2;
    unit = H / view;
    const reach = Math.ceil(half[0] * (tall ? 1.05 : (DIST + 3) / DIST) * 4 + 0.6) / 4;
    const key = `${tall}|${reach}`;
    if (!land || land.key !== key) {
      if (land) { gl.deleteBuffer(land.pts.b); gl.deleteBuffer(land.mask.b); }
      const T = terrain(tall, reach), c = makeTerrain(T, rng(21), tall ? 60000 : Math.min(150000, 40000 * reach));
      const gx = Math.min(260, Math.round(reach * 52)), gz = tall ? 90 : 64, v = [];
      const row = (i) => Array.from({ length: gx + 1 }, (_, j) => T.at(lerp(-reach, reach, j / gx), i / gz).p);
      let a = row(0);
      for (let i = 0; i < gz; i++) { const b = row(i + 1); for (let j = 0; j < gx; j++) v.push(...a[j], ...b[j], ...a[j + 1], ...a[j + 1], ...b[j], ...b[j + 1]); a = b; }
      for (let i = 1; i < v.length; i += 3) v[i] -= 0.012;
      land = { key, T, pts: cloud(c, 4, 1), mask: { b: buffer(new Float32Array(v)), n: v.length / 3 } };
    }
    settle();
    wake();
  }
  const project = (p) => { const k = DIST / (DIST - p[2]); return [((((p[0] - cam[0]) * k) / half[0] + 1) / 2) * W, ((1 - ((p[1] - cam[1]) * k) / half[1]) / 2) * H]; };
  // Dónde va cada nombre: se elige el punto más alto de la montaña cerca de su sitio
  function slots(n) {
    if (tall) {
      const rows = Math.ceil(n / 2), y0 = 2.28 / (half[1] * 2) + top / H - 0.045, y1 = 0.95;
      return Array.from({ length: n }, (_, i) => {
        const r = Math.floor(i / 2), last = n % 2 && i === n - 1;
        return [last ? 0.5 : i % 2 ? 0.76 : 0.24, lerp(y0, y1, rows > 1 ? r / (rows - 1) : 0) + (i % 2 ? 0.022 : 0)];
      });
    }
    const left = Math.ceil(n / 2), out = [];
    for (let i = 0; i < n; i++) {
      const right = i >= left, k = right ? i - left : i, m = right ? n - left : left;
      const x = m === 1 ? 0.14 : k % 2 ? 0.205 : 0.085, y = m === 1 ? 0.6 : lerp(0.5, 0.86, k / (m - 1));
      out.push([right ? 1 - x : x, y]);
    }
    return out;
  }
  function settle() {
    if (!land || !W) return;
    const s = slots(items.length);
    marks = items.map((it, i) => {
      let best = null, score = 1e9;
      for (let a = 0; a <= 120; a++) for (let b = 0; b <= 60; b++) {
        const { p, h } = land.T.at(lerp(-land.T.half, land.T.half, a / 120), b / 60);
        const k = DIST / (DIST - p[2]);
        const x = ((p[0] * k) / half[0] + 1) / 2, y = (1 - ((p[1] - cy) * k) / half[1]) / 2;
        const d = (Math.abs(x - s[i][0]) * W) / 40 + (Math.abs(y - s[i][1]) * H) / (tall ? 5 : 26) - h * (tall ? 1.5 : 5);
        if (d < score) { score = d; best = p; }
      }
      return { id: it.id, p: best, ac: rgb(it.accent) };
    });
  }
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

  // ---------- Bucle ----------
  const build = { t: 0, len: SCRIPT, running: false, done: false, resolve: null, onProgress: null };
  const look = [0, 0], aim = [0, 0], cam = [0, 0];
  let pointerAt = -99, hover = null, pick = 0, talk = 0, clock = 0, spot = { p: [0, 0, 0], ac: [1, 1, 1] };
  const listeners = new Set();
  let raf = 0, last = 0, visible = true, lost = false;
  const attribs = (stride) => {
    for (let i = 0; i < 3; i++) gl.disableVertexAttribArray(i);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    if (stride) { gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 12); gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 24); }
  };
  function draw() {
    const b = build.done ? 99 : build.running ? (build.t / build.len) * SCRIPT : 0;
    const reveal = build.done ? 99 : b > BUST_END ? Math.pow(b - BUST_END, 1.35) * 2.6 : 0;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    const common = ({ p, u }) => {
      gl.useProgram(p);
      if (u.uCam) gl.uniform2f(u.uCam, cam[0], cam[1]);
      if (u.uHalf) gl.uniform2f(u.uHalf, half[0], half[1]);
      if (u.uT) gl.uniform1f(u.uT, clock);
      if (u.uB) gl.uniform1f(u.uB, b);
      if (u.uReveal) gl.uniform1f(u.uReveal, reveal);
      if (u.uTalk) gl.uniform1f(u.uTalk, talk);
      return u;
    };
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    common(progs.back); gl.bindBuffer(gl.ARRAY_BUFFER, buffers.quad); attribs(0); gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.colorMask(false, false, false, false);
    const mu = common(progs.mask);
    const fills = b > BUST_END ? [buffers.body, land.mask] : [];
    fills.forEach((m) => { gl.bindBuffer(gl.ARRAY_BUFFER, m.b); attribs(0); const k = m.head || 0;
      if (k) { gl.uniform2f(mu.uLook, look[0], look[1]); gl.drawArrays(gl.TRIANGLES, 0, k); } // la cabeza gira
      gl.uniform2f(mu.uLook, 0, 0); gl.drawArrays(gl.TRIANGLES, k, m.n - k); });
    gl.colorMask(true, true, true, true); gl.depthMask(false);

    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
    const u = common(progs.pts);
    gl.uniform1f(u.uUnit, unit); gl.uniform1f(u.uDpr, dpr); gl.uniform2f(u.uLook, look[0], look[1]);
    gl.uniform3f(u.uSpot, ...spot.p); gl.uniform3f(u.uAc, ...spot.ac); gl.uniform1f(u.uPick, pick);
    for (const c of reveal ? [land.pts, ...statics] : statics) {
      gl.uniform1f(u.uKind, c.kind); gl.bindBuffer(gl.ARRAY_BUFFER, c.b); attribs(40);
      gl.uniform1f(u.uHalo, 0); gl.drawArrays(gl.POINTS, 0, c.n);
      if (c.halo) { gl.uniform1f(u.uHalo, 1); gl.drawArrays(gl.POINTS, 0, c.n); }
    }
  }
  function frame(now) {
    raf = 0;
    if (lost) return;
    const real = (now - last) / 1000 || 0.016, dt = Math.min(0.05, real);
    last = now; clock += dt;
    if (build.running) {
      build.t += Math.min(0.2, real);
      build.onProgress?.(clamp(build.t / build.len));
      if (build.t >= build.len) end();
    }
    const mark = marks.find((m) => m.id === hover);
    if (mark) { spot = mark; const [x, y] = project(mark.p); aim[0] = clamp((x / W - 0.5) * 1.5, -0.55, 0.55); aim[1] = clamp((y / H - 0.42) * 0.5, -0.2, 0.22); }
    else if (clock - pointerAt > 4) { aim[0] = Math.sin(clock * 0.45) * 0.2; aim[1] = Math.sin(clock * 0.31) * 0.045; }
    const ease = 1 - Math.exp(-dt * 4.5);
    for (const i of [0, 1]) look[i] += (aim[i] * (build.done ? 1 : 0) - look[i]) * ease;
    pick += ((mark ? 1 : 0) - pick) * ease; talk += ((mark ? 1 : 0) - talk) * ease;
    cam[0] = look[0] * 0.07; cam[1] = cy - look[1] * 0.05;
    if (W && land) { draw(); listeners.forEach((fn) => fn()); }
    if (visible && !document.hidden) wake();
  }
  function end() { build.running = false; build.done = true; build.resolve?.(); }
  function wake() { if (!raf && !lost) raf = requestAnimationFrame(frame); }
  const resume = () => { last = performance.now(); wake(); };
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) resume(); }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) resume(); });
  new ResizeObserver(resize).observe(canvas);
  // El celular puede soltar la gráfica al dejar la app de fondo: se rearma al volver
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); lost = true; });
  canvas.addEventListener('webglcontextrestored', () => { lost = false; init(); resize(); resume(); });
  addEventListener('pointermove', (e) => {
    pointerAt = clock;
    aim[0] = clamp((e.clientX / innerWidth - 0.5) * 1.15, -0.55, 0.55);
    aim[1] = clamp((e.clientY / innerHeight - 0.4) * 0.45, -0.2, 0.22);
  }, { passive: true });
  resize();

  return {
    setProjects(list) { items = list; settle(); wake(); },
    /** Alto de la cabecera, para no poner la cabeza debajo. */
    setTop(px) { if (px !== top) { top = px; resize(); } },
    build({ quick = false, onProgress } = {}) {
      Object.assign(build, { t: 0, len: quick ? 2.4 : SCRIPT, running: true, done: false, onProgress });
      hover = null; resume();
      return new Promise((res) => { build.resolve = res; });
    },
    skip() { if (build.running) build.t = Math.max(build.t, build.len * 0.72); },
    finish() { if (build.running) { end(); wake(); } },
    hover(id) { hover = id; if (!id) pointerAt = clock; wake(); },
    onFrame(fn) { listeners.add(fn); },
    /** Punto de la montaña que le toca a cada sección, en píxeles. */
    anchors: () => marks.map((m) => { const [x, y] = project(m.p); return { id: m.id, x, y }; }),
  };
}
