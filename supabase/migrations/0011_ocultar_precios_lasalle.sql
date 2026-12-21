-- 0011_ocultar_precios_lasalle.sql
--
-- La Salle: Urbanismo ($3.005.000) y Trabajo Social ($3.205.000) salen muy por
-- debajo del resto y la página no dice si son por semestre. Se ocultan hasta
-- confirmarlos con la universidad. Para volver a mostrarlos: cargar el precio
-- en precios_programa y conectar la oferta (ver el final de 0010).

update oferta_programas o set universidad_id = null
from universidades u, carreras c
where o.universidad_id = u.id and o.carrera_id = c.id
  and u.nombre = 'Universidad de La Salle' and c.nombre in ('Urbanismo', 'Trabajo Social');

delete from precios_programa p
using universidades u, carreras c
where p.universidad_id = u.id and p.carrera_id = c.id
  and u.nombre = 'Universidad de La Salle' and c.nombre in ('Urbanismo', 'Trabajo Social');

-- El precio de referencia era el de Urbanismo: pasa al menor de lo que sí se muestra.
update universidades u set costo_fijo = m.minimo, actualizado_en = now()
from (
  select p.universidad_id, min(p.costo) as minimo
  from precios_programa p
  join oferta_programas o on o.universidad_id = p.universidad_id and o.carrera_id = p.carrera_id and o.ciudad = p.ciudad
  group by 1
) m
where m.universidad_id = u.id and u.nombre = 'Universidad de La Salle';
