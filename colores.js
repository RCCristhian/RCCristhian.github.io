// El color de acyz.space. Toda la paleta sale de un solo acento: se parte de los tonos del tema rosa, hechos a mano,
// y se giran hacia el color elegido en un espacio donde los colores se ven igual de fuertes (OKLCH).
// Con el rosa de siempre el resultado es exactamente el original.
export const ROSA = '#FF0476';
export const MAX = 5; // colores que se pueden guardar
const KEY = 'acyz_colores', CSS = 'acyz_color_css';

const VARS = {
  '--bg': '#110B10', '--panel': '#1E141C', '--panel-2': '#2C1E28', '--ink2': '#C2B6BE', '--ink3': '#9A8A94',
  '--core': '#180F16', '--core-l': '#6B4D60', '--core-l2': '#3A2936', '--wire': '#C4AEBB', '--tint': '#F4D6E6',
  '--acc': ROSA, '--acc-deep': '#CB0259', '--acc-hi': '#E00366', '--acc-soft': '#FD68A6',
  '--pin-card': '#1A1118', '--pin-key': '#261A23', '--pin-hi': '#33232F', '--pin-line': '#4A3543',
};
const TONES = { finanzas: '#F2A9C6', rayb: '#FE4C98', cc17: '#FD8DBB', plan12: '#CFC6CC', plano: '#9F8F9A', recorridos: '#B5567F', fundo: '#E3CBB9', otro: '#D9B8C8' };
const STAGE = { bg: '#110B10', body: '#35252F', bodyOn: '#56404D', acc: ROSA, soft: '#FD68A6' };

const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
function toLch(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
}
function rgb(L, C, h) {
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
const fits = (c) => c.every((v) => v > -0.0005 && v < 1.0005);
/** El color más parecido que una pantalla puede mostrar: baja la intensidad, no cambia el tono. */
function inGamut(L, C, h) {
  let c = rgb(L, C, h);
  if (!fits(c)) { let lo = 0, hi = C; for (let i = 0; i < 12; i++) { const q = (lo + hi) / 2; if (fits(rgb(L, q, h))) lo = q; else hi = q; } c = rgb(L, lo, h); }
  return c.map((v) => gam(Math.min(1, Math.max(0, v))));
}
const toHex = (c) => `#${c.map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
export const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

const P = toLch(ROSA);
export function palette(hex = ROSA) {
  const A = toLch(hex), turn = A[2] - P[2], k = A[1] / P[1];
  const shift = (base) => {
    if (hex === ROSA) return base;
    if (base === ROSA) return hex;
    const [L, C, h] = toLch(base);
    return toHex(inGamut(Math.min(0.97, Math.max(0.05, L + (A[0] - P[0]) * 0.6 * Math.min(1, C / P[1]))), C * k, h + turn));
  };
  const map = (o) => Object.fromEntries(Object.entries(o).map(([n, v]) => [n, shift(v)]));
  const vars = map(VARS);
  // Sobre este fondo va texto blanco: nunca demasiado claro
  if (hex !== ROSA) for (const [n, top] of [['--acc-deep', 0.53], ['--acc-hi', 0.57]]) { const q = toLch(vars[n]); if (q[0] > top) vars[n] = toHex(inGamut(top, q[1], q[2])); }
  // Íconos y nombres de sección: nunca tan oscuros que se pierdan en el fondo
  const atLeast = (c, min) => { const q = toLch(c); return hex === ROSA || q[0] >= min ? c : toHex(inGamut(min, q[1], q[2])); };
  vars['--acc-soft'] = atLeast(vars['--acc-soft'], 0.66);
  const tones = Object.fromEntries(Object.entries(map(TONES)).map(([n, c]) => [n, atLeast(c, 0.6)]));
  return { vars, tones, stage: { ...map(STAGE), soft: vars['--acc-soft'] } };
}

// ---------- Guardados ----------
const clean = (l) => [...new Set((Array.isArray(l) ? l : []).filter(isHex).map((c) => c.toUpperCase()))].filter((c) => c !== ROSA).slice(0, MAX);
/** list: colores guardados · on: el que usa este equipo · t: cuándo cambió la lista */
export function load() {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* dato dañado */ }
  const list = clean(v?.list), on = isHex(v?.on) ? v.on.toUpperCase() : ROSA;
  return { list, on: list.includes(on) ? on : ROSA, t: Number(v?.t) || 0 };
}
export function save(st) { try { localStorage.setItem(KEY, JSON.stringify(st)); return true; } catch { return false; } }
/** Pinta la página. Con keep queda listo para que la próxima vez abra ya con ese color. */
export function paint(pal, keep) {
  const root = document.documentElement;
  for (const [n, v] of Object.entries(pal.vars)) root.style.setProperty(n, v);
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', pal.vars['--bg']);
  if (keep) try { localStorage.setItem(CSS, root.style.cssText); } catch { /* sin memoria */ }
}
/** Junta lo de este equipo con lo de la cuenta: vale la lista que cambió al final. */
export async function sync(supabase, st) {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data?.user) return st;
  const r = data.user.user_metadata?.acyz_colores, t = Number(r?.t) || 0;
  if (t > st.t) { const list = clean(r.list); return { list, on: list.includes(st.on) ? st.on : ROSA, t }; }
  if (st.t > t) await supabase.auth.updateUser({ data: { acyz_colores: { list: st.list, t: st.t } } });
  return st;
}

// ---------- Rueda ----------
const CMAX = 0.27;
/** Rueda de color: el ángulo es el tono y la distancia al centro, la intensidad. light: claro u oscuro. */
export function createWheel(canvas, knob, light, onPick) {
  const N = canvas.width = canvas.height = 220, ctx = canvas.getContext('2d');
  let L = P[0], C = P[1], h = P[2], drawn = -1;
  const color = () => toHex(inGamut(L, C, h));
  function draw() {
    if (Math.abs(drawn - L) < 0.004) return;
    drawn = L;
    const img = ctx.createImageData(N, N), R = N / 2;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const dx = x + 0.5 - R, dy = y + 0.5 - R, r = Math.hypot(dx, dy);
      if (r > R) continue;
      const c = inGamut(L, (r / R) * CMAX, Math.atan2(-dy, dx)), i = (y * N + x) * 4;
      img.data[i] = c[0] * 255; img.data[i + 1] = c[1] * 255; img.data[i + 2] = c[2] * 255; img.data[i + 3] = Math.min(1, R - r) * 255;
    }
    ctx.putImageData(img, 0, 0);
  }
  function place() {
    const q = Math.min(1, C / CMAX) * 50;
    knob.style.left = `${50 + Math.cos(h) * q}%`; knob.style.top = `${50 - Math.sin(h) * q}%`; knob.style.background = color();
    light.value = String(Math.round(L * 100));
  }
  const at = (e) => {
    const b = canvas.getBoundingClientRect(), dx = (e.clientX - b.left) / b.width * 2 - 1, dy = (e.clientY - b.top) / b.height * 2 - 1;
    h = Math.atan2(-dy, dx); C = Math.min(1, Math.hypot(dx, dy)) * CMAX;
    place(); onPick(color());
  };
  const box = canvas.parentElement;
  box.addEventListener('pointerdown', (e) => { e.preventDefault(); box.setPointerCapture(e.pointerId); at(e); });
  box.addEventListener('pointermove', (e) => { if (box.hasPointerCapture(e.pointerId)) at(e); });
  light.addEventListener('input', () => { L = light.value / 100; draw(); place(); onPick(color()); });
  return { set(hex) { [L, C, h] = toLch(hex); L = Math.min(0.85, Math.max(0.45, L)); draw(); place(); } };
}
