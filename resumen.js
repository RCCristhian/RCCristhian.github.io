// El resumen del día: qué cobrar, qué pagar, qué entregar y qué hicieron los demás.
// Se abre al tocar el pronóstico o el botón del sol; nunca solo. Si algo no se pudo consultar, lo dice.
import { forecast, freeOfMonth, paysAlone, leftText, kindOf, daysLeft } from './cuentas.js?v=2';

const RAYB = 'https://ray-b.com/api/novedades.php?resumen=1';
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const money = (n, cur = 'PEN') => `${{ PEN: 'S/', USD: 'US$', EUR: '€' }[cur] || cur} ${new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;
const when = (n) => (n < 0 ? `venció hace ${plural(-n, 'día', 'días')}` : n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días`);

export async function readRayb(supabase) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('sin sesión');
  const r = await fetch(RAYB, { headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store', signal: AbortSignal.timeout(14000) });
  if (!r.ok) throw new Error(String(r.status));
  const j = await r.json();
  if (!Array.isArray(j.cobrar)) throw new Error('sin datos');
  return j;
}

/** fin y rayb: los datos, o null si no se pudieron consultar. Devuelve lo que va en cada cuadro. */
export function build({ fin, worth, other = '', rayb, recent, failing, now = new Date() }) {
  const today = iso(now), left = (d) => daysLeft({ expires: d.slice(0, 10) }, today), valid = (d) => /^\d{4}-\d\d-\d\d/.test(d || '');
  const FIN = '/finanzas/', ADM = 'https://ray-b.com/admin';
  const cobrar = [], pagar = [], entregar = [], hicieron = [], lost = { cobrar: [], pagar: [], entregar: [], hicieron: failing };
  let free = null, end = null;
  if (fin) {
    const data = { debts: [], bills: [], transactions: [], incomeSources: [], ...fin };
    free = { ...freeOfMonth(data, today.slice(0, 7), today), cur: data.settings?.primaryCurrency || 'PEN' };
    if (typeof worth === 'number') end = forecast(data, worth, today).months[0];
    if (end) end.other = other;
    if (free.nextPay && left(free.nextPay.date) <= 7) cobrar.push({ n: left(free.nextPay.date), t: free.nextPay.name, s: when(left(free.nextPay.date)), href: FIN });
    for (const d of data.debts) {
      const rest = d.totalAmount - d.paidAmount;
      if (rest <= 0.005 || !valid(d.dueDate) || left(d.dueDate) > 7) continue;
      (d.direction === 'owed_to_me' ? cobrar : pagar).push({ n: left(d.dueDate), t: d.name, s: [d.personOrEntity, when(left(d.dueDate))].filter(Boolean).join(', '), m: money(rest, d.currency), bad: left(d.dueDate) < 0, href: FIN });
    }
    for (const b of data.bills) {
      if (b.status !== 'pending' || !valid(b.dueDate) || left(b.dueDate) > 7) continue;
      const n = left(b.dueDate), alone = paysAlone(b);
      pagar.push({ n, t: b.name, s: alone ? `se paga solo ${n <= 0 ? 'hoy' : when(n)}` : n < 0 ? when(n) : `vence ${when(n)}`, m: money(b.amount, b.currency), bad: n < 0 && !alone, href: FIN });
    }
    for (const d of data.documents || []) {
      if (!valid(d.expires) || left(d.expires) > d.remindDays) continue;
      pagar.push({ n: left(d.expires), t: d.name, s: `${kindOf(d).label}, ${leftText(d, today).toLowerCase()}`, bad: left(d.expires) < 0, href: '/finanzas/#documentos' });
    }
  } else { lost.cobrar.push('Finanzas'); lost.pagar.push('Finanzas'); }
  if (rayb) {
    for (const c of rayb.cobrar) {
      const days = valid(c.date) ? -left(c.date) : null;
      cobrar.push({ n: days === null ? 0 : -days, t: c.t, s: `${c.k}${days === null ? '' : days <= 0 ? ', facturado hoy' : `, facturado hace ${plural(days, 'día', 'días')}`}`, m: money(c.a, c.cur), bad: days > 30, href: `${ADM}#finanzas`, ext: true });
    }
    if (rayb.det?.n) pagar.push({ n: 0, t: rayb.det.n === 1 ? 'Detracción de Ray-B' : `${rayb.det.n} detracciones de Ray-B`, s: 'de facturas ya emitidas', m: money(rayb.det.pen), href: `${ADM}#finanzas`, ext: true });
    for (const e of rayb.entregar) {
      const n = left(e.due);
      entregar.push({ n, t: e.t, s: n < 0 ? `debió salir hace ${plural(-n, 'día', 'días')}` : `se entrega ${when(n)}`, bad: n < 0, href: ADM, ext: true });
    }
  } else for (const k of ['cobrar', 'pagar', 'entregar']) lost[k].push('Ray-B');
  // Desde ayer. Las visitas de CC17 van en una sola línea.
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
  const acts = recent.filter((n) => n.src !== 'finanzas' && n.ts >= from), visits = acts.filter((n) => n.src === 'cc17');
  for (const n of acts) {
    if (n.src === 'cc17') { if (n !== visits[0]) continue; }
    hicieron.push({ src: n.src, t: n.src === 'cc17' ? `${plural(visits.length, 'visita', 'visitas')} a CC17` : n.title, s: n.src === 'cc17' ? '' : n.sub || n.label, href: n.href, ext: n.ext });
  }
  for (const l of [cobrar, pagar, entregar]) l.sort((a, b) => a.n - b.n);
  return { free, end, lost, boxes: [
    { id: 'cobrar', title: 'Por cobrar', list: cobrar, none: 'Nada pendiente de cobro' },
    { id: 'pagar', title: 'Por pagar y renovar', list: pagar, none: 'Nada vence esta semana' },
    { id: 'entregar', title: 'Por entregar', list: entregar, none: rayb?.sinFecha ? '' : 'No hay entregas activas', more: rayb?.sinFecha ? `${plural(rayb.sinFecha, 'proyecto activo', 'proyectos activos')} sin fecha de entrega` : '' },
    { id: 'hicieron', title: 'Qué hicieron desde ayer', list: hicieron, none: 'Sin movimientos' },
  ] };
}

const MAX = 4;
export function html(r, esc, now = new Date()) {
  const h = now.getHours(), hi = h < 12 ? 'Buenos días' : h < 19 ? 'Buenas tardes' : 'Buenas noches';
  const month = now.toLocaleDateString('es-PE', { month: 'long' }).toLowerCase();
  const row = (x) => `<a class="rs-row" href="${esc(x.href)}"${x.ext ? ' target="_blank" rel="noreferrer"' : ''}><span><b>${esc(x.t)}</b>${x.s ? `<small class="${x.bad ? 'bad' : ''}">${esc(x.s)}</small>` : ''}</span>${x.m ? `<em>${esc(x.m)}</em>` : ''}</a>`;
  const box = (b) => {
    const lost = r.lost[b.id], extra = b.list.length - MAX;
    return `<section class="rs-box" data-box="${b.id}"><h4>${b.title}${b.list.length ? `<i>${b.list.length}</i>` : ''}</h4>${b.list.slice(0, MAX).map(row).join('')}${extra > 0 ? `<p>y ${extra} más</p>` : ''}${!b.list.length && !lost.length && b.none ? `<p>${b.none}</p>` : ''}${b.more ? `<p>${b.more}</p>` : ''}${lost.length ? `<p class="bad">No se pudo consultar ${esc(lost.join(', '))}</p>` : ''}</section>`;
  };
  const f = r.free, e = r.end, has = e && (e.income || e.out);
  return `<div class="modal-head rs-head"><div><h3>${hi}, Cristhian</h3><p>${now.toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '')}</p></div><button class="m-close" type="button" data-cerrar aria-label="Cerrar">×</button></div>
    ${has ? `<a class="rs-free" href="/finanzas/"><span>A fin de ${month} te quedarías con<small>lo que tienes, más lo que cobrarás, menos lo que gastarás</small></span><b class="${e.end < 0 ? 'down' : 'up'}">${esc((e.end < 0 ? '− ' : '') + money(Math.abs(e.end), f.cur))}${e.other ? `<small>+ ${esc(e.other)}</small>` : ''}</b></a>` : ''}
    <div class="rs-grid">${r.boxes.map(box).join('')}</div>`;
}
