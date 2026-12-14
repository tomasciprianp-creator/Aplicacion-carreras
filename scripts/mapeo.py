import re, unicodedata, pandas as pd, sys
def norm(s):
    s=unicodedata.normalize('NFD',str(s or '')).encode('ascii','ignore').decode().upper()
    s=re.sub(r'\s*\(\s*[AO]S?\s*\)','',s)
    return re.sub(r'\s+',' ',s).strip()
# carrera -> (regex sobre título normalizado, regex de exclusión o None)
REGLAS = {
 "Administración de Empresas": (r"ADMINISTRADOR(A)? DE (EMPRESAS|NEGOCIOS)|^ADMINISTRADOR(A)? EMPRESARIAL|PROFESIONAL EN ADMINISTRACION DE EMPRESAS", r"TURIS|HOTEL|AGRO|SALUD|PUBLIC|FINANC|LOGIST|INTERNACIONAL"),
 "Administración Turística y Hotelera": (r"TURIS|HOTEL", r"TECNOLOG|LICENCIAD"),
 "Emprendimiento": (r"EMPRENDIM|EMPRENDEDOR", None),
 "Negocios Internacionales": (r"NEGOCIADOR INTERNACIONAL|NEGOCIOS INTERNACIONALES|COMERCIO INTERNACIONAL|COMERCIO EXTERIOR", None),
 "Economía": (r"^ECONOMISTA|PROFESIONAL EN ECONOMIA", None),
 "Contaduría Pública": (r"CONTADOR(A)? PUBLIC", None),
 "Finanzas": (r"FINANZAS|FINANCIER", r"CONTADOR"),
 "Mercadeo": (r"MERCADE|MERCADOLOG|MARKETING", None),
 "Publicidad": (r"PUBLICIST|PUBLICIDAD", None),
 "Ciencia de Datos": (r"CIENCIA(S)? DE( LOS)? DATOS|CIENTIFICO DE DATOS|ANALITICA|INGENIER.* DE DATOS|DATA SCIEN", None),
 "Estadística": (r"ESTADISTIC", None),
 "Matemáticas": (r"^MATEMATIC|PROFESIONAL EN MATEMATIC|MATEMATICO", r"LICENCIAD|EDUCACI"),
 "Ingeniería Industrial": (r"INGENIER[OA]? INDUSTRIAL|INGENIERIA INDUSTRIAL", None),
 "Ingeniería Logística": (r"LOGISTIC", None),
 "Ingeniería de Producción": (r"INGENIER.* (DE )?PRODUCCION", r"AGRO|ANIMAL|ACUIC|PECUAR"),
 "Ingeniería de Sistemas": (r"INGENIER.* (DE )?SISTEMAS|INGENIER.* INFORMATIC|INGENIER.* TELEMATIC|INGENIER.* DE COMPUTACION", None),
 "Ingeniería de Software": (r"SOFTWARE", None),
 "Ingeniería de Telecomunicaciones": (r"TELECOMUNICACION", None),
 "Ingeniería Electrónica": (r"INGENIER.* ELECTRONIC", None),
 "Ingeniería Mecatrónica": (r"MECATRONIC", None),
 "Ingeniería Biomédica": (r"BIOMEDIC", None),
 "Ingeniería Civil": (r"INGENIER.* CIVIL", None),
 "Arquitectura": (r"^ARQUITECT", None),
 "Urbanismo": (r"URBANIS|URBANO", None),
 "Derecho": (r"ABOGAD", None),
 "Criminalística": (r"CRIMINAL", None),
 "Psicología": (r"PSICOLOG", r"LICENCIAD"),
 "Trabajo Social": (r"TRABAJ.* SOCIAL", None),
 "Pedagogía Infantil": (r"PEDAGOG.* INFANTIL|EDUCACION INFANTIL|PRIMERA INFANCIA|PEDAGOGIA INFANTIL", None),
 "Medicina": (r"^MEDICO$|^MEDICO Y CIRUJANO|^MEDICO CIRUJANO|^MEDICA$|^MEDICO\(A\)|^MEDICO GENERAL", None),
 "Enfermería": (r"ENFERMER", None),
 "Fisioterapia": (r"FISIOTERAP|FISOTERAP", None),
 "Odontología": (r"ODONTOLOG", None),
 "Bacteriología": (r"BACTERIOLOG", None),
 "Instrumentación Quirúrgica": (r"INSTRUMENT.* QUIRURG", None),
 "Nutrición y Dietética": (r"NUTRICION|NUTRICIONISTA", None),
 "Diseño Gráfico": (r"DISENAD.* GRAFIC|DISENO GRAFICO|DISENAD.* VISUAL|DISENO VISUAL|DISENO DE COMUNICACION|COMUNICACION GRAFICA|DISENAD.* DE COMUNICACION|DISENAD.* DIGITAL|DISENO DIGITAL|MULTIMEDIA", None),
 "Diseño Industrial": (r"DISENAD.* INDUSTRIAL|DISENO INDUSTRIAL|DISENAD.* DE PRODUCTO", None),
 "Diseño de Modas": (r"MODA|VESTUARIO", None),
 "Diseño de Interiores": (r"INTERIOR", None),
 "Comunicación Social": (r"COMUNICADOR(A)? SOCIAL|COMUNICACION SOCIAL", None),
 "Periodismo": (r"PERIODIS", None),
 "Cine y Televisión": (r"CINE|AUDIOVISUAL|TELEVISION|REALIZADOR", None),
 "Ciencia Política": (r"POLITOLOG|CIENCIA(S)? POLITIC", None),
 "Gobierno y Asuntos Públicos": (r"GOBIERNO|ASUNTOS PUBLICOS|ADMINISTRADOR(A)? PUBLIC|GESTION PUBLICA", None),
 "Relaciones Internacionales": (r"RELACIONES INTERNACIONALES|INTERNACIONALISTA|ESTUDIOS INTERNACIONALES", None),
 "Biología": (r"^BIOLOG|PROFESIONAL EN BIOLOG", r"LICENCIAD|MARIN"),
 "Física": (r"^FISIC[OA]$|PROFESIONAL EN FISICA|^FISICO\(A\)", None),
 "Química": (r"^QUIMIC[OA]$|PROFESIONAL EN QUIMICA|^QUIMICO\(A\)", r"FARMAC"),
 "Microbiología": (r"MICROBIOLOG", None),
 "Ingeniería Ambiental": (r"INGENIER.* AMBIENTAL", None),
}
def carreras_de(titulo):
    t=norm(titulo); out=[]
    for c,(inc,exc) in REGLAS.items():
        if re.search(inc,t) and not (exc and re.search(exc,t)): out.append(c)
    return out
