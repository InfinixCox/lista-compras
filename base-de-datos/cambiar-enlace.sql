-- Si el enlace llegó a quien no debía: crea una clave nueva y la anterior deja de servir.
-- La lista no se pierde. Cambia 'Ana' por un nombre de tu casa.
with nueva as (
  select replace(gen_random_uuid()::text, '-', '') as clave
), cambiada as (
  update privado.listas set clave_hash = sha256(convert_to((select clave from nueva), 'UTF8'))
  where 'Ana' = any (personas) returning id
)
select '#lista=' || clave as final_del_enlace from nueva where exists (select 1 from cambiada);
