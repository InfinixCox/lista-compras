-- Eliminar de "Comprado hace poco" oculta el producto, pero conserva el historial para las sugerencias.
alter table privado.productos add column oculto boolean not null default false;

create function public.lista_ocultar(p_clave text, p_ids uuid[], p_oculto boolean) returns void language plpgsql security definer set search_path = '' as $$
declare v bigint := privado.lista_para_cambiar(p_clave);
begin
  update privado.productos set oculto = p_oculto
   where lista_id = v and id = any (p_ids) and comprado_en is not null;
end $$;

create or replace function public.lista_comprar(p_clave text, p_id uuid, p_comprado boolean) returns void language plpgsql security definer set search_path = '' as $$
declare v bigint := privado.lista_para_cambiar(p_clave);
begin
  if p_comprado then
    update privado.productos set comprado_en = now(), oculto = false where id = p_id and lista_id = v and comprado_en is null;
  else
    update privado.productos p set comprado_en = null where p.id = p_id and p.lista_id = v
      and not exists (select 1 from privado.productos o where o.lista_id = v and o.norma = p.norma and o.comprado_en is null);
  end if;
end $$;

create or replace function public.lista_ver(p_clave text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v bigint := privado.lista_de(p_clave);
begin
  return jsonb_build_object(
    'personas', (select to_jsonb(personas) from privado.listas where id = v),
    'productos', coalesce((select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre,'tienda',tienda,'quien',quien) order by creado_en, id)
       from privado.productos where lista_id = v and comprado_en is null), '[]'),
    'comprados', coalesce((select jsonb_agg(jsonb_build_object('id',id,'nombre',nombre,'tienda',tienda,'quien',quien) order by comprado_en desc)
       from (select * from privado.productos where lista_id = v and not oculto and comprado_en > now() - interval '3 days' order by comprado_en desc limit 40) c), '[]'),
    'frecuentes', coalesce((select jsonb_agg(jsonb_build_object('nombre',nombre,'tienda',tienda) order by veces desc, ultimo desc)
       from (select (array_agg(nombre order by creado_en desc))[1] nombre, (array_agg(tienda order by creado_en desc))[1] tienda, count(*) veces, max(creado_en) ultimo
             from privado.productos where lista_id = v group by norma order by count(*) desc, max(creado_en) desc limit 200) f), '[]'));
end $$;

revoke execute on function public.lista_ocultar(text,uuid[],boolean) from public, authenticated;
grant execute on function public.lista_ocultar(text,uuid[],boolean) to anon;
