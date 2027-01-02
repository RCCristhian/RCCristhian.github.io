// Avisos con la página cerrada. El servidor (supabase/avisos.ts) mira cada 5 minutos si pasó algo y manda el aviso a cada equipo que los activó.
const SERVER = 'https://cegnqgqftdiramaoebsy.supabase.co/functions/v1/acyz-avisos';
const KINDS = [['rayb', 'Ray-B'], ['fundo', 'Fundo'], ['finanzas', 'Pagos y documentos'], ['cc17', 'Visitas de CC17']];
const START = ['rayb', 'fundo', 'finanzas'];
const QUE = 'acyz_avisos_que';
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isApple = () => /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), (c) => c.charCodeAt(0));
const read = () => { try { const v = JSON.parse(localStorage.getItem(QUE)); return Array.isArray(v) ? v : START; } catch { return START; } };
const save = (v) => { try { localStorage.setItem(QUE, JSON.stringify(v)); } catch { /* sin memoria */ } };

// Va aparte, en /avisos/, para no intervenir en ninguna otra página
const registration = () => navigator.serviceWorker.getRegistration('/avisos/');
async function install() {
  const reg = await navigator.serviceWorker.register('/avisos/sw.js', { scope: '/avisos/' });
  const w = reg.active || reg.waiting || reg.installing;
  if (w && w.state !== 'activated') await new Promise((ok, no) => { w.addEventListener('statechange', () => (w.state === 'activated' ? ok() : w.state === 'redundant' && no(new Error('sw')))); setTimeout(ok, 8000); });
  return reg;
}
async function store(supabase, sub, que) {
  const k = sub.toJSON().keys;
  const { error } = await supabase.rpc('acyz_avisos_guardar', { p_endpoint: sub.endpoint, p_p256dh: k.p256dh, p_auth: k.auth, p_que: que });
  if (error) throw error;
}

export function menu({ supabase, btn, note, box, menuBtn }) {
  let sub = null, busy = false;
  const say = (t) => { note.hidden = !t; note.textContent = t || ''; };
  function paint() {
    btn.setAttribute('aria-checked', String(!!sub));
    btn.disabled = busy;
    box.hidden = !sub;
    const que = read();
    box.innerHTML = KINDS.map(([id, name]) => `<button class="sw hijo" type="button" role="switch" data-que="${id}" aria-checked="${que.includes(id)}"><span>${name}</span></button>`).join('');
  }
  async function look() {
    if (!supported()) { btn.disabled = true; say(isApple() && !standalone() ? 'Para activarlos, abre ACYZ desde su ícono en la pantalla de inicio.' : 'Este navegador no permite avisos.'); return; }
    if (busy) return;
    sub = Notification.permission === 'granted' ? (await (await registration())?.pushManager.getSubscription()) || null : null;
    paint();
    if (Notification.permission === 'denied') say('Los avisos están bloqueados. Permítelos en los ajustes del equipo.');
  }
  async function on() {
    // El permiso se pide primero: el iPhone solo lo acepta justo después del toque
    if (await Notification.requestPermission() !== 'granted') { say('Falta tu permiso para mandarte avisos.'); return; }
    const r = await fetch(`${SERVER}?clave`, { cache: 'no-store' }).catch(() => null);
    const key = r?.ok ? (await r.json()).clave : '';
    if (!key) { say('El servicio de avisos no responde. Prueba en un rato.'); return; }
    const reg = await install();
    const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
    try { await store(supabase, s, read()); } catch (e) { await s.unsubscribe(); throw e; }
    sub = s;
    say('Listo. Te llegará un aviso de prueba.');
    fetch(SERVER, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prueba: s.endpoint }) }).catch(() => {});
  }
  async function off() {
    await supabase.rpc('acyz_avisos_quitar', { p_endpoint: sub.endpoint }).then(({ error }) => { if (error) throw error; });
    await sub.unsubscribe();
    sub = null; say('');
  }
  async function act(job) {
    if (busy) return;
    busy = true; btn.disabled = true; say('');
    try { await job(); } catch { say('No se pudo guardar. Revisa tu conexión y prueba otra vez.'); }
    busy = false; paint();
  }
  btn.addEventListener('click', () => act(sub ? off : on));
  box.addEventListener('click', (e) => {
    const id = e.target.closest('[data-que]')?.dataset.que;
    if (!id || !sub) return;
    act(async () => { const now = read(), next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id]; await store(supabase, sub, next); save(next); });
  });
  menuBtn.addEventListener('click', () => look().catch(() => {}));
  paint();
}
