// Servidor de los avisos de acyz.space con la página cerrada (función «acyz-avisos» de Supabase, proyecto CC17).
// GET ?clave           → llave pública para activar los avisos
// POST {prueba}        → aviso de prueba a un equipo que ya los activó
// POST {revisar}       → cada 5 minutos, desde la base de datos: mira qué hay de nuevo y avisa
// Las llaves se crean solas la primera vez y quedan en una tabla que nadie más puede leer. No hay ninguna clave escrita aquí.
// Se empaqueta con:  npx esbuild supabase/avisos.ts --bundle --format=esm --external:npm:* --outfile=supabase/acyz-avisos.js
import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { finanzasNews, fundoHistory, raybNews } from '../novedades.js?v=9';

const env = (k: string) => (globalThis as any).Deno.env.get(k) as string;
const FUNDO = 'https://myybakusxjpkvbrrcvmy.supabase.co/rest/v1/rpc/acyz_fundo_avisos';
const FUNDO_KEY = 'sb_publishable_m7m0tA0rjzV9lte44czjOA_Sp_G9fG2'; // pública
const RAYB = 'https://ray-b.com/api/novedades.php';
const FIN = 'https://textdb.dev/api/data/cfrccristhian2026blankv4p7k3';
const db = createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
const T = (n: string) => db.from(`acyz_avisos_${n}`);
const ok = <R extends { error: unknown }>(r: R) => { if (r.error) throw r.error; return r as R & { data: any }; };
const H = { 'Access-Control-Allow-Origin': 'https://acyz.space', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...H, 'Content-Type': 'application/json' } });

async function keys() {
  const get = async () => ok(await T('claves').select('publica, privada').eq('id', 1).maybeSingle()).data;
  const have = await get();
  if (have) return have;
  const k = webpush.generateVAPIDKeys();
  await T('claves').insert({ id: 1, publica: k.publicKey, privada: k.privateKey }); // si otra llamada las creó a la vez, valen aquellas
  return get();
}
type Team = { endpoint: string; p256dh: string; auth: string; que: string[] };
async function send(teams: Team[], note: { title: string; body: string; url: string; tag: string }) {
  const k = await keys();
  await Promise.all(teams.map(async (t) => {
    try {
      await webpush.sendNotification({ endpoint: t.endpoint, keys: { p256dh: t.p256dh, auth: t.auth } }, JSON.stringify(note),
        { TTL: 43200, urgency: 'high', timeout: 10000, vapidDetails: { subject: 'https://acyz.space', publicKey: k.publica, privateKey: k.privada } });
    } catch (e) {
      const code = (e as any).statusCode;
      if (code === 404 || code === 410) await T('equipos').delete().eq('endpoint', t.endpoint); // ese equipo ya no los recibe
      else console.warn('no se pudo avisar', code || String(e).slice(0, 120));
    }
  }));
}

const grab = async (url: string, o: RequestInit = {}) => { const r = await fetch(url, { ...o, signal: AbortSignal.timeout(15000) }); if (!r.ok) throw new Error(`${new URL(url).host} ${r.status}`); return r; };
type News = { id: string; ts: number; title: string; sub: string; href: string };
/** Fecha y hora de Perú: el servidor trabaja con la de Londres. */
const lima = () => { const d = new Date(Date.now() - 5 * 36e5); return { hour: d.getUTCHours(), day: new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()), ymd: d.toISOString().slice(0, 10) }; };
const SOURCES: Record<string, { name: string; home: string; read: (since: number, pass: string) => Promise<News[]> }> = {
  rayb: { name: 'Ray-B', home: 'https://ray-b.com/admin', read: async (since, pass) => raybNews((await (await grab(`${RAYB}?desde=${Math.floor(since / 1000)}`, { headers: { 'X-Acyz-Pase': pass } })).json()).list) as News[] },
  fundo: { name: 'Fundo', home: '/fundoelcastillo/', read: async (since, pass) => fundoHistory(await (await grab(FUNDO, { method: 'POST', headers: { apikey: FUNDO_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ desde: new Date(since).toISOString(), pase: pass }) })).json()) as News[] },
  finanzas: { name: 'Finanzas', home: '/finanzas/', read: async () => {
    const t = lima();
    if (t.hour < 8) return []; // los pagos no despiertan a nadie
    const raw = (await (await grab(`${FIN}?t=${Date.now()}`)).text()).trim();
    if (!raw) throw new Error('finanzas vacío');
    const data = JSON.parse(raw.startsWith('{') ? raw : new TextDecoder().decode(Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))));
    return finanzasNews(data, t.day) as News[];
  } },
  cc17: { name: 'CC17', home: '/cc17/', read: async () => {
    const d = ok(await db.from('tasks').select('description').eq('id', 'system_access_logs').maybeSingle()).data;
    return JSON.parse(d?.description || '[]').filter((v: any) => !v.isAdmin).map((v: any) => ({ id: `cc17:${v.id || v.time}`, ts: Number(v.time) || 0, title: `${v.tag || 'Un visitante'} entró a CC17`, sub: [v.city, v.country].filter(Boolean).join(', '), href: '/cc17/' }));
  } },
};

async function check() {
  // Una sola revisión por minuto, aunque lleguen varias llamadas
  const turn = ok(await T('estado').update({ ultima: new Date().toISOString() }).eq('id', 1).lt('ultima', new Date(Date.now() - 6e4).toISOString()).select('desde')).data;
  if (!turn.length) return { turno: false };
  const teams: (Team & { user_id: string })[] = ok(await T('equipos').select('*')).data;
  if (!teams.length) return { equipos: 0 };
  const since = { ...turn[0].desde }, out: Record<string, number | string> = {};
  const want = Object.keys(SOURCES).filter((k) => teams.some((t) => t.que.includes(k)));
  const pass = crypto.randomUUID();
  ok(await T('pases').insert({ pase: pass, vence: new Date(Date.now() + 12e4).toISOString() }));
  // Lo que ya se vio en el círculo no se avisa
  const seen = (await db.auth.admin.getUserById(teams[0].user_id)).data?.user?.user_metadata?.acyz_vistas || {};
  const isSeen = (s: string, n: News) => n.ts <= (Number(seen.at?.[s]) || 0) || (Number(seen.d?.[n.id]) || 0) >= n.ts;
  await Promise.all(want.map(async (s) => {
    try {
      const src = SOURCES[s], first = !since[s], from = since[s] || Date.now();
      const list = (await src.read(from, pass)).sort((a, b) => b.ts - a.ts);
      const fresh: News[] = [];
      for (const n of list) {
        if (s !== 'finanzas' && (first || n.ts <= from)) continue; // al activarlos no se avisa de lo anterior
        if (isSeen(s, n)) continue;
        const { error } = await T('enviados').insert({ clave: s === 'finanzas' ? n.id : `${n.id}:${lima().ymd}` }); // lo mismo, una vez al día
        if (!error) fresh.push(n);
      }
      if (fresh.length) {
        const [a] = fresh, more = fresh.length - 1;
        await send(teams.filter((t) => t.que.includes(s)), {
          title: more ? `${src.name}: ${fresh.length} novedades` : src.name,
          body: more ? `${a.title} y ${more} más` : [a.title, a.sub].filter(Boolean).join('\n'),
          url: more ? src.home : a.href || src.home, tag: `${s}-${a.id}`,
        });
      }
      since[s] = Math.max(from, ...list.filter((n) => n.ts <= Date.now() + 6e4).map((n) => n.ts));
      out[s] = fresh.length;
    } catch (e) { out[s] = 'no respondió'; console.warn(s, String((e as any)?.message || e).slice(0, 200)); } // se vuelve a intentar desde el mismo punto
  }));
  await T('estado').update({ desde: since }).eq('id', 1);
  await T('pases').delete().lt('vence', new Date().toISOString());
  await T('enviados').delete().lt('cuando', new Date(Date.now() - 60 * 864e5).toISOString());
  return out;
}

(globalThis as any).Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: H });
  try {
    if (req.method === 'GET' && new URL(req.url).searchParams.has('clave')) return json({ clave: (await keys()).publica });
    if (req.method !== 'POST') return json({ error: 'No válido' }, 400);
    const b = await req.json().catch(() => ({}));
    if (b.revisar) return json(await check());
    if (typeof b.prueba === 'string') {
      const t = ok(await T('equipos').select('*').eq('endpoint', b.prueba).maybeSingle()).data;
      if (t && !(await T('enviados').insert({ clave: `prueba:${Math.floor(Date.now() / 3e4)}` })).error) await send([t], { title: 'Avisos activados', body: 'Aquí te llegará lo que pase en tus páginas.', url: '/', tag: 'prueba' });
      return json({ listo: !!t });
    }
    return json({ error: 'No válido' }, 400);
  } catch (e) { console.error(e); return json({ error: 'Error del servidor' }, 500); }
});
