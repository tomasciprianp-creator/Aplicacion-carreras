-- 0009_costo_real.sql
--
-- Datos para calcular el costo real: qué becas se restan solas, cuánto dura
-- cada carrera y de cuándo es cada cifra. La pantalla todavía no los usa.
-- Generada con scripts/construir_duracion.py. Se puede correr más de una vez.
--
-- becas.automatica: true = se aplica sola si el estudiante cumple la regla;
--   false = concursable (postulación, puntaje o cupos) y nunca baja la cifra
--   principal. El estrato máximo ya vive en becas.solo_estrato_max.
-- Matrícula Cero no es una fila de becas: es universidades.tipo_costo.
-- oferta_programas.duracion_semestres: null si el SNIES no la da con claridad.

alter table becas
  add column if not exists automatica boolean not null default false,
  add column if not exists descuento_pct numeric check (descuento_pct > 0 and descuento_pct <= 100),
  add column if not exists descuento_fijo numeric check (descuento_fijo > 0),
  add column if not exists requisito_sisben text,
  add column if not exists requisito_saber11_min int check (requisito_saber11_min between 0 and 500);

-- Una beca automática necesita un solo descuento y una fuente verificada.
alter table becas drop constraint if exists becas_automatica_valida;
alter table becas add constraint becas_automatica_valida
  check (not automatica or (fuente_confiable and num_nonnulls(descuento_pct, descuento_fijo) = 1));

alter table oferta_programas
  add column if not exists duracion_semestres int check (duracion_semestres between 7 and 14),
  add column if not exists periodicidad text;

alter table universidades add column if not exists fuente_fecha date;
alter table precios_programa add column if not exists fuente_fecha date;

-- Las 7 ayudas actuales son concursables o crédito. El porcentaje solo se
-- llena cuando la cobertura es fija, no cuando dice "hasta" o da un rango.
update becas set descuento_pct = 100 where nombre = 'Jóvenes a la E (Agencia Atenea, Bogotá)';
update becas set descuento_pct = 80  where nombre = 'Beca Bachiller Destacado';
update becas set descuento_pct = 50  where nombre = 'Soy Imparable';
