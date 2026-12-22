-- Límites para que nadie pueda llenar la base de datos, ni siquiera con el enlace.
alter table privado.listas add column minuto timestamptz not null default now(), add column cambios int not null default 0;

create function privado.lista_para_cambiar(p_clave text) returns bigint language plpgsql set search_path = '' as $$
declare v bigint := privado.lista_de(p_clave); n int;
begin
  update privado.listas set
    cambios = case when minuto > now() - interval '1 minute' then cambios + 1 else 1 end,
    minuto = case when minuto > now() - interval '1 minute' then minuto else now() end
  where id = v returning cambios into n;
  if n > 120 then raise exception 'demasiados cambios' using errcode = 'PT429'; end if;
  return v;
end $$;

create or replace function public.lista_agregar(p_clave text, p_id uuid, p_nombre text, p_tienda text, p_quien text) returns void language plpgsql security definer set search_path = '' as $$
declare v bigint := privado.lista_para_cambiar(p_clave);
  limpio text := btrim(regexp_replace(p_nombre, '[[:cntrl:]]+', ' ', 'g'));
begin
  if (select count(*) from privado.productos where lista_id = v and comprado_en is null) >= 300 then
    raise exception 'lista llena' using errcode = 'P0001';
  end if;
  insert into privado.productos (id, lista_id, nombre, norma, tienda, quien)
  values (p_id, v, limpio, privado.normalizar(limpio), p_tienda, coalesce(p_quien,''))
  on conflict do nothing;
  -- Guarda como máximo 3000 productos comprados de historial.
  delete from privado.productos where id in (
    select id from privado.productos where lista_id = v and comprado_en is not null order by comprado_en desc offset 3000);
end $$;

create or replace function public.lista_comprar(p_clave text, p_id uuid, p_comprado boolean) returns void language plpgsql security definer set search_path = '' as $$
declare v bigint := privado.lista_para_cambiar(p_clave);
begin
  if p_comprado then
    update privado.productos set comprado_en = now() where id = p_id and lista_id = v and comprado_en is null;
  else
    update privado.productos p set comprado_en = null where p.id = p_id and p.lista_id = v
      and not exists (select 1 from privado.productos o where o.lista_id = v and o.norma = p.norma and o.comprado_en is null);
  end if;
end $$;

create or replace function public.lista_editar(p_clave text, p_id uuid, p_nombre text, p_tienda text) returns void language plpgsql security definer set search_path = '' as $$
declare v bigint := privado.lista_para_cambiar(p_clave);
  limpio text := btrim(regexp_replace(p_nombre, '[[:cntrl:]]+', ' ', 'g'));
begin
  update privado.productos p set nombre = limpio, norma = privado.normalizar(limpio), tienda = p_tienda
   where p.id = p_id and p.lista_id = v
     and not exists (select 1 from privado.productos o where o.lista_id = v and o.id <> p_id and o.norma = privado.normalizar(limpio) and o.comprado_en is null);
end $$;

create or replace function public.lista_borrar(p_clave text, p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v bigint := privado.lista_para_cambiar(p_clave);
begin
  delete from privado.productos where id = p_id and lista_id = v;
end $$;

-- Más historial para sugerir y recordar en qué tienda se compra cada cosa.
create or replace function public.lista_ver(p_clave text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v bigint := privado.lista_de(p_clave);
begin
  return jsonb_build_object(
    'personas', (select to_jsonb(personas) from privado.listas where id = v),
    'productos', coalesce((select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre,'tienda',tienda,'quien',quien) order by creado_en, id)
       from privado.productos where lista_id = v and comprado_en is null), '[]'),
    'comprados', coalesce((select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre,'tienda',tienda,'quien',quien) order by comprado_en desc)
       from (select * from privado.productos where lista_id = v and comprado_en > now() - interval '3 days' order by comprado_en desc limit 40) c), '[]'),
    'frecuentes', coalesce((select jsonb_agg(jsonb_build_object('nombre',nombre,'tienda',tienda) order by veces desc, ultimo desc)
       from (select (array_agg(nombre order by creado_en desc))[1] nombre, (array_agg(tienda order by creado_en desc))[1] tienda, count(*) veces, max(creado_en) ultimo
             from privado.productos where lista_id = v group by norma order by count(*) desc, max(creado_en) desc limit 200) f), '[]'));
end $$;

revoke execute on function privado.lista_para_cambiar(text) from public, anon, authenticated;
