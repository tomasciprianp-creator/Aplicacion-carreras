# Construye la migración 0012 (carreras nuevas) con los datos del SNIES.
# Uso: python3 scripts/construir_carreras_nuevas.py CSV SALIDA.sql
#
# El CSV sale de datos.gov.co (upr9-nkiz), filtrado a pregrados universitarios
# activos. Las públicas quedan enlazadas a su fila de `universidades`; las
# privadas entran sin enlazar hasta tener el precio de esa carrera, así que el
# test todavía no las muestra.
import sys, os
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import pandas as pd
from mapeo import carreras_nuevas_de

CSV, SALIDA = sys.argv[1], sys.argv[2]
df = pd.read_csv(CSV, dtype=str)
a = df[(df.nombreestadoprograma == 'Activo') & (df.nombrenivelformacion == 'Universitaria')].copy()
a['carrera'] = a.nombretituloobtenido.map(carreras_nuevas_de)
a = a[a.carrera.str.len() > 0].explode('carrera').reset_index(drop=True)
a['codigo'] = a.codigoinstitucion.str.replace('.', '', regex=False).astype(int)
a = a[~a.codigo.isin({2106, 9103, 9104, 9105, 9107, 9930})]  # militares y policía

# Igual que en construir_sql.py: municipios que cuentan como la ciudad grande.
METRO = {
  'Bogotá': ['Bogotá D.C.', 'Chía', 'Cota', 'Cajicá', 'Soacha', 'Funza', 'Mosquera', 'Madrid', 'La Calera'],
  'Medellín': ['Medellín', 'Envigado', 'Sabaneta', 'Itagüí', 'Bello', 'La Estrella', 'Caldas', 'Copacabana'],
  'Cali': ['Cali', 'Jamundí', 'Yumbo'],
  'Barranquilla': ['Barranquilla', 'Soledad', 'Puerto Colombia', 'Malambo'],
  'Bucaramanga': ['Bucaramanga', 'Floridablanca', 'Girón', 'Piedecuesta'],
}
CIUDAD_DE = {m: c for c, ms in METRO.items() for m in ms}
a['municipio'] = a.nombremunicipioprograma.str.replace(' D.C.', '', regex=False)
a['ciudad'] = a.nombremunicipioprograma.map(lambda m: CIUDAD_DE.get(m, m.replace(' D.C.', '')))
a.loc[(a.nombremunicipioprograma == 'Caldas') & (a.nombredepartprograma != 'Antioquia'), 'ciudad'] = 'Caldas'
a['titulo'] = a.nombretituloobtenido.str.strip()

def semestres(periodicidad, n):  # mismas reglas que construir_duracion.py
    if pd.isna(n): return None
    n = int(n)
    if periodicidad == 'Semestral' and 7 <= n <= 14: return n
    if periodicidad == 'Anual' and 4 <= n <= 7: return n * 2
    return None

q = lambda s: 'null' if s is None or s != s else "'" + str(s).replace("'", "''") + "'"
filas = []
for (cod, car, mun, met, tit), g in a.groupby(['codigo', 'carrera', 'municipio', 'nombremetodologia', 'titulo'], sort=True):
    per = set(g.nombreperiodicidad)
    dur = {semestres(p, n) for p, n in zip(g.nombreperiodicidad, g.cantidadperiodos)}
    d = dur.pop() if len(dur) == 1 else None
    acred = any(str(x).lower().startswith('acreditaci') for x in g.nombretipoacreditacion)
    r = g.iloc[0]
    filas.append(f"({cod},{q(car)},{q(mun)},{q(r.ciudad)},{q(r.nombredepartprograma)},{q(met)},{q(tit)},{str(acred).lower()},{q(per.pop() if len(per) == 1 else None)},{d or 'null'})")

inst = a.groupby('codigo').first().reset_index()
L = [open(os.path.join(AQUI, '0012_encabezado.sql'), encoding='utf-8').read()]
L.append("insert into instituciones_snies (codigo, nombre_oficial, sector, caracter, municipio_sede) values\n" + ",\n".join(
    f"  ({r.codigo}, {q(r.nombreinstitucion)}, {q(r.nombreorigeninstitucional)}, {q(r.nombrecaracteracademico)}, {q(r.nombremunicipioinstitucion)})" for r in inst.itertuples())
    + "\non conflict (codigo) do nothing;\n")
L.append("create temporary table _nueva (codigo integer, carrera text, municipio text, ciudad text, departamento text, metodologia text, titulo text, acreditada boolean, periodicidad text, semestres integer) on commit drop;")
for i in range(0, len(filas), 500):
    L.append("insert into _nueva values\n" + ",\n".join(filas[i:i+500]) + ";")
L.append("""
-- La universidad pública de cada código ya se conoce por la oferta de 0008.
insert into oferta_programas (institucion_codigo, universidad_id, carrera_id, municipio, ciudad, departamento, metodologia, titulo, acreditada, periodicidad, duracion_semestres)
select n.codigo, pub.id, c.id, n.municipio, n.ciudad, n.departamento, n.metodologia, n.titulo, n.acreditada, n.periodicidad, n.semestres
from _nueva n
join carreras c on c.nombre = n.carrera
left join lateral (
  select u.id from oferta_programas o join universidades u on u.id = o.universidad_id
  where o.institucion_codigo = n.codigo and u.tipo_costo = 'matricula_cero'
  union all
  select id from universidades where nombre = 'Conservatorio del Tolima' and n.codigo = 2208
  limit 1
) pub on true
on conflict do nothing;
""")
open(SALIDA, 'w', encoding='utf-8').write("\n".join(L))
print('filas', len(filas)); 
t = a.groupby('carrera').agg(programas=('codigo','size'), publicas=('nombreorigeninstitucional', lambda s:(s=='Oficial').sum()), bogota=('ciudad', lambda s:(s=='Bogotá').sum()))
print(t.sort_values('programas').to_string())
print('codigos oficiales:', sorted(inst[inst.nombreorigeninstitucional=='Oficial'].codigo))
