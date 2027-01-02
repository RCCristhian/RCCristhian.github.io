-- Avisos de acyz.space con la página cerrada. Paso 1 de 3: se ejecuta en el SQL Editor del proyecto CC17.
-- Se puede repetir sin problema. No toca ninguna tabla que ya existía.

-- Equipos que activaron los avisos, llaves del servidor, qué se avisó ya y pases de un solo uso. Nadie los puede leer desde la web.
create table if not exists public.acyz_avisos_equipos (
  endpoint text primary key, user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null, auth text not null, que text[] not null default '{}', creado timestamptz not null default now());
create table if not exists public.acyz_avisos_claves (id int primary key default 1 check (id = 1), publica text not null, privada text not null);
create table if not exists public.acyz_avisos_enviados (clave text primary key, cuando timestamptz not null default now());
create table if not exists public.acyz_avisos_estado (id int primary key default 1 check (id = 1), ultima timestamptz not null default 'epoch', desde jsonb not null default '{}'::jsonb);
create table if not exists public.acyz_avisos_pases (pase uuid primary key, vence timestamptz not null);
insert into public.acyz_avisos_estado (id) values (1) on conflict do nothing;

do $$
declare t text;
begin
  foreach t in array array['equipos', 'claves', 'enviados', 'estado', 'pases'] loop
    execute format('alter table public.acyz_avisos_%s enable row level security', t);
    execute format('revoke all on public.acyz_avisos_%s from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on public.acyz_avisos_%s to service_role', t);
  end loop;
end $$;

-- Solo la cuenta del dueño puede activar avisos, y solo si entró con Google. Aquí va su huella, no su correo.
create or replace function public.acyz_avisos_guardar(p_endpoint text, p_p256dh text, p_auth text, p_que text[])
returns void language plpgsql security definer set search_path = '' as $$
begin
  if encode(sha256(convert_to('acyz.space:' || lower(coalesce(auth.jwt() ->> 'email', '')), 'UTF8')), 'hex')
       <> 'ea0002d24b3735fee8362268911241631f37567c122a230e69251e59fd050b0b'
     or not coalesce(auth.jwt() -> 'amr', '[]'::jsonb) @> '[{"method":"oauth"}]'::jsonb then
    raise exception 'sin permiso' using errcode = '42501';
  end if;
  if p_endpoint !~ '^https://' or length(p_endpoint) > 2000 then raise exception 'equipo no válido'; end if;
  insert into public.acyz_avisos_equipos (endpoint, user_id, p256dh, auth, que) values (p_endpoint, auth.uid(), p_p256dh, p_auth, coalesce(p_que, '{}'))
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, que = excluded.que;
end $$;
create or replace function public.acyz_avisos_quitar(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.acyz_avisos_equipos where endpoint = p_endpoint and user_id = auth.uid();
$$;
revoke all on function public.acyz_avisos_guardar(text, text, text, text[]), public.acyz_avisos_quitar(text) from public, anon;
grant execute on function public.acyz_avisos_guardar(text, text, text, text[]), public.acyz_avisos_quitar(text) to authenticated;

-- Con esto Ray-B y Fundo comprueban que quien pregunta es el servidor de avisos: un pase al azar que dura 2 minutos.
create or replace function public.acyz_avisos_pase(p uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.acyz_avisos_pases where pase = p and vence > now());
$$;
revoke all on function public.acyz_avisos_pase(uuid) from public;
grant execute on function public.acyz_avisos_pase(uuid) to anon, authenticated;

-- Cada 5 minutos revisa si hay algo nuevo.
create extension if not exists pg_net;
create extension if not exists pg_cron;
select cron.schedule('acyz-avisos', '*/5 * * * *', $$ select net.http_post(
  url := 'https://cegnqgqftdiramaoebsy.supabase.co/functions/v1/acyz-avisos',
  headers := '{"Content-Type": "application/json"}'::jsonb, body := '{"revisar": true}'::jsonb, timeout_milliseconds := 30000); $$);
notify pgrst, 'reload schema';
select 'Listo: paso 1 terminado' as resultado;
