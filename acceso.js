// El portero de acyz.space, de Finanzas y de la Finanzas de Misael (/misael/): un solo código.
// Misael tiene su propio PIN, su sesión y su Face ID; nada se comparte con las otras dos.
// - Google: se pide una vez cada 90 días en cada equipo.
// - PIN o Face ID: al abrir. Con una vez basta para acyz.space y Finanzas.
// Es un bloqueo de pantalla. Del PIN y de la cuenta aquí solo están sus huellas.
const SUPABASE_URL = 'https://cegnqgqftdiramaoebsy.supabase.co';
const SUPABASE_KEY = 'sb_publishable_oOBGRvcqeH1QxFnG7zIY0g_A_eNAk6u';
const MISAEL = location.pathname.startsWith('/misael/');
const AUTH_KEY = MISAEL ? 'misael_auth' : 'sb-cegnqgqftdiramaoebsy-auth-token'; // donde supabase-js guarda la sesión
const OWNER_HASH = 'ea0002d24b3735fee8362268911241631f37567c122a230e69251e59fd050b0b';
const [PIN_SALT, PIN_HASH] = MISAEL
  ? ['183e2462e9a5c046ea4a36a13b451b1a', '13c60692c700163f86698e8d5a34600f086be7cde431a682b6fdc42dab3de495']
  : ['be95b6554d4d4e576945809b0e26b0ff', '4f6410a58d963b6e87b0b27961b0ff27e029c1b0e960df1e20c94c0b79b12641'];
const DAY = 864e5, LOGIN_DAYS = 90, OFFER_DAYS = 14;
const [LOGIN, OPEN, FACE, FACE_LATER, TRIES] = ['login_at', 'open_at', 'face_id', 'face_later', 'pin_tries_v1'].map((k) => (MISAEL ? 'misael_' : 'acyz_') + k);

const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin memoria */ } };
const del = (k) => { try { localStorage.removeItem(k); } catch { /* sin memoria */ } };
const later = (ms) => new Promise((r) => setTimeout(r, ms));
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const isTouch = () => matchMedia('(pointer: coarse)').matches;
const isPc = () => matchMedia('(min-width:980px) and (hover:hover) and (pointer:fine)').matches;

// ---------- Google, una vez cada 90 días ----------
/** ¿La sesión es la del dueño? En la de Misael, quién entra lo decide la base de datos (misael_fin_ok). */
export async function isOwner(session) {
  const mail = (session?.user?.email || '').toLowerCase();
  if (!mail) return false;
  if (MISAEL) return true;
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('acyz.space:' + mail))) === OWNER_HASH;
}
/** La sesión guardada en este equipo, sin esperar a la red. */
export function storedSession() {
  try { const s = JSON.parse(get(AUTH_KEY)); return s?.refresh_token ? s : null; } catch { return null; }
}
export const markLogin = () => set(LOGIN, String(Date.now()));
/** Misael, a pedido del dueño: con Face ID activado en su equipo ya no se le pide nada más, hasta que pulse «Salir». */
const settled = () => MISAEL && !!get(FACE);
export function remembered() {
  if (settled() && Number(get(LOGIN)) > 0) return true;
  const at = Number(get(LOGIN));
  return at > 0 && at <= Date.now() + DAY && Date.now() - at < LOGIN_DAYS * DAY;
}
/** Olvida el ingreso en este equipo. El Face ID queda activado para la próxima vez. */
export function forget() { del(LOGIN); del(OPEN); }

let client = null;
/** Cliente de Supabase. Se descarga solo si hace falta: Finanzas abre sin conexión. */
export async function supabaseClient() {
  if (!client) {
    const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    client = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storageKey: AUTH_KEY } });
  }
  return client;
}
const urlBits = () => location.hash.slice(1) + '&' + location.search.slice(1);
export const cameFromGoogle = () => /(^|&)(access_token|code)=/.test(urlBits());
const googleFailed = () => /(^|&)error(_description)?=/.test(urlBits());

// Quien ya había entrado antes de este cambio no tiene que repetirlo
if (!get(LOGIN) && !cameFromGoogle()) {
  try {
    const s = storedSession();
    if (await isOwner(s)) set(LOGIN, String(Date.parse(s.user.last_sign_in_at) || Date.now()));
  } catch { /* se pedirá Google */ }
}

// ---------- Abierto o bloqueado ----------
// El celular se bloquea a los 15 minutos sin uso; la PC, a las 8 horas. En la tablet, que es el centro de control
// y está siempre abierta, se pide una vez por semana, se use o no. En la de Misael, la tablet es como el celular.
/** Tablet: pantalla táctil grande. El iPad se presenta como Mac, pero con pantalla táctil. */
export const isTablet = () => !MISAEL && isTouch() && navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) >= 700;
const grace = () => (isTablet() ? 7 * 1440 : isTouch() ? 15 : 480) * 60000;
export function isOpen() {
  if (settled() && Number(get(OPEN)) > 0) return true;
  const at = Number(get(OPEN));
  return at > 0 && at <= Date.now() + 60000 && Date.now() - at < grace();
}
const touch = () => set(OPEN, String(Date.now()));

// ---------- Face ID / Touch ID / Windows Hello ----------
const ua = navigator.userAgent;
export const faceName = /iPhone/.test(ua) ? 'Face ID'
  : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'Face ID o Touch ID'
    : /Macintosh/.test(ua) ? 'Touch ID' : /Windows/.test(ua) ? 'Windows Hello' : 'tu huella o rostro';
export const hasFace = () => !!get(FACE);
export async function faceSupported() {
  try { return !!window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { return false; }
}
const rand = (n) => crypto.getRandomValues(new Uint8Array(n));
const toB64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** Hay que llamarla desde un toque: el iPhone no deja activarlo de otra forma. */
export async function enableFace() {
  try {
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: rand(32),
      rp: { name: 'Acyz', id: location.hostname },
      user: { id: rand(16), name: MISAEL ? 'Finanzas de Misael' : 'Acyz', displayName: MISAEL ? 'Finanzas de Misael' : 'Acyz' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60000,
    } });
    if (!cred) return false;
    set(FACE, toB64(cred.rawId));
    navigator.storage?.persist?.().catch(() => {}); // que el navegador no lo borre por falta de espacio
    return hasFace();
  } catch { return false; }
}
export const disableFace = () => del(FACE);
async function checkFace(signal) {
  const id = get(FACE);
  const cred = await navigator.credentials.get({ signal, publicKey: {
    challenge: rand(32), rpId: location.hostname, userVerification: 'required', timeout: 60000,
    allowCredentials: [{ type: 'public-key', id: fromB64(id), transports: ['internal'] }],
  } });
  const flags = new Uint8Array(cred.response.authenticatorData)[32];
  return toB64(cred.rawId) === id && (flags & 4) === 4; // 4: el equipo verificó a la persona
}

// ---------- PIN ----------
async function pinMatches(code) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']);
  const salt = Uint8Array.from(PIN_SALT.match(/../g), (h) => parseInt(h, 16));
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 300000 }, key, 256)) === PIN_HASH;
}

// ---------- Ventana ----------
const CSS = `
#pinLock{--ok:#45C08A;--red:#E05468;--acc:var(--pin-acc,#FF0476);--ink:#F1EFEA;--ink2:#B4B8BD;--ink3:#8B9097;--ease:cubic-bezier(.22,1,.36,1);position:fixed;inset:0;z-index:400;display:grid;place-items:center;padding:16px;background:rgba(7,9,13,.72);color:var(--ink);font-size:15px;line-height:1.5;opacity:0;visibility:hidden;transition:opacity .3s,visibility 0s .3s}
#pinLock.open{opacity:1;visibility:visible;transition:opacity .3s}
#pinLock.solid{background:var(--pin-bg,#0B0E14)}#pinLock.solid.open{transition:none}
#pinLock *{box-sizing:border-box;margin:0}
#pinLock button{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation}
#pinLock button:focus-visible{outline:2px solid var(--ink);outline-offset:3px}
#pinLock [hidden]{display:none!important}
.pin-logo{display:none;position:absolute;left:50%;top:calc(9vh + env(safe-area-inset-top));width:78px;transform:translateX(-50%)}
.solid .pin-logo{display:block}
.pin-card{position:relative;width:min(340px,100%);padding:30px 28px 22px;border-radius:24px;background:var(--pin-card,#10141D);border:1px solid var(--pin-line,#2F3646);text-align:center;outline:0;transform:translateY(18px) scale(.97);transition:transform .45s var(--ease)}
.open .pin-card{transform:none}
.pin-close{position:absolute;top:10px;right:10px;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:none;display:grid;place-items:center}
#pinLock .pin-close{color:var(--ink3)}#pinLock .pin-close:hover{color:var(--ink)}.pin-close svg{width:18px;height:18px}
.solid .pin-close{display:none}
.pin-card h2{font-size:21px;font-weight:700;line-height:1.2;padding:0 22px}
.pin-card p{font-size:14px;color:var(--ink2);margin-top:6px!important}
.pin-stage{position:relative;width:250px;height:132px;margin:8px auto 4px!important}
.pin-stage>svg{position:absolute;inset:0;width:100%;height:100%;stroke:var(--ok);stroke-width:1.5;stroke-dasharray:60;stroke-dashoffset:60;opacity:0}
.pin-box{--x:calc(var(--i)*66px);--y:40px;position:absolute;left:0;top:0;width:52px;height:52px;border-radius:14px;background:var(--pin-key,#171C28);border:1.5px solid var(--pin-line,#353D50);display:grid;place-items:center;transform:translate(var(--x),var(--y));transition:transform .5s var(--ease),border-color .25s,background .25s,opacity .3s}
.pin-box::after{content:"";width:12px;height:12px;border-radius:50%;background:var(--ink);transform:scale(0);transition:transform .25s var(--ease)}
.pin-box.active{border-color:var(--pin-soft,#FD68A6)}.pin-box.filled{border-color:var(--acc)}.pin-box.filled::after{transform:none}
.grid .pin-box{--x:calc(56px + var(--gx)*86px);--y:calc(3px + var(--gy)*74px)}
.grid .pin-stage>svg{opacity:1;stroke-dashoffset:0;transition:stroke-dashoffset .3s .25s}
.ok .pin-stage>svg{opacity:0;transition:opacity .15s}
.ok .pin-box{--x:99px;--y:40px;opacity:0;border-color:var(--ok);transition:transform .35s var(--ease),opacity .2s .25s}
.pin-done{position:absolute;left:93px;top:34px;width:64px;height:64px;border-radius:18px;background:var(--ok);color:#08130D;display:grid;place-items:center;transform:scale(0);opacity:0}
.pin-done svg{width:34px;height:34px;stroke-dasharray:24;stroke-dashoffset:24}
.ok .pin-done{transform:none;opacity:1;transition:transform .5s .2s var(--ease),opacity .15s .2s}
.ok .pin-done svg{stroke-dashoffset:0;transition:stroke-dashoffset .35s .3s}
.error .pin-box{border-color:var(--red)}.error .pin-stage{animation:pinShake .4s}
@keyframes pinShake{20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}}
.pin-pad{display:grid;grid-template-columns:repeat(3,1fr);gap:9px}
#pinLock .pin-key{height:54px;padding:0;border-radius:14px;border:1px solid var(--pin-line,#2B3242);background:var(--pin-key,#171C28);font-size:21px;font-weight:600;display:grid;place-items:center;transition:background .15s,border-color .15s,transform .15s}
#pinLock .pin-key:hover{background:var(--pin-hi,#1F2635);border-color:var(--pin-line,#46506A)}#pinLock .pin-key:active{transform:scale(.95);background:var(--pin-hi,#2A3347)}
.pin-key svg{width:23px;height:23px;color:var(--ink2)}
.grid .pin-pad,.waiting .pin-pad{opacity:.35;pointer-events:none;transition:opacity .3s}
.pin-card .pin-msg{min-height:20px;margin-top:12px!important;color:#FFB9C3}
.face-big{display:grid;justify-items:center;gap:14px;width:100%;padding:24px 0 20px;margin:18px 0 0!important;border:1px solid var(--pin-line,#353D50);border-radius:18px;background:var(--pin-key,#171C28)}
#pinLock .face-big{font-size:16px;font-weight:700}#pinLock .face-big:hover,#pinLock .face-big:active{background:var(--pin-hi,#1F2635)}.face-big svg{width:54px;height:54px;color:var(--pin-soft,#FD68A6)}
.pin-main{width:100%;height:52px;margin-top:20px!important;border:0;border-radius:14px;display:flex;align-items:center;justify-content:center;gap:11px}
#pinLock .pin-main{background:var(--ink);color:#0B0E14;font-size:16px;font-weight:700}#pinLock .pin-main:disabled{opacity:.6}
.pin-link{min-height:44px;padding:0 14px;margin-top:6px!important;border:0;background:none}
#pinLock .pin-link{color:var(--ink2);font-size:14px;font-weight:600}#pinLock .pin-link:hover{color:var(--ink)}
@media(max-width:979px){#pinLock{place-items:end center;padding:0 10px calc(10px + env(safe-area-inset-bottom))}.pin-card{width:min(400px,100%);transform:translateY(60px)}}
@media(min-width:980px) and (hover:hover) and (pointer:fine){.pin-pad{display:none}}
@media(max-height:720px){.pin-logo{width:48px;top:calc(12px + env(safe-area-inset-top))}}
@media(max-height:640px){.solid .pin-logo{display:none}.pin-card{padding:18px 24px 12px}#pinLock .pin-key{height:44px}.pin-stage{margin:-4px auto -6px!important}}
`;
const stroke = 'fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
const FACE_SVG = `<svg viewBox="0 0 24 24" stroke-width="1.5" ${stroke}><path d="M3 8V5.500A2.500 2.500 0 0 1 5.500 3H8M16 3h2.500A2.500 2.500 0 0 1 21 5.500V8M21 16v2.500a2.500 2.500 0 0 1-2.500 2.500H16M8 21H5.500A2.500 2.500 0 0 1 3 18.500V16M8.500 9v1.500M15.500 9v1.500M12.200 9v3.800h-1M8.800 15.600c1.900 1.700 4.500 1.700 6.400 0"/></svg>`;
const GOOGLE_SVG = '<svg width="19" height="19" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>';
const LOGO = '<svg class="pin-logo" viewBox="40 40 1466 1270" aria-hidden="true"><polygon points="779,58 1125,648 1000,620 957,550 693,550 742,459 905,459 779,241 557,620 433,648" fill="#ff0476"/><polygon points="445,667 565,643 779,766 998,643 1113,667 779,860" fill="#fe2484"/><polygon points="440,694 767,881 767,1260 685,1128 685,925 520,832" fill="#cb025b"/><polygon points="409,690 540,916 460,965 409,877 221,1198 591,1198 545,1113 626,1068 753,1291 60,1291" fill="#cb0259"/><polygon points="791,881 1142,680 1204,787 967,1198 1320,1198 1477,1291 804,1291 1085,804 870,929 870,1128 791,1263" fill="#ffffff"/><polygon points="1218,809 1486,1269 1323,1172 1163,901" fill="#fd68a6"/></svg>';
const box = (i, x, y) => `<div class="pin-box" style="--i:${i};--gx:${x};--gy:${y}"></div>`;
const keyBtn = (k) => `<button class="pin-key" type="button" data-k="${k}">${k}</button>`;

const root = document.createElement('div');
root.id = 'pinLock';
root.setAttribute('role', 'dialog');
root.setAttribute('aria-modal', 'true');
root.setAttribute('aria-labelledby', 'pinTitle');
root.innerHTML = `<style>${CSS}</style>${LOGO}<div class="pin-card" tabindex="-1">
<button class="pin-close" type="button" aria-label="Cerrar"><svg viewBox="0 0 24 24" stroke-width="1.7" ${stroke}><path d="M6 6l12 12M18 6L6 18"/></svg></button>
<h2 id="pinTitle"></h2><p id="pinSub"></p>
<div data-v="face" hidden><button class="face-big" type="button">${FACE_SVG}<span>Entrar con ${faceName}</span></button></div>
<div data-v="pin" hidden><div class="pin-stage" aria-hidden="true"><svg viewBox="0 0 250 132" fill="none"><path d="M108 29h34M108 103h34M82 55v22M168 55v22"/></svg>
${box(0, 0, 0)}${box(1, 1, 0)}${box(2, 0, 1)}${box(3, 1, 1)}<div class="pin-done"><svg viewBox="0 0 24 24" stroke-width="2.4" ${stroke}><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div></div>
<div class="pin-pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(keyBtn).join('')}<span></span>${keyBtn(0)}<button class="pin-key" type="button" data-k="del" aria-label="Borrar"><svg viewBox="0 0 24 24" stroke-width="1.7" ${stroke}><path d="M9 5h11v14H9l-6-7zM12 9.500l5 5M17 9.500l-5 5"/></svg></button></div></div>
<div data-v="google" hidden><button class="pin-main go-google" type="button">${GOOGLE_SVG}<span>Ingresar con Google</span></button></div>
<div data-v="offer" hidden><button class="pin-main go-face" type="button">Activar ${faceName}</button></div>
<p class="pin-msg" id="pinMsg" role="alert"></p>
<button class="pin-link" type="button" hidden></button></div>`;
document.body.appendChild(root);

const $ = (s) => root.querySelector(s);
const card = $('.pin-card'), title = $('#pinTitle'), sub = $('#pinSub'), msg = $('#pinMsg'), link = $('.pin-link');
const boxes = [...root.querySelectorAll('.pin-box')];
let view = '', code = '', busy = false, timer = null, onLink = null, finish = null, faceAbort = null, wantFace = false;
let tries = { n: 0, until: 0 }; // aguanta recargas: { n: fallos seguidos, until: espera }
try { tries = JSON.parse(get(TRIES)) || tries; } catch { /* dato dañado */ }

function show(name, heading, text, linkText = '', linkFn = null) {
  view = name;
  root.querySelectorAll('[data-v]').forEach((el) => { el.hidden = el.dataset.v !== name; });
  title.textContent = heading; sub.textContent = text; msg.textContent = '';
  link.hidden = !linkText; link.textContent = linkText; onLink = linkFn;
}
function open(solid) {
  root.classList.toggle('solid', solid);
  root.classList.add('open');
  card.focus({ preventScroll: true });
}
function close(result) {
  clearTimeout(timer);
  const ctl = faceAbort; faceAbort = null; ctl?.abort();
  root.classList.remove('open');
  const done = finish; finish = null;
  done?.(result);
}
function paint() {
  boxes.forEach((b, i) => { b.classList.toggle('filled', i < code.length); b.classList.toggle('active', i === code.length && !busy); });
}
function waitTurn() {
  clearTimeout(timer);
  const left = Math.ceil((tries.until - Date.now()) / 1000);
  root.classList.toggle('waiting', left > 0);
  if (left > 0) { msg.textContent = `Demasiados intentos. Espera ${left} s.`; timer = setTimeout(waitTurn, 500); }
  else if (tries.until) { tries = { n: 0, until: 0 }; set(TRIES, JSON.stringify(tries)); msg.textContent = ''; }
}
async function showPin() {
  code = ''; busy = false;
  root.classList.remove('grid', 'ok', 'error');
  show('pin', 'Introduce tu PIN', isPc() ? 'Escríbelo con tu teclado' : 'Se verifica solo al completarlo');
  if (hasFace()) { link.hidden = false; link.textContent = `Usar ${faceName}`; onLink = tryFace; }
  paint(); waitTurn();
  if (!hasFace() && !wantFace && await faceSupported() && view === 'pin' && !busy) {
    link.hidden = false; link.textContent = `Quiero entrar con ${faceName}`;
    onLink = () => { wantFace = true; link.hidden = true; sub.textContent = `Pon tu PIN y luego activas ${faceName}`; };
  }
}
const stopFace = () => { const ctl = faceAbort; faceAbort = null; ctl?.abort(); };
const showFace = () => show('face', 'Hola', 'Confirma que eres tú', 'Usar mi PIN', () => { stopFace(); showPin(); });
async function tryFace(auto) {
  if (view !== 'face') { if (busy) return; showFace(); }
  stopFace();
  const mine = faceAbort = new AbortController();
  msg.textContent = '';
  let ok = false;
  try { ok = await checkFace(mine.signal); } catch { /* cancelado, no reconocido o el iPhone pide un toque */ }
  if (faceAbort !== mine || !finish) return;
  faceAbort = null;
  if (ok) { touch(); close(true); } else if (auto !== true) msg.textContent = 'No se pudo confirmar. Inténtalo otra vez o usa tu PIN.';
}
async function press(k) {
  if (view !== 'pin' || busy || tries.until > Date.now()) return;
  msg.textContent = '';
  code = k === 'del' ? code.slice(0, -1) : code + k;
  paint();
  if (code.length < 4) return;
  busy = true; paint();
  let ok = null;
  try { [ok] = await Promise.all([pinMatches(code), later(200)]); } catch { /* navegador sin cifrado */ }
  if (ok) {
    tries = { n: 0, until: 0 }; set(TRIES, JSON.stringify(tries));
    link.hidden = true;
    root.classList.add('grid'); // las casillas forman un cuadrado unido por líneas…
    await later(550);
    root.classList.add('ok'); // …y se funden en una sola, ya en verde
    title.textContent = 'PIN correcto'; sub.textContent = '';
    await later(750);
    touch(); busy = false;
    close(true);
    return;
  }
  root.classList.add('error');
  msg.textContent = ok === null ? 'Este navegador no puede verificar el PIN.' : 'PIN incorrecto. Inténtalo otra vez.';
  if (ok === false) { tries.n++; if (tries.n >= 5) tries.until = Date.now() + 30000; set(TRIES, JSON.stringify(tries)); }
  await later(500);
  root.classList.remove('error');
  code = ''; busy = false;
  paint(); if (tries.until) waitTurn();
}
root.addEventListener('click', (e) => {
  const k = e.target.closest('.pin-key');
  if (k) press(k.dataset.k);
  else if (e.target.closest('.face-big')) tryFace();
  else if (e.target.closest('.pin-link')) onLink?.();
  else if ((e.target === root || e.target.closest('.pin-close')) && !busy && !root.classList.contains('solid')) close(false);
});
document.addEventListener('keydown', (e) => {
  if (!root.classList.contains('open')) return;
  e.stopPropagation(); // nada de lo que hay detrás recibe teclas
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (view === 'face' && /^\d$/.test(e.key)) { stopFace(); showPin(); }
  if (view === 'pin' && /^\d$/.test(e.key)) { e.preventDefault(); press(e.key); }
  else if (view === 'pin' && e.key === 'Backspace') { e.preventDefault(); press('del'); }
  else if (e.key === 'Escape' && !busy && !root.classList.contains('solid')) close(false);
  else if (e.key === 'Tab') { // el foco no sale de la ventana
    const f = [...root.querySelectorAll('button')].filter((b) => b.offsetParent), i = f.indexOf(document.activeElement);
    e.preventDefault(); if (f.length) f[(i + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus();
  }
}, true);

let asking = null;
/** Pide Face ID o PIN. Devuelve true al pasar, false si se cerró la ventana. */
export function unlock({ solid = true } = {}) {
  asking ||= new Promise((res) => {
    finish = res;
    if (hasFace()) { showFace(); tryFace(true); } else showPin();
    open(solid);
  }).finally(() => { asking = null; });
  return asking;
}

/** Ofrece activar Face ID una vez dentro. Si se dice «Ahora no», vuelve a salir en dos semanas. */
export async function offerFace() {
  if (hasFace() || asking || finish) return;
  if (!wantFace && Date.now() < Number(get(FACE_LATER))) return;
  if (!(await faceSupported()) || asking || finish) return;
  wantFace = false;
  await new Promise((res) => {
    finish = res;
    show('offer', `Entra con ${faceName}`, MISAEL ? 'Actívalo una sola vez: después entrarás directo en este equipo, sin PIN ni Google.' : 'La próxima vez no tendrás que poner el PIN en este equipo.', 'Ahora no', () => close(false));
    open(false);
  });
  if (!hasFace()) set(FACE_LATER, String(Date.now() + OFFER_DAYS * DAY));
}
$('.go-face').addEventListener('click', async (e) => {
  const b = e.currentTarget;
  b.disabled = true; msg.textContent = '';
  const ok = await enableFace();
  b.disabled = false;
  if (ok) close(true); else msg.textContent = 'No se activó. Inténtalo otra vez.';
});

let watching = false, wired = false, lastTouch = 0;
function check() {
  if (!watching || asking) return;
  if (!remembered()) { location.reload(); return; }
  if (!isOpen()) { if (finish) close(false); unlock(); }
}
function used() {
  if (!watching || asking) return;
  if (!isOpen()) { check(); return; }
  if (!isTablet() && Date.now() - lastTouch > 15000) { lastTouch = Date.now(); touch(); }
}
/** Vuelve a bloquear tras un rato sin uso. */
export function watch() {
  watching = true;
  if (wired) return;
  wired = true;
  addEventListener('pointerdown', used, true);
  addEventListener('keydown', used, true);
  addEventListener('pageshow', check);
  setInterval(() => { if (isTablet() && document.visibilityState === 'visible') check(); }, 60000); // nadie la toca, pero se ve
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
    else if (!isTablet() && watching && !asking && isOpen()) touch();
  });
}
export const unwatch = () => { watching = false; };

// ---------- Entrada completa para páginas sin portada propia (Finanzas) ----------
function askGoogle(path, alertText) {
  show('google', 'Ingresa con tu cuenta', 'Solo se pide una vez cada 3 meses en este equipo.');
  msg.textContent = alertText;
  open(true);
  const b = $('.go-google');
  b.onclick = async () => {
    b.disabled = true; msg.textContent = '';
    try {
      const sb = await supabaseClient();
      const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: location.origin + path, queryParams: { prompt: 'select_account' } } });
      if (error) throw error;
    } catch { b.disabled = false; msg.textContent = 'No se pudo abrir Google. Revisa tu conexión.'; }
  };
  addEventListener('pageshow', (e) => { if (e.persisted) b.disabled = false; });
  return new Promise(() => {}); // no termina: la página se va a Google
}
/** Deja pasar solo con Google vigente y PIN o Face ID. */
export async function guard(path) {
  let alertText = googleFailed() ? 'Google no completó el ingreso. Inténtalo otra vez.' : '';
  if (cameFromGoogle()) {
    try {
      const sb = await supabaseClient();
      const { data } = await sb.auth.getSession();
      if (await isOwner(data?.session)) markLogin();
      else {
        if (data?.session) { await sb.auth.signOut({ scope: 'local' }); del(LOGIN); }
        alertText = data?.session ? 'Esa cuenta no tiene permiso para ingresar.' : 'Google no completó el ingreso. Inténtalo otra vez.';
      }
    } catch { alertText = 'No se pudo comprobar tu cuenta. Revisa tu conexión.'; }
  }
  if (location.hash || location.search) history.replaceState(null, '', path);
  const fresh = remembered();
  if (!isOpen()) await unlock();
  if (!fresh) await askGoogle(path, alertText);
  watch();
}
