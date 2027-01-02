// Lo que dice el centro al tocar Ray-B, Fundo o Plan 12: lo que falta cobrar, lo del mes y la rutina de hoy.
// Si algo no se pudo consultar devuelve null y el centro muestra la última novedad, como antes.
const DAY = 864e5;
const p2 = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const money = (n, cur = 'PEN') => `${{ PEN: 'S/', USD: '$', EUR: '€' }[cur] || cur} ${new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n)}`;
const left = (date, now) => Math.round((Date.parse(`${date.slice(0, 10)}T12:00:00Z`) - Date.parse(`${ymd(now)}T12:00:00Z`)) / DAY);

/** Ray-B: lo facturado que falta cobrar (soles y dólares aparte) y la próxima entrega. */
export function raybView(r, now = new Date()) {
  const sums = {};
  for (const c of r.cobrar || []) sums[c.cur || 'PEN'] = (sums[c.cur || 'PEN'] || 0) + (Number(c.a) || 0);
  const list = Object.entries(sums).filter(([, v]) => v > 0.005).sort((a, b) => b[1] - a[1]).map(([cur, v]) => money(v, cur));
  const next = [...(r.entregar || [])].sort((a, b) => a.due.localeCompare(b.due))[0];
  let when = '';
  if (next) { const n = left(next.due, now); when = n < 0 ? `debió salir hace ${-n} ${n === -1 ? 'día' : 'días'}` : n === 0 ? 'se entrega hoy' : n === 1 ? 'se entrega mañana' : `se entrega en ${n} días`; }
  return { big: list[0] || 'Al día', note: list.length ? `${list.length > 1 ? `+ ${list.slice(1).join(' + ')} ` : ''}por cobrar` : 'Nada por cobrar', next: next ? { t: next.t, when, late: left(next.due, now) < 0 } : null };
}

/** Fundo: lo que entró y lo que se gastó este mes. Los tratamientos no se suman: usan productos ya contados al comprarlos. */
const IN = [['ventas', 'total'], ['ingresos_financieros', 'total'], ['alquileres_pagos', 'monto']];
const OUT = [['compras_productos', 'total'], ['gastos_especificos', 'total'], ['gastos_generales', 'total'], ['jornales', 'total']];
export async function readFundo(fundo, now = new Date()) {
  const { data: { session } } = await fundo.auth.getSession();
  if (!session) return null;
  const from = `${now.getFullYear()}-${p2(now.getMonth() + 1)}-01`, to = ymd(new Date(now.getFullYear(), now.getMonth() + 1, 1));
  const sum = async ([table, col]) => {
    const { data, error } = await fundo.from(table).select(col).gte('fecha', from).lt('fecha', to).limit(1000);
    if (error) throw error;
    return data.reduce((a, r) => a + (Number(r[col]) || 0), 0);
  };
  const [a, b] = await Promise.all([IN, OUT].map((l) => Promise.all(l.map(sum)).then((v) => v.reduce((x, y) => x + y, 0))));
  return { month: now.toLocaleDateString('es-PE', { month: 'long' }).toLowerCase(), in: money(a), out: money(b) };
}

/** Plan 12: qué toca un día, según el plan que la propia página guarda en la ficha (W: semanas; tn: nombres). */
export function planDay(plan, date) {
  for (const [, d0, days] of plan?.W || []) {
    const i = left(date, new Date(`${d0}T12:00:00`));
    if (i < 0 || i > 6) continue;
    if (!days) return { rest: true };
    if (!days[i]) return null;
    const [type, state] = days[i];
    return { rest: type === 'REST', done: state === 'd', name: plan.tn?.[type]?.[1] || '' };
  }
  return null;
}
export async function readPlan(supabase) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return null;
  const { data, error } = await supabase.from('plan12_profiles').select('card').eq('user_id', session.user.id).maybeSingle();
  if (error) throw error;
  return data?.card?.plan || null;
}
export function planView(plan, now = new Date()) {
  const t = planDay(plan, ymd(now)), m = planDay(plan, ymd(new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)));
  if (!t || (!t.rest && !t.name)) return null;
  return { big: t.rest ? 'Descanso' : t.name, note: t.done ? 'Hecho hoy' : 'Hoy', next: m && (m.rest || m.name) ? `Mañana: ${m.rest ? 'descanso' : m.name}` : '' };
}
