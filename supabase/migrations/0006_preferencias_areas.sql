-- 0006_preferencias_areas.sql
--
-- Guarda las áreas que el estudiante marca al final del test:
--   areas_interes:     las que ya tiene en mente (se muestran de primeras).
--   areas_descartadas: las que no quiere estudiar (nunca se le recomiendan).
-- Son nombres de areas_carrera. Opcionales: arreglo vacío si no marcó nada.

alter table sesiones_test
  add column if not exists areas_interes text[] not null default '{}',
  add column if not exists areas_descartadas text[] not null default '{}';
