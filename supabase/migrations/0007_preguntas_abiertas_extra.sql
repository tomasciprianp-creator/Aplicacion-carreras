-- 0007_preguntas_abiertas_extra.sql
--
-- Dos preguntas abiertas más para que la interpretación con IA tenga más
-- material: materias del colegio y cómo se imagina su trabajo a los 30.
-- (Aplicada directamente en Supabase el 14 de diciembre de 2026.)

insert into preguntas_abiertas (texto, orden) values
  ('¿Qué materia del colegio te gusta más y cuál te cuesta más? ¿Por qué?', 4),
  ('Imagina que tienes 30 años y te va bien en tu trabajo. ¿Cómo es un día normal para ti?', 5);
