-- Avisos de acyz.space con la página cerrada. Paso 2 de 3: se ejecuta en el SQL Editor del proyecto de Fundo.
-- Se puede repetir sin problema. Solo crea una función de lectura; no cambia ni borra ningún dato.
create extension if not exists http with schema extensions;

create or replace function public.acyz_fundo_avisos(desde timestamptz, pase uuid)
returns table (id bigint, cuando timestamptz, nombre text, propio boolean, tabla text, accion text, antes jsonb, despues jsonb, producto text, variedad text, trabajador text)
language plpgsql volatile security definer set search_path = '' as $$
declare r extensions.http_response;
begin
  -- Solo responde al servidor de avisos: el pase se comprueba en el proyecto donde se creó, y dura 2 minutos.
  perform extensions.http_set_curlopt('CURLOPT_TIMEOUT_MS', '2500');
  r := extensions.http(('POST', 'https://cegnqgqftdiramaoebsy.supabase.co/rest/v1/rpc/acyz_avisos_pase',
    array[extensions.http_header('apikey', 'sb_publishable_oOBGRvcqeH1QxFnG7zIY0g_A_eNAk6u')],
    'application/json', jsonb_build_object('p', pase)::text)::extensions.http_request);
  if r.status <> 200 or trim(r.content) <> 'true' then raise exception 'sin permiso' using errcode = '42501'; end if;
  return query
    select h.id, h.cuando,
      coalesce(nullif(u.raw_user_meta_data ->> 'name', ''), initcap(substring(u.email from '^[[:alpha:]]+'))),
      -- Lo que hace el propio dueño no se avisa. Aquí va su huella, no su correo.
      coalesce(encode(sha256(convert_to('acyz.space:' || lower(u.email), 'UTF8')), 'hex') = 'ea0002d24b3735fee8362268911241631f37567c122a230e69251e59fd050b0b', false),
      h.tabla, h.accion, h.antes, h.despues, p.nombre::text, v.nombre::text, w.nombre::text
    from (select x.*, coalesce(x.despues, x.antes) as f from acyz.historial x
          where x.cuando > greatest(acyz_fundo_avisos.desde, now() - interval '3 days') order by x.cuando desc limit 200) h
    left join auth.users u on u.id = h.quien
    left join public.productos p on p.id::text = h.f ->> 'producto_id'
    left join public.variedades v on v.id::text = h.f ->> 'variedad_id'
    left join public.trabajadores w on w.id::text = h.f ->> 'trabajador_id'
    order by h.cuando desc;
end $$;
revoke all on function public.acyz_fundo_avisos(timestamptz, uuid) from public, authenticated;
grant execute on function public.acyz_fundo_avisos(timestamptz, uuid) to anon;
notify pgrst, 'reload schema';
select 'Listo: paso 2 terminado' as resultado;
