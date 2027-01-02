// supabase/avisos.ts
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

// cuentas.js?v=2
var DOC_KINDS = [
  { id: "warranty", label: "Garantía", icon: "🧾", remind: 30, hint: "Ej. Laptop, refrigeradora" },
  { id: "id", label: "Documento", icon: "🪪", remind: 60, hint: "Ej. DNI, pasaporte, brevete" },
  { id: "insurance", label: "Seguro", icon: "🛡️", remind: 30, hint: "Ej. SOAT, seguro de salud" },
  { id: "domain", label: "Dominio o web", icon: "🌐", remind: 30, hint: "Ej. mi página web" },
  { id: "license", label: "Licencia", icon: "🔑", remind: 30, hint: "Ej. programa, antivirus" },
  { id: "other", label: "Otro", icon: "📄", remind: 30, hint: "Ej. contrato de alquiler" }
];
var kindOf = (d) => DOC_KINDS.find((k) => k.id === d.kind) || DOC_KINDS[DOC_KINDS.length - 1];
var dayNumber = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d) / 864e5;
};
var daysLeft = (d, today) => dayNumber(d.expires) - dayNumber(today);
function leftText(d, today) {
  const n = daysLeft(d, today);
  const abs = Math.abs(n);
  const many = (v, one, more) => `${v} ${v === 1 ? one : more}`;
  const span = abs < 60 ? many(abs, "día", "días") : abs < 730 ? many(Math.floor(abs / 30.44), "mes", "meses") : many(Math.floor(abs / 365.25), "año", "años");
  return n === 0 ? "Vence hoy" : n === 1 ? "Vence mañana" : n > 0 ? `Vence en ${span}` : n === -1 ? "Venció ayer" : `Venció hace ${span}`;
}

// novedades.js?v=9
var DAY = 864e5;
var NAMES = { finanzas: "Finanzas", cc17: "CC17", fundo: "Fundo", plan12: "Plan 12", rayb: "Ray-B" };
var SRC = Object.keys(NAMES);
var pen = (n) => `S/ ${new Intl.NumberFormat("es-PE", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(n) || 0)}`;
var plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
var FUNDO = {
  // uno, varios, tipo, qué lo identifica
  ventas: ["una venta", "ventas", "Venta", (r, x) => x.variedad],
  compras_productos: ["una compra", "compras", "Compra", (r, x) => x.producto],
  tratamientos: ["un tratamiento", "tratamientos", "Tratamiento", (r, x) => [x.producto, x.variedad].filter(Boolean).join(" en ")],
  gastos_especificos: ["un gasto de cultivo", "gastos de cultivo", "Gasto", (r) => r.concepto],
  gastos_generales: ["un gasto general", "gastos generales", "Gasto", (r) => r.concepto],
  ingresos_financieros: ["un ingreso", "ingresos", "Ingreso", (r) => r.concepto],
  jornales: ["un jornal", "jornales", "Jornal", (r, x) => x.trabajador],
  trabajadores: ["un trabajador", "trabajadores", "Trabajador", (r) => r.nombre],
  productos: ["un producto", "productos", "Almacén", (r) => r.nombre],
  variedades: ["un cultivo", "cultivos", "Cultivo", (r) => r.nombre],
  parcelas: ["una parcela", "parcelas", "Parcela", (r) => r.nombre],
  campanas: ["una campaña", "campañas", "Campaña", (r) => r.nombre],
  alquileres_parcelas: ["un alquiler", "alquileres", "Alquiler", (r) => [r.parcela_nombre, r.arrendatario].filter(Boolean).join(" a ")],
  alquileres_pagos: ["un pago de alquiler", "pagos de alquiler", "Alquiler", (r) => r.nro_cuota]
};
var DID = { insert: "agregó", update: "editó", delete: "eliminó" };
var MONEY = /^(total|monto|monto_total|precio\w*|costo\w*)$/;
var FIELD = { num_arboles: "árboles", anio_plantacion: "año de plantación", nro_boleta: "boleta", nro_factura: "factura", nro_albaran: "guía", nro_cuota: "cuota", nro_comprobante: "comprobante", precio_kilo: "precio por kilo", precio_hora: "precio por hora", costo_hora_defecto: "pago por hora", hectareas: "hectáreas", categoria: "categoría", telefono: "teléfono", metodo: "método", variedad_id: "cultivo", producto_id: "producto", trabajador_id: "trabajador", parcela_id: "parcela" };
function fundoChanges(a, b) {
  const show = (k, v) => v === null || v === void 0 || v === "" ? "vacío" : typeof v === "boolean" ? v ? "sí" : "no" : MONEY.test(k) ? pen(v) : String(v).slice(0, 40);
  const keys2 = Object.keys(b).filter((k) => !["id", "created_at", "updated_at"].includes(k) && JSON.stringify(a[k] ?? null) !== JSON.stringify(b[k] ?? null));
  const said = keys2.map((k) => {
    const n = FIELD[k] || k.replace(/_/g, " ");
    return k.endsWith("_id") ? `cambió ${n}` : `${n}: ${show(k, a[k])} → ${show(k, b[k])}`;
  });
  return said.length > 3 ? [...said.slice(0, 3), `${said.length - 3} más`] : said;
}
function fundoHistory(rows) {
  const groups = [];
  for (const r of rows.filter((x) => !x.propio && FUNDO[x.tabla]).sort((a, b) => a.id - b.id)) {
    const ts = Date.parse(r.cuando), g = groups.findLast((q) => q.r.tabla === r.tabla && q.r.accion === r.accion && q.r.nombre === r.nombre);
    if (g && ts - g.ts < 3e5) {
      g.ts = ts;
      g.all.push(r);
    } else groups.push({ r, ts, all: [r] });
  }
  return groups.map(({ r, ts, all }) => {
    const [one, many, label, name] = FUNDO[r.tabla], f = r.despues || r.antes || {}, n = new Set(all.map((x) => (x.despues || x.antes)?.id)).size;
    const sum = (x) => {
      const q = x.despues || x.antes || {};
      return Number(q.total ?? q.monto ?? q.monto_total) || 0;
    };
    const total = r.accion === "update" ? 0 : all.reduce((t, x) => t + sum(x), 0);
    const names = [...new Set(all.map((x) => name(x.despues || x.antes || {}, x)).filter(Boolean))];
    const sub = n > 1 ? [names.slice(0, 3).join(", "), total && pen(total)] : r.accion === "update" ? fundoChanges(all[0].antes || {}, all[all.length - 1].despues || {}) : [total && pen(total), f.kilos && `${f.kilos} kg`, f.horas && `${f.horas} h`, f.comprador || f.proveedor || f.labor, f.fecha];
    return { id: `fundo:h:${r.id}`, ts, label: `Fundo · ${label}`, title: `${r.nombre || "Alguien"} ${DID[r.accion]} ${n > 1 ? `${n} ${many}` : `${one}${names[0] ? ` · ${names[0]}` : ""}`}`, sub: sub.filter(Boolean).join(" · "), href: "/fundoelcastillo/" };
  });
}
function finanzasNews(f, day) {
  const out = [];
  for (const b of f.bills || []) {
    if (b.status !== "pending" || !/^\d{4}-\d\d-\d\d/.test(b.dueDate || "")) continue;
    const [y, m, d] = b.dueDate.slice(0, 10).split("-").map(Number), due = new Date(y, m - 1, d), left = Math.round((due - day) / DAY);
    if (left > 3 || left < -10) continue;
    const from = b.autoFrom ?? (b.categoryId === "cat_subscriptions" && !(b.remainingInstallments > 0) ? "2027-01-02" : "");
    const alone = from !== "" && b.dueDate.slice(0, 10) >= from;
    if (alone && left < 0) continue;
    const today = left <= 0;
    out.push({ id: `finanzas:${b.id}:${b.dueDate.slice(0, 10)}:${today ? 0 : 3}`, ts: due.getTime() - (today ? 0 : 3 * DAY) + 6e4, label: "Finanzas · Pago", alone, title: `${b.name} ${alone ? `se paga solo ${left > 1 ? `en ${left} días` : left === 1 ? "mañana" : "hoy"}` : left > 1 ? `vence en ${left} días` : left === 1 ? "vence mañana" : left === 0 ? "vence hoy" : `venció hace ${plural(-left, "día", "días")}`}`, sub: "", href: "/finanzas/" });
  }
  const ymd = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
  for (const d of f.documents || []) {
    if (!/^\d{4}-\d\d-\d\d$/.test(d.expires || "")) continue;
    const left = daysLeft(d, ymd), step = left <= 0 ? 0 : left <= 7 ? Math.min(7, d.remindDays) : d.remindDays;
    if (left > d.remindDays || left < -10) continue;
    const [y, m, dd] = d.expires.split("-").map(Number);
    out.push({ id: `finanzas:doc:${d.id}:${d.expires}:${step}`, ts: new Date(y, m - 1, dd - step).getTime() + 6e4, label: `Finanzas · ${kindOf(d).label}`, small: kindOf(d).label, title: `${d.name}: ${leftText(d, ymd).toLowerCase()}`, sub: "", href: "/finanzas/#documentos" });
  }
  return out;
}
function raybNews(list) {
  const go = { quotes: "cotizaciones", expenses: "finanzas", salas: "salas", accesos: "accesos", revisiones: "revisiones", software: "software" };
  return list.map((e) => ({ id: `rayb:${e.id}`, ts: e.t * 1e3, label: `Ray-B · ${e.q === "equipo" ? "Equipo" : "Cliente"}`, title: e.title, sub: e.sub, href: `https://ray-b.com/admin${go[e.d] ? `#${go[e.d]}` : ""}`, ext: true }));
}

// supabase/avisos.ts
var env = (k) => globalThis.Deno.env.get(k);
var FUNDO2 = "https://myybakusxjpkvbrrcvmy.supabase.co/rest/v1/rpc/acyz_fundo_avisos";
var FUNDO_KEY = "sb_publishable_m7m0tA0rjzV9lte44czjOA_Sp_G9fG2";
var RAYB = "https://ray-b.com/api/novedades.php";
var FIN = "https://textdb.dev/api/data/cfrccristhian2026blankv4p7k3";
var db = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), { auth: { persistSession: false } });
var T = (n) => db.from(`acyz_avisos_${n}`);
var ok = (r) => {
  if (r.error) throw r.error;
  return r;
};
var H = { "Access-Control-Allow-Origin": "https://acyz.space", "Access-Control-Allow-Headers": "authorization, apikey, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
var json = (b, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...H, "Content-Type": "application/json" } });
async function keys() {
  const get = async () => ok(await T("claves").select("publica, privada").eq("id", 1).maybeSingle()).data;
  const have = await get();
  if (have) return have;
  const k = webpush.generateVAPIDKeys();
  await T("claves").insert({ id: 1, publica: k.publicKey, privada: k.privateKey });
  return get();
}
async function send(teams, note) {
  const k = await keys();
  await Promise.all(teams.map(async (t) => {
    try {
      await webpush.sendNotification(
        { endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } },
        JSON.stringify(note),
        { TTL: 43200, urgency: "high", timeout: 1e4, vapidDetails: { subject: "https://acyz.space", publicKey: k.publica, privateKey: k.privada } }
      );
    } catch (e) {
      const code = e.statusCode;
      if (code === 404 || code === 410) await T("equipos").delete().eq("endpoint", t.endpoint);
      else console.warn("no se pudo avisar", code || String(e).slice(0, 120));
    }
  }));
}
var grab = async (url, o = {}) => {
  const r = await fetch(url, { ...o, signal: AbortSignal.timeout(15e3) });
  if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`);
  return r;
};
var lima = () => {
  const d = new Date(Date.now() - 5 * 36e5);
  return { hour: d.getUTCHours(), day: new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), ymd: d.toISOString().slice(0, 10) };
};
var SOURCES = {
  rayb: { name: "Ray-B", home: "https://ray-b.com/admin", read: async (since, pass) => raybNews((await (await grab(`${RAYB}?desde=${Math.floor(since / 1e3)}`, { headers: { "X-Acyz-Pase": pass } })).json()).list) },
  fundo: { name: "Fundo", home: "/fundoelcastillo/", read: async (since, pass) => fundoHistory(await (await grab(FUNDO2, { method: "POST", headers: { apikey: FUNDO_KEY, "Content-Type": "application/json" }, body: JSON.stringify({ desde: new Date(since).toISOString(), pase: pass }) })).json()) },
  finanzas: { name: "Finanzas", home: "/finanzas/", read: async () => {
    const t = lima();
    if (t.hour < 8) return [];
    const raw = (await (await grab(`${FIN}?t=${Date.now()}`)).text()).trim();
    if (!raw) throw new Error("finanzas vacío");
    const data = JSON.parse(raw.startsWith("{") ? raw : new TextDecoder().decode(Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))));
    return finanzasNews(data, t.day);
  } },
  cc17: { name: "CC17", home: "/cc17/", read: async () => {
    const d = ok(await db.from("tasks").select("description").eq("id", "system_access_logs").maybeSingle()).data;
    return JSON.parse(d?.description || "[]").filter((v) => !v.isAdmin).map((v) => ({ id: `cc17:${v.id || v.time}`, ts: Number(v.time) || 0, title: `${v.tag || "Un visitante"} entró a CC17`, sub: [v.city, v.country].filter(Boolean).join(", "), href: "/cc17/" }));
  } }
};
async function check() {
  const turn = ok(await T("estado").update({ ultima: (/* @__PURE__ */ new Date()).toISOString() }).eq("id", 1).lt("ultima", new Date(Date.now() - 6e4).toISOString()).select("desde")).data;
  if (!turn.length) return { turno: false };
  const teams = ok(await T("equipos").select("*")).data;
  if (!teams.length) return { equipos: 0 };
  const since = { ...turn[0].desde }, out = {};
  const want = Object.keys(SOURCES).filter((k) => teams.some((t) => t.que.includes(k)));
  const pass = crypto.randomUUID();
  ok(await T("pases").insert({ pase: pass, vence: new Date(Date.now() + 12e4).toISOString() }));
  const seen = (await db.auth.admin.getUserById(teams[0].user_id)).data?.user?.user_metadata?.acyz_vistas || {};
  const isSeen = (s, n) => n.ts <= (Number(seen.at?.[s]) || 0) || (Number(seen.d?.[n.id]) || 0) >= n.ts;
  await Promise.all(want.map(async (s) => {
    try {
      const src = SOURCES[s], first = !since[s], from = since[s] || Date.now();
      const list = (await src.read(from, pass)).sort((a, b) => b.ts - a.ts);
      const fresh = [];
      for (const n of list) {
        if (s !== "finanzas" && (first || n.ts <= from)) continue;
        if (isSeen(s, n)) continue;
        const { error } = await T("enviados").insert({ clave: s === "finanzas" ? n.id : `${n.id}:${lima().ymd}` });
        if (!error) fresh.push(n);
      }
      if (fresh.length) {
        const [a] = fresh, more = fresh.length - 1;
        await send(teams.filter((t) => t.que.includes(s)), {
          title: more ? `${src.name}: ${fresh.length} novedades` : src.name,
          body: more ? `${a.title} y ${more} más` : [a.title, a.sub].filter(Boolean).join("\n"),
          url: more ? src.home : a.href || src.home,
          tag: `${s}-${a.id}`
        });
      }
      since[s] = Math.max(from, ...list.filter((n) => n.ts <= Date.now() + 6e4).map((n) => n.ts));
      out[s] = fresh.length;
    } catch (e) {
      out[s] = "no respondió";
      console.warn(s, String(e?.message || e).slice(0, 200));
    }
  }));
  await T("estado").update({ desde: since }).eq("id", 1);
  await T("pases").delete().lt("vence", (/* @__PURE__ */ new Date()).toISOString());
  await T("enviados").delete().lt("cuando", new Date(Date.now() - 60 * 864e5).toISOString());
  return out;
}
globalThis.Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: H });
  try {
    if (req.method === "GET" && new URL(req.url).searchParams.has("clave")) return json({ clave: (await keys()).publica });
    if (req.method !== "POST") return json({ error: "No válido" }, 400);
    const b = await req.json().catch(() => ({}));
    if (b.revisar) return json(await check());
    if (typeof b.prueba === "string") {
      const t = ok(await T("equipos").select("*").eq("endpoint", b.prueba).maybeSingle()).data;
      if (t && !(await T("enviados").insert({ clave: `prueba:${Math.floor(Date.now() / 3e4)}` })).error) await send([t], { title: "Avisos activados", body: "Aquí te llegará lo que pase en tus páginas.", url: "/", tag: "prueba" });
      return json({ listo: !!t });
    }
    return json({ error: "No válido" }, 400);
  } catch (e) {
    console.error(e);
    return json({ error: "Error del servidor" }, 500);
  }
});
