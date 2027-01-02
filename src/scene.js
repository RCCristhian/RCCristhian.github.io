// Portada de acyz.space: el logo ACYZ al centro y un aro con una tajada por proyecto.
// La misma escena sirve para la carga, la entrada privada y la portada.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const BG = 0x0b0e14;
const TAU = Math.PI * 2;
const RO = 1; // radio exterior del aro
// Aspecto de fábrica (es el de la entrada de /misael/). acyz.space lo cambia con setTheme().
const DEFAULT = {
  bg: BG, body: 0x222a3c, bodyOn: 0x333e5c, acc: 0xff0476, soft: 0xfd68a6,
  ri: 0.57, // radio interior del aro
  view: 1.2, // radio que debe caber en el espacio reservado
  mark: 1.128, // dónde va la marca de la tajada abierta; 0 = sin marca
  panel: 1, // panel grabado y marcas finas dentro de cada tajada
  scale: true, // rayitas alrededor del aro
  glow: 0.12, hot: 0.12, // luz de una tajada en reposo y de una con novedades
  dim: 0.7, // fuerza de la banda interior en reposo
  sweep: false, // la carga es el propio aro: un punto lo recorre y levanta cada tajada (si no, la carga es el logo)
  calm: false, // en reposo dibuja a la mitad de velocidad (pantallas siempre encendidas)
};
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = THREE.MathUtils.lerp;
const outExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * clamp01(t)));
const inOut = (t) => { t = clamp01(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };

// ---------- Logo: seis piezas. [color vivo, color apagado, puntos] ----------
const LOGO = [
  ['#ff0476', '#ab4760', '779,58 1125,648 1000,620 957,550 693,550 742,459 905,459 779,241 557,620 433,648'],
  ['#fe2484', '#ad4f63', '445,667 565,643 779,766 998,643 1113,667 779,860'],
  ['#cb025b', '#7d3347', '440,694 767,881 767,1260 685,1128 685,925 520,832'],
  ['#cb0259', '#7d3347', '409,690 540,916 460,965 409,877 221,1198 591,1198 545,1113 626,1068 753,1291 60,1291'],
  ['#ffffff', '#b9b4b8', '791,881 1142,680 1204,787 967,1198 1320,1198 1477,1291 804,1291 1085,804 870,929 870,1128 791,1263'],
  ['#fd68a6', '#a9707f', '1218,809 1486,1269 1323,1172 1163,901'],
];
function makeLogo(envMap) {
  const group = new THREE.Group();
  const U = 0.475 / 823;
  const parts = LOGO.map(([vivid, dim, pts], i) => {
    const v = pts.split(' ').map((q) => { const [x, y] = q.split(',').map(Number); return new THREE.Vector2((x - 773) * U, (881 - y) * U); });
    const geo = new THREE.ExtrudeGeometry(new THREE.Shape(v), { depth: 0.12, bevelEnabled: true, bevelSize: 0.0045, bevelThickness: 0.006, bevelOffset: -0.0045, bevelSegments: 2 }).translate(0, 0, -0.06);
    // Las caras no reciben luz para que su color sea exactamente el del logo; los cantos dan el volumen.
    const face = new THREE.MeshBasicMaterial();
    const side = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.3, envMap, envMapIntensity: 0.1 });
    const mesh = new THREE.Mesh(geo, [face, side]);
    group.add(mesh);
    const c = v.reduce((a, q) => a.add(q), new THREE.Vector2()).normalize();
    return { mesh, face, side, i, dir: new THREE.Vector3(c.x, c.y, 0), vivid: new THREE.Color(vivid), dim: new THREE.Color(dim) };
  });
  return { group, parts };
}

// ---------- Sector de aro con canto biselado, que puede cambiar de ángulo ----------
const SEG = 36;
class Sector {
  constructor(material, depth = 0.13, bevel = 0.012, gap = 0.02) {
    Object.assign(this, { depth, bevel, gap });
    const n = 6 * 2 * (SEG + 1) + 12;
    this.pos = new Float32Array(n * 3);
    this.nor = new Float32Array(n * 3);
    this.inf = new Float32Array(n * 4); // radio, distancia a cada lado y si es la cara de frente
    const idx = [];
    for (let e = 0; e < 6; e++) for (let s = 0; s < SEG; s++) {
      const a = e * 2 * (SEG + 1) + s * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    const c = 12 * (SEG + 1);
    for (let k = 1; k < 5; k++) idx.push(c, c + k + 1, c + k, c + 6, c + 6 + k, c + 6 + k + 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor, 3));
    g.setAttribute('aInf', new THREE.BufferAttribute(this.inf, 4));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
  }
  /** Ángulos en sentido horario desde arriba. */
  set(a0, a1, ri, ro) {
    const { depth: d, bevel: b, gap, pos, nor, inf } = this;
    const P = [[ri + b, d / 2], [ro - b, d / 2], [ro, d / 2 - b], [ro, -d / 2], [ri, -d / 2], [ri, d / 2 - b]];
    const cut = (r) => Math.min((a1 - a0) / 2, Math.asin(Math.min(1, gap / 2 / r)));
    let o = 0, f = 0;
    const put = (r, z, a, nr, nz, nt, front = 0) => {
      inf[f++] = r; inf[f++] = r * (a - a0) - gap / 2; inf[f++] = r * (a1 - a) - gap / 2; inf[f++] = front;
      const s = Math.sin(a), c = Math.cos(a);
      pos[o] = r * s; pos[o + 1] = r * c; pos[o + 2] = z;
      nor[o] = nr * s + nt * c; nor[o + 1] = nr * c - nt * s; nor[o + 2] = nz;
      o += 3;
    };
    for (let e = 0; e < 6; e++) {
      const p = P[e], q = P[(e + 1) % 6];
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
      const nr = -(q[1] - p[1]) / l, nz = (q[0] - p[0]) / l;
      for (let s = 0; s <= SEG; s++) for (const v of [p, q]) {
        const k = cut(v[0]);
        put(v[0], v[1], lerp(a0 + k, a1 - k, s / SEG), nr, nz, 0, e === 0 ? 1 : 0);
      }
    }
    for (const side of [0, 1]) for (const v of P) put(v[0], v[1], side ? a1 - cut(v[0]) : a0 + cut(v[0]), 0, 0, side ? 1 : -1);
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.normal.needsUpdate = true;
    this.mesh.geometry.attributes.aInf.needsUpdate = true;
  }
}

// Material de las tajadas: panel grabado, marcas finas en el borde y luz del color del proyecto
function sliceMaterial(accent, envMap) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.5, envMap, envMapIntensity: 0.012 });
  const u = { uAc: { value: accent }, uRo: { value: 1 }, uOpen: { value: 0 }, uLit: { value: 0 }, uFine: { value: 1 }, uRi: { value: 0.57 }, uGlow: { value: 0.12 }, uBand: { value: 1 } };
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aInf; varying vec4 vInf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvInf = aInf;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vInf; uniform vec3 uAc; uniform float uRo, uOpen, uLit, uFine, uRi, uGlow, uBand;
        float ln(float d, float w){ float p = fwidth(d); return 1. - smoothstep(w, w + p * 1.3, abs(d)); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (vInf.w > .5) {
          float r = vInf.x, side = min(vInf.y, vInf.z);
          float t = clamp((r - uRi) / (uRo - uRi), 0., 1.);
          diffuseColor.rgb *= mix(.62, 1.2, t);
          // luz del proyecto que sube desde el borde interior
          totalEmissiveRadiance += uAc * uLit * pow(1. - t, 2.4) * (uGlow + .15 * uOpen);
          // panel grabado dentro de la tajada
          float b = min(side, min(r - uRi - .045, uRo - .066 - r)) - .018;
          totalEmissiveRadiance += mix(vec3(.3, .36, .5), uAc, .25 + .55 * uOpen) * ln(b, .0008) * uFine * (.16 + .3 * uOpen);
          diffuseColor.rgb *= b > 0. ? mix(1., .8, uFine) : 1.;
          // marcas finas en la banda exterior
          float mid = (vInf.y - vInf.z) * .5 / r;
          float q = mid / .0291;
          float tick = 1. - smoothstep(.07, .07 + fwidth(q) * 1.2, abs(fract(q) - .5));
          float band = step(uRo - .05, r) * step(r, uRo - .026) * step(.026, side);
          totalEmissiveRadiance += mix(vec3(.34, .4, .54), uAc, uLit * (.35 + .65 * uOpen)) * tick * band * uBand * (.3 + .7 * uOpen);
        }`);
  };
  return m;
}

// ---------- Circuito: líneas que salen del aro, con pulsos de luz blanca ----------
// Cada fila: nivel (0 arriba … 7 abajo), hasta dónde llega (1 = borde de la pantalla),
// escalón [dónde, sentido] y rama [dónde, sentido, hasta dónde].
const LEVELS = [[0.86, 0.95], [0.62, 0.69], [0.38, 0.43], [0.14, 0.16], [-0.14, -0.16], [-0.38, -0.43], [-0.62, -0.69], [-0.86, -0.95]];
const TRACES = {
  1: [[0, 0.66], [1, 1.3, null, [0.5, -1, 0.8]], [2, 0.58], [3, 1.3, [0.62, 1]], [4, 0.44], [5, 1.3, [0.5, 1]], [6, 0.74, null, [0.42, 1, 0.6]], [7, 1.3]],
  '-1': [[0, 1.3], [1, 0.6, null, [0.4, 1, 0.76]], [2, 1.3, [0.56, -1]], [3, 0.5], [4, 1.3, null, [0.44, -1, 0.7]], [5, 0.62], [6, 1.3, [0.64, 1]], [7, 0.7]],
};
// Versión con pocas líneas, hacia arriba y hacia abajo, para pantallas verticales
const FEW = {
  1: [[0, 0.6], [2, 1.3, [0.6, 1]], [4, 0.46], [6, 0.8, [0.5, 1]]],
  '-1': [[1, 1.3], [3, 0.42], [5, 0.62, [0.4, 1]], [7, 0.5]],
};
function makeCircuit() {
  const uniforms = {
    uTime: { value: 0 }, uGrow: { value: 0 }, uBase: { value: 0 }, uPulse: { value: 0 },
    uSel: { value: new THREE.Vector3() }, uAc: { value: new THREE.Color() }, // tajada abierta: ángulo, medio ancho y fuerza
  };
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms,
    vertexShader: 'attribute vec4 aT; attribute vec2 aK; varying vec4 vT; varying vec2 vK; void main(){ vT = aT; vK = aK; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      varying vec4 vT; varying vec2 vK; // recorrido, largo, distancia al eje en px, semilla | ángulo, grosor
      uniform float uTime, uGrow, uBase, uPulse; uniform vec3 uSel, uAc;
      void main(){
        float s = vT.x, L = vT.y, d = abs(vT.z);
        float shown = 1. - smoothstep(uGrow - .12, uGrow, s);
        float core = 1. - smoothstep(vK.y, vK.y + 1., d);
        float P = L + 2.2 + vT.w * 1.6;
        float back = mod(uTime * (.62 + .3 * vT.w) + vT.w * 17., P) - s; // distancia por detrás del pulso
        float beam = back > 0. ? exp(-back * 3.4) : 0.;
        float tip = uGrow < L + .3 ? exp(-max(uGrow - s, 0.) * 5.) : 0.;
        float da = abs(atan(sin(vK.x - uSel.x), cos(vK.x - uSel.x)));
        float sel = uSel.z * (1. - smoothstep(uSel.y, uSel.y + .1, da));
        float light = max(beam * uPulse, tip * .8);
        float halo = exp(-d * d * .09) * .2 * light;
        vec3 col = mix(vec3(.62, .67, .78), vec3(1.), clamp(light * 1.6, 0., 1.));
        col = mix(col, uAc, sel * .85 * (1. - light));
        gl_FragColor = vec4(col, shown * clamp(core * (uBase + sel * .44 + light) + halo, 0., 1.));
      }`,
  }));
  mesh.frustumCulled = false;
  mesh.renderOrder = -1;
  mesh.position.z = -0.4; // detrás del aro
  let longest = 1, filled = false;
  /** px = tamaño de un píxel; box = espacio libre desde el centro hacia cada lado, en unidades. */
  function rebuild(px, box, few) {
    const pos = [], aT = [], aK = [], idx = [];
    longest = 1;
    const HALF = 7 * px; // la cinta es más ancha que la línea para dejar sitio al resplandor
    const ribbon = (pts, s0, L, seed, ang, thick, fixed) => {
      let s = s0;
      pts.forEach((p, i) => {
        const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
        const u1 = [p[0] - a[0], p[1] - a[1]], u2 = [b[0] - p[0], b[1] - p[1]];
        const l1 = Math.hypot(...u1), l2 = Math.hypot(...u2);
        const n1 = l1 ? [-u1[1] / l1, u1[0] / l1] : [-u2[1] / l2, u2[0] / l2], n2 = l2 ? [-u2[1] / l2, u2[0] / l2] : n1;
        let nx = n1[0] + n2[0], ny = n1[1] + n2[1];
        const k = 2 / (nx * nx + ny * ny);
        nx *= k; ny *= k;
        if (!fixed) s += l1;
        const base = pos.length / 3;
        pos.push(p[0] + nx * HALF, p[1] + ny * HALF, 0, p[0] - nx * HALF, p[1] - ny * HALF, 0);
        aT.push(s, L, 7, seed, s, L, -7, seed);
        aK.push(ang, thick, ang, thick);
        if (i) idx.push(base - 2, base - 1, base, base, base - 1, base + 1);
      });
    };
    const node = (p, s, L, seed, ang) => {
      const c = [];
      for (let i = 0; i <= 20; i++) c.push([p[0] + Math.cos((i / 20) * TAU) * 4.5 * px, p[1] + Math.sin((i / 20) * TAU) * 4.5 * px]);
      ribbon(c, s, L, seed, ang, 0.6, true);
    };
    const len = (pts) => pts.reduce((t, p, i) => (i ? t + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);
    // En pantallas anchas salen por los lados; en celular, por arriba y por abajo
    const wide = Math.min(box.l, box.r) > 1.55;
    [1, -1].forEach((dir) => {
      const far = wide ? (dir > 0 ? box.r : box.l) : (dir > 0 ? box.t : box.b);
      if (far < 1.4) return;
      const at = (x, y) => (wide ? [x * dir, y] : [y, x * dir]);
      (few && !wide ? FEW : TRACES)[dir].forEach(([lv, end, step, branch], n) => {
        const [y0, f] = LEVELS[lv];
        const room = wide ? (y0 > 0 ? box.t : box.b) : (y0 > 0 ? box.r : box.l);
        const seed = ((n * 0.381 + (dir > 0 ? 0.13 : 0.57)) % 1);
        const X = (q) => 1.3 + (far - 1.3) * q;
        const sg = Math.sign(y0), gap = 0.13 * room;
        let y = sg * Math.max(Math.abs(y0), Math.abs(f) * room * (few && !wide ? 0.9 : 1));
        const x0 = Math.sqrt(1.2 * 1.2 - y0 * y0);
        const b1 = 1.25 + (1 - Math.abs(y0)) * 0.16;
        const b2 = b1 + Math.abs(y - y0);
        const xe = Math.max(b2 + 0.1, X(end));
        const p = [[x0, y0], [b1, y0]];
        if (b2 - b1 > 0.01) p.push([b2, y]);
        if (step && X(step[0]) > b2 + 0.05) { const g = gap * step[1]; p.push([X(step[0]), y], [X(step[0]) + Math.abs(g), y + g]); y += g; }
        p.push([xe, y]);
        const pts = p.map((q) => at(...q)), L = len(pts), ang = Math.atan2(pts[0][0], pts[0][1]);
        longest = Math.max(longest, L);
        // La línea se corta en el borde del círculo que la remata, no en su centro
        const tip = end < 1 ? at(xe + 4.5 * px, y) : null;
        ribbon(pts, 0, L, seed, ang, 0.6);
        if (tip) node(tip, L, L, seed, ang);
        const xb = branch && Math.max(b2 + 0.08, X(branch[0]));
        if (branch && xb < xe - 0.05) {
          const g = gap * branch[1], xf = Math.max(xb + Math.abs(g) + 0.12, X(branch[2]));
          const q = [[xb, y], [xb + Math.abs(g), y + g], [xf, y + g]].map((v) => at(...v));
          const s0 = len(p.slice(0, -1)) + xb - p[p.length - 2][0], s1 = s0 + len(q);
          longest = Math.max(longest, s1);
          ribbon(q, s0, L, seed, ang, 0.6);
          node(at(xf + 4.5 * px, y + g), s1, L, seed, ang);
        }
      });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aT', new THREE.Float32BufferAttribute(aT, 4));
    g.setAttribute('aK', new THREE.Float32BufferAttribute(aK, 2));
    g.setIndex(idx);
    mesh.geometry.dispose();
    mesh.geometry = g;
    filled = idx.length > 0;
  }
  return { mesh, uniforms, rebuild, get longest() { return longest; }, get filled() { return filled; } };
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(BG);
  renderer.toneMapping = THREE.NoToneMapping; // sin filtro: los colores del logo salen exactos
  const T = { ...DEFAULT };
  const scene = new THREE.Scene();
  const pm = new THREE.PMREMGenerator(renderer);
  const envMap = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 200);
  const key = new THREE.DirectionalLight(0xc3d0f0, 0.95);
  key.position.set(-3, 4, 5);
  scene.add(key, new THREE.HemisphereLight(0xa9b8de, 0x1a1e2c, 1.3));

  const root = new THREE.Group();
  scene.add(root);
  const logo = makeLogo(envMap);
  scene.add(logo.group); // fuera del aro: al terminar la carga viaja a su sitio en la cabecera
  const ring = new THREE.Group();
  const circuit = makeCircuit();
  root.add(ring);
  scene.add(circuit.mesh); // fuera del aro: las líneas siempre se ven derechas

  // Escala exterior y marca que viaja hasta la tajada abierta
  const N = 144;
  const tick = new Float32Array(N * 6);
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU, s = Math.sin(a), c = Math.cos(a), r = i % 12 ? 1.145 : 1.165;
    tick.set([s * 1.13, c * 1.13, 0, s * r, c * r, 0], i * 6);
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(tick, 3));
  const ticks = new THREE.LineSegments(tg, new THREE.LineBasicMaterial({ color: 0x99a2b3, transparent: true, opacity: 0 }));
  ring.add(ticks);
  const mark = new Sector(new THREE.MeshBasicMaterial({ color: 0xff0476 }), 0.006, 0.001, 0);
  ring.add(mark.mesh);

  // Aro interior: tres arcos con los colores del logo que giran despacio
  const inner = new THREE.Group();
  root.add(inner);
  const arcs = [['#ff0476', 0, 1.5], ['#ffffff', 2.1, 0.55], ['#fd68a6', 3.6, 0.9]].map(([c, a, w]) => {
    const s = new Sector(new THREE.MeshBasicMaterial({ color: c }), 0.006, 0.001, 0);
    inner.add(s.mesh);
    return { s, a, w };
  });

  // ---------- Punto del que nace el aro, y ondas de pulso ----------
  const pulse = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 2.7), new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uDot: { value: 0 }, uA: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2() }, uCol: { value: new THREE.Color(T.acc) } }, // ondas: radio y fuerza
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      varying vec2 p; uniform float uDot; uniform vec2 uA, uB; uniform vec3 uCol;
      float wave(float r, vec2 w){ float d = r - w.x; float f = fwidth(r); return w.y * (exp(-max(-d, 0.) * 13.) * step(d, 0.) * .4 + (1. - smoothstep(f, f * 2.5, abs(d)))); }
      void main(){
        float r = length(p);
        float dot_ = uDot > 0. ? (1. - smoothstep(uDot - fwidth(r), uDot + fwidth(r), r)) + .55 * exp(-r / (uDot * 1.6)) : 0.;
        gl_FragColor = vec4(uCol, clamp(dot_ + (wave(r, uA) + wave(r, uB)) * (1. - smoothstep(1.02, 1.3, r)), 0., 1.));
      }`,
  }));
  pulse.position.z = 0.1;
  pulse.renderOrder = 5;
  root.add(pulse);
  const PINK = new THREE.Color(T.acc);
  const paintAccent = () => {
    PINK.set(T.acc);
    pulse.material.uniforms.uCol.value.set(T.acc).convertLinearToSRGB(); // este material no convierte colores
    arcs[0].s.mesh.material.color.set(T.acc);
    arcs[2].s.mesh.material.color.set(T.soft);
    mark.mesh.material.color.set(T.acc);
    trail?.forEach((q) => q.mesh.material.color.set(T.acc));
  };

  // ---------- Carga con el aro: el punto sale del centro, da la vuelta y deja el trazo detrás ----------
  const trail = [0, 1, 2].map(() => { const q = new Sector(new THREE.MeshBasicMaterial({ color: T.acc }), 0.006, 0.001, 0); q.mesh.visible = false; root.add(q.mesh); return q; });
  const turnEnd = (quick) => (quick ? 1.95 : 3.5);
  const turn = () => (build.quick ? [0.3, 1.15] : [0.55, 2.5]); // cuándo empieza y termina la vuelta
  /** Cuánto lleva la vuelta: 0 al salir, 1 al cerrarla; sigue contando después para que termine la última tajada. */
  const lap = () => { const [a, b] = turn(), u = (build.t - a) / (b - a); return u <= 0 ? 0 : u < 1 ? (u + inOut(u)) / 2 : 1 + (u - 1) / 2; };
  paintAccent();
  function sweep() {
    const on = T.sweep && !build.done, [s0, s1] = turn(), t = build.t;
    trail.forEach((q) => { q.mesh.visible = on && t > s0; });
    if (!on) { pulse.position.set(0, 0, 0.1); return; }
    const p = Math.min(1, lap()), from = -Math.PI / Math.max(1, slices.length), r = T.ri - 0.0385;
    // Al cerrar la vuelta el trazo se recoge y deja ver los tres arcos de siempre
    const tail = t > s1 ? inOut((t - s1) / 0.75) : 0;
    trail.forEach((q, i) => {
      const a = Math.max(tail, i / 3), b = Math.max(a + 1e-4, Math.min(p, (i + 1) / 3));
      q.mesh.visible = q.mesh.visible && b - a > 2e-4;
      q.set(from + a * TAU, from + b * TAU, r - 0.005, r + 0.005);
    });
    const out = t < s1 ? inOut((t - s0 * 0.3) / (s0 * 0.7)) * r : 0, a = from + p * TAU, pu = pulse.material.uniforms;
    pulse.position.set(Math.sin(a) * out, Math.cos(a) * out, 0.1);
    pu.uDot.value = t < s1 ? lerp(0.03, 0.018, out / r) * outExpo(t / 0.3) : 0;
    const w = clamp01((t - s1) / 0.8);
    pu.uA.value.set(lerp(T.ri, 1.25, 1 - Math.pow(1 - w, 3)), t > s1 ? 0.28 * (1 - w) : 0);
  }

  // ---------- Tajadas ----------
  const BODY = new THREE.Color(T.body), BODY_ON = new THREE.Color(T.bodyOn), OFF = new THREE.Color(0x333946);
  let slices = [];
  let signature = '';
  let hot = new Set(); // proyectos con novedades
  function setProjects(list) {
    const sig = list.map((p) => p.id + p.accent).join('|');
    if (sig === signature) return;
    signature = sig;
    // Los mismos proyectos en el mismo orden: solo cambian de color
    if (slices.length === list.length && list.every((p, i) => slices[i].id === p.id && !slices[i].next)) {
      slices.forEach((s, i) => { s.key = list[i].id + list[i].accent; s.accent.set(list[i].accent); s.body.mesh.material.userData.u.uAc.value.set(list[i].accent); });
      dirty = true;
      wake();
      return;
    }
    // Los mismos proyectos en otro orden: cada tajada que cambia se recoge y vuelve a salir con el otro proyecto
    const key = (p) => p.id + p.accent, now = slices.map((s) => (s.next ? key(s.next) : s.key));
    if (build.done && now.length === list.length && list.map(key).sort().join() === [...now].sort().join()) {
      slices.forEach((s, i) => { s.next = s.key === key(list[i]) ? null : list[i]; });
      dirty = true;
      wake();
      return;
    }
    slices.forEach((s) => [s.body, s.strip].forEach((x) => { ring.remove(x.mesh); x.mesh.geometry.dispose(); x.mesh.material.dispose(); }));
    slices = list.map((p, i) => {
      const body = new Sector(sliceMaterial(new THREE.Color(p.accent), envMap));
      const strip = new Sector(new THREE.MeshBasicMaterial(), 0.01, 0.002);
      ring.add(body.mesh, strip.mesh);
      return { id: p.id, key: key(p), next: null, grow: 1, i, open: 0, hot: hot.has(p.id) ? 1 : 0, body, strip, accent: new THREE.Color(p.accent), a0: 0, a1: 0, mid: 0 };
    });
    dirty = true;
    wake();
  }

  let hover = null, dirty = true;
  const markPos = { a: 0, w: 0 };
  function layout(age, dt) {
    const n = slices.length;
    if (!n) return;
    const step = TAU / n;
    const going = T.sweep && !build.done, passed = lap() * n;
    const extra = Math.min(1.1, 0.35 + n * 0.08); // cuánto se ensancha la que se abre
    const w = slices.map((s) => 1 + s.open * extra);
    const sum = w.reduce((a, b) => a + b, 0);
    let acc = 0, num = 0, den = 0;
    const raw = w.map((x) => { const a = acc; acc += (x / sum) * TAU; return [a, acc]; });
    // La tajada abierta crece hacia ambos lados sin moverse de su sitio
    slices.forEach((s, i) => { num += s.open * (i * step - (raw[i][0] + raw[i][1]) / 2); den += s.open; });
    const rest = -step / 2;
    const shift = den > 0 ? lerp(rest, num / den, Math.min(1, den)) : rest;
    slices.forEach((s, i) => {
      // Primero es un anillo fino; después cada tajada crece hacia afuera, una tras otra
      const k = (going ? 1 - Math.pow(1 - clamp01((passed - i) / 1.5), 3) : outExpo((age - 0.5 - i * (0.62 / n)) / 0.8)) * inOut(s.grow);
      const own = going ? litGoal * k : lit; // en la carga cada tajada se enciende cuando pasa el punto
      s.a0 = raw[i][0] + shift;
      s.a1 = raw[i][1] + shift;
      s.mid = (s.a0 + s.a1) / 2;
      const RI = T.ri;
      const ro = lerp(RI + 0.03, RO, k) + s.open * 0.075;
      s.body.set(s.a0, s.a1, RI, ro);
      const u = s.body.mesh.material.userData.u;
      u.uRo.value = ro;
      u.uOpen.value = s.open;
      u.uLit.value = own;
      u.uRi.value = RI;
      u.uBand.value = T.panel;
      u.uGlow.value = lerp(T.glow, T.hot, s.hot);
      u.uFine.value = spot.r < 230 ? 0 : T.panel; // en celular el panel grabado estorbaría a los nombres
      s.strip.set(s.a0, s.a1, RI + 0.012, RI + 0.026 + s.open * 0.012);
      const z = s.open * 0.1 - (1 - k) * 0.12;
      s.body.mesh.position.z = z;
      s.strip.mesh.position.z = z + 0.067;
      s.body.mesh.visible = s.strip.mesh.visible = age > 0 || going;
      s.body.mesh.material.color.lerpColors(BODY, BODY_ON, s.open);
      s.strip.mesh.material.color.lerpColors(OFF, s.accent, own * lerp(T.dim, 1, Math.max(s.open, s.hot * (T.hot > T.glow ? 1 : 0))));
      if (k < 1) s.strip.mesh.material.color.lerp(PINK, going ? 4 * k * (1 - k) : 1 - k);
    });
    const on = slices.find((s) => s.id === hover);
    const f = Math.min(1, dt * 9);
    if (on) {
      if (markPos.w < 0.01) markPos.a = on.mid;
      markPos.a += Math.atan2(Math.sin(on.mid - markPos.a), Math.cos(on.mid - markPos.a)) * f;
    }
    markPos.w += ((on ? (on.a1 - on.a0) / 2 : 0) - markPos.w) * f;
    mark.mesh.visible = T.mark > 0 && markPos.w > 0.01;
    mark.set(markPos.a - markPos.w, markPos.a + markPos.w, T.mark, T.mark + 0.012);
  }

  // ---------- Encuadre ----------
  let W = 1, H = 1;
  let spot = { x: 0.5, y: 0.45, r: 200, top: 0, bottom: 400 };
  let brand = null; // centro y ancho del logo de la página, en píxeles
  const view = { cx: 0, cy: 0, r: 1 };
  function resize() {
    W = canvas.clientWidth || 1;
    H = canvas.clientHeight || 1;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    wake();
  }
  new ResizeObserver(resize).observe(canvas);
  let circuitKey = '', circuitOn = true, few = false;
  function frameCamera() {
    const { x: cx, y: cy, r } = spot;
    const key = [W, H, cx, cy, r, spot.top, spot.bottom].map(Math.round).join();
    if (key !== circuitKey) {
      circuitKey = key;
      const px = T.view / r;
      circuit.rebuild(px, { l: cx * px, r: (W - cx) * px, t: (cy - spot.top) * px, b: (spot.bottom - cy) * px }, few);
    }
    Object.assign(view, { cx, cy, r });
    camera.position.set(0, 0, ((T.view / r) * (H / 2)) / Math.tan(THREE.MathUtils.degToRad(12)));
    circuit.mesh.scale.setScalar(1 - circuit.mesh.position.z / camera.position.z); // compensa que está más lejos
    camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
    camera.updateMatrixWorld();
  }

  // ---------- Bucle: se detiene si no se ve ----------
  const BORN = 3.15; // segundo en que el aro nace del punto
  const build = { t: 0, len: 5.2, quick: false, running: false, done: false, resolve: null, onProgress: null };
  let since = 9, rest = 0, colour = 0;
  let litGoal = 0, lit = 0, spin = 0;
  const listeners = new Set();
  let raf = 0, last = 0, visible = true;
  function frame(now) {
    raf = 0;
    if (T.calm && build.done && !hover && !dirty && now - last < 30 && markPos.w < 0.01 && since > 1 && slices.every((s) => !s.open && !s.next && s.grow === 1)) { if (visible && !document.hidden) wake(); return; }
    const real = (now - last) / 1000 || 0.016;
    const dt = Math.min(0.05, real);
    last = now;
    if (build.running) build.t += Math.min(0.2, real);
    const t = build.t;
    const age = build.done ? 99 : t - (T.sweep ? turn()[1] - 0.45 : build.quick ? 0.15 : BORN); // edad del aro
    const born = T.sweep ? outExpo(t / 0.7) : age <= 0 ? 0 : 1 - Math.pow(1 - clamp01(age / 0.85), 4);
    const snap = build.done || (T.sweep ? t > turn()[1] - 0.3 : build.quick || t > 1.35);
    lit += ((snap ? litGoal : 0) - lit) * Math.min(1, dt * (T.sweep && !build.done ? 7 : 3.5));

    colour += ((snap ? 1 : 0) - colour) * Math.min(1, dt * 5);

    // Logo: las piezas llegan de lejos, encajan y se enciende el color
    logo.parts.forEach((p) => {
      const a = build.quick || build.done ? 0 : 1 - outExpo((t - 0.05 - p.i * 0.07) / 1.15);
      p.mesh.position.copy(p.dir).multiplyScalar(a * 1.1);
      p.mesh.position.z = a * (p.i % 2 ? 1.2 : -1.2);
      p.mesh.rotation.set(a * 2.2, a * -2.8, a * 1.4);
      p.mesh.scale.setScalar(Math.max(0.001, 1 - a));
      p.face.color.lerpColors(p.dim, p.vivid, colour);
      p.side.color.copy(p.face.color);
      p.side.emissive.copy(p.face.color).multiplyScalar(0.18);
    });
    spin += (dt * TAU) / 15;
    // Gira completo, pero se demora cuando está de frente para que siempre se lea
    const lead = build.quick || build.done ? 0 : Math.pow(1 - clamp01(t / 1.8), 3) * -TAU;
    logo.group.rotation.y = spin - 0.86 * Math.sin(spin) + lead;

    let moving = !build.done || dirty;
    slices.forEach((s) => {
      if (s.next) {
        s.grow = Math.max(0, s.grow - dt * 2.4);
        if (!s.grow) {
          const p = s.next;
          Object.assign(s, { id: p.id, key: p.id + p.accent, next: null, open: 0, hot: hot.has(p.id) ? 1 : 0 });
          s.accent.set(p.accent);
          s.body.mesh.material.userData.u.uAc.value.set(p.accent);
        }
        moving = true;
      } else if (s.grow < 1) { s.grow = Math.min(1, s.grow + dt * 1.8); moving = true; }
    });
    slices.forEach((s) => {
      const goal = hover === s.id ? 1 : 0;
      if (Math.abs(goal - s.open) > 0.001) { s.open += (goal - s.open) * Math.min(1, dt * 8.5); moving = true; } else s.open = goal;
      const h = hot.has(s.id) ? 1 : 0;
      if (Math.abs(h - s.hot) > 0.004) { s.hot += (h - s.hot) * Math.min(1, dt * 3); moving = true; } else if (s.hot !== h) { s.hot = h; moving = true; }
    });
    if (moving || Math.abs(lit - litGoal) > 0.004 || hover || markPos.w > 0.01) layout(age, dt);
    dirty = false;
    inner.rotation.z -= dt * 0.22;
    inner.visible = age > 0.3;
    const grow = outExpo((age - 0.3) / 1.2) * (0.12 + 0.88 * lit);
    if (!build.done || Math.abs(lit - litGoal) > 0.002 || !arcs.ready) { arcs.forEach((q) => q.s.set(q.a, q.a + Math.max(0.001, q.w * grow), T.ri - 0.042, T.ri - 0.035)); arcs.ready = build.done; }
    ticks.visible = T.scale;
    circuit.mesh.visible = circuitOn && circuit.filled;
    ticks.material.opacity = clamp01((age - 0.9) / 0.8) * lerp(0.16, 0.34, lit);
    ring.scale.setScalar(Math.max(0.0001, born));
    ring.rotation.z = T.sweep ? 0 : (1 - outExpo(age / 1.7)) * 1.1;
    // Las líneas de circuito crecen desde el aro ya formado y luego llevan pulsos de luz
    const cu = circuit.uniforms;
    cu.uTime.value += dt;
    const reach = build.done ? 1 : inOut((age - 0.8) / (build.quick ? 0.9 : 1.15));
    cu.uGrow.value = build.done ? 99 : reach * (circuit.longest + 0.4);
    cu.uBase.value = 0.16;
    cu.uPulse.value += ((build.done ? 0.48 : 0) - cu.uPulse.value) * Math.min(1, dt * 2);
    const sel = slices.find((s) => s.id === hover);
    if (sel) { cu.uAc.value.copy(sel.accent); cu.uSel.value.set(sel.mid, (sel.a1 - sel.a0) / 2, sel.open); }
    else cu.uSel.value.z *= Math.max(0, 1 - dt * 7);
    // El punto rosa late donde estaba el logo y se abre en onda al nacer el aro
    const pu = pulse.material.uniforms;
    const wait = build.done || build.quick ? -1 : t - (BORN - 0.75);
    pu.uDot.value = age > 0 ? 0.034 * Math.max(0, 1 - age / 0.25) : wait > 0 ? 0.034 * outExpo(wait / 0.35) * (1 + 0.28 * Math.sin(wait * 13)) : 0;
    if (!build.done) pu.uA.value.set(born * 1.25, age > 0 ? 0.75 * Math.max(0, 1 - age / 1.1) : 0);
    sweep();
    // En la entrada privada el aro respira: dos ondas suaves que salen del centro
    if (build.done) {
      rest += dt;
      [pu.uA, pu.uB].forEach((q, i) => {
        const c = ((rest + i * 0.55) % 3.6) / 2.4;
        q.value.set(0.42 + 0.88 * (1 - Math.pow(1 - clamp01(c), 2)), litGoal || c > 1 ? 0 : (i ? 0.2 : 0.42) * Math.sin(Math.min(1, c * 5) * Math.PI / 2) * (1 - c));
      });
    } else pu.uB.value.y = 0;

    root.updateMatrixWorld();
    frameCamera();
    // El logo deja el centro libre y vuela hasta la cabecera
    const fly = build.done || build.quick ? 1 : inOut((t - 1.65) / 0.95);
    if (build.done) since += dt;
    logo.group.visible = !T.sweep && since < 0.45;
    if (brand && logo.group.visible) {
      const px = T.view / view.r;
      const logoSize = (Math.min(150, view.r * 0.5) * px) / 0.823; // discreto: 150 px de ancho como máximo
      logo.group.position.set(fly * (brand.x - view.cx) * px, fly * (view.cy - brand.y) * px, 0.1 * (1 - fly));
      logo.group.scale.setScalar(lerp(logoSize, (brand.w * px) / 0.823, fly));
      logo.group.rotation.y = lerp(logo.group.rotation.y, 0, fly);
    }
    renderer.render(scene, camera);
    listeners.forEach((fn) => fn());

    if (build.running) {
      const p = clamp01(t / build.len);
      if (build.onProgress) build.onProgress(T.sweep ? Math.min(1, lap()) : p);
      if (p >= 1) { build.running = false; build.done = true; dirty = true; build.resolve?.(); }
    }
    if (visible && !document.hidden) wake();
  }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) { last = performance.now(); wake(); } }).observe(canvas);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { last = performance.now(); wake(); } });

  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(), hit = new THREE.Vector3(), nrm = new THREE.Vector3(), tmp = new THREE.Vector3();
  resize();
  return {
    setProjects,
    /** Cambia los colores y las proporciones del aro; lo que no se indique queda como de fábrica. */
    setTheme(t = {}) {
      Object.assign(T, DEFAULT, t);
      renderer.setClearColor(T.bg);
      BODY.set(T.body);
      BODY_ON.set(T.bodyOn);
      paintAccent();
      arcs.ready = false;
      circuitKey = '';
      dirty = true;
      wake();
    },
    /** Proyectos con novedades: brillan más que el resto. */
    setHot(ids) { hot = new Set(ids); wake(); },
    /** Apaga las líneas de adorno cuando la página pone las suyas. */
    setCircuit(on) { circuitOn = on; wake(); },
    /** Menos líneas en pantallas verticales (acyz.space). */
    fewLines() { few = true; circuitKey = ''; wake(); },
    /** Dónde va el centro del aro y su radio, en píxeles dentro del lienzo. */
    place(x, y, r, logoAt, top = 0, bottom = H) { spot = { x, y, r, top, bottom }; dirty = true; brand = logoAt || null; wake(); },
    /** Tajada bajo el puntero, 'centro' si está sobre el logo, o null. */
    pick(clientX, clientY) {
      const b = canvas.getBoundingClientRect();
      ndc.set(((clientX - b.left) / b.width) * 2 - 1, 1 - ((clientY - b.top) / b.height) * 2);
      ray.setFromCamera(ndc, camera);
      nrm.set(0, 0, 1).applyQuaternion(root.quaternion);
      plane.setFromNormalAndCoplanarPoint(nrm, tmp.copy(nrm).multiplyScalar(0.065));
      if (!ray.ray.intersectPlane(plane, hit)) return null;
      root.worldToLocal(hit);
      const r = Math.hypot(hit.x, hit.y);
      if (r < T.ri * 0.9) return 'centro';
      if (r < T.ri || r > RO + 0.08) return null;
      const a = Math.atan2(hit.x, hit.y);
      const s = slices.find((q) => { const d = Math.atan2(Math.sin(a - q.mid), Math.cos(a - q.mid)); return Math.abs(d) <= (q.a1 - q.a0) / 2; });
      return s ? s.id : null;
    },
    /** Muestra la carga completa (o la corta) y termina con el aro en su sitio. */
    build({ quick = false, lit: on = false, onProgress } = {}) {
      Object.assign(build, { t: 0, quick, len: T.sweep ? turnEnd(quick) : quick ? 1.9 : 5.1, running: true, done: false, onProgress });
      litGoal = on ? 1 : 0;
      lit = 0;
      since = 0;
      colour = 0;
      rest = 2.4;
      hover = null;
      spin = 0;
      slices.forEach((s) => { s.open = 0; });
      dirty = true;
      last = performance.now();
      wake();
      return new Promise((res) => { build.resolve = res; });
    },
    skip() { if (build.running) build.t = Math.max(build.t, T.sweep ? turn()[1] - 0.15 : BORN - 0.4); },
    /** Termina la carga de golpe (pestaña en segundo plano o equipo muy lento). */
    finish() { if (build.running) { build.t = build.len; build.running = false; build.done = true; dirty = true; wake(); } },
    hover(id) { if (hover !== id) { hover = id; wake(); } },
    onFrame(fn) { listeners.add(fn); },
    /** Centro de cada tajada en pantalla, para colocar su nombre. */
    anchors() {
      const u = view.r / T.view; // píxeles por unidad
      const fine = spot.r >= 230;
      return slices.map((s) => {
        const ro = RO + s.open * 0.075;
        const thin = !T.panel;
        const rin = T.ri + (fine && !thin ? 0.063 : 0.035), rout = ro - (thin ? 0.02 : fine ? 0.084 : 0.058), side = fine && !thin ? 0.042 : 0.024;
        const r = (rin + rout) / 2;
        const cx = Math.sin(s.mid) * r, cy = Math.cos(s.mid) * r;
        tmp.set(cx, cy, 0.07 + s.open * 0.1).applyMatrix4(root.matrixWorld).project(camera);
        // Ancho libre: hasta dónde llega un bloque de esa altura sin tocar el marco de la tajada
        const half = (s.a1 - s.a0) / 2, h = 26 / u;
        const inside = (x, y) => {
          const q = Math.hypot(x, y);
          if (q < rin || q > rout) return false;
          const d = Math.abs(Math.atan2(Math.sin(Math.atan2(x, y) - s.mid), Math.cos(Math.atan2(x, y) - s.mid)));
          return q * Math.sin(Math.max(0, half - d)) > side;
        };
        let x = 0.1;
        while (x < 0.5 && inside(cx + x, cy + h) && inside(cx - x, cy + h) && inside(cx + x, cy - h) && inside(cx - x, cy - h)) x += 0.004;
        return { id: s.id, k: clamp01(s.grow * 3 - 2), x: ((tmp.x + 1) / 2) * W, y: ((1 - tmp.y) / 2) * H, w: 2 * x * u };
      });
    },
  };
}
