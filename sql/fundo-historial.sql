-- Historial de Fundo El Castillo, para los avisos de acyz.space.
-- Se ejecuta una vez en el SQL Editor del proyecto de Fundo. Se puede repetir sin problema.
-- No cambia ni borra ningún dato: solo anota, desde ahora, quién agrega, edita o elimina.

create schema if not exists acyz;
revoke all on schema acyz from public, anon, authenticated;

create table if not exists acyz.historial (
  id bigint generated always as identity primary key,
  cuando timestamptz not null default clock_timestamp(),
  quien uuid,
  tabla text not null,
  accion text not null,
  registro text,
  antes jsonb,
  despues jsonb
);
create index if not exists historial_cuando on acyz.historial (cuando);
alter table acyz.historial enable row level security;

-- Si algo falla aquí, el cambio en Fundo se guarda igual.
create or replace function acyz.anotar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  a jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  d jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
begin
  if tg_op = 'UPDATE' and (a - 'updated_at') = (d - 'updated_at') then return null; end if;
  insert into acyz.historial (quien, tabla, accion, registro, antes, despues)
  values (auth.uid(), tg_table_name, lower(tg_op), coalesce(d, a) ->> 'id', a, d);
  delete from acyz.historial where cuando < now() - interval '1 year';
  return null;
exception when others then
  return null;
end $$;
revoke all on function acyz.anotar() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['campanas','parcelas','variedades','productos','compras_productos','tratamientos','ventas',
    'ingresos_financieros','alquileres_parcelas','alquileres_pagos','gastos_especificos','gastos_generales','trabajadores','jornales']
  loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists acyz_historial on public.%I', t);
      execute format('create trigger acyz_historial after insert or update or delete on public.%I for each row execute function acyz.anotar()', t);
    end if;
  end loop;
end $$;

-- Lo que lee acyz.space. Solo responde a quien entró con su cuenta de Fundo.
create or replace function public.acyz_fundo_novedades(desde timestamptz)
returns table (id bigint, cuando timestamptz, nombre text, propio boolean, tabla text, accion text, antes jsonb, despues jsonb, producto text, variedad text, trabajador text)
language sql stable security definer set search_path = '' as $$
  select h.id, h.cuando,
    coalesce(nullif(u.raw_user_meta_data ->> 'name', ''), initcap(substring(u.email from '^[[:alpha:]]+'))),
    h.quien is not null and h.quien = auth.uid() and (select count(*) from auth.users) > 1,
    h.tabla, h.accion, h.antes, h.despues, p.nombre, v.nombre, w.nombre
  from (select x.*, coalesce(x.despues, x.antes) as f from acyz.historial x
        where x.cuando > desde and auth.uid() is not null order by x.cuando desc limit 400) h
  left join auth.users u on u.id = h.quien
  left join public.productos p on p.id::text = h.f ->> 'producto_id'
  left join public.variedades v on v.id::text = h.f ->> 'variedad_id'
  left join public.trabajadores w on w.id::text = h.f ->> 'trabajador_id'
  order by h.cuando desc;
$$;
revoke all on function public.acyz_fundo_novedades(timestamptz) from public, anon;
grant execute on function public.acyz_fundo_novedades(timestamptz) to authenticated;
notify pgrst, 'reload schema';

-- Al terminar muestra las cuentas que entran a Fundo.
select email as cuenta, last_sign_in_at as ultimo_ingreso from auth.users order by 2 desc nulls last;
