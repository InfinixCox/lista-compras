-- Crea una lista y devuelve la clave secreta de su enlace.
-- Cambia los nombres por los de tu casa. La clave se muestra una sola vez: cópiala.
with nueva as (
  select replace(gen_random_uuid()::text, '-', '') as clave
), guardada as (
  insert into privado.listas (clave_hash, personas)
  select sha256(convert_to(clave, 'UTF8')), array['Ana', 'Beto'] from nueva
)
select '#lista=' || clave as final_del_enlace from nueva;
