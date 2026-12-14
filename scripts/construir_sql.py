# Construye la migración 0008 a partir del CSV oficial del MEN (SNIES).
import sys, re, json, unicodedata
sys.path.insert(0, '/home/claude/scripts')
import pandas as pd
from mapeo import carreras_de

CSV, SALIDA = sys.argv[1], sys.argv[2]
df = pd.read_csv(CSV, dtype=str)
a = df[(df.nombreestadoprograma == 'Activo') & (df.nombrenivelformacion == 'Universitaria')].copy()
a['carreras'] = a.nombretituloobtenido.map(carreras_de)
a = a[a.carreras.str.len() > 0].explode('carreras')
a['codigo'] = a.codigoinstitucion.str.replace('.', '', regex=False).astype(int)

EXCLUIR = {2106, 9103, 9104, 9105, 9107, 9930}  # escuelas militares y de policía
a = a[~a.codigo.isin(EXCLUIR)]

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
# Antioquia's departmental "Caldas" municipality vs the department: only treat as Medellín when dept is Antioquia
a.loc[(a.nombremunicipioprograma == 'Caldas') & (a.nombredepartprograma != 'Antioquia'), 'ciudad'] = 'Caldas'

MINUS = {'de', 'del', 'la', 'las', 'los', 'y', 'e', 'en', 'el', 'a'}
SIGLAS = {'UPTC', 'UTP', 'UDEC', 'UNAD', 'ESAP', 'ITSA', 'CEDOC', 'IU', 'UMNG'}
def bonito(n):
    n = re.sub(r'\s*-\s*', ' - ', n.strip()).replace('UNIVERSIDAD-COLEGIO', 'UNIVERSIDAD COLEGIO')
    n = re.sub(r'\s+', ' ', n).strip(' -')
    out = []
    for i, w in enumerate(n.split(' ')):
        lw = w.lower()
        if w.strip('.-') in SIGLAS: out.append(w)
        elif i > 0 and lw in MINUS: out.append(lw)
        else: out.append(lw[:1].upper() + lw[1:])
    return ' '.join(out).replace(' - ', ' ')
NOMBRES = {  # nombres como los conoce la gente
  'UNIVERSIDAD DISTRITAL-FRANCISCO JOSE DE CALDAS': 'Universidad Distrital Francisco José de Caldas',
  'UNIVERSIDAD PEDAGOGICA NACIONAL': 'Universidad Pedagógica Nacional',
  'UNIVERSIDAD NACIONAL DE COLOMBIA': 'Universidad Nacional de Colombia',
  'UNIVERSIDAD PEDAGOGICA Y TECNOLOGICA DE COLOMBIA - UPTC': 'Universidad Pedagógica y Tecnológica de Colombia (UPTC)',
  'UNIVERSIDAD TECNOLOGICA DE PEREIRA - UTP': 'Universidad Tecnológica de Pereira (UTP)',
  'UNIVERSIDAD DE CORDOBA': 'Universidad de Córdoba',
  'UNIVERSIDAD DE LA AMAZONIA': 'Universidad de la Amazonia',
  'UNIVERSIDAD MILITAR-NUEVA GRANADA': 'Universidad Militar Nueva Granada',
  'UNIVERSIDAD TECNOLOGICA DEL CHOCO-DIEGO LUIS CORDOBA': 'Universidad Tecnológica del Chocó Diego Luis Córdoba',
  'UNIVERSIDAD DEL PACIFICO': 'Universidad del Pacífico',
  'UNIVERSIDAD DEL ATLANTICO': 'Universidad del Atlántico',
  'UNIVERSIDAD DE NARIÑO': 'Universidad de Nariño',
  'UNIVERSIDAD DEL QUINDIO': 'Universidad del Quindío',
  'UNIVERSIDAD DEL MAGDALENA - UNIMAGDALENA': 'Universidad del Magdalena',
  'UNIVERSIDAD DE CUNDINAMARCA-UDEC': 'Universidad de Cundinamarca',
  'UNIVERSIDAD-COLEGIO MAYOR DE CUNDINAMARCA': 'Universidad Colegio Mayor de Cundinamarca',
  'UNIVERSIDAD NACIONAL ABIERTA Y A DISTANCIA UNAD': 'Universidad Nacional Abierta y a Distancia (UNAD)',
  'ESCUELA SUPERIOR DE ADMINISTRACION PUBLICA-ESAP-': 'Escuela Superior de Administración Pública (ESAP)',
  'POLITECNICO COLOMBIANO JAIME ISAZA CADAVID': 'Politécnico Colombiano Jaime Isaza Cadavid',
  'INSTITUCION UNIVERSITARIA BELLAS ARTES Y CIENCIAS DE BOLIVAR': 'Institución Universitaria Bellas Artes y Ciencias de Bolívar',
  'INSTITUCION UNIVERSITARIA DE ENVIGADO': 'Institución Universitaria de Envigado',
  'UNIVERSIDAD INTERNACIONAL DEL TRÓPICO AMERICANO': 'Universidad Internacional del Trópico Americano',
  'ESCUELA DE LOGISTICA': 'Escuela de Logística',
  'TECNOLOGICO DE ANTIOQUIA': 'Tecnológico de Antioquia',
  'INSTITUTO TECNOLOGICO METROPOLITANO': 'Instituto Tecnológico Metropolitano (ITM)',
  'INSTITUTO TECNOLOGICO DEL PUTUMAYO': 'Instituto Tecnológico del Putumayo',
  'UNIDADES TECNOLOGICAS DE SANTANDER': 'Unidades Tecnológicas de Santander',
  'INSTITUCION UNIVERSITARIA ANTONIO JOSE CAMACHO': 'Institución Universitaria Antonio José Camacho',
  'INSTITUCIÓN UNIVERSITARIA ITSA': 'Institución Universitaria ITSA',
  'INSTITUTO DE EDUCACION TECNICA PROFESIONAL DE ROLDANILLO': 'Instituto de Educación Técnica Profesional de Roldanillo',
  'INSTITUTO TOLIMENSE DE FORMACION TECNICA PROFESIONAL': 'Instituto Tolimense de Formación Técnica Profesional',
  'ESCUELA TECNOLOGICA INSTITUTO TECNICO CENTRAL': 'Escuela Tecnológica Instituto Técnico Central',
  'INSTITUCION UNIVERSITARIA DIGITAL DE ANTIOQUIA -IU. DIGITAL': 'Institución Universitaria Digital de Antioquia',
  'UNIVERSIDAD FRANCISCO DE PAULA SANTANDER': 'Universidad Francisco de Paula Santander',
  'UNIVERSIDAD INDUSTRIAL DE SANTANDER': 'Universidad Industrial de Santander (UIS)',
  'ESCUELA NACIONAL DEL DEPORTE': 'Escuela Nacional del Deporte',
  'INSTITUTO DEPARTAMENTAL DE BELLAS ARTES': 'Instituto Departamental de Bellas Artes',
  'INSTITUTO UNIVERSITARIO DE LA PAZ': 'Instituto Universitario de la Paz',
  'UNIDAD CENTRAL DEL VALLE DEL CAUCA': 'Unidad Central del Valle del Cauca',
  'INSTITUCIÓN UNIVERSITARIA MAYOR DE CARTAGENA': 'Institución Universitaria Mayor de Cartagena',
  'INSTITUCIÓN UNIVERSITARIA PASCUAL BRAVO': 'Institución Universitaria Pascual Bravo',
  'COLEGIO MAYOR DE ANTIOQUIA': 'Colegio Mayor de Antioquia',
  'COLEGIO MAYOR DEL CAUCA': 'Colegio Mayor del Cauca',
}
def nombre_publico(n): return NOMBRES.get(n, bonito(n))

# Privadas que ya tienen precio en `universidades`: código SNIES -> (nombre en la tabla, ciudad del precio)
PRIVADAS_CON_PRECIO = {
  1813: ('Universidad de los Andes', 'Bogotá'), 1714: ('Universidad del Rosario', 'Bogotá'),
  1711: ('Universidad de La Sabana', 'Bogotá'), 1701: ('Pontificia Universidad Javeriana', 'Bogotá'),
  1706: ('Universidad Externado de Colombia', 'Bogotá'), 1728: ('Universidad Sergio Arboleda', 'Bogotá'),
  1729: ('Universidad El Bosque', 'Bogotá'), 2713: ('Fundación Universitaria Los Libertadores', 'Bogotá'),
  2728: ('Fundación Universitaria del Área Andina', 'Bogotá'),
}
FUENTE_GRATUIDAD = 'https://www.mineducacion.gov.co/portal/Educacion-superior/Politica-de-Gratuidad-Puedo-Estudiar/419531:Politica-de-Gratuidad-Puedo-Estudiar'
NO_CONFIRMADA = {'Universidad Militar Nueva Granada'}  # pública de régimen especial: confirmar gratuidad

q = lambda s: "'" + str(s).replace("'", "''") + "'" if s is not None and s == s else 'null'

inst = a.groupby('codigo').agg(nombre=('nombreinstitucion', 'first'), sector=('nombreorigeninstitucional', 'first'),
                               caracter=('nombrecaracteracademico', 'first'), sede=('nombremunicipioinstitucion', 'first')).reset_index()
publicas = sorted({nombre_publico(n) for n in inst[inst.sector == 'Oficial'].nombre})

L = []
L.append("""-- 0008_oferta_snies.sql
--
-- Universidades de todo el país y las carreras que ofrece cada una, desde el
-- listado oficial del Ministerio de Educación (SNIES, datos.gov.co,
-- MEN_PROGRAMAS_DE_EDUCACIÓN_SUPERIOR, descargado el 14 de diciembre de 2026).
-- Solo pregrados universitarios activos que corresponden a alguna de las 55
-- carreras del test (el cruce se hace por el título que otorga cada programa).
--
--   instituciones_snies: cada institución o seccional, con su código SNIES.
--   oferta_programas:    qué carrera ofrece, en qué municipio y modalidad.
--                        `universidad_id` apunta a la fila con precio en
--                        `universidades`; si es null, todavía no tiene precio
--                        y el test no la muestra.
--   precios_programa:    precio por carrera cuando la universidad cobra
--                        distinto según el programa.
--
-- Todas las públicas entran con Matrícula Cero (Política de Gratuidad).

create table if not exists instituciones_snies (
  codigo integer primary key,
  nombre_oficial text not null,
  sector text not null,
  caracter text,
  municipio_sede text
);

create table if not exists oferta_programas (
  id bigserial primary key,
  institucion_codigo integer not null references instituciones_snies(codigo) on delete cascade,
  universidad_id uuid references universidades(id) on delete set null,
  carrera_id uuid not null references carreras(id) on delete cascade,
  municipio text not null,
  ciudad text not null,
  departamento text,
  metodologia text not null,
  titulo text not null,
  acreditada boolean not null default false,
  unique (institucion_codigo, carrera_id, municipio, metodologia, titulo)
);
create index if not exists oferta_carrera_ciudad on oferta_programas (carrera_id, ciudad);

create table if not exists precios_programa (
  universidad_id uuid not null references universidades(id) on delete cascade,
  carrera_id uuid not null references carreras(id) on delete cascade,
  ciudad text not null default 'Bogotá',
  costo numeric not null check (costo > 0),
  fuente text not null,
  fuente_confiable boolean not null default false,
  actualizado_en timestamptz not null default now(),
  primary key (universidad_id, carrera_id, ciudad)
);

alter table instituciones_snies enable row level security;
alter table oferta_programas enable row level security;
alter table precios_programa enable row level security;
drop policy if exists lectura_publica_instituciones on instituciones_snies;
create policy lectura_publica_instituciones on instituciones_snies for select using (true);
drop policy if exists lectura_publica_oferta on oferta_programas;
create policy lectura_publica_oferta on oferta_programas for select using (true);
drop policy if exists lectura_publica_precios on precios_programa;
create policy lectura_publica_precios on precios_programa for select using (true);
""")

L.append("-- Públicas nuevas (las de Bogotá ya existían).")
L.append("insert into universidades (nombre, ciudad, tipo_costo, ayuda_financiera, fuente, fuente_confiable) values")
filas = []
for n in publicas:
    sede = inst[inst.nombre.map(nombre_publico) == n].sede.iloc[0].replace(' D.C.', '')
    filas.append(f"  ({q(n)}, {q(sede)}, 'matricula_cero', 'Gratuidad para estratos 1, 2 y 3 y Sisbén A, B o C (Política de Gratuidad).', {q(FUENTE_GRATUIDAD)}, {'false' if n in NO_CONFIRMADA else 'true'})")
L.append(",\n".join(filas) + "\non conflict (nombre) do nothing;\n")

L.append("insert into instituciones_snies (codigo, nombre_oficial, sector, caracter, municipio_sede) values")
L.append(",\n".join(f"  ({r.codigo}, {q(r.nombre)}, {q(r.sector)}, {q(r.caracter)}, {q(r.sede)})" for r in inst.itertuples()) + "\non conflict (codigo) do nothing;\n")

# oferta: universidad por nombre (públicas siempre; privadas solo en la ciudad de su precio)
a = a.drop_duplicates(['codigo', 'carreras', 'municipio', 'nombremetodologia', 'nombretituloobtenido'])
filas = []
for r in a.itertuples():
    if r.nombreorigeninstitucional == 'Oficial':
        uni = nombre_publico(r.nombreinstitucion)
    elif r.codigo in PRIVADAS_CON_PRECIO and PRIVADAS_CON_PRECIO[r.codigo][1] == r.ciudad:
        uni = PRIVADAS_CON_PRECIO[r.codigo][0]
    else:
        uni = None
    acred = 'true' if str(r.nombretipoacreditacion).lower().startswith('acreditaci') else 'false'
    filas.append(f"({r.codigo},{q(uni)},{q(r.carreras)},{q(r.municipio)},{q(r.ciudad)},{q(r.nombredepartprograma)},{q(r.nombremetodologia)},{q(r.nombretituloobtenido.strip())},{acred})")

L.append("""create temporary table _oferta (codigo integer, universidad text, carrera text, municipio text, ciudad text, departamento text, metodologia text, titulo text, acreditada boolean) on commit drop;""")
for i in range(0, len(filas), 500):
    L.append("insert into _oferta values\n" + ",\n".join(filas[i:i+500]) + ";")
L.append("""
insert into oferta_programas (institucion_codigo, universidad_id, carrera_id, municipio, ciudad, departamento, metodologia, titulo, acreditada)
select o.codigo, u.id, c.id, o.municipio, o.ciudad, o.departamento, o.metodologia, o.titulo, o.acreditada
from _oferta o
join carreras c on c.nombre = o.carrera
left join universidades u on u.nombre = o.universidad
on conflict do nothing;
""")
open(SALIDA, 'w', encoding='utf-8').write("\n".join(L))
print('instituciones', len(inst), 'publicas', len(publicas), 'filas oferta', len(filas),
      'con universidad', sum(1 for f in filas if ",null," not in f.split(")")[0][:80]))
print(pd.Series(a.nombretipoacreditacion).value_counts(dropna=False).head())
