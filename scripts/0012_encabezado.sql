-- 0012_carreras_nuevas.sql
--
-- 21 carreras nuevas, 5 áreas nuevas y las 4 de Deporte activadas (tenían
-- area_id nulo y ningún programa, por eso nunca salían). Datos del SNIES
-- (datos.gov.co, consultados el 29 de diciembre de 2026). Generada con
-- scripts/construir_carreras_nuevas.py. Se puede correr más de una vez.
--
-- Deporte no entra en mapeo_dimensiones_areas a propósito: ninguna de las 6
-- dimensiones mide lo deportivo. Solo sale si el estudiante la marca o si
-- cuenta que practica un deporte en serio (sesiones_test.talento).

alter table sesiones_test add column if not exists talento jsonb;
comment on column sesiones_test.talento is
  'Opcional. {tipo, tiempo, nivel, areas}: lo que el estudiante practica y las áreas que eso agrega.';

insert into areas_carrera (nombre) values
  ('Artes y Música'),
  ('Deporte y Actividad Física'),
  ('Ingeniería Mecánica, Eléctrica y Química'),
  ('Veterinaria y Ciencias del Campo'),
  ('Humanidades y Lenguas')
on conflict (nombre) do nothing;

insert into carreras (nombre, area_id, grupo)
select v.nombre, a.id, v.grupo
from (values
  ('Música', 'Artes y Música', 'Artes'),
  ('Artes Plásticas y Visuales', 'Artes y Música', 'Artes'),
  ('Teatro', 'Artes y Música', 'Artes'),
  ('Danza', 'Artes y Música', 'Artes'),
  ('Ingeniería Mecánica', 'Ingeniería Mecánica, Eléctrica y Química', 'Tecnología'),
  ('Ingeniería Eléctrica', 'Ingeniería Mecánica, Eléctrica y Química', 'Tecnología'),
  ('Ingeniería Química', 'Ingeniería Mecánica, Eléctrica y Química', 'Tecnología'),
  ('Ingeniería de Alimentos', 'Ingeniería Mecánica, Eléctrica y Química', 'Tecnología'),
  ('Medicina Veterinaria', 'Veterinaria y Ciencias del Campo', 'Campo'),
  ('Zootecnia', 'Veterinaria y Ciencias del Campo', 'Campo'),
  ('Agronomía', 'Veterinaria y Ciencias del Campo', 'Campo'),
  ('Historia', 'Humanidades y Lenguas', 'Humanidades'),
  ('Filosofía', 'Humanidades y Lenguas', 'Humanidades'),
  ('Literatura', 'Humanidades y Lenguas', 'Humanidades'),
  ('Antropología', 'Humanidades y Lenguas', 'Humanidades'),
  ('Sociología', 'Humanidades y Lenguas', 'Humanidades'),
  ('Lenguas Modernas', 'Humanidades y Lenguas', 'Humanidades'),
  ('Fonoaudiología', 'Medicina', 'Salud'),
  ('Terapia Ocupacional', 'Medicina', 'Salud'),
  ('Optometría', 'Medicina', 'Salud'),
  ('Química Farmacéutica', 'Medicina', 'Salud')
) as v(nombre, area, grupo)
join areas_carrera a on a.nombre = v.area
on conflict (nombre) do nothing;

update carreras set area_id = (select id from areas_carrera where nombre = 'Deporte y Actividad Física')
where nombre in ('Administración Deportiva', 'Ciencias del Deporte', 'Entrenamiento Deportivo', 'Licenciatura en Educación Física');

-- Ningún par de dimensiones queda con más de 4 áreas (el máximo que se muestra).
insert into mapeo_dimensiones_areas (dimension_1_id, dimension_2_id, area_id)
select d1.id, d2.id, a.id
from (values
  ('Creativo', 'Social', 'Artes y Música'),
  ('Creativo', 'Técnico', 'Artes y Música'),
  ('Analítico', 'Técnico', 'Ingeniería Mecánica, Eléctrica y Química'),
  ('Organizacional', 'Técnico', 'Ingeniería Mecánica, Eléctrica y Química'),
  ('Investigativo', 'Técnico', 'Veterinaria y Ciencias del Campo'),
  ('Social', 'Técnico', 'Veterinaria y Ciencias del Campo'),
  ('Creativo', 'Investigativo', 'Humanidades y Lenguas'),
  ('Investigativo', 'Social', 'Humanidades y Lenguas')
) as v(d1, d2, area)
join dimensiones d1 on d1.nombre = v.d1
join dimensiones d2 on d2.nombre = v.d2
join areas_carrera a on a.nombre = v.area
on conflict do nothing;

-- Única pública nueva: no tenía ninguna de las 55 carreras anteriores.
-- Gratuidad por confirmar con la institución.
insert into universidades (nombre, ciudad, tipo_costo, ayuda_financiera, fuente, fuente_confiable) values
  ('Conservatorio del Tolima', 'Ibagué', 'matricula_cero', 'Gratuidad para estratos 1, 2 y 3 y Sisbén A, B o C (Política de Gratuidad).', 'https://www.mineducacion.gov.co/portal/Educacion-superior/Politica-de-Gratuidad-Puedo-Estudiar/419531:Politica-de-Gratuidad-Puedo-Estudiar', false)
on conflict (nombre) do nothing;
