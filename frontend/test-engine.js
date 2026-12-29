// test-engine.js
//
// Motor determinístico del test vocacional. Todo lo que hay en este archivo
// corre en el navegador, SIN IA — el cálculo del perfil, el mapeo a áreas de
// carrera, y el filtro de universidades por presupuesto son 100%
// reproducibles y auditables. La única llamada con IA pasa por la Edge
// Function `interpretar-resultado`, al final del flujo (ver generarResultado).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

// ---------------------------------------------------------------------------
// Configuración — reemplazar con los valores reales del proyecto.
// La anon key es pública por diseño (Supabase la protege con RLS, no la
// oculta), así que es seguro que viva en el cliente.
// ---------------------------------------------------------------------------

const SUPABASE_URL = "https://xelpoanesbsvlaqrqahc.supabase.co";
const SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhlbHBvYW5lc2JzdmxhcXJxYWhjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA2MjYxMjMsImV4cCI6MjEwNjIwMjEyM30.pplKUUlhRcF4vjQHCgEWFsImIqP79eMDMzekpImZiCs";
const EDGE_FUNCTION_URL = `${SUPABASE_URL}/functions/v1/interpretar-resultado`;

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ---------------------------------------------------------------------------
// Carga de preguntas (catálogo — se usa para renderizar el test)
// ---------------------------------------------------------------------------

export async function cargarPreguntasLikert() {
  const { data, error } = await supabase
    .from("preguntas_likert")
    .select("id, texto, orden, dimension_id, dimensiones(nombre)")
    .order("orden");
  if (error) throw new Error(`Error cargando preguntas Likert: ${error.message}`);
  return data;
}

export async function cargarPreguntasAbiertas() {
  const { data, error } = await supabase
    .from("preguntas_abiertas")
    .select("id, texto, orden")
    .order("orden");
  if (error) throw new Error(`Error cargando preguntas abiertas: ${error.message}`);
  return data;
}

// Áreas con sus carreras, para que el estudiante marque las que ya tiene en
// mente y las que no quiere. Si falla, el test sigue sin ese paso.
export async function cargarAreas() {
  const { data, error } = await supabase
    .from("areas_carrera")
    .select("nombre, carreras(nombre)")
    .order("nombre");
  if (error) {
    console.warn(`Áreas no disponibles: ${error.message}`);
    return [];
  }
  return (data ?? []).map((a) => ({
    nombre: a.nombre,
    carreras: (a.carreras ?? []).map((c) => c.nombre).sort((x, y) => x.localeCompare(y, "es")),
  }));
}

// ---------------------------------------------------------------------------
// Cálculo del perfil de dimensiones — determinístico, fórmula fija.
//
// 7 preguntas Likert (1-5) por dimensión → suma entera posible: 7 a 35.
// "Casi empate" se define en PASOS DE SUMA ENTERA, no en puntaje normalizado
// con decimales — esto evita el problema de precisión de punto flotante que
// tenía la versión anterior (umbral fijo de 8.33 contra un paso real de
// 8.3333...). Comparar enteros es exacto: no hay ambigüedad posible.
//
// respuestasLikert: array de { pregunta_id, valor (1-5) }
// preguntas: el array devuelto por cargarPreguntasLikert (para saber a qué
// dimensión pertenece cada pregunta)
// ---------------------------------------------------------------------------

const PREGUNTAS_POR_DIMENSION = 7;
const MIN_SUMA = PREGUNTAS_POR_DIMENSION;      // 7
const MAX_SUMA = PREGUNTAS_POR_DIMENSION * 5;  // 35
// Perfil disperso: las 4 dimensiones más altas quedan a lo sumo a 3 pasos de
// suma entre la 1ª y la 4ª, o sea, ninguna se separa del grupo. La regla
// anterior (2ª vs 3ª a 2 pasos o menos) marcaba disperso a 14 de 17 tests
// reales: 1 o 2 pasos son una sola respuesta cambiada, no una señal.
const PASOS_DISPERSO_1_VS_4 = 3;

// Respuestas planas: el estudiante respondió casi igual en todo el test.
// O la dimensión más alta y la más baja quedan a 3 pasos o menos, o el 85%
// o más de las respuestas tienen el mismo valor (36 de 42).
const PASOS_RANGO_PLANO = 3;
const PROPORCION_MISMO_VALOR_PLANO = 0.85;

// Máximo de áreas candidatas que se le muestran al estudiante.
export const MAX_AREAS_CANDIDATAS = 4;

export function calcularPerfilDimensiones(respuestasLikert, preguntas) {
  // Agrupar valores por dimensión.
  const valoresPorDimension = new Map(); // nombre dimensión -> [valores 1-5]

  for (const respuesta of respuestasLikert) {
    const pregunta = preguntas.find((p) => p.id === respuesta.pregunta_id);
    if (!pregunta) continue;
    const nombreDimension = pregunta.dimensiones.nombre;
    if (!valoresPorDimension.has(nombreDimension)) valoresPorDimension.set(nombreDimension, []);
    valoresPorDimension.get(nombreDimension).push(respuesta.valor);
  }

  // Cada dimensión guarda su suma ENTERA (7-35) además del puntaje
  // normalizado 0-100 (el normalizado es solo para mostrar/ordenar; la
  // decisión de "casi empate" se toma siempre sobre la suma entera).
  const puntajes = []; // [{ dimension, suma, puntaje }]
  for (const [dimension, valores] of valoresPorDimension.entries()) {
    const suma = valores.reduce((acc, v) => acc + v, 0);
    const puntaje = ((suma - MIN_SUMA) / (MAX_SUMA - MIN_SUMA)) * 100;
    puntajes.push({ dimension, suma, puntaje });
  }

  puntajes.sort((a, b) => b.suma - a.suma);

  // Respuestas planas (se evalúa sobre todas las respuestas válidas).
  const todosLosValores = [...valoresPorDimension.values()].flat();
  const conteoPorValor = new Map();
  for (const v of todosLosValores) conteoPorValor.set(v, (conteoPorValor.get(v) ?? 0) + 1);
  const maxMismoValor = Math.max(0, ...conteoPorValor.values());
  const rangoSumas = puntajes.length >= 2 ? puntajes[0].suma - puntajes[puntajes.length - 1].suma : Infinity;
  const esRespuestaPlana =
    puntajes.length >= 4 &&
    (rangoSumas <= PASOS_RANGO_PLANO ||
      maxMismoValor >= todosLosValores.length * PROPORCION_MISMO_VALOR_PLANO);

  // Perfil disperso: ninguna dimensión se separa entre las 4 más altas.
  // Unas respuestas planas tampoco muestran una inclinación clara, así que
  // también cuentan como disperso (la IA lo comunica con honestidad).
  const diferencia1vs4 = puntajes.length >= 4 ? puntajes[0].suma - puntajes[3].suma : Infinity;
  const esPerfilDisperso = esRespuestaPlana || diferencia1vs4 <= PASOS_DISPERSO_1_VS_4;

  // Disperso → top 3. Si no, top 2, más la 3ª solo si empata EXACTO con la
  // 2ª (así el desempate no depende del orden de las preguntas).
  const empate2y3 = puntajes.length >= 3 && puntajes[1].suma === puntajes[2].suma;
  const cuantas = esPerfilDisperso || empate2y3 ? 3 : 2;
  const dimensionesElegidas = puntajes.slice(0, cuantas).map((p) => p.dimension);

  return {
    perfil_dimensiones: dimensionesElegidas,
    es_perfil_disperso: esPerfilDisperso,
    es_respuesta_plana: esRespuestaPlana,
    puntajes, // se guarda completo (suma + puntaje normalizado) por si se quiere mostrar un detalle visual
  };
}

// ---------------------------------------------------------------------------
// Áreas de carrera candidatas — consulta la tabla de mapeo en Supabase.
//
// Regla: para 2 dimensiones, un solo par. Para 3 dimensiones (perfil
// disperso), se consultan las 3 combinaciones pareadas posibles y se hace la
// unión sin duplicados.
// ---------------------------------------------------------------------------

function combinacionesDePares(dimensiones) {
  const pares = [];
  for (let i = 0; i < dimensiones.length; i++) {
    for (let j = i + 1; j < dimensiones.length; j++) {
      pares.push([dimensiones[i], dimensiones[j]]);
    }
  }
  return pares;
}

export async function obtenerAreasCandidatas(perfilDimensiones) {
  const { data: todasLasDimensiones, error: errorDim } = await supabase
    .from("dimensiones")
    .select("id, nombre");
  if (errorDim) throw new Error(`Error cargando dimensiones: ${errorDim.message}`);

  const idPorNombre = new Map(todasLasDimensiones.map((d) => [d.nombre, d.id]));
  const pares = combinacionesDePares(perfilDimensiones);

  const areasEncontradas = new Set();

  for (const [dim1, dim2] of pares) {
    const id1 = idPorNombre.get(dim1);
    const id2 = idPorNombre.get(dim2);

    // La tabla de mapeo no garantiza un orden fijo de columnas para el par,
    // así que se consulta en ambos sentidos.
    const { data, error } = await supabase
      .from("mapeo_dimensiones_areas")
      .select("areas_carrera(nombre)")
      .or(
        `and(dimension_1_id.eq.${id1},dimension_2_id.eq.${id2}),and(dimension_1_id.eq.${id2},dimension_2_id.eq.${id1})`,
      );

    if (error) throw new Error(`Error consultando mapeo de áreas: ${error.message}`);

    for (const fila of data ?? []) {
      areasEncontradas.add(fila.areas_carrera.nombre);
    }
  }

  return [...areasEncontradas];
}

// ---------------------------------------------------------------------------
// Ajuste con lo que el estudiante marcó — función pura, sin red.
//
//   1. Las áreas que dijo que no quiere se quitan siempre.
//   2. De las que quedan, las que pidió suben al principio (el resto conserva
//      su orden de fuerza) y se recorta a MAX_AREAS_CANDIDATAS.
//
// areasDelPerfil: todas las áreas que salen del perfil, en orden de fuerza.
// Devuelve:
//   areas:          las que se muestran y se le pasan a la IA.
//   quitadas:       las que habrían salido pero se quitaron por no gustarle.
//   pedidas:        [{ area, enPerfil }] en el orden en que las marcó;
//                   enPerfil dice si también salen de sus respuestas.
// ---------------------------------------------------------------------------

// Ninguna de las 6 dimensiones mide lo deportivo, así que esta área nunca sale
// del perfil: solo si el estudiante la marca o por su talento.
export const AREA_DEPORTE = "Deporte y Actividad Física";
export const AREA_ARTES = "Artes y Música";

// Áreas que agrega lo que el estudiante practica. "En serio" es entrenar o
// estudiar en un equipo o academia, competir o presentarse, o llevar más de 3
// años. Un pasatiempo reciente no agrega nada.
export function areasPorTalento(talento) {
  if (!talento || !["deporte", "arte", "ambos"].includes(talento.tipo)) return [];
  const enSerio = ["academia", "compite"].includes(talento.nivel) || talento.tiempo === "mas3";
  if (!enSerio) return [];
  return [
    ...(talento.tipo !== "arte" ? [AREA_DEPORTE] : []),
    ...(talento.tipo !== "deporte" ? [AREA_ARTES] : []),
  ];
}

export function ajustarAreasConPreferencias(areasDelPerfil, { areasInteres = [], areasDescartadas = [], areasTalento = [] } = {}) {
  const descartadas = new Set(areasDescartadas);
  const interes = areasInteres.filter((a) => !descartadas.has(a));

  const quitadas = areasDelPerfil.slice(0, MAX_AREAS_CANDIDATAS).filter((a) => descartadas.has(a));
  const permitidas = areasDelPerfil.filter((a) => !descartadas.has(a));
  const primero = permitidas.filter((a) => interes.includes(a));
  const despues = permitidas.filter((a) => !interes.includes(a));
  const areas = [...primero, ...despues].slice(0, MAX_AREAS_CANDIDATAS);

  // Lo que marcó va primero; el talento agrega lo que falte.
  const porTalento = areasTalento.filter((a) => !descartadas.has(a) && !interes.includes(a));
  const pedidas = [...interes, ...porTalento].map((area) => ({
    area,
    enPerfil: areas.includes(area),
    ...(areasTalento.includes(area) && { porTalento: true }),
    ...(area === AREA_DEPORTE && { sinMedir: true }),
  }));
  return { areas, quitadas, pedidas };
}

// ---------------------------------------------------------------------------
// Carreras de cada área candidata — sale de la tabla `carreras` (0003).
// Devuelve [{ area, carreras: [nombres] }] en el mismo orden de las áreas.
// ---------------------------------------------------------------------------

export async function obtenerCarrerasPorArea(areasCandidatas) {
  if (areasCandidatas.length === 0) return [];

  const { data, error } = await supabase
    .from("carreras")
    .select("nombre, areas_carrera!inner(nombre)")
    .in("areas_carrera.nombre", areasCandidatas)
    .order("nombre");
  if (error) throw new Error(`Error cargando carreras: ${error.message}`);

  return areasCandidatas.map((area) => ({
    area,
    carreras: (data ?? []).filter((c) => c.areas_carrera.nombre === area).map((c) => c.nombre),
  }));
}

// ---------------------------------------------------------------------------
// Universidades en tres grupos — determinístico, corre antes que cualquier
// interpretación de IA.
//
//   dentro:  cuestan lo mismo o menos que el presupuesto.
//   encima:  cuestan hasta 20% más que el presupuesto (se muestran con una
//            nota de crédito, pero NO se le pasan a la IA).
//   publicas: siempre se muestran. `califica` dice si el estudiante entra
//            a Matrícula Cero (estrato 1-3 o Sisbén A-C).
//
// A la IA solo le llegan `idsParaIA`: las de "dentro" y las públicas a las
// que sí califica. Así la IA nunca presenta como alcanzable algo que no lo es.
// ---------------------------------------------------------------------------

const MARGEN_POR_ENCIMA = 0.2; // 20%
const GRUPOS_SISBEN_ELEGIBLES = ["A", "B", "C"];

// "Bogotá", "bogota" y " BOGOTA " cuentan como la misma ciudad.
function normalizarTexto(texto) {
  return (texto ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLowerCase();
}

const METODOLOGIAS_PRESENCIALES = ["Presencial", "Presencial-Virtual"];

// Ciudades donde hay al menos una universidad que el test puede mostrar
// (pública, o privada con precio cargado). Para el selector de la portada.
export async function cargarCiudades() {
  // Supabase entrega máximo 1.000 filas por consulta: se piden por páginas.
  const PAGINA = 1000;
  const conteo = new Map();
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await supabase
      .from("oferta_programas")
      .select("ciudad")
      .not("universidad_id", "is", null)
      .in("metodologia", METODOLOGIAS_PRESENCIALES)
      .order("id")
      .range(desde, desde + PAGINA - 1);
    if (error) {
      console.warn(`Ciudades no disponibles: ${error.message}`);
      if (!conteo.size) return [];
      break;
    }
    for (const { ciudad } of data ?? []) conteo.set(ciudad, (conteo.get(ciudad) ?? 0) + 1);
    if ((data ?? []).length < PAGINA) break;
  }
  return [...conteo.keys()].sort((a, b) => a.localeCompare(b, "es"));
}

// Cuánto cuesta una carrera completa, a precios de hoy. Solo hay total cuando se
// conocen las dos cosas: el precio de ESA carrera y su duración en el SNIES. El
// precio general de la universidad no sirve: multiplicarlo daría, por ejemplo,
// una Medicina mucho más barata de lo que es. Si hay programas de distinta
// duración, se devuelve el rango.
export function costoDeCarrera(nombre, precio, duraciones = new Set()) {
  const semestre = precio ? Number(precio.costo) : null;
  const semestres = duraciones.size ? [Math.min(...duraciones), Math.max(...duraciones)] : null;
  return {
    nombre,
    semestre,
    semestres,
    total: semestre != null && semestres ? semestres.map((n) => n * semestre) : null,
    verificada: precio ? precio.fuente_confiable !== false : null,
  };
}

// Solo entran universidades que ofrecen, en la ciudad escogida y de forma
// presencial, al menos una de las `carreras` (las de las áreas recomendadas y
// las que el estudiante pidió). Cada universidad trae cuáles ofrece.
//
// Costo: si hay precio para esa carrera en `precios_programa`, se usa ese;
// si no, el precio general de la universidad. El grupo se decide con la más
// barata de las carreras que ofrece.
export async function clasificarUniversidades({ presupuestoMax, estrato, sisbenGrupo, ciudadPreferida, carreras = [] }) {
  const vacio = { dentro: [], encima: [], publicas: [], idsParaIA: [] };
  if (!carreras.length) return vacio;

  let consulta = supabase
    .from("oferta_programas")
    .select("universidad_id, municipio, carrera_id, duracion_semestres, carreras!inner(nombre)")
    .not("universidad_id", "is", null)
    .in("metodologia", METODOLOGIAS_PRESENCIALES)
    .in("carreras.nombre", carreras);
  if (ciudadPreferida) consulta = consulta.eq("ciudad", ciudadPreferida);
  const { data: oferta, error: errorOferta } = await consulta;
  if (errorOferta) throw new Error(`Error cargando la oferta de carreras: ${errorOferta.message}`);

  const porUniversidad = new Map(); // id -> { carreras: Map(nombre -> carrera_id), duraciones: Map(carrera_id -> Set), municipios: Set }
  for (const fila of oferta ?? []) {
    if (!porUniversidad.has(fila.universidad_id)) {
      porUniversidad.set(fila.universidad_id, { carreras: new Map(), duraciones: new Map(), municipios: new Set() });
    }
    const item = porUniversidad.get(fila.universidad_id);
    item.carreras.set(fila.carreras.nombre, fila.carrera_id);
    item.municipios.add(fila.municipio);
    if (!item.duraciones.has(fila.carrera_id)) item.duraciones.set(fila.carrera_id, new Set());
    if (fila.duracion_semestres != null) item.duraciones.get(fila.carrera_id).add(fila.duracion_semestres);
  }
  const ids = [...porUniversidad.keys()];
  if (!ids.length) return vacio;

  const [{ data: universidades, error }, { data: precios, error: errorPrecios }] = await Promise.all([
    supabase
      .from("universidades")
      .select("id, nombre, ciudad, tipo_costo, costo_fijo, fuente_confiable, costos_por_estrato(estrato, costo)")
      .in("id", ids)
      .order("nombre"),
    supabase.from("precios_programa").select("universidad_id, carrera_id, ciudad, costo, fuente_confiable").in("universidad_id", ids),
  ]);
  if (error) throw new Error(`Error cargando universidades: ${error.message}`);
  if (errorPrecios) console.warn(`Precios por carrera no disponibles: ${errorPrecios.message}`);

  const precioDe = new Map(); // `${universidad}|${carrera}` -> fila
  for (const p of precios ?? []) {
    if (ciudadPreferida && p.ciudad !== ciudadPreferida) continue;
    precioDe.set(`${p.universidad_id}|${p.carrera_id}`, p);
  }

  const calificaMatriculaCero =
    (estrato != null && estrato <= 3) ||
    (sisbenGrupo != null && GRUPOS_SISBEN_ELEGIBLES.includes(sisbenGrupo));
  const limiteEncima = presupuestoMax * (1 + MARGEN_POR_ENCIMA);

  const grupos = { dentro: [], encima: [], publicas: [] };

  for (const u of universidades ?? []) {
    const { carreras: ofrecidas, duraciones, municipios } = porUniversidad.get(u.id);
    const municipio = [...municipios].find((m) => m !== ciudadPreferida) ?? null;
    const base = {
      id: u.id,
      nombre: u.nombre,
      ciudad: ciudadPreferida || u.ciudad,
      municipio, // p. ej. "Chía" cuando la ciudad escogida es Bogotá
      verificada: u.fuente_confiable !== false,
      carreras: [...ofrecidas.keys()].sort((a, b) => a.localeCompare(b, "es")),
    };

    if (u.tipo_costo === "matricula_cero") {
      grupos.publicas.push({ ...base, costo: null, califica: calificaMatriculaCero });
      continue;
    }

    // Costo general que le aplica a este estudiante.
    let costoGeneral = null;
    if (u.tipo_costo === "fijo") {
      costoGeneral = Number(u.costo_fijo);
    } else if (estrato != null) {
      // variable_estrato: sin estrato no se puede saber el costo real, así
      // que se excluye en vez de asumir el valor más bajo.
      const filaEstrato = (u.costos_por_estrato ?? []).find((c) => c.estrato === estrato);
      if (filaEstrato) costoGeneral = Number(filaEstrato.costo);
    }

    // La carrera más barata de las que ofrece.
    let costo = null;
    let verificada = base.verificada;
    const valores = new Set();
    for (const carreraId of ofrecidas.values()) {
      const propio = precioDe.get(`${u.id}|${carreraId}`);
      const valor = propio ? Number(propio.costo) : costoGeneral;
      if (valor != null) valores.add(valor);
      if (valor != null && (costo == null || valor < costo)) {
        costo = valor;
        verificada = propio ? propio.fuente_confiable !== false : base.verificada;
      }
    }
    if (costo == null) continue;

    // "desde": las carreras que ofrece no cuestan todas lo mismo.
    const costosPorCarrera = [...ofrecidas]
      .map(([nombre, id]) => costoDeCarrera(nombre, precioDe.get(`${u.id}|${id}`), duraciones.get(id)))
      .map((c) => ({ ...c, excede: c.semestre != null && c.semestre > presupuestoMax }))
      .sort((a, b) => (a.semestre ?? Infinity) - (b.semestre ?? Infinity) || a.nombre.localeCompare(b.nombre, "es"));
    const item = { ...base, costo, verificada, desde: valores.size > 1, costosPorCarrera };
    if (costo <= presupuestoMax) {
      grupos.dentro.push(item);
    } else if (costo <= limiteEncima) {
      const porcentaje = Math.round(((costo - presupuestoMax) / presupuestoMax) * 100);
      grupos.encima.push({ ...item, porcentajeEncima: porcentaje });
    }
  }

  grupos.dentro.sort((a, b) => a.costo - b.costo);
  grupos.encima.sort((a, b) => a.costo - b.costo);

  const idsParaIA = [
    ...grupos.dentro.map((u) => u.id),
    ...grupos.publicas.filter((u) => u.califica).map((u) => u.id),
  ];

  return { ...grupos, idsParaIA, presupuestoMax, limiteEncima };
}

// ---------------------------------------------------------------------------
// Becas y créditos (tabla `becas`, migración 0005). Sin IA: los textos salen
// tal cual de la tabla.
//
//   generales:      programas que sirven en varias universidades.
//   porUniversidad: becas de universidades de la ciudad que NO caben ya en
//                   el presupuesto (para las de "dentro" no hacen falta).
//
// Si la tabla no existe o falla, el resultado se muestra sin becas en vez de
// romper el test.
// ---------------------------------------------------------------------------

export async function obtenerBecas({ ciudadPreferida, idsDentro = [] }) {
  const { data, error } = await supabase
    .from("becas")
    .select("nombre, tipo, cobertura, para_quien, como_acceder, cuando, fuente, fuente_confiable, orden, universidades(id, nombre, ciudad)")
    .order("orden");

  if (error) {
    console.warn(`Becas no disponibles: ${error.message}`);
    return { generales: [], porUniversidad: [] };
  }

  const dentro = new Set(idsDentro);
  const generales = [];
  const porUniversidad = [];

  for (const b of data ?? []) {
    const beca = {
      nombre: b.nombre,
      tipo: b.tipo,
      cobertura: b.cobertura,
      paraQuien: b.para_quien,
      comoAcceder: b.como_acceder,
      cuando: b.cuando,
      fuente: b.fuente,
      verificada: b.fuente_confiable !== false,
    };
    if (!b.universidades) {
      generales.push(beca);
      continue;
    }
    const u = b.universidades;
    if (dentro.has(u.id)) continue;
    if (ciudadPreferida && normalizarTexto(u.ciudad) !== normalizarTexto(ciudadPreferida)) continue;
    porUniversidad.push({ ...beca, universidad: u.nombre });
  }

  return { generales, porUniversidad };
}

// ---------------------------------------------------------------------------
// Persistencia de la sesión y las respuestas del estudiante
// ---------------------------------------------------------------------------

// Código de Postgres para "esa fila ya existe". Al reintentar un envío con el
// mismo id significa que el intento anterior sí alcanzó a guardar: no es error.
const YA_EXISTE = "23505";

export async function crearSesion({ sesionId, presupuestoMax, estrato, sisbenGrupo, ciudadPreferida, areasInteres = [], areasDescartadas = [], talento = null }) {
  // El id se genera en el cliente porque RLS no permite a anon leer
  // sesiones_test: un insert(...).select() fallaría al intentar devolver la fila.
  const id = sesionId ?? crypto.randomUUID();
  const fila = {
    id,
    presupuesto_semestre_max: presupuestoMax,
    estrato: estrato ?? null,
    sisben_grupo: sisbenGrupo ?? null,
    ciudad_preferida: ciudadPreferida ?? "Bogotá",
    areas_interes: areasInteres,
    areas_descartadas: areasDescartadas,
  };
  if (talento) fila.talento = { ...talento, areas: areasPorTalento(talento) };
  let { error } = await supabase.from("sesiones_test").insert(fila);

  // Lo mismo si falta la columna de la migración 0012.
  if (error && fila.talento && /talento/.test(error.message)) {
    console.warn("Sin columna talento (falta 0012); se guarda sin ella.");
    delete fila.talento;
    ({ error } = await supabase.from("sesiones_test").insert(fila));
  }

  // Si la base todavía no tiene las columnas de la migración 0006, se guarda
  // la sesión sin ellas en vez de romper el test.
  if (error && /areas_(interes|descartadas)/.test(error.message)) {
    console.warn("Sin columnas de preferencias (falta 0006); se guarda sin ellas.");
    const { areas_interes, areas_descartadas, ...sinPreferencias } = fila;
    ({ error } = await supabase.from("sesiones_test").insert(sinPreferencias));
  }

  if (error && error.code !== YA_EXISTE) throw new Error(`Error creando sesión: ${error.message}`);
  return id;
}

export async function guardarRespuestasLikert(sesionId, respuestas) {
  const filas = respuestas.map((r) => ({ sesion_id: sesionId, pregunta_id: r.pregunta_id, valor: r.valor }));
  const { error } = await supabase.from("respuestas_likert").insert(filas);
  if (error && error.code !== YA_EXISTE) throw new Error(`Error guardando respuestas Likert: ${error.message}`);
}

export async function guardarRespuestasAbiertas(sesionId, respuestas) {
  const filas = respuestas.map((r) => ({ sesion_id: sesionId, pregunta_id: r.pregunta_id, respuesta: r.respuesta }));
  const { error } = await supabase.from("respuestas_abiertas").insert(filas);
  if (error && error.code !== YA_EXISTE) throw new Error(`Error guardando respuestas abiertas: ${error.message}`);
}

// ---------------------------------------------------------------------------
// Cierre del flujo: llama a la Edge Function (única parte con IA).
// ---------------------------------------------------------------------------

async function llamarEdgeFunction(cuerpo) {
  return fetch(EDGE_FUNCTION_URL, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      // La Edge Function corre con service role internamente, pero el request
      // HTTP en sí sigue necesitando la anon key para pasar el gateway de Supabase.
      authorization: `Bearer ${SUPABASE_ANON_KEY}`,
    },
    body: JSON.stringify(cuerpo),
  });
}

const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

// Si la conexión se cae mientras la IA trabaja (en iPhone/iPad basta con
// cambiar de app o bloquear la pantalla), el servidor igual termina y guarda
// el resultado. Aquí lo vamos a buscar por sesion_id en vez de mostrar error.
async function recuperarResultado(sesionId, { intentos = 15, cadaMs = 4000 } = {}) {
  for (let i = 0; i < intentos; i++) {
    try {
      const response = await llamarEdgeFunction({ accion: "obtener_resultado", sesion_id: sesionId });
      if (response.ok) return response.json();
      if (response.status !== 404) console.warn("obtener_resultado respondió", response.status);
    } catch (err) {
      console.warn("Reintento de recuperación falló:", err);
    }
    await esperar(cadaMs);
  }
  throw new Error("No pudimos traer tu resultado. Revisa tu conexión a internet e inténtalo de nuevo.");
}

export async function generarResultado({ sesionId, universidadIds, perfilDimensiones, esPerfilDisperso, areasCandidatas, email }) {
  let response;
  try {
    response = await llamarEdgeFunction({
      accion: "generar_resultado",
      sesion_id: sesionId,
      universidad_ids: universidadIds,
      perfil_dimensiones: perfilDimensiones,
      es_perfil_disperso: esPerfilDisperso,
      areas_candidatas: areasCandidatas,
      email: email || undefined,
    });
  } catch (err) {
    // Error de red ("Load failed" en Safari, "Failed to fetch" en Chrome).
    console.warn("Se perdió la conexión esperando el resultado; recuperando…", err);
    return recuperarResultado(sesionId);
  }

  // 5xx/504: puede que el servidor sí haya guardado el resultado antes de fallar.
  if (response.status >= 500) return recuperarResultado(sesionId);
  if (!response.ok) throw new Error(`Error generando resultado: ${response.status}`);
  return response.json();
}

// ---------------------------------------------------------------------------
// Orquestador de alto nivel — junta todos los pasos anteriores.
// Esto es lo que llamaría la pantalla final del test, con todas las
// respuestas ya recolectadas por la interfaz.
// ---------------------------------------------------------------------------

export async function completarTest({
  sesionId: sesionIdPrevio, // el mismo al reintentar, para no duplicar el envío
  presupuestoMax, estrato, sisbenGrupo, ciudadPreferida,
  respuestasLikert, preguntasLikert, respuestasAbiertas,
  areasInteres = [], areasDescartadas = [], talento = null,
  email,
}) {
  const sesionId = await crearSesion({
    sesionId: sesionIdPrevio, presupuestoMax, estrato, sisbenGrupo, ciudadPreferida, areasInteres, areasDescartadas, talento,
  });

  await Promise.all([
    guardarRespuestasLikert(sesionId, respuestasLikert),
    guardarRespuestasAbiertas(sesionId, respuestasAbiertas),
  ]);

  const { perfil_dimensiones, es_perfil_disperso, es_respuesta_plana, puntajes } =
    calcularPerfilDimensiones(respuestasLikert, preguntasLikert);
  // Los pares salen en orden de fuerza (1ª+2ª, 1ª+3ª, 2ª+3ª), así que el
  // recorte deja las áreas de las dimensiones más altas.
  const preferencias = ajustarAreasConPreferencias(await obtenerAreasCandidatas(perfil_dimensiones), {
    areasInteres,
    areasDescartadas,
    areasTalento: areasPorTalento(talento),
  });
  const areasCandidatas = preferencias.areas;
  const [carrerasPorArea, carrerasPedidas] = await Promise.all([
    obtenerCarrerasPorArea(areasCandidatas),
    obtenerCarrerasPorArea(preferencias.pedidas.map((p) => p.area)),
  ]);
  // Universidades: solo las que ofrecen alguna de estas carreras en su ciudad.
  const carrerasBuscadas = [...new Set([...carrerasPorArea, ...carrerasPedidas].flatMap((a) => a.carreras))];
  const universidades = await clasificarUniversidades({
    presupuestoMax, estrato, sisbenGrupo, ciudadPreferida, carreras: carrerasBuscadas,
  });
  const pedidas = preferencias.pedidas.map((p, i) => ({ ...p, carreras: carrerasPedidas[i]?.carreras ?? [] }));

  const becas = await obtenerBecas({ ciudadPreferida, idsDentro: universidades.dentro.map((u) => u.id) });

  const resultado = await generarResultado({
    sesionId,
    universidadIds: universidades.idsParaIA,
    perfilDimensiones: perfil_dimensiones,
    esPerfilDisperso: es_perfil_disperso,
    areasCandidatas,
    email,
  });

  // `resultado` es lo que devuelve la Edge Function (texto de la IA o el
  // resumen por defecto). Lo demás sale del motor determinístico: el perfil
  // con sus puntajes, las áreas, las carreras, los tres grupos y las becas.
  const perfil = {
    puntajes,
    destacadas: perfil_dimensiones,
    esDisperso: es_perfil_disperso,
    esRespuestaPlana: es_respuesta_plana,
  };
  return {
    sesionId, perfil, resultado, areasCandidatas, carrerasPorArea, universidades, becas,
    pedidas, quitadas: preferencias.quitadas,
  };
}
