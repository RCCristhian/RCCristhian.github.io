// Novedades del centro de control: qué pasó en cada página y qué ya se vio.
// - Lo visto se guarda en la cuenta (Supabase), así que es lo mismo en la tablet, el celular y la PC.
// - Si una página no responde se dice; nunca se muestra «Al día» sin haberlo comprobado.
import { daysLeft, kindOf, leftText } from './cuentas.js?v=2';
const KEY = 'acyz_vistas_v3', OLD = 'acyz_notif_seen_v2', CC17 = 'cc17_visitas_vistas', LAST = 'acyz_recientes', ENTRO = 'acyz_entro', DAY = 864e5;
const RAYB = 'https://ray-b.com/api/novedades.php';
export const NAMES = { finanzas: 'Finanzas', cc17: 'CC17', fundo: 'Fundo', plan12: 'Plan 12', rayb: 'Ray-B' };
const SRC = Object.keys(NAMES);
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin memoria */ } };
const within = (ms, p) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('tarda')), ms); })]).finally(() => clearTimeout(t)); };
const pen = (n) => `S/ ${new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0)}`;
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

// ---------- Fundo: quién agregó, editó o eliminó, y qué cambió (sql/fundo-historial.sql) ----------
const FUNDO = { // uno, varios, tipo, qué lo identifica
  ventas: ['una venta', 'ventas', 'Venta', (r, x) => x.variedad],
  compras_productos: ['una compra', 'compras', 'Compra', (r, x) => x.producto],
  tratamientos: ['un tratamiento', 'tratamientos', 'Tratamiento', (r, x) => [x.producto, x.variedad].filter(Boolean).join(' en ')],
  gastos_especificos: ['un gasto de cultivo', 'gastos de cultivo', 'Gasto', (r) => r.concepto],
  gastos_generales: ['un gasto general', 'gastos generales', 'Gasto', (r) => r.concepto],
  ingresos_financieros: ['un ingreso', 'ingresos', 'Ingreso', (r) => r.concepto],
  jornales: ['un jornal', 'jornales', 'Jornal', (r, x) => x.trabajador],
  trabajadores: ['un trabajador', 'trabajadores', 'Trabajador', (r) => r.nombre],
  productos: ['un producto', 'productos', 'Almacén', (r) => r.nombre],
  variedades: ['un cultivo', 'cultivos', 'Cultivo', (r) => r.nombre],
  parcelas: ['una parcela', 'parcelas', 'Parcela', (r) => r.nombre],
  campanas: ['una campaña', 'campañas', 'Campaña', (r) => r.nombre],
  alquileres_parcelas: ['un alquiler', 'alquileres', 'Alquiler', (r) => [r.parcela_nombre, r.arrendatario].filter(Boolean).join(' a ')],
  alquileres_pagos: ['un pago de alquiler', 'pagos de alquiler', 'Alquiler', (r) => r.nro_cuota],
};
const DID = { insert: 'agregó', update: 'editó', delete: 'eliminó' };
const MONEY = /^(total|monto|monto_total|precio\w*|costo\w*)$/;
const FIELD = { num_arboles: 'árboles', anio_plantacion: 'año de plantación', nro_boleta: 'boleta', nro_factura: 'factura', nro_albaran: 'guía', nro_cuota: 'cuota', nro_comprobante: 'comprobante', precio_kilo: 'precio por kilo', precio_hora: 'precio por hora', costo_hora_defecto: 'pago por hora', hectareas: 'hectáreas', categoria: 'categoría', telefono: 'teléfono', metodo: 'método', variedad_id: 'cultivo', producto_id: 'producto', trabajador_id: 'trabajador', parcela_id: 'parcela' };
function fundoChanges(a, b) {
  const show = (k, v) => (v === null || v === undefined || v === '' ? 'vacío' : typeof v === 'boolean' ? (v ? 'sí' : 'no') : MONEY.test(k) ? pen(v) : String(v).slice(0, 40));
  const keys = Object.keys(b).filter((k) => !['id', 'created_at', 'updated_at'].includes(k) && JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null));
  const said = keys.map((k) => { const n = FIELD[k] || k.replace(/_/g, ' '); return k.endsWith('_id') ? `cambió ${n}` : `${n}: ${show(k, a[k])} → ${show(k, b[k])}`; });
  return said.length > 3 ? [...said.slice(0, 3), `${said.length - 3} más`] : said;
}
/** Lo mismo, hecho por la misma persona en pocos minutos, va en un solo aviso. Lo propio no se avisa. */
export function fundoHistory(rows) {
  const groups = [];
  for (const r of rows.filter((x) => !x.propio && FUNDO[x.tabla]).sort((a, b) => a.id - b.id)) {
    const ts = Date.parse(r.cuando), g = groups.findLast((q) => q.r.tabla === r.tabla && q.r.accion === r.accion && q.r.nombre === r.nombre);
    if (g && ts - g.ts < 3e5) { g.ts = ts; g.all.push(r); } else groups.push({ r, ts, all: [r] });
  }
  return groups.map(({ r, ts, all }) => {
    const [one, many, label, name] = FUNDO[r.tabla], f = r.despues || r.antes || {}, n = new Set(all.map((x) => (x.despues || x.antes)?.id)).size;
    const sum = (x) => { const q = x.despues || x.antes || {}; return Number(q.total ?? q.monto ?? q.monto_total) || 0; };
    const total = r.accion === 'update' ? 0 : all.reduce((t, x) => t + sum(x), 0);
    const names = [...new Set(all.map((x) => name(x.despues || x.antes || {}, x)).filter(Boolean))];
    const sub = n > 1 ? [names.slice(0, 3).join(', '), total && pen(total)]
      : r.accion === 'update' ? fundoChanges(all[0].antes || {}, all[all.length - 1].despues || {}) : [total && pen(total), f.kilos && `${f.kilos} kg`, f.horas && `${f.horas} h`, f.comprador || f.proveedor || f.labor, f.fecha];
    return { id: `fundo:h:${r.id}`, ts, label: `Fundo · ${label}`, title: `${r.nombre || 'Alguien'} ${DID[r.accion]} ${n > 1 ? `${n} ${many}` : `${one}${names[0] ? ` · ${names[0]}` : ''}`}`, sub: sub.filter(Boolean).join(' · '), href: '/fundoelcastillo/' };
  });
}

/** Pagos y documentos por vencer. day: hoy a medianoche. También la usa el servidor de avisos (supabase/avisos.ts). */
export function finanzasNews(f, day) {
  const out = [];
  for (const b of f.bills || []) {
    if (b.status !== 'pending' || !/^\d{4}-\d\d-\d\d/.test(b.dueDate || '')) continue;
    const [y, m, d] = b.dueDate.slice(0, 10).split('-').map(Number), due = new Date(y, m - 1, d), left = Math.round((due - day) / DAY);
    if (left > 3 || left < -10) continue;
    // Las suscripciones se pagan solas desde el 2 de enero de 2027, salvo que se apague (igual que en Finanzas: utils/autopay.ts)
    const from = b.autoFrom ?? (b.categoryId === 'cat_subscriptions' && !(b.remainingInstallments > 0) ? '2027-01-02' : '');
    const alone = from !== '' && b.dueDate.slice(0, 10) >= from;
    if (alone && left < 0) continue; // se descuenta al abrir Finanzas
    const today = left <= 0; // avisa 3 días antes y otra vez el día que vence
    out.push({ id: `finanzas:${b.id}:${b.dueDate.slice(0, 10)}:${today ? 0 : 3}`, ts: due.getTime() - (today ? 0 : 3 * DAY) + 6e4, label: 'Finanzas · Pago', alone, title: `${b.name} ${alone ? `se paga solo ${left > 1 ? `en ${left} días` : left === 1 ? 'mañana' : 'hoy'}` : left > 1 ? `vence en ${left} días` : left === 1 ? 'vence mañana' : left === 0 ? 'vence hoy' : `venció hace ${plural(-left, 'día', 'días')}`}`, sub: '', href: '/finanzas/' });
  }
  // Garantías y documentos: avisa con la anticipación elegida, otra vez a los 7 días y el día que vence
  const ymd = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  for (const d of f.documents || []) {
    if (!/^\d{4}-\d\d-\d\d$/.test(d.expires || '')) continue;
    const left = daysLeft(d, ymd), step = left <= 0 ? 0 : left <= 7 ? Math.min(7, d.remindDays) : d.remindDays;
    if (left > d.remindDays || left < -10) continue;
    const [y, m, dd] = d.expires.split('-').map(Number);
    out.push({ id: `finanzas:doc:${d.id}:${d.expires}:${step}`, ts: new Date(y, m - 1, dd - step).getTime() + 6e4, label: `Finanzas · ${kindOf(d).label}`, small: kindOf(d).label, title: `${d.name}: ${leftText(d, ymd).toLowerCase()}`, sub: '', href: '/finanzas/#documentos' });
  }
  return out;
}

export function raybNews(list) {
  const go = { quotes: 'cotizaciones', expenses: 'finanzas', salas: 'salas', accesos: 'accesos', revisiones: 'revisiones', software: 'software' };
  return list.map((e) => ({ id: `rayb:${e.id}`, ts: e.t * 1000, label: `Ray-B · ${e.q === 'equipo' ? 'Equipo' : 'Cliente'}`, title: e.title, sub: e.sub, href: `https://ray-b.com/admin${go[e.d] ? `#${go[e.d]}` : ''}`, ext: true }));
}

export function createNews({ supabase, fundo, finance, onVisits }) {
  let seen = { at: {}, d: {} };   // at: hasta cuándo se vio todo, por página; d: vistas sueltas más nuevas que eso
  const raw = Object.fromEntries(SRC.map((s) => [s, []]));
  const state = Object.fromEntries(SRC.map((s) => [s, { tried: false, ok: false, login: false, at: 0 }]));

  // ---------- Lo visto ----------
  // Si algo siguió cambiando después de verlo, vuelve a ser nuevo
  const isNew = (s, n) => n.ts > (seen.at[s] ?? Infinity) && !(seen.d[n.id] >= n.ts);
  function load() {
    const v = read(KEY), o = v ? null : read(OLD);
    seen = { at: { ...(v?.at || {}) }, d: { ...(v?.d || {}) } };
    if (o) {
      for (const s of ['cc17', 'fundo', 'plan12']) if (Number(o[`${s}ReadAt`]) > 0) seen.at[s] = Number(o[`${s}ReadAt`]);
    }
    fromCc17();
  }
  // Ver las visitas dentro de CC17 también cuenta
  function fromCc17() { const t = Number(read(CC17)) || 0; if (t > (seen.at.cc17 || 0)) seen.at.cc17 = t; }
  const merge = (r) => {
    for (const s of SRC) { const t = Math.max(Number(seen.at[s]) || 0, Number(r?.at?.[s]) || 0); if (t) seen.at[s] = t; }
    for (const [k, t] of Object.entries(r?.d || {})) seen.d[k] = Math.max(seen.d[k] || 0, Number(t) || 0);
  };
  const pack = () => JSON.stringify([SRC.map((s) => seen.at[s] || 0), Object.keys(seen.d).sort()]);
  /** Si todo lo más antiguo ya se vio, basta con guardar la fecha: lo guardado se queda siempre pequeño. */
  function compact() {
    for (const s of SRC) {
      for (const n of [...raw[s]].sort((a, b) => a.ts - b.ts)) {
        if (n.ts <= (seen.at[s] || 0)) continue;
        if (isNew(s, n)) break;
        seen.at[s] = n.ts;
      }
      const live = new Set(raw[s].filter((n) => n.ts > (seen.at[s] || 0)).map((n) => n.id));
      if (state[s].ok) for (const k of Object.keys(seen.d)) if (k.startsWith(`${s}:`) && !live.has(k)) delete seen.d[k];
    }
    const extra = Object.entries(seen.d).sort((a, b) => b[1] - a[1]).slice(40);
    extra.forEach(([k]) => delete seen.d[k]);
  }
  const store = () => { save(KEY, JSON.stringify(seen)); if (seen.at.cc17) save(CC17, String(seen.at.cc17)); };
  let chain = Promise.resolve();
  /** Junta lo de este equipo con lo de la cuenta. Devuelve falso si no se pudo consultar. */
  function sync() {
    const run = async () => {
      fromCc17();
      const { data, error } = await within(12000, supabase.auth.getUser());
      if (error || !data?.user) return false;
      const r = data.user.user_metadata?.acyz_vistas;
      merge(r);
      const now = Date.now();
      // Primera vez de todas: lo pasado no es novedad
      for (const s of SRC) if (!seen.at[s]) seen.at[s] = s === 'finanzas' ? now - 4 * DAY : now;
      compact(); store();
      const mine = pack();
      if (JSON.stringify([SRC.map((s) => Number(r?.at?.[s]) || 0), Object.keys(r?.d || {}).sort()]) !== mine) {
        const w = await within(12000, supabase.auth.updateUser({ data: { acyz_vistas: { at: seen.at, d: seen.d } } }));
        if (w.error) return false;
      }
      return true;
    };
    chain = chain.then(run).catch(() => false);
    return chain;
  }

  // ---------- Cada página. Devuelven la lista, o fallan: nunca «nada» cuando no se sabe ----------
  const since = (s) => seen.at[s];
  const from = {
    async finanzas() {
      const f = await finance();
      const day = new Date(); day.setHours(0, 0, 0, 0);
      return finanzasNews(f, day);
    },
    async cc17() {
      const { data, error } = await supabase.from('tasks').select('id, description').in('id', ['system_access_logs', 'system_tablero_v2', 'system_visitas_vistas']);
      if (error) throw error;
      const log = data.find((r) => r.id === 'system_access_logs');
      if (!log) throw new Error('sin registro');
      // Entrar a CC17 desde cualquiera de sus equipos ya cuenta como haber visto las visitas
      const entered = Math.min(Date.now(), Number(data.find((r) => r.id === 'system_visitas_vistas')?.description) || 0);
      if (entered > (seen.at.cc17 || 0)) { seen.at.cc17 = entered; store(); }
      const visits = JSON.parse(log.description || '[]').filter((v) => !v.isAdmin);
      let names = {};
      try { const s = JSON.parse(data.find((r) => r.id === 'system_tablero_v2')?.description || '{}'); names = s?.v?.eqn || s?.eqn || {}; } catch { /* sin nombres */ }
      onVisits?.(visits);
      return visits.map((v) => ({
        id: `cc17:${v.id || v.time}`, ts: Number(v.time) || 0, label: 'CC17 · Visita',
        title: `${(v.eq && names[v.eq]) || v.tag || 'Un visitante'} entró desde ${v.device === 'Móvil' ? 'su celular' : 'una computadora'}`,
        sub: [[v.city, v.country].filter(Boolean).join(', '), v.os].filter(Boolean).join(' · '), href: '/cc17/',
      }));
    },
    async fundo() {
      const { data: { session } } = await fundo.auth.getSession();
      if (!session) return 'login'; // sus datos solo los ve quien entró a Fundo en este equipo
      const iso = new Date(since('fundo')).toISOString();
      const h = await fundo.rpc('acyz_fundo_novedades', { desde: iso });
      if (!h.error) return fundoHistory(h.data || []);
      if (h.error.code !== 'PGRST202') throw h.error; // sin el historial instalado: solo lo agregado, como antes
      const T = [
        ['ventas', 'id,fecha,total,comprador,kilos,created_at', 'Venta', (r) => `Nueva venta · ${pen(r.total)}`, (r) => [r.comprador, r.kilos && `${r.kilos} kg`]],
        ['compras_productos', 'id,fecha,total,proveedor,created_at', 'Compra', (r) => `Nueva compra · ${pen(r.total)}`, (r) => [r.proveedor]],
        ['tratamientos', 'id,fecha,total,notas,created_at', 'Tratamiento', (r) => `Tratamiento · ${pen(r.total)}`, (r) => [r.notas]],
        ['gastos_especificos', 'id,fecha,concepto,total,created_at', 'Gasto', (r) => `${r.concepto || 'Gasto de cultivo'} · ${pen(r.total)}`, () => []],
        ['gastos_generales', 'id,fecha,concepto,total,created_at', 'Gasto', (r) => `${r.concepto || 'Gasto general'} · ${pen(r.total)}`, () => []],
        ['jornales', 'id,fecha,labor,total,created_at', 'Jornal', (r) => `Nuevo jornal${r.labor ? ` · ${r.labor}` : ''}`, (r) => [pen(r.total)]],
        ['ingresos_financieros', 'id,fecha,concepto,total,created_at', 'Ingreso', (r) => `${r.concepto || 'Ingreso'} · ${pen(r.total)}`, () => []],
        ['alquileres_pagos', 'id,fecha,monto,nro_cuota,created_at', 'Alquiler', (r) => `Pago de alquiler · ${pen(r.monto)}`, () => []],
      ];
      const all = await Promise.all(T.map(async ([t, cols, label, title, sub]) => {
        const { data, error } = await fundo.from(t).select(cols).gt('created_at', iso).order('created_at', { ascending: false }).limit(50);
        if (error) throw error;
        return data.map((r) => ({ id: `fundo:${t}:${r.id}`, ts: Date.parse(r.created_at), label: `Fundo · ${label}`, title: title(r), sub: [...sub(r), r.fecha].filter(Boolean).join(' · '), href: '/fundoelcastillo/' }));
      }));
      return all.flat();
    },
    async plan12() {
      const { data, error } = await supabase.rpc('acyz_plan12_novedades', { desde: new Date(since('plan12')).toISOString() });
      if (error) throw error;
      const say = { nuevo: 'se unió a Plan 12', entro: 'entró a Plan 12', avance: 'guardó un avance' };
      return (data || []).map((r) => ({ id: `plan12:${r.tipo}:${r.quien}:${Date.parse(r.cuando)}`, ts: Date.parse(r.cuando), label: 'Plan 12', title: `${r.nombre || 'Alguien'} ${say[r.tipo] || 'hizo un cambio'}`, sub: '', href: '/plan12/' }));
    },
    async rayb() {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('sin sesión');
      const r = await fetch(`${RAYB}?desde=${Math.floor(since('rayb') / 1000)}`, { headers: { Authorization: `Bearer ${session.access_token}` }, cache: 'no-store', signal: AbortSignal.timeout(14000) });
      if (!r.ok) throw new Error(String(r.status));
      const j = await r.json();
      return raybNews(j.list);
    },
  };

  const list = () => SRC.flatMap((s) => raw[s].filter((n) => isNew(s, n)).map((n) => ({ ...n, src: s }))).sort((a, b) => b.ts - a.ts);

  /** Lo último que pasó, visto o no, de los dos últimos días: para tenerlo a la vista. Los pagos salen solo mientras siguen pendientes. */
  function recent() {
    const byId = new Map((read(LAST) || []).filter((n) => state[n.src]).map((n) => [n.id, n]));
    for (const s of SRC) for (const n of raw[s]) byId.set(n.id, { ...n, src: s });
    const all = [...byId.values()].filter((n) => n.ts > Date.now() - 2 * DAY || (n.ts && isNew(n.src, n))).sort((a, b) => b.ts - a.ts);
    save(LAST, JSON.stringify(all.filter((n) => n.src !== 'finanzas').slice(0, 30)));
    return all.map((n) => ({ ...n, fresh: isNew(n.src, n) }));
  }

  return {
    load, state, list, recent,
    async refresh() {
      let late = false;
      await sync(); // primero lo visto en los otros equipos
      await Promise.all(SRC.map(async (s) => {
        const st = state[s];
        try {
          if (!seen.at[s]) throw new Error('falta saber qué se vio');
          const r = await within(20000, from[s]());
          st.login = r === 'login';
          raw[s] = st.login ? [] : r;
          st.ok = !st.login; if (st.ok) st.at = Date.now();
          const pend = read(ENTRO);
          if (st.ok && pend?.[s]) {
            for (const n of r) if (n.ts <= pend[s]) { seen.at[s] = Math.max(seen.at[s] || 0, n.ts); late = true; }
            delete pend[s]; save(ENTRO, JSON.stringify(pend));
          }
        } catch { st.ok = false; st.login = false; } // se conserva lo último que se supo
        st.tried = true;
      }));
      if (late) { compact(); store(); sync(); }
    },
    dismiss(id) { seen.d[id] = Math.max(Date.now(), ...SRC.flatMap((s) => raw[s]).filter((n) => n.id === id).map((n) => n.ts)); compact(); store(); return sync(); },
    /** Entró a la página: todo lo que había de ella queda visto. */
    entered(s) {
      for (const n of raw[s]) seen.at[s] = Math.max(seen.at[s] || 0, n.ts);
      save(ENTRO, JSON.stringify({ ...read(ENTRO), [s]: Date.now() })); // lo que aún no se había traído se marca al volver
      compact(); store(); return sync();
    },
    /** Solo lo que está a la vista: lo que llegue mientras tanto sigue siendo nuevo. */
    dismissAll() { for (const n of list()) seen.at[n.src] = Math.max(seen.at[n.src] || 0, n.ts); compact(); store(); return sync(); },
    failing: () => SRC.filter((s) => state[s].tried && !state[s].ok && !state[s].login),
    needLogin: () => SRC.filter((s) => state[s].login),
    checked: () => SRC.every((s) => state[s].tried),
    lastOk: () => Math.min(...SRC.filter((s) => !state[s].login).map((s) => state[s].at)),
  };
}
