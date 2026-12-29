// test-engine.pruebas.mjs
//
// Pruebas automatizadas para test-engine.js.
//
// NOTA SOBRE CÓMO CORRER ESTO: test-engine.js importa @supabase/supabase-js
// directamente desde esm.sh (import de red, pensado para navegador, sin
// bundler). Node ya NO soporta imports por URL — la bandera
// --experimental-network-imports que existía en versiones viejas fue
// removida. Verificado en Node v22.
//
// Para correr estas pruebas con `node`, hay que darle a Node una copia local
// del paquete:
//
//   npm init -y
//   npm install @supabase/supabase-js
//
// y cambiar SOLO en una copia de prueba (o vía un alias/import-map) la línea
// de test-engine.js de:
//   import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
// a:
//   import { createClient } from "@supabase/supabase-js";
//
// El archivo de producción (el que corre en el navegador) puede quedarse con
// el import por URL — ese sí funciona nativo en cualquier navegador moderno,
// sin build step. Pendiente decidir si vale la pena mantener las dos
// versiones del import o migrar todo a npm + un bundler simple (Vite).
//
// Cobertura:
// 1. calcularPerfilDimensiones — función pura, sin red, probada exhaustivamente.
// 2. clasificarUniversidades y obtenerAreasCandidatas — se prueban
//    con un mock de `supabase` (se sobreescriben sus métodos antes de llamar),
//    para no depender de una base de datos real ni de credenciales.

import test from "node:test";
import assert from "node:assert/strict";
import { supabase, calcularPerfilDimensiones, obtenerAreasCandidatas, costoDeCarrera, clasificarUniversidades, areasPorTalento, AREA_DEPORTE, AREA_ARTES } from "./test-engine.js";

// ===========================================================================
// 1. calcularPerfilDimensiones
// ===========================================================================

// Helper: construye un set de respuestas Likert + catálogo de preguntas a
// partir de un mapa { dimension: [valores] }.
function construirCaso(valoresPorDimension) {
  const preguntas = [];
  const respuestas = [];
  let id = 1;

  for (const [dimension, valores] of Object.entries(valoresPorDimension)) {
    for (const valor of valores) {
      preguntas.push({ id, dimensiones: { nombre: dimension } });
      respuestas.push({ pregunta_id: id, valor });
      id++;
    }
  }

  return { preguntas, respuestas };
}

// Valores de 7 respuestas con una suma dada (entre 7 y 35), variados para
// que no cuenten como respuestas planas por repetir el mismo número.
function sumaVariada(suma) {
  const base = Math.floor(suma / 7);
  const resto = suma - base * 7;
  return Array.from({ length: 7 }, (_, i) => base + (i < resto ? 1 : 0));
}

test("perfil claro (top-2) cuando una dimensión se separa de la 4ª por más de 3 pasos", () => {
  const { preguntas, respuestas } = construirCaso({
    Analitico: sumaVariada(33),
    Social: sumaVariada(28),
    Creativo: sumaVariada(25),
    Tecnico: sumaVariada(20),   // 33 - 20 = 13 > 3
    Organizacional: sumaVariada(15),
    Investigativo: sumaVariada(10),
  });

  const resultado = calcularPerfilDimensiones(respuestas, preguntas);

  assert.equal(resultado.es_perfil_disperso, false);
  assert.equal(resultado.es_respuesta_plana, false);
  assert.deepEqual(resultado.perfil_dimensiones, ["Analitico", "Social"]);
});

test("casi empate entre 2ª y 3ª ya NO vuelve disperso el perfil (regla anterior)", () => {
  const { preguntas, respuestas } = construirCaso({
    Analitico: sumaVariada(31),
    Social: sumaVariada(29),
    Creativo: sumaVariada(28),  // 29 - 28 = 1: antes era disperso
    Tecnico: sumaVariada(21),   // 31 - 21 = 10 > 3
    Organizacional: sumaVariada(18),
    Investigativo: sumaVariada(14),
  });

  const resultado = calcularPerfilDimensiones(respuestas, preguntas);

  assert.equal(resultado.es_perfil_disperso, false);
  assert.deepEqual(resultado.perfil_dimensiones, ["Analitico", "Social"]);
});

test("perfil disperso (top-3) cuando 1ª y 4ª quedan a 3 pasos o menos (límite inclusivo)", () => {
  const { preguntas, respuestas } = construirCaso({
    Analitico: sumaVariada(30),
    Social: sumaVariada(29),
    Creativo: sumaVariada(28),
    Tecnico: sumaVariada(27),   // 30 - 27 = 3
    Organizacional: sumaVariada(18),
    Investigativo: sumaVariada(12),
  });

  const resultado = calcularPerfilDimensiones(respuestas, preguntas);

  assert.equal(resultado.es_perfil_disperso, true);
  assert.equal(resultado.es_respuesta_plana, false);
  assert.deepEqual(resultado.perfil_dimensiones, ["Analitico", "Social", "Creativo"]);
});

test("empate exacto entre 2ª y 3ª incluye la 3ª sin marcar disperso", () => {
  const { preguntas, respuestas } = construirCaso({
    Analitico: sumaVariada(33),
    Social: sumaVariada(28),
    Creativo: sumaVariada(28),
    Tecnico: sumaVariada(22),
    Organizacional: sumaVariada(15),
    Investigativo: sumaVariada(10),
  });

  const resultado = calcularPerfilDimensiones(respuestas, preguntas);

  assert.equal(resultado.es_perfil_disperso, false);
  assert.equal(resultado.perfil_dimensiones.length, 3);
});

test("respuestas planas: todas las dimensiones a 3 pasos o menos", () => {
  const { preguntas, respuestas } = construirCaso({
    Analitico: [5, 4, 3, 2, 1, 5, 5],   // 25
    Social: [1, 2, 3, 4, 5, 5, 5],      // 25
    Creativo: [3, 3, 4, 4, 4, 3, 3],    // 24
    Tecnico: [2, 4, 4, 4, 4, 2, 4],     // 24
    Organizacional: [5, 1, 5, 1, 5, 1, 5], // 23
    Investigativo: [4, 4, 4, 2, 4, 2, 2],  // 22
  });

  const resultado = calcularPerfilDimensiones(respuestas, preguntas);

  assert.equal(resultado.es_respuesta_plana, true);
  assert.equal(resultado.es_perfil_disperso, true);
});

test("respuestas planas: 85% o más de las respuestas con el mismo valor", () => {
  const { preguntas, respuestas } = construirCaso({
    Analitico: [5, 5, 5, 5, 5, 5, 5],
    Social: [5, 5, 5, 5, 5, 5, 5],
    Creativo: [5, 5, 5, 5, 5, 5, 5],
    Tecnico: [5, 5, 5, 5, 5, 5, 5],
    Organizacional: [5, 5, 5, 5, 5, 5, 5],
    Investigativo: [1, 1, 2, 3, 3, 5, 5], // rango 35-20 = 15, pero 37 de 42 son 5
  });

  const resultado = calcularPerfilDimensiones(respuestas, preguntas);

  assert.equal(resultado.es_respuesta_plana, true);
});

test("con menos de 4 dimensiones respondidas, nunca es perfil disperso", () => {
  const { preguntas, respuestas } = construirCaso({
    Analitico: Array(7).fill(5),
    Social: Array(7).fill(5),
  });

  const resultado = calcularPerfilDimensiones(respuestas, preguntas);

  assert.equal(resultado.es_perfil_disperso, false);
  assert.deepEqual(resultado.perfil_dimensiones, ["Analitico", "Social"]);
});

test("puntaje normalizado: suma mínima (7) da 0, suma máxima (35) da 100", () => {
  const { preguntas, respuestas } = construirCaso({
    Analitico: Array(7).fill(5),  // suma 35 -> puntaje 100
    Social: Array(7).fill(1),     // suma 7  -> puntaje 0
    Creativo: Array(7).fill(3),   // suma 21 -> puntaje 50
  });

  const resultado = calcularPerfilDimensiones(respuestas, preguntas);
  const porNombre = Object.fromEntries(resultado.puntajes.map((p) => [p.dimension, p.puntaje]));

  assert.equal(porNombre.Analitico, 100);
  assert.equal(porNombre.Social, 0);
  assert.equal(porNombre.Creativo, 50);
});

test("ignora respuestas cuya pregunta_id no existe en el catálogo", () => {
  const { preguntas, respuestas } = construirCaso({
    Analitico: Array(7).fill(5),
    Social: Array(7).fill(3),
    Creativo: Array(7).fill(3),
  });

  // Respuesta "huérfana": no corresponde a ninguna pregunta del catálogo.
  respuestas.push({ pregunta_id: 9999, valor: 5 });

  const resultado = calcularPerfilDimensiones(respuestas, preguntas);

  // No debe crear una dimensión fantasma ni reventar.
  const dimensionesEnPuntajes = resultado.puntajes.map((p) => p.dimension);
  assert.equal(dimensionesEnPuntajes.length, 3);
});

test("las dimensiones se ordenan de mayor a menor suma", () => {
  const { preguntas, respuestas } = construirCaso({
    Bajo: Array(7).fill(1),
    Alto: Array(7).fill(5),
    Medio: Array(7).fill(3),
  });

  const resultado = calcularPerfilDimensiones(respuestas, preguntas);
  const orden = resultado.puntajes.map((p) => p.dimension);

  assert.deepEqual(orden, ["Alto", "Medio", "Bajo"]);
});

// ===========================================================================
// 2. clasificarUniversidades: ids que caben en el presupuesto (con mock)
// ===========================================================================

// Simula la base con una sola carrera que ofrecen todas las universidades.
function mockSupabaseFrom(_tabla, universidades) {
  const tablas = {
    universidades,
    precios_programa: [],
    oferta_programas: universidades.map((u) => ({
      universidad_id: u.id, municipio: u.ciudad, ciudad: u.ciudad, carrera_id: "c",
      duracion_semestres: 10, carreras: { nombre: "Derecho" },
    })),
  };
  supabase.from = (tabla) => {
    let filas = tablas[tabla].map((f) => ({ nombre: String(f.id), ...f }));
    const q = { then: (ok) => ok({ data: filas, error: null }) };
    for (const m of ["select", "not", "order"]) q[m] = () => q;
    q.in = (col, vals) => { if (col === "id") filas = filas.filter((f) => vals.includes(f.id)); return q; };
    q.eq = (col, val) => { filas = filas.filter((f) => f[col] === val); return q; };
    return q;
  };
}

const filtrarUniversidadesPorPresupuesto = async (datos) =>
  (await clasificarUniversidades({ ...datos, carreras: ["Derecho"] })).idsParaIA;

test("universidad tipo 'fijo' dentro de presupuesto pasa el filtro", async () => {
  mockSupabaseFrom("universidades", [
    { id: 1, ciudad: "Bogotá", tipo_costo: "fijo", costo_fijo: 3000000, costos_por_estrato: [] },
  ]);

  const resultado = await filtrarUniversidadesPorPresupuesto({
    presupuestoMax: 3000000,
    estrato: 3,
    sisbenGrupo: null,
    ciudadPreferida: null,
  });

  assert.deepEqual(resultado, [1]);
});

test("universidad tipo 'fijo' fuera de presupuesto NO pasa el filtro", async () => {
  mockSupabaseFrom("universidades", [
    { id: 1, ciudad: "Bogotá", tipo_costo: "fijo", costo_fijo: 5000000, costos_por_estrato: [] },
  ]);

  const resultado = await filtrarUniversidadesPorPresupuesto({
    presupuestoMax: 3000000,
    estrato: 3,
    sisbenGrupo: null,
    ciudadPreferida: null,
  });

  assert.deepEqual(resultado, []);
});

test("matricula_cero califica con estrato <= 3, sin importar presupuesto", () => {
  mockSupabaseFrom("universidades", [
    { id: 1, ciudad: "Bogotá", tipo_costo: "matricula_cero", costos_por_estrato: [] },
  ]);

  return filtrarUniversidadesPorPresupuesto({
    presupuestoMax: 0,
    estrato: 2,
    sisbenGrupo: null,
    ciudadPreferida: null,
  }).then((resultado) => assert.deepEqual(resultado, [1]));
});

test("matricula_cero califica con Sisbén A/B/C aunque el estrato sea alto", async () => {
  mockSupabaseFrom("universidades", [
    { id: 1, ciudad: "Bogotá", tipo_costo: "matricula_cero", costos_por_estrato: [] },
  ]);

  const resultado = await filtrarUniversidadesPorPresupuesto({
    presupuestoMax: 0,
    estrato: 6,
    sisbenGrupo: "B",
    ciudadPreferida: null,
  });

  assert.deepEqual(resultado, [1]);
});

test("matricula_cero NO califica sin estrato bajo ni Sisbén elegible", async () => {
  mockSupabaseFrom("universidades", [
    { id: 1, ciudad: "Bogotá", tipo_costo: "matricula_cero", costos_por_estrato: [] },
  ]);

  const resultado = await filtrarUniversidadesPorPresupuesto({
    presupuestoMax: 5000000,
    estrato: 6,
    sisbenGrupo: null,
    ciudadPreferida: null,
  });

  assert.deepEqual(resultado, []);
});

test("variable_estrato SIN estrato conocido se excluye por seguridad", async () => {
  mockSupabaseFrom("universidades", [
    {
      id: 1,
      ciudad: "Bogotá",
      tipo_costo: "variable_estrato",
      costos_por_estrato: [{ estrato: 3, costo: 1000000 }],
    },
  ]);

  const resultado = await filtrarUniversidadesPorPresupuesto({
    presupuestoMax: 5000000,
    estrato: null,
    sisbenGrupo: null,
    ciudadPreferida: null,
  });

  assert.deepEqual(resultado, []);
});

test("variable_estrato CON estrato conocido usa el costo de esa fila", async () => {
  mockSupabaseFrom("universidades", [
    {
      id: 1,
      ciudad: "Bogotá",
      tipo_costo: "variable_estrato",
      costos_por_estrato: [
        { estrato: 2, costo: 500000 },
        { estrato: 3, costo: 4000000 },
      ],
    },
  ]);

  const dentro = await filtrarUniversidadesPorPresupuesto({
    presupuestoMax: 1000000,
    estrato: 2,
    sisbenGrupo: null,
    ciudadPreferida: null,
  });
  assert.deepEqual(dentro, [1]);

  const fuera = await filtrarUniversidadesPorPresupuesto({
    presupuestoMax: 1000000,
    estrato: 3,
    sisbenGrupo: null,
    ciudadPreferida: null,
  });
  assert.deepEqual(fuera, []);
});

test("filtra por ciudadPreferida cuando se especifica", async () => {
  mockSupabaseFrom("universidades", [
    { id: 1, ciudad: "Bogotá", tipo_costo: "fijo", costo_fijo: 1000000, costos_por_estrato: [] },
    { id: 2, ciudad: "Medellín", tipo_costo: "fijo", costo_fijo: 1000000, costos_por_estrato: [] },
  ]);

  const resultado = await filtrarUniversidadesPorPresupuesto({
    presupuestoMax: 5000000,
    estrato: 3,
    sisbenGrupo: null,
    ciudadPreferida: "Bogotá",
  });

  assert.deepEqual(resultado, [1]);
});

test("sin ciudadPreferida no filtra por ciudad", async () => {
  mockSupabaseFrom("universidades", [
    { id: 1, ciudad: "Bogotá", tipo_costo: "fijo", costo_fijo: 1000000, costos_por_estrato: [] },
    { id: 2, ciudad: "Medellín", tipo_costo: "fijo", costo_fijo: 1000000, costos_por_estrato: [] },
  ]);

  const resultado = await filtrarUniversidadesPorPresupuesto({
    presupuestoMax: 5000000,
    estrato: 3,
    sisbenGrupo: null,
    ciudadPreferida: null,
  });

  assert.deepEqual(resultado.sort(), [1, 2]);
});

// ===========================================================================
// 3. obtenerAreasCandidatas (con mock de supabase)
// ===========================================================================

test("perfil de 2 dimensiones consulta un solo par", async () => {
  let llamadasAMapeo = 0;

  supabase.from = (tabla) => {
    if (tabla === "dimensiones") {
      return {
        select: () =>
          Promise.resolve({
            data: [
              { id: 1, nombre: "Analitico" },
              { id: 2, nombre: "Social" },
              { id: 3, nombre: "Creativo" },
            ],
            error: null,
          }),
      };
    }
    if (tabla === "mapeo_dimensiones_areas") {
      llamadasAMapeo++;
      return {
        select: () => ({
          or: () =>
            Promise.resolve({
              data: [{ areas_carrera: { nombre: "Economía" } }, { areas_carrera: { nombre: "Derecho" } }],
              error: null,
            }),
        }),
      };
    }
    throw new Error(`Tabla inesperada en el mock: ${tabla}`);
  };

  const areas = await obtenerAreasCandidatas(["Analitico", "Social"]);

  assert.equal(llamadasAMapeo, 1);
  assert.deepEqual(areas.sort(), ["Derecho", "Economía"]);
});

test("perfil disperso de 3 dimensiones consulta las 3 combinaciones y une sin duplicados", async () => {
  let llamadasAMapeo = 0;

  supabase.from = (tabla) => {
    if (tabla === "dimensiones") {
      return {
        select: () =>
          Promise.resolve({
            data: [
              { id: 1, nombre: "Analitico" },
              { id: 2, nombre: "Social" },
              { id: 3, nombre: "Creativo" },
            ],
            error: null,
          }),
      };
    }
    if (tabla === "mapeo_dimensiones_areas") {
      llamadasAMapeo++;
      // Cada combinación devuelve "Economía" repetido a propósito, para
      // confirmar que el resultado final no tiene duplicados.
      return {
        select: () => ({
          or: () =>
            Promise.resolve({
              data: [{ areas_carrera: { nombre: "Economía" } }],
              error: null,
            }),
        }),
      };
    }
    throw new Error(`Tabla inesperada en el mock: ${tabla}`);
  };

  const areas = await obtenerAreasCandidatas(["Analitico", "Social", "Creativo"]);

  assert.equal(llamadasAMapeo, 3); // 3 pares posibles entre 3 dimensiones
  assert.deepEqual(areas, ["Economía"]); // unión sin duplicados
});

// ---------------------------------------------------------------------------
// 4. ajustarAreasConPreferencias — función pura, sin red.
// ---------------------------------------------------------------------------

import { ajustarAreasConPreferencias } from "./test-engine.js";

const DEL_PERFIL = ["Economía", "Ciencia de Datos", "Ingeniería Industrial", "Contaduría Pública", "Derecho", "Diseño"];

test("sin preferencias, deja las 4 más fuertes en su orden", () => {
  const r = ajustarAreasConPreferencias(DEL_PERFIL);
  assert.deepEqual(r.areas, ["Economía", "Ciencia de Datos", "Ingeniería Industrial", "Contaduría Pública"]);
  assert.deepEqual(r.quitadas, []);
  assert.deepEqual(r.pedidas, []);
});

test("las áreas que no quiere se quitan y entra la siguiente", () => {
  const r = ajustarAreasConPreferencias(DEL_PERFIL, { areasDescartadas: ["Ciencia de Datos"] });
  assert.deepEqual(r.areas, ["Economía", "Ingeniería Industrial", "Contaduría Pública", "Derecho"]);
  assert.deepEqual(r.quitadas, ["Ciencia de Datos"]);
});

test("quitar un área que no iba a salir no se reporta como quitada", () => {
  const r = ajustarAreasConPreferencias(DEL_PERFIL, { areasDescartadas: ["Diseño", "Medicina"] });
  assert.deepEqual(r.quitadas, []);
  assert.equal(r.areas.length, 4);
});

test("las que pidió y salen del perfil suben al principio", () => {
  const r = ajustarAreasConPreferencias(DEL_PERFIL, { areasInteres: ["Derecho", "Contaduría Pública"] });
  assert.deepEqual(r.areas, ["Contaduría Pública", "Derecho", "Economía", "Ciencia de Datos"]);
  assert.deepEqual(r.pedidas, [
    { area: "Derecho", enPerfil: true },
    { area: "Contaduría Pública", enPerfil: true },
  ]);
});

test("una pedida que no sale del perfil no se mete en las candidatas", () => {
  const r = ajustarAreasConPreferencias(DEL_PERFIL, { areasInteres: ["Medicina"] });
  assert.ok(!r.areas.includes("Medicina"));
  assert.deepEqual(r.pedidas, [{ area: "Medicina", enPerfil: false }]);
});

test("si un área está en las dos listas, gana la de no la quiero", () => {
  const r = ajustarAreasConPreferencias(DEL_PERFIL, { areasInteres: ["Economía"], areasDescartadas: ["Economía"] });
  assert.ok(!r.areas.includes("Economía"));
  assert.deepEqual(r.pedidas, []);
});

test("si quita todas las del perfil, queda vacío sin romperse", () => {
  const r = ajustarAreasConPreferencias(["Economía", "Derecho"], { areasDescartadas: ["Economía", "Derecho"] });
  assert.deepEqual(r.areas, []);
  assert.deepEqual(r.quitadas, ["Economía", "Derecho"]);
});

// ===========================================================================
// Costo de la carrera completa
// ===========================================================================

test("costo total = precio de la carrera por sus semestres", () => {
  const c = costoDeCarrera("Psicología", { costo: "5000000", fuente_confiable: true }, new Set([9]));
  assert.deepEqual(c.total, [45000000, 45000000]);
});

test("con programas de distinta duración, el total es un rango", () => {
  const c = costoDeCarrera("Finanzas", { costo: 5000000 }, new Set([10, 8]));
  assert.deepEqual(c.semestres, [8, 10]);
  assert.deepEqual(c.total, [40000000, 50000000]);
});

test("sin precio propio o sin duración no hay total", () => {
  assert.equal(costoDeCarrera("Medicina", undefined, new Set([12])).total, null);
  assert.equal(costoDeCarrera("Publicidad", { costo: 5000000 }, new Set()).total, null);
});

test("el precio general de la universidad no produce totales, y se marca lo que pasa el presupuesto", async () => {
  const tablas = {
    oferta_programas: [
      { universidad_id: "u", municipio: "Bogotá", carrera_id: "a", duracion_semestres: 9, carreras: { nombre: "Derecho" } },
      { universidad_id: "u", municipio: "Bogotá", carrera_id: "m", duracion_semestres: 12, carreras: { nombre: "Medicina" } },
      { universidad_id: "u", municipio: "Bogotá", carrera_id: "x", duracion_semestres: 8, carreras: { nombre: "Cine" } },
    ],
    universidades: [{ id: "u", nombre: "U", ciudad: "Bogotá", tipo_costo: "fijo", costo_fijo: 4000000, fuente_confiable: true }],
    precios_programa: [
      { universidad_id: "u", carrera_id: "a", ciudad: "Bogotá", costo: 5000000, fuente_confiable: true },
      { universidad_id: "u", carrera_id: "m", ciudad: "Bogotá", costo: 20000000, fuente_confiable: true },
    ],
  };
  supabase.from = (tabla) => {
    const q = { then: (ok) => ok({ data: tablas[tabla], error: null }) };
    for (const m of ["select", "not", "in", "eq", "order"]) q[m] = () => q;
    return q;
  };
  const { dentro } = await clasificarUniversidades({ presupuestoMax: 6000000, estrato: 3, sisbenGrupo: null, ciudadPreferida: "Bogotá", carreras: ["Derecho", "Medicina", "Cine"] });
  const [derecho, medicina, cine] = dentro[0].costosPorCarrera;
  assert.deepEqual([derecho.nombre, derecho.total[0], derecho.excede], ["Derecho", 45000000, false]);
  assert.deepEqual([medicina.nombre, medicina.total[0], medicina.excede], ["Medicina", 240000000, true]);
  assert.deepEqual([cine.nombre, cine.semestre, cine.total], ["Cine", null, null]);
});

test("al filtrar por carrera, cada universidad se ubica por el precio de esa carrera", async () => {
  const { universidadesParaCarrera } = await import("./resultado.js");
  const u = (id, semestre) => ({ id, carreras: ["Medicina"], costosPorCarrera: [{ nombre: "Medicina", semestre }] });
  const r = universidadesParaCarrera({
    presupuestoMax: 100, limiteEncima: 120,
    dentro: [u("lejos", 300), u("caro", 115), u("ok", 90), u("barato", 50), u("nada", null), { id: "otra", carreras: ["Cine"], costosPorCarrera: [{ nombre: "Cine", semestre: 10 }] }],
    publicas: [{ id: "p", carreras: ["Medicina"] }, { id: "q", carreras: ["Cine"] }],
  }, "Medicina");
  const ids = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v.map((x) => x.id)]));
  assert.deepEqual(ids, { dentro: ["barato", "ok"], encima: ["caro"], fuera: ["lejos"], sinPrecio: ["nada"], publicas: ["p"] });
});

// ===========================================================================
// Talento: qué áreas agrega
// ===========================================================================

test("areasPorTalento: solo cuenta si lo practica en serio", () => {
  assert.deepEqual(areasPorTalento(null), []);
  assert.deepEqual(areasPorTalento({ tipo: "no" }), []);
  assert.deepEqual(areasPorTalento({ tipo: "deporte" }), []);
  assert.deepEqual(areasPorTalento({ tipo: "deporte", tiempo: "1a3", nivel: "gusto" }), []);
  assert.deepEqual(areasPorTalento({ tipo: "deporte", tiempo: "menos1", nivel: "compite" }), [AREA_DEPORTE]);
  assert.deepEqual(areasPorTalento({ tipo: "arte", tiempo: "mas3", nivel: "gusto" }), [AREA_ARTES]);
  assert.deepEqual(areasPorTalento({ tipo: "ambos", nivel: "academia" }), [AREA_DEPORTE, AREA_ARTES]);
});

test("el talento agrega el área sin tocar las del perfil, y nunca una descartada", () => {
  const r = ajustarAreasConPreferencias(["Derecho", "Economía"], { areasInteres: ["Economía"], areasTalento: [AREA_DEPORTE] });
  assert.deepEqual(r.areas, ["Economía", "Derecho"]);
  assert.deepEqual(r.pedidas.map((p) => [p.area, p.porTalento]), [["Economía", undefined], [AREA_DEPORTE, true]]);
  const d = ajustarAreasConPreferencias(["Derecho"], { areasDescartadas: [AREA_DEPORTE], areasTalento: [AREA_DEPORTE] });
  assert.deepEqual(d.pedidas, []);
});
