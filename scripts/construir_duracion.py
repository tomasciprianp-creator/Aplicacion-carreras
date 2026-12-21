# Construye la migración 0009 (costo real) con la duración que trae el CSV del
# MEN (SNIES). Uso: python3 scripts/construir_duracion.py CSV SALIDA.sql
#
# Reglas de duración (en la duda, null: la pantalla no muestra un total):
#   - Semestral: la cantidad de periodos, si son 7 o más. Menos que eso son
#     ciclos cortos o de profesionalización, no la carrera completa.
#   - Anual: el doble.
#   - Cuatrimestral, trimestral, bimestral, "Periodos" o sin definir: null.
#   - Si el mismo programa aparece con duraciones distintas: null.
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import pandas as pd
from mapeo import carreras_de

CSV, SALIDA = sys.argv[1], sys.argv[2]
df = pd.read_csv(CSV, dtype=str)
a = df[(df.nombreestadoprograma == 'Activo') & (df.nombrenivelformacion == 'Universitaria')].copy()
a['carrera'] = a.nombretituloobtenido.map(carreras_de)
a = a[a.carrera.str.len() > 0].explode('carrera').reset_index(drop=True)
a['codigo'] = a.codigoinstitucion.str.replace('.', '', regex=False).astype(int)
a = a[~a.codigo.isin({2106, 9103, 9104, 9105, 9107, 9930})]
a['municipio'] = a.nombremunicipioprograma.str.replace(' D.C.', '', regex=False)
a['titulo'] = a.nombretituloobtenido.str.strip()

def semestres(periodicidad, n):
    if pd.isna(n): return None
    n = int(n)
    if periodicidad == 'Semestral' and n >= 7: return n
    if periodicidad == 'Anual' and n >= 4: return n * 2
    return None

filas = []
CLAVE = ['codigo', 'carrera', 'municipio', 'nombremetodologia', 'titulo']
for clave, g in a.groupby(CLAVE, sort=True):
    pares = {(p, semestres(p, n)) for p, n in zip(g.nombreperiodicidad, g.cantidadperiodos)}
    periodicidades, duraciones = {p for p, _ in pares}, {d for _, d in pares}
    periodicidad = periodicidades.pop() if len(periodicidades) == 1 else None
    duracion = duraciones.pop() if len(duraciones) == 1 else None
    filas.append((*clave, periodicidad, duracion))

q = lambda s: 'null' if s is None else "'" + str(s).replace("'", "''") + "'"
L = [open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '0009_encabezado.sql'), encoding='utf-8').read()]
L.append("create temporary table _duracion (codigo integer, carrera text, municipio text, metodologia text, titulo text, periodicidad text, semestres integer) on commit drop;")
for i in range(0, len(filas), 500):
    L.append("insert into _duracion values\n" + ",\n".join(
        f"({c},{q(k)},{q(m)},{q(t)},{q(ti)},{q(p)},{'null' if d is None else d})" for c, k, m, t, ti, p, d in filas[i:i+500]) + ";")
L.append("""
update oferta_programas o
set duracion_semestres = d.semestres, periodicidad = d.periodicidad
from _duracion d
join carreras c on c.nombre = d.carrera
where o.institucion_codigo = d.codigo and o.carrera_id = c.id
  and o.municipio = d.municipio and o.metodologia = d.metodologia and o.titulo = d.titulo;
""")
open(SALIDA, 'w', encoding='utf-8').write("\n".join(L))
print('filas', len(filas), 'con duración', sum(f[6] is not None for f in filas))
