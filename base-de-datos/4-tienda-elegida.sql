-- Distingue la tienda que alguien eligió a mano de la que puso la página, para que un error no se repita.
alter table privado.productos add column elegida boolean not null default false;

create or replace function public.lista_editar(p_clave text, p_id uuid, p_nombre text, p_tienda text) returns void language plpgsql security definer set search_path = '' as $$
declare v bigint := privado.lista_para_cambiar(p_clave);
  limpio text := btrim(regexp_replace(p_nombre, '[[:cntrl:]]+', ' ', 'g'));
begin
  update privado.productos p set nombre = limpio, norma = privado.normalizar(limpio), tienda = p_tienda,
     elegida = p.elegida or p.tienda <> p_tienda
   where p.id = p_id and p.lista_id = v
     and not exists (select 1 from privado.productos o where o.lista_id = v and o.id <> p_id and o.norma = privado.normalizar(limpio) and o.comprado_en is null);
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
    'frecuentes', coalesce((select jsonb_agg(jsonb_build_object('nombre',nombre,'tienda',tienda,'elegida',elegida) order by veces desc, ultimo desc)
       from (select (array_agg(nombre order by creado_en desc))[1] nombre, (array_agg(tienda order by elegida desc, creado_en desc))[1] tienda, bool_or(elegida) elegida, count(*) veces, max(creado_en) ultimo
             from privado.productos where lista_id = v group by norma order by count(*) desc, max(creado_en) desc limit 200) f), '[]'));
end $$;
