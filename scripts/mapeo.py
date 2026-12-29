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
# Carreras de la migración 0012. Las licenciaturas quedan fuera (son para ser
# profesor), menos Educación Física, que es una carrera propia del test.
REGLAS_NUEVAS = {
 "Música": (r"^MAESTR.*(MUSIC|CANTO|BANDA|PIANO)|^M.?SICO|^PROFESIONAL.*MUSIC", r"LICENCIAD|TEATRO"),
 "Artes Plásticas y Visuales": (r"ARTES? (PLASTICA|VISUAL)|^MAESTRO EN ARTE$", r"LICENCIAD"),
 "Teatro": (r"ARTE DRAMATICO|ARTES ESCENICAS|ARTES DE LA ESCENA|TEATRO", r"LICENCIAD"),
 "Danza": (r"DANZA", r"LICENCIAD"),
 "Ciencias del Deporte": (r"DEPORTE|CULTURA FISICA|ACTIVIDAD FISICA", r"LICENCIAD|ENTRENAMIENTO|ADMINISTRA|GESTION|MILITAR"),
 "Entrenamiento Deportivo": (r"ENTRENAMIENTO DEPORTIVO", None),
 "Administración Deportiva": (r"ADMINISTRA.* DEPORTIV|GESTION DEPORTIVA", None),
 "Licenciatura en Educación Física": (r"LICENCIAD.* EDUCACION FISICA", None),
 "Ingeniería Mecánica": (r"INGENIER.* MECANIC[OA]", None),
 "Ingeniería Eléctrica": (r"INGENIER.* (ELECTRICISTA|ELECTRIC[OA])", None),
 "Ingeniería Química": (r"INGENIER.* QUIMIC[OA]", None),
 "Ingeniería de Alimentos": (r"INGENIER.* DE ALIMENTOS", None),
 "Medicina Veterinaria": (r"MEDIC[OA] VETERINARI", None),
 "Zootecnia": (r"^ZOOTECNISTA", None),
 "Agronomía": (r"^AGRONOMO|INGENIER.* AGRONOM", None),
 "Historia": (r"^HISTORIADOR|PROFESIONAL EN HISTORIA", r"DEL ARTE|GESTION POLITICA"),
 "Filosofía": (r"^FILOSOF|PROFESIONAL EN FILOSOFIA", None),
 "Literatura": (r"ESTUDIOS LITERARIOS|LITERATURA|^LITERATO|CREACION LITERARIA", r"LICENCIAD"),
 "Antropología": (r"^ANTROPOLOG", None),
 "Sociología": (r"^SOCIOLOG|PROFESIONAL EN SOCIOLOGIA", None),
 "Lenguas Modernas": (r"LENGUAS? (MODERNA|EXTRANJERA|INGLESA|Y CULTURA)|^TRADUCTOR|^FILOLOG", r"LICENCIA"),
 "Fonoaudiología": (r"FONOAUDI", None),
 "Terapia Ocupacional": (r"TERAP.* OCUPACIONAL", None),
 "Optometría": (r"OPTOMET", None),
 "Química Farmacéutica": (r"QUIMIC[OA] FARMACEUTIC", None),
}
def carreras_nuevas_de(titulo):
    t=norm(titulo)
    return [c for c,(inc,exc) in REGLAS_NUEVAS.items() if re.search(inc,t) and not (exc and re.search(exc,t))]
def carreras_de(titulo):
    t=norm(titulo); out=[]
    for c,(inc,exc) in REGLAS.items():
        if re.search(inc,t) and not (exc and re.search(exc,t)): out.append(c)
    return out
