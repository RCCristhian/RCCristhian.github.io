// Novedades del centro de control: qué pasó en cada página y qué ya se vio.
// - Lo visto se guarda en la cuenta (Supabase), así que es lo mismo en la tablet, el celular y la PC.
// - Si una página no responde se dice; nunca se muestra «Al día» sin haberlo comprobado.
const KEY = 'acyz_vistas_v3', OLD = 'acyz_notif_seen_v2', CC17 = 'cc17_visitas_vistas', LAST = 'acyz_recientes', DAY = 864e5;
const RAYB = 'https://ray-b.com/api/novedades.php';
export const NAMES = { finanzas: 'Finanzas', cc17: 'CC17', fundo: 'Fundo', plan12: 'Plan 12', rayb: 'Ray-B' };
const SRC = Object.keys(NAMES);
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin memoria */ } };
const within = (ms, p) => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('tarda')), ms); })]).finally(() => clearTimeout(t)); };
const pen = (n) => `S/ ${new Intl.NumberFormat('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0)}`;
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

export function createNews({ supabase, fundo, finance, onVisits }) {
  let seen = { at: {}, d: {} };   // at: hasta cuándo se vio todo, por página; d: vistas sueltas más nuevas que eso
  const raw = Object.fromEntries(SRC.map((s) => [s, []]));
  const state = Object.fromEntries(SRC.map((s) => [s, { tried: false, ok: false, login: false, at: 0 }]));

  // ---------- Lo visto ----------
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
        if (!seen.d[n.id]) break;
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
      const out = [];
      for (const b of f.bills || []) {
        if (b.status !== 'pending' || !/^\d{4}-\d\d-\d\d/.test(b.dueDate || '')) continue;
        const [y, m, d] = b.dueDate.slice(0, 10).split('-').map(Number), due = new Date(y, m - 1, d), left = Math.round((due - day) / DAY);
        if (left > 3 || left < -10) continue;
        const today = left <= 0; // avisa 3 días antes y otra vez el día que vence
        out.push({ id: `finanzas:${b.id}:${b.dueDate.slice(0, 10)}:${today ? 0 : 3}`, ts: due.getTime() - (today ? 0 : 3 * DAY) + 6e4, label: 'Finanzas · Pago', title: `${b.name} ${left > 1 ? `vence en ${left} días` : left === 1 ? 'vence mañana' : left === 0 ? 'vence hoy' : `venció hace ${plural(-left, 'día', 'días')}`}`, sub: '', href: '/finanzas/' });
      }
      return out;
    },
    async cc17() {
      const { data, error } = await supabase.from('tasks').select('id, description').in('id', ['system_access_logs', 'system_tablero_v2']);
      if (error) throw error;
      const log = data.find((r) => r.id === 'system_access_logs');
      if (!log) throw new Error('sin registro');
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
      const go = { quotes: 'cotizaciones', expenses: 'finanzas', salas: 'salas', accesos: 'accesos', revisiones: 'revisiones', software: 'software' };
      return j.list.map((e) => ({ id: `rayb:${e.id}`, ts: e.t * 1000, label: `Ray-B · ${e.q === 'equipo' ? 'Equipo' : 'Cliente'}`, title: e.title, sub: e.sub, href: `https://ray-b.com/admin${go[e.d] ? `#${go[e.d]}` : ''}`, ext: true }));
    },
  };

  const isNew = (s, n) => n.ts > (seen.at[s] ?? Infinity) && !seen.d[n.id];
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
      await sync(); // primero lo visto en los otros equipos
      await Promise.all(SRC.map(async (s) => {
        const st = state[s];
        try {
          if (!seen.at[s]) throw new Error('falta saber qué se vio');
          const r = await within(20000, from[s]());
          st.login = r === 'login';
          raw[s] = st.login ? [] : r;
          st.ok = !st.login; if (st.ok) st.at = Date.now();
        } catch { st.ok = false; st.login = false; } // se conserva lo último que se supo
        st.tried = true;
      }));
    },
    dismiss(id) { seen.d[id] = Date.now(); compact(); store(); return sync(); },
    /** Solo lo que está a la vista: lo que llegue mientras tanto sigue siendo nuevo. */
    dismissAll() { for (const n of list()) seen.at[n.src] = Math.max(seen.at[n.src] || 0, n.ts); compact(); store(); return sync(); },
    failing: () => SRC.filter((s) => state[s].tried && !state[s].ok && !state[s].login),
    needLogin: () => SRC.filter((s) => state[s].login),
    checked: () => SRC.every((s) => state[s].tried),
    lastOk: () => Math.min(...SRC.filter((s) => !state[s].login).map((s) => state[s].at)),
  };
}
