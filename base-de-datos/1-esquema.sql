create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create table privado.listas (
  id bigint generated always as identity primary key,
  clave_hash bytea not null unique,
  personas text[] not null default '{}',
  creada_en timestamptz not null default now()
);

create table privado.productos (
  id uuid primary key,
  lista_id bigint not null references privado.listas(id) on delete cascade,
  nombre text not null check (char_length(nombre) between 1 and 80),
  norma text not null,
  tienda text not null check (char_length(tienda) between 1 and 30),
  quien text not null default '' check (char_length(quien) <= 30),
  creado_en timestamptz not null default now(),
  comprado_en timestamptz
);
create unique index productos_pendiente_unico on privado.productos (lista_id, norma) where comprado_en is null;
create index productos_historial on privado.productos (lista_id, comprado_en desc);
alter table privado.listas enable row level security;
alter table privado.productos enable row level security;

create function privado.normalizar(t text) returns text language sql immutable set search_path = '' as $$
  select btrim(regexp_replace(translate(lower(t), 'áéíóúüñ', 'aeiouun'), '\s+', ' ', 'g'))
$$;

create function privado.lista_de(p_clave text) returns bigint language plpgsql stable set search_path = '' as $$
declare v bigint;
begin
  select id into v from privado.listas where clave_hash = sha256(convert_to(coalesce(p_clave,''), 'UTF8'));
  if v is null then raise exception 'lista no encontrada' using errcode = 'P0002'; end if;
  return v;
end $$;

create function public.lista_ver(p_clave text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v bigint := privado.lista_de(p_clave);
begin
  return jsonb_build_object(
    'personas', (select to_jsonb(personas) from privado.listas where id = v),
    'productos', coalesce((select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre,'tienda',tienda,'quien',quien,'creado',creado_en) order by creado_en, id)
       from privado.productos where lista_id = v and comprado_en is null), '[]'),
    'comprados', coalesce((select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre,'tienda',tienda,'quien',quien,'creado',creado_en,'comprado',comprado_en) order by comprado_en desc)
       from (select * from privado.productos where lista_id = v and comprado_en > now() - interval '3 days' order by comprado_en desc limit 40) c), '[]'),
    'frecuentes', coalesce((select jsonb_agg(jsonb_build_object('nombre',nombre,'tienda',tienda) order by veces desc, ultimo desc)
       from (select (array_agg(nombre order by creado_en desc))[1] nombre, (array_agg(tienda order by creado_en desc))[1] tienda, count(*) veces, max(creado_en) ultimo
             from privado.productos where lista_id = v group by norma order by count(*) desc, max(creado_en) desc limit 40) f), '[]'));
end $$;

create function public.lista_agregar(p_clave text, p_id uuid, p_nombre text, p_tienda text, p_quien text) returns void language plpgsql security definer set search_path = '' as $$
declare v bigint := privado.lista_de(p_clave);
begin
  if (select count(*) from privado.productos where lista_id = v and comprado_en is null) >= 300 then
    raise exception 'lista llena' using errcode = 'P0001';
  end if;
  insert into privado.productos (id, lista_id, nombre, norma, tienda, quien)
  values (p_id, v, btrim(p_nombre), privado.normalizar(p_nombre), p_tienda, coalesce(p_quien,''))
  on conflict do nothing;
end $$;

create function public.lista_comprar(p_clave text, p_id uuid, p_comprado boolean) returns void language plpgsql security definer set search_path = '' as $$
declare v bigint := privado.lista_de(p_clave);
begin
  if p_comprado then
    update privado.productos set comprado_en = now() where id = p_id and lista_id = v and comprado_en is null;
  else
    update privado.productos p set comprado_en = null where p.id = p_id and p.lista_id = v
      and not exists (select 1 from privado.productos o where o.lista_id = v and o.norma = p.norma and o.comprado_en is null);
  end if;
end $$;

create function public.lista_editar(p_clave text, p_id uuid, p_nombre text, p_tienda text) returns void language plpgsql security definer set search_path = '' as $$
declare v bigint := privado.lista_de(p_clave);
begin
  update privado.productos p set nombre = btrim(p_nombre), norma = privado.normalizar(p_nombre), tienda = p_tienda
   where p.id = p_id and p.lista_id = v
     and not exists (select 1 from privado.productos o where o.lista_id = v and o.id <> p_id and o.norma = privado.normalizar(p_nombre) and o.comprado_en is null);
end $$;

create function public.lista_borrar(p_clave text, p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v bigint := privado.lista_de(p_clave);
begin
  delete from privado.productos where id = p_id and lista_id = v;
end $$;

revoke execute on all functions in schema privado from public, anon, authenticated;
revoke execute on function public.lista_ver(text), public.lista_agregar(text,uuid,text,text,text), public.lista_comprar(text,uuid,boolean), public.lista_editar(text,uuid,text,text), public.lista_borrar(text,uuid) from public, authenticated;
grant execute on function public.lista_ver(text), public.lista_agregar(text,uuid,text,text,text), public.lista_comprar(text,uuid,boolean), public.lista_editar(text,uuid,text,text), public.lista_borrar(text,uuid) to anon;
