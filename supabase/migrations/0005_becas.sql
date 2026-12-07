-- 0005_becas.sql
--
-- Becas y créditos que ayudan a llegar a universidades que se salen del
-- presupuesto del estudiante.
--
-- La pantalla de resultado las muestra sin IA: los textos salen tal cual de
-- esta tabla. Datos revisados el 30 de noviembre de 2026; las fechas de cada
-- convocatoria cambian cada semestre, así que los textos dan la época y no el
-- día exacto.
--
-- universidad_id null = programa general (sirve para varias universidades).
-- solo_estrato_max   = si tiene valor, el programa solo aplica a estratos
--                      hasta ese número (o Sisbén A-C).
-- fuente_confiable   = false cuando la fuente es vieja o no es oficial;
--                      la pantalla pide confirmar.

create table if not exists becas (
  id uuid primary key default gen_random_uuid(),
  universidad_id uuid references universidades(id) on delete cascade,
  nombre text not null,
  tipo text not null check (tipo in ('beca', 'credito', 'beca_con_compromiso')),
  cobertura text not null,
  para_quien text not null,
  como_acceder text not null,
  cuando text not null,
  solo_estrato_max int check (solo_estrato_max between 1 and 6),
  fuente text not null,
  fuente_confiable boolean not null default true,
  orden int not null default 0,
  creado_en timestamptz not null default now()
);

alter table becas enable row level security;
drop policy if exists "catalogos_lectura_publica_becas" on becas;
create policy "catalogos_lectura_publica_becas" on becas for select using (true);

-- Si la migración se corre dos veces, no duplica filas.
delete from becas;

-- Programas generales ---------------------------------------------------

insert into becas (universidad_id, nombre, tipo, cobertura, para_quien, como_acceder, cuando, solo_estrato_max, fuente, fuente_confiable, orden) values
(null, 'Jóvenes a la E (Agencia Atenea, Bogotá)', 'beca',
 'Paga la matrícula completa y da un apoyo económico cada semestre. Sirve en 39 universidades privadas de Bogotá.',
 'Bachilleres de un colegio de Bogotá, hasta 28 años, que hayan presentado el Saber 11.',
 'Inscripción en línea en agenciaatenea.gov.co. Algunas universidades piden además un puntaje mínimo en el Saber 11 o una entrevista.',
 'En 2026 hubo dos convocatorias: junio y noviembre. Se abren por una semana, así que hay que estar pendiente.',
 null, 'https://bogota.gov.co/servicios/oportunidades-y-apoyos/aplica-las-3000-becas-que-trae-jovenes-la-e', true, 1),

(null, 'Crédito ICETEX Tú Eliges', 'credito',
 'Préstamo para la matrícula, no beca: se devuelve. En la línea 0% no pagas nada mientras estudias; en la línea 30% pagas una parte durante la carrera.',
 'La línea 0% es para estratos 1 a 3 o Sisbén A a C. La línea 30% no pide estrato.',
 'Solicitud en la página del ICETEX con un codeudor y la carta de admisión de la universidad.',
 'Abre antes de cada semestre (para el primer semestre, más o menos entre noviembre y diciembre).',
 null, 'https://web.icetex.gov.co/es/creditos/tu-eliges', false, 2);

-- Becas de cada universidad ---------------------------------------------
-- Se unen por nombre: si una universidad no está cargada, su beca no entra.

insert into becas (universidad_id, nombre, tipo, cobertura, para_quien, como_acceder, cuando, solo_estrato_max, fuente, fuente_confiable, orden)
select u.id, b.nombre, b.tipo, b.cobertura, b.para_quien, b.como_acceder, b.cuando, null, b.fuente, b.fuente_confiable, b.orden
from (values
  ('Universidad de los Andes', 'Quiero Estudiar', 'beca_con_compromiso',
   'Hasta el 95% de la matrícula durante toda la carrera.',
   'Admitidos con muy buen puntaje en el Saber 11 y recursos económicos limitados.',
   'Te postulas cuando la universidad abre la convocatoria, después de ser admitido. Cuando te gradúas y trabajas, devuelves una parte de tus ingresos, sin intereses.',
   'Una convocatoria cada semestre (en 2026, de marzo a mayo para el segundo semestre).',
   'https://apoyofinanciero.uniandes.edu.co/images/Reglamentos/Reglamento%20Programa%20Quiero%20Estudiar%20a%20partir%20del%202025-1.pdf', true, 10),

  ('Pontificia Universidad Javeriana', 'Beca Bachiller Destacado', 'beca',
   '80% de la matrícula durante toda la carrera. Se dan 11 por semestre.',
   'Admitidos a un pregrado con resultados académicos sobresalientes.',
   'Te postulas en la convocatoria de la universidad después de ser admitido. Para mantenerla hay que matricular el semestre completo y no quedar en prueba académica.',
   'Una convocatoria cada semestre (la de 2026-2 cerró el 8 de mayo).',
   'https://www.javeriana.edu.co/estudia-en-la-javeriana/becas-excelencia-academica', true, 11),

  ('Universidad del Rosario', 'Becas Mérito URosario Pruebas de Estado', 'beca',
   'Hasta el 100% de la matrícula, y se puede mantener toda la carrera.',
   'Aspirantes nuevos con los mejores puntajes del Saber 11. No aplica a las licenciaturas ni a Ingeniería Biomédica.',
   'No hay que postularse: si te admiten antes de la fecha de corte, entras al ranking con tu Saber 11 y te avisan si ganaste.',
   'Con el Saber 11 de julio, la admisión tiene que estar lista a comienzos de octubre.',
   'https://urosario.edu.co/financiacion/becas/becas-merito-urosario-pruebas-de-estado', true, 12),

  ('Universidad de La Sabana', 'Becas Excelencia', 'beca',
   'Entre el 50% y el 100% de la matrícula.',
   'Estudiantes con excelente trayectoria en los últimos años de colegio y buen nivel de inglés.',
   'Te tiene que postular tu colegio (máximo 10 estudiantes por colegio). Después haces la admisión y unas pruebas de la facultad.',
   'Los colegios postulan entre febrero y marzo; las pruebas son entre marzo y abril.',
   'https://www.unisabana.edu.co/fileadmin/Archivos_de_usuario/Documentos/Documentos_Programas/Documentos_Pregrado/Fisioterapia/Criterios_de_postulacion_Becas_Excelencia_-_Universidad_de_La_Sabana.pdf', false, 13),

  ('Universidad Externado de Colombia', 'Soy Imparable', 'beca',
   '50% de la matrícula durante toda la carrera.',
   'Admitidos con recursos económicos limitados y buen rendimiento académico.',
   'Te postulas después de ser admitido, con una carta de motivación. Solo puedes aplicar a un programa.',
   'Se abre varias veces al año; revisa la página de la universidad.',
   'https://www.uexternado.edu.co/wp-content/uploads/2026/07/Terminos-y-Condiciones-50-Soy-Imparable_310726-3.pdf', true, 14)
) as b(universidad, nombre, tipo, cobertura, para_quien, como_acceder, cuando, fuente, fuente_confiable, orden)
join universidades u on u.nombre = b.universidad;
