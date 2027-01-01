-- Novedades de Plan 12 para el centro de control de acyz.space.
-- Se ejecuta una sola vez en el SQL Editor del proyecto CC17. Solo crea una función de lectura; no toca ninguna tabla.
create or replace function public.acyz_plan12_novedades(desde timestamptz)
returns table (tipo text, quien uuid, nombre text, cuando timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  -- Solo la cuenta del dueño, y solo si entró con Google. Aquí va su huella, no su correo.
  if encode(sha256(convert_to('acyz.space:' || lower(coalesce(auth.jwt() ->> 'email', '')), 'UTF8')), 'hex')
       <> 'ea0002d24b3735fee8362268911241631f37567c122a230e69251e59fd050b0b'
     or not coalesce(auth.jwt() -> 'amr', '[]'::jsonb) @> '[{"method":"oauth"}]'::jsonb then
    raise exception 'sin permiso' using errcode = '42501';
  end if;
  return query
    with p as (select x.user_id, coalesce(nullif(x.display_name, ''), 'Alguien') as n from public.plan12_profiles x where x.user_id <> auth.uid())
    select 'nuevo'::text, p.user_id, p.n, u.created_at from p join auth.users u on u.id = p.user_id where u.created_at > desde
    union all
    select 'entro', p.user_id, p.n, u.last_sign_in_at from p join auth.users u on u.id = p.user_id where u.last_sign_in_at > desde and u.last_sign_in_at > u.created_at + interval '5 minutes'
    union all
    select 'avance', p.user_id, p.n, date_trunc('hour', d.updated_at) from p join public.plan12_user_data d on d.user_id = p.user_id where date_trunc('hour', d.updated_at) > desde
    order by 4 desc limit 100;
end $$;
revoke all on function public.acyz_plan12_novedades(timestamptz) from public, anon;
grant execute on function public.acyz_plan12_novedades(timestamptz) to authenticated;
