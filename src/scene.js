// Portada de acyz.space: el logo ACYZ al centro y un aro con una tajada por proyecto.
// La misma escena sirve para la carga, la entrada privada y la portada.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const BG = 0x0b0e14;
const TAU = Math.PI * 2;
const RI = 0.57, RO = 1; // radio interior y exterior del aro
const VIEW = 1.2; // radio que debe caber en el espacio reservado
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
  const u = { uAc: { value: accent }, uRo: { value: 1 }, uOpen: { value: 0 }, uLit: { value: 0 }, uFine: { value: 1 } };
  m.userData.u = u;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aInf; varying vec4 vInf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvInf = aInf;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vInf; uniform vec3 uAc; uniform float uRo, uOpen, uLit, uFine;
        float ln(float d, float w){ float p = fwidth(d); return 1. - smoothstep(w, w + p * 1.3, abs(d)); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (vInf.w > .5) {
          float r = vInf.x, side = min(vInf.y, vInf.z);
          float t = clamp((r - ${RI.toFixed(3)}) / (uRo - ${RI.toFixed(3)}), 0., 1.);
          diffuseColor.rgb *= mix(.62, 1.2, t);
          // luz del proyecto que sube desde el borde interior
          totalEmissiveRadiance += uAc * uLit * pow(1. - t, 2.4) * (.12 + .15 * uOpen);
          // panel grabado dentro de la tajada
          float b = min(side, min(r - ${(RI + 0.045).toFixed(3)}, uRo - .066 - r)) - .018;
          totalEmissiveRadiance += mix(vec3(.3, .36, .5), uAc, .25 + .55 * uOpen) * ln(b, .0008) * uFine * (.16 + .3 * uOpen);
          diffuseColor.rgb *= b > 0. ? mix(1., .8, uFine) : 1.;
          // marcas finas en la banda exterior
          float mid = (vInf.y - vInf.z) * .5 / r;
          float q = mid / .0291;
          float tick = 1. - smoothstep(.07, .07 + fwidth(q) * 1.2, abs(fract(q) - .5));
          float band = step(uRo - .05, r) * step(r, uRo - .026) * step(.026, side);
          totalEmissiveRadiance += mix(vec3(.34, .4, .54), uAc, uLit * (.35 + .65 * uOpen)) * tick * band * (.3 + .7 * uOpen);
        }`);
  };
  return m;
}

export function createStage(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setClearColor(BG);
  renderer.toneMapping = THREE.NoToneMapping; // sin filtro: los colores del logo salen exactos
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
  root.add(ring);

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
    uniforms: { uDot: { value: 0 }, uA: { value: new THREE.Vector2() }, uB: { value: new THREE.Vector2() } }, // ondas: radio y fuerza
    vertexShader: 'varying vec2 p; void main(){ p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      varying vec2 p; uniform float uDot; uniform vec2 uA, uB;
      float wave(float r, vec2 w){ float d = r - w.x; float f = fwidth(r); return w.y * (exp(-max(-d, 0.) * 13.) * step(d, 0.) * .4 + (1. - smoothstep(f, f * 2.5, abs(d)))); }
      void main(){
        float r = length(p);
        float dot_ = uDot > 0. ? (1. - smoothstep(uDot - fwidth(r), uDot + fwidth(r), r)) + .55 * exp(-r / (uDot * 1.6)) : 0.;
        gl_FragColor = vec4(1., .016, .463, clamp(dot_ + (wave(r, uA) + wave(r, uB)) * (1. - smoothstep(1.02, 1.3, r)), 0., 1.));
      }`,
  }));
  pulse.position.z = 0.1;
  pulse.renderOrder = 5;
  root.add(pulse);
  const PINK = new THREE.Color(0xff0476);

  // ---------- Tajadas ----------
  const BODY = new THREE.Color(0x222a3c), BODY_ON = new THREE.Color(0x333e5c), OFF = new THREE.Color(0x333946);
  let slices = [];
  let signature = '';
  function setProjects(list) {
    const sig = list.map((p) => p.id + p.accent).join('|');
    if (sig === signature) return;
    signature = sig;
    slices.forEach((s) => [s.body, s.strip].forEach((x) => { ring.remove(x.mesh); x.mesh.geometry.dispose(); x.mesh.material.dispose(); }));
    slices = list.map((p, i) => {
      const body = new Sector(sliceMaterial(new THREE.Color(p.accent), envMap));
      const strip = new Sector(new THREE.MeshBasicMaterial(), 0.01, 0.002);
      ring.add(body.mesh, strip.mesh);
      return { id: p.id, i, open: 0, body, strip, accent: new THREE.Color(p.accent), a0: 0, a1: 0, mid: 0 };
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
      const k = outExpo((age - 0.5 - i * (0.62 / n)) / 0.8);
      s.a0 = raw[i][0] + shift;
      s.a1 = raw[i][1] + shift;
      s.mid = (s.a0 + s.a1) / 2;
      const ro = lerp(RI + 0.03, RO, k) + s.open * 0.075;
      s.body.set(s.a0, s.a1, RI, ro);
      const u = s.body.mesh.material.userData.u;
      u.uRo.value = ro;
      u.uOpen.value = s.open;
      u.uLit.value = lit;
      u.uFine.value = spot.r < 230 ? 0 : 1; // en celular el panel grabado estorbaría a los nombres
      s.strip.set(s.a0, s.a1, RI + 0.012, RI + 0.026 + s.open * 0.012);
      const z = s.open * 0.1 - (1 - k) * 0.12;
      s.body.mesh.position.z = z;
      s.strip.mesh.position.z = z + 0.067;
      s.body.mesh.visible = s.strip.mesh.visible = age > 0;
      s.body.mesh.material.color.lerpColors(BODY, BODY_ON, s.open);
      s.strip.mesh.material.color.lerpColors(OFF, s.accent, lit * (0.7 + 0.3 * s.open));
      if (k < 1) s.strip.mesh.material.color.lerp(PINK, 1 - k);
    });
    const on = slices.find((s) => s.id === hover);
    const f = Math.min(1, dt * 9);
    if (on) {
      if (markPos.w < 0.01) markPos.a = on.mid;
      markPos.a += Math.atan2(Math.sin(on.mid - markPos.a), Math.cos(on.mid - markPos.a)) * f;
    }
    markPos.w += ((on ? (on.a1 - on.a0) / 2 : 0) - markPos.w) * f;
    mark.mesh.visible = markPos.w > 0.01;
    mark.set(markPos.a - markPos.w, markPos.a + markPos.w, 1.128, 1.14);
  }

  // ---------- Encuadre ----------
  let W = 1, H = 1;
  let spot = { x: 0.5, y: 0.45, r: 200 };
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
  function frameCamera() {
    const { x: cx, y: cy, r } = spot;
    Object.assign(view, { cx, cy, r });
    camera.position.set(0, 0, ((VIEW / r) * (H / 2)) / Math.tan(THREE.MathUtils.degToRad(12)));
    camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
    camera.updateMatrixWorld();
  }

  // ---------- Bucle: se detiene si no se ve ----------
  const BORN = 3.15; // segundo en que el aro nace del punto
  const build = { t: 0, len: 5.2, quick: false, running: false, done: false, resolve: null, onProgress: null };
  let since = 9, rest = 0, colour = 0;
  let litGoal = 0, lit = 0, spin = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  const listeners = new Set();
  let raf = 0, last = 0, visible = true;
  function frame(now) {
    raf = 0;
    const real = (now - last) / 1000 || 0.016;
    const dt = Math.min(0.05, real);
    last = now;
    if (build.running) build.t += Math.min(0.2, real);
    const t = build.t;
    const age = build.done ? 99 : t - (build.quick ? 0.15 : BORN); // edad del aro
    const born = age <= 0 ? 0 : 1 - Math.pow(1 - clamp01(age / 0.85), 4);
    const snap = build.quick || build.done || t > 1.35;
    lit += ((snap ? litGoal : 0) - lit) * Math.min(1, dt * 3.5);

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
      const goal = hover === s.id ? 1 : 0;
      if (Math.abs(goal - s.open) > 0.001) { s.open += (goal - s.open) * Math.min(1, dt * 8.5); moving = true; } else s.open = goal;
    });
    if (moving || Math.abs(lit - litGoal) > 0.004 || hover || markPos.w > 0.01) layout(age, dt);
    dirty = false;
    inner.rotation.z -= dt * 0.22;
    inner.visible = age > 0.3;
    const grow = outExpo((age - 0.3) / 1.2) * (0.12 + 0.88 * lit);
    if (!build.done || Math.abs(lit - litGoal) > 0.002 || !arcs.ready) { arcs.forEach((q) => q.s.set(q.a, q.a + Math.max(0.001, q.w * grow), 0.528, 0.535)); arcs.ready = build.done; }
    ticks.material.opacity = clamp01((age - 0.9) / 0.8) * lerp(0.16, 0.34, lit);
    ring.scale.setScalar(Math.max(0.0001, born));
    ring.rotation.z = (1 - outExpo(age / 1.7)) * 1.1;
    // El punto rosa late donde estaba el logo y se abre en onda al nacer el aro
    const pu = pulse.material.uniforms;
    const wait = build.done || build.quick ? -1 : t - (BORN - 0.75);
    pu.uDot.value = age > 0 ? 0.034 * Math.max(0, 1 - age / 0.25) : wait > 0 ? 0.034 * outExpo(wait / 0.35) * (1 + 0.28 * Math.sin(wait * 13)) : 0;
    if (!build.done) pu.uA.value.set(born * 1.25, age > 0 ? 0.75 * Math.max(0, 1 - age / 1.1) : 0);
    // En la entrada privada el aro respira: dos ondas suaves que salen del centro
    if (build.done) {
      rest += dt;
      [pu.uA, pu.uB].forEach((q, i) => {
        const c = ((rest + i * 0.55) % 3.6) / 2.4;
        q.value.set(0.42 + 0.88 * (1 - Math.pow(1 - clamp01(c), 2)), litGoal || c > 1 ? 0 : (i ? 0.2 : 0.42) * Math.sin(Math.min(1, c * 5) * Math.PI / 2) * (1 - c));
      });
    } else pu.uB.value.y = 0;

    pointer.sx += (pointer.x - pointer.sx) * Math.min(1, dt * 3);
    pointer.sy += (pointer.y - pointer.sy) * Math.min(1, dt * 3);
    root.rotation.set(-0.1 + pointer.sy * 0.09, -0.17 + pointer.sx * 0.12, 0);
    root.updateMatrixWorld();
    frameCamera();
    // El logo deja el centro libre y vuela hasta la cabecera
    const fly = build.done || build.quick ? 1 : inOut((t - 1.65) / 0.95);
    if (build.done) since += dt;
    logo.group.visible = since < 0.45;
    if (brand && logo.group.visible) {
      const px = VIEW / view.r;
      const logoSize = (Math.min(150, view.r * 0.5) * px) / 0.823; // discreto: 150 px de ancho como máximo
      logo.group.position.set(fly * (brand.x - view.cx) * px, fly * (view.cy - brand.y) * px, 0.1 * (1 - fly));
      logo.group.scale.setScalar(lerp(logoSize, (brand.w * px) / 0.823, fly));
      logo.group.rotation.y = lerp(logo.group.rotation.y, 0, fly);
    }
    renderer.render(scene, camera);
    listeners.forEach((fn) => fn());

    if (build.running) {
      const p = clamp01(t / build.len);
      if (build.onProgress) build.onProgress(p);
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
    /** Dónde va el centro del aro y su radio, en píxeles dentro del lienzo. */
    place(x, y, r, logoAt) { spot = { x, y, r }; dirty = true; brand = logoAt || null; wake(); },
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
      if (r < RI * 0.9) return 'centro';
      if (r < RI || r > RO + 0.08) return null;
      const a = Math.atan2(hit.x, hit.y);
      const s = slices.find((q) => { const d = Math.atan2(Math.sin(a - q.mid), Math.cos(a - q.mid)); return Math.abs(d) <= (q.a1 - q.a0) / 2; });
      return s ? s.id : null;
    },
    /** Muestra la carga completa (o la corta) y termina con el aro en su sitio. */
    build({ quick = false, lit: on = false, onProgress } = {}) {
      Object.assign(build, { t: 0, quick, len: quick ? 1.9 : 5.1, running: true, done: false, onProgress });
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
    skip() { if (build.running) build.t = Math.max(build.t, BORN - 0.4); },
    /** Termina la carga de golpe (pestaña en segundo plano o equipo muy lento). */
    finish() { if (build.running) { build.t = build.len; build.running = false; build.done = true; dirty = true; wake(); } },
    hover(id) { if (hover !== id) { hover = id; wake(); } },
    point(x, y) { pointer.x = x; pointer.y = y; },
    onFrame(fn) { listeners.add(fn); },
    /** Centro de cada tajada en pantalla, para colocar su nombre. */
    anchors() {
      return slices.map((s) => {
        const r = (RI + 0.03 + RO + s.open * 0.075) / 2;
        tmp.set(Math.sin(s.mid) * r, Math.cos(s.mid) * r, 0.07 + s.open * 0.1).applyMatrix4(root.matrixWorld).project(camera);
        return { id: s.id, x: ((tmp.x + 1) / 2) * W, y: ((1 - tmp.y) / 2) * H };
      });
    },
  };
}
