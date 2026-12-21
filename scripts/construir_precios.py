# Construye la migración 0010 (precios por carrera) desde el CSV de precios.
# Uso: python3 scripts/construir_precios.py precios.csv SALIDA.sql
#
#   - Solo entran las filas con verificada = "si".
#   - fuente_confiable = false (sale "Cifra por confirmar") si la nota deja una
#     duda sobre qué cubre el precio.
#   - Solo se conecta la oferta presencial que tiene precio para esa carrera en
#     esa ciudad: lo demás sigue oculto, no hereda el precio de otra carrera.
import sys, csv

CSV, SALIDA = sys.argv[1], sys.argv[2]
DUDAS = ['no dice', 'se asume', 'hasta 2019-2', 'tarifas a, b y c']
filas = [r for r in csv.DictReader(open(CSV, encoding='utf-8')) if r['verificada'] == 'si']

def fuera(r):  # se cobra por cuatrimestre: la app diría "por semestre"
    return 'cuatrimestral' in r['programa_oficial'].lower()
def confiable(r):
    nota = r['nota'].lower()
    return not any(d in nota for d in DUDAS) and '(virtual)' not in r['programa_oficial'].lower()

omitidas = [r for r in filas if fuera(r)]
filas = [r for r in filas if not fuera(r)]
q = lambda s: "'" + s.replace("'", "''") + "'"

unis = {}
for r in filas:
    unis.setdefault(r['universidad'], []).append(r)
L = ["""-- 0010_precios_programa.sql
--
-- Precios por carrera y ciudad de las universidades privadas. Generada con
-- scripts/construir_precios.py. Se puede correr más de una vez.
-- fuente_confiable = false: la pantalla dice "Cifra por confirmar".
-- universidades.costo_fijo es solo una referencia (el menor de la sede
-- principal): la app usa el precio de la carrera.
"""]
L.append("insert into universidades (nombre, ciudad, tipo_costo, costo_fijo, ayuda_financiera, fuente, fuente_confiable) values")
v = []
for nombre, rs in unis.items():
    ciudades = [r['ciudad'] for r in rs]
    sede = 'Bogotá' if 'Bogotá' in ciudades else max(dict.fromkeys(ciudades), key=ciudades.count)
    mejor = min((r for r in rs if r['ciudad'] == sede), key=lambda r: int(r['costo_semestre_cop']))
    v.append(f"  ({q(nombre)}, {q(sede)}, 'fijo', {mejor['costo_semestre_cop']}, null, {q(mejor['fuente'])}, {'true' if confiable(mejor) else 'false'})")
L.append(",\n".join(v) + "\non conflict (nombre) do nothing;\n")
L.append("create temporary table _precios (codigos integer[], universidad text, ciudad text, carrera text, costo numeric, fuente text, confiable boolean) on commit drop;")
L.append("insert into _precios values\n" + ",\n".join(
    f"('{{{r['codigo_snies'].replace(';', ',')}}}',{q(r['universidad'])},{q(r['ciudad'])},{q(r['carrera_app'])},{r['costo_semestre_cop']},{q(r['fuente'])},{'true' if confiable(r) else 'false'})"
    for r in filas) + ";")
L.append("""
do $$ begin
  if exists (select 1 from _precios p left join carreras c on c.nombre = p.carrera where c.id is null) then
    raise exception 'Hay carreras del CSV que no existen en la app';
  end if;
end $$;

insert into precios_programa (universidad_id, carrera_id, ciudad, costo, fuente, fuente_confiable)
select u.id, c.id, p.ciudad, p.costo, p.fuente, p.confiable
from _precios p join universidades u on u.nombre = p.universidad join carreras c on c.nombre = p.carrera
on conflict (universidad_id, carrera_id, ciudad) do update
set costo = excluded.costo, fuente = excluded.fuente, fuente_confiable = excluded.fuente_confiable, actualizado_en = now();

update oferta_programas o set universidad_id = u.id
from _precios p join universidades u on u.nombre = p.universidad join carreras c on c.nombre = p.carrera
where o.institucion_codigo = any(p.codigos) and o.ciudad = p.ciudad and o.carrera_id = c.id
  and o.metodologia in ('Presencial', 'Presencial-Virtual') and o.universidad_id is null;
""")
open(SALIDA, 'w', encoding='utf-8').write("\n".join(L))
print('precios', len(filas), 'confiables', sum(map(confiable, filas)), 'por confirmar', sum(not confiable(r) for r in filas), 'omitidos', [(r['universidad'], r['ciudad'], r['programa_oficial']) for r in omitidas], 'universidades', len(unis))
