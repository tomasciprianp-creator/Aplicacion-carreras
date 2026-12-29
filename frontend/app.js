// app.js
//
// Orquesta las 5 pantallas del test (intro, likert, abiertas, cargando,
// resultado) usando ÚNICAMENTE las funciones ya probadas en test-engine.js.
// Esta capa no calcula nada por su cuenta — solo recolecta respuestas del
// usuario y llama al motor determinístico.

import {
  cargarPreguntasLikert,
  cargarPreguntasAbiertas,
  cargarAreas,
  completarTest,
} from "./test-engine.js";
import { renderResultado } from "./resultado.js";
import { cargarCiudades } from "./test-engine.js";
import { guardarAvance, leerAvance, borrarAvance } from "./avance.js";

// Llena el selector de ciudad con las que tienen universidades en la base.
cargarCiudades().then((ciudades) => {
  const select = document.getElementById("ciudadPreferida");
  if (!ciudades.length) return;
  const actual = select.value || "Bogotá";
  select.innerHTML = "";
  for (const ciudad of ciudades) {
    const opcion = document.createElement("option");
    opcion.value = ciudad;
    opcion.textContent = ciudad;
    if (ciudad === actual) opcion.selected = true;
    select.appendChild(opcion);
  }
});

// ---------------------------------------------------------------------
// Estado del flujo
// ---------------------------------------------------------------------

const estado = {
  presupuesto: null,       // { presupuestoMax, estrato, sisbenGrupo, ciudadPreferida, email }
  preguntasLikert: [],     // catálogo completo, cargado una vez
  preguntasAbiertas: [],   // catálogo completo, cargado una vez
  capitulos: [],           // preguntasLikert agrupadas por dimensión, en orden de aparición
  capituloActual: 0,
  respuestasLikert: new Map(),   // pregunta_id -> valor (1-5)
  respuestasAbiertas: new Map(), // pregunta_id -> texto
  areas: [],                     // [{ nombre, carreras: [nombres] }], para escoger
  areasInteres: new Set(),       // las que el estudiante ya tiene en mente
  areasDescartadas: new Set(),   // las que definitivamente no quiere
  talento: null,                 // { tipo, cual, tiempo, nivel } o null si no contestó
  pantalla: "likert",            // "likert" o "abiertas": dónde retomar
  sesionId: null,                // id del envío; se reutiliza al reintentar
};

// Guarda el avance después de cada cambio. Si cambió una respuesta, el envío
// anterior ya no corresponde: el próximo lleva un id nuevo.
function registrarCambio() {
  estado.sesionId = null;
  guardarAvance(estado);
}

const MAX_AREAS_INTERES = 3;

const ETIQUETAS_ESCALA = [
  "Muy en desacuerdo",
  "En desacuerdo",
  "Neutral",
  "De acuerdo",
  "Muy de acuerdo",
];

// ---------------------------------------------------------------------
// Utilidades de navegación entre pantallas
// ---------------------------------------------------------------------

function mostrarPantalla(nombre) {
  document.querySelectorAll(".screen").forEach((el) => {
    el.hidden = el.dataset.screen !== nombre;
  });
  if (nombre === "abiertas") actualizarProgreso(estado.capitulos.length + 1);
  else if (nombre !== "likert") ocultarProgreso();
  subirAlInicio();
}

// Cada cambio de pantalla o de capítulo empieza arriba, de una vez (sin
// animación), para que no se vea el final de la parte anterior.
function subirAlInicio() {
  window.scrollTo({ top: 0, left: 0, behavior: "instant" });
}

// Qué hace el botón "Intentar de nuevo" según dónde ocurrió el error.
let accionReintentar = null;

function mostrarError(error, reintentar) {
  console.error(error);
  accionReintentar = reintentar;
  document.getElementById("error-guardado").hidden = !leerAvance();
  document.getElementById("error-mensaje").textContent =
    error?.message || "Error desconocido. Intenta de nuevo en unos minutos.";
  mostrarPantalla("error");
}

// ---------------------------------------------------------------------
// Barra de progreso (header): una parte por capítulo + la de abiertas
// ---------------------------------------------------------------------

function actualizarProgreso(parte) {
  const total = estado.capitulos.length + 1;
  document.getElementById("progress").hidden = false;
  document.getElementById("progress-fill").style.width = `${Math.round(((parte - 1) / total) * 100)}%`;
  const paso = document.getElementById("header-step");
  paso.hidden = false;
  paso.textContent = `Parte ${parte} de ${total}`;
}

function ocultarProgreso() {
  document.getElementById("progress").hidden = true;
  document.getElementById("header-step").hidden = true;
}

// ---------------------------------------------------------------------
// Pantalla 1 — Intro / presupuesto
// ---------------------------------------------------------------------

document.getElementById("form-presupuesto").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const form = ev.target;

  estado.presupuesto = {
    presupuestoMax: Number(form.presupuestoMax.value),
    estrato: form.estrato.value ? Number(form.estrato.value) : null,
    sisbenGrupo: form.sisbenGrupo.value || null,
    ciudadPreferida: form.ciudadPreferida.value.trim() || null,
    email: form.email.value.trim() || null,
  };

  const boton = form.querySelector("button[type=submit]");
  boton.disabled = true;
  boton.textContent = "Cargando preguntas…";

  try {
    // Empezar por el formulario es un test nuevo: reemplaza el avance viejo.
    await cargarCatalogos();
    limpiarRespuestas();
    renderCapituloLikert();
    mostrarPantalla("likert");
  } catch (error) {
    mostrarError(error, () => {
      mostrarPantalla("intro");
      form.requestSubmit();
    });
  } finally {
    boton.disabled = false;
    boton.textContent = "Comenzar el test";
  }
});

async function cargarCatalogos() {
  const [preguntasLikert, preguntasAbiertas, areas] = await Promise.all([
    cargarPreguntasLikert(),
    cargarPreguntasAbiertas(),
    cargarAreas(),
  ]);
  estado.preguntasLikert = preguntasLikert;
  estado.preguntasAbiertas = preguntasAbiertas;
  estado.areas = areas;
  estado.capitulos = agruparPorDimension(preguntasLikert);
}

// ---------------------------------------------------------------------
// Retomar un test sin terminar
// ---------------------------------------------------------------------

function mostrarOpcionContinuar() {
  const avance = leerAvance();
  document.getElementById("continuar").hidden = !avance;
  if (!avance) return;
  const n = avance.respuestasLikert.length;
  document.getElementById("continuar-detalle").textContent =
    `Llevas ${n} ${n === 1 ? "frase respondida" : "frases respondidas"} de 42. Si empiezas uno nuevo, se borran.`;
}

async function continuarTest() {
  const avance = leerAvance();
  if (!avance) return mostrarOpcionContinuar();
  const boton = document.getElementById("btn-continuar");
  boton.disabled = true;
  try {
    await cargarCatalogos();
    // Solo se recuperan respuestas de preguntas que siguen existiendo.
    const likert = new Set(estado.preguntasLikert.map((p) => p.id));
    const abiertas = new Set(estado.preguntasAbiertas.map((p) => p.id));
    const areas = new Set(estado.areas.map((a) => a.nombre));
    estado.presupuesto = { ...avance.presupuesto, email: null };
    estado.respuestasLikert = new Map(avance.respuestasLikert.filter(([id]) => likert.has(id)));
    estado.respuestasAbiertas = new Map(avance.respuestasAbiertas.filter(([id]) => abiertas.has(id)));
    estado.areasInteres = new Set((avance.areasInteres ?? []).filter((a) => areas.has(a)));
    estado.areasDescartadas = new Set((avance.areasDescartadas ?? []).filter((a) => areas.has(a)));
    estado.talento = avance.talento ?? null;
    estado.sesionId = avance.sesionId ?? null;

    const incompleto = estado.capitulos.findIndex((c) => c.preguntas.some((p) => !estado.respuestasLikert.has(p.id)));
    if (avance.pantalla === "abiertas" && incompleto === -1) {
      estado.capituloActual = estado.capitulos.length - 1;
      irAAbiertas();
    } else {
      const ultimo = Math.min(avance.capituloActual ?? 0, estado.capitulos.length - 1);
      estado.capituloActual = incompleto === -1 ? ultimo : Math.min(ultimo, incompleto);
      renderCapituloLikert();
      mostrarPantalla("likert");
    }
  } catch (error) {
    mostrarError(error, continuarTest);
  } finally {
    boton.disabled = false;
  }
}

document.getElementById("btn-continuar").addEventListener("click", continuarTest);
document.getElementById("btn-descartar").addEventListener("click", reiniciar);
mostrarOpcionContinuar();

function agruparPorDimension(preguntas) {
  const orden = [];
  const grupos = new Map(); // nombre dimensión -> preguntas[]

  for (const pregunta of preguntas) {
    const nombreDimension = pregunta.dimensiones.nombre;
    if (!grupos.has(nombreDimension)) {
      grupos.set(nombreDimension, []);
      orden.push(nombreDimension);
    }
    grupos.get(nombreDimension).push(pregunta);
  }

  return orden.map((nombre) => ({ dimension: nombre, preguntas: grupos.get(nombre) }));
}

// ---------------------------------------------------------------------
// Pantalla 2 — Likert, un capítulo (dimensión) a la vez
// ---------------------------------------------------------------------

function renderCapituloLikert() {
  const capitulo = estado.capitulos[estado.capituloActual];
  estado.pantalla = "likert";
  if (estado.respuestasLikert.size) guardarAvance(estado);
  actualizarProgreso(estado.capituloActual + 1);
  document.getElementById("likert-aviso").hidden = true;

  document.getElementById("likert-chapter-label").textContent =
    `Capítulo ${estado.capituloActual + 1} de ${estado.capitulos.length}`;
  document.getElementById("likert-dimension-name").textContent = capitulo.dimension;

  const contenedor = document.getElementById("likert-questions");
  contenedor.innerHTML = "";

  for (const pregunta of capitulo.preguntas) {
    contenedor.appendChild(renderPreguntaLikert(pregunta));
  }

  document.getElementById("btn-likert-back").disabled = estado.capituloActual === 0;
  actualizarTextoBotonSiguiente();
  subirAlInicio();
}

function renderPreguntaLikert(pregunta) {
  const wrapper = document.createElement("div");
  wrapper.className = "likert-item";
  wrapper.dataset.preguntaId = String(pregunta.id);

  const prompt = document.createElement("p");
  prompt.className = "likert-item__prompt";
  prompt.textContent = pregunta.texto;
  wrapper.appendChild(prompt);

  const scale = document.createElement("div");
  scale.className = "likert-scale";

  const valorGuardado = estado.respuestasLikert.get(pregunta.id);

  for (let valor = 1; valor <= 5; valor++) {
    const option = document.createElement("label");
    option.className = "likert-option";

    const input = document.createElement("input");
    input.type = "radio";
    input.name = `pregunta-${pregunta.id}`;
    input.value = String(valor);
    if (valorGuardado === valor) input.checked = true;
    input.addEventListener("change", () => {
      estado.respuestasLikert.set(pregunta.id, valor);
      registrarCambio();
      wrapper.dataset.falta = "false";
      if (capituloEstaCompleto()) document.getElementById("likert-aviso").hidden = true;
      actualizarTextoBotonSiguiente();
    });

    const span = document.createElement("span");
    span.textContent = String(valor);

    option.appendChild(input);
    option.appendChild(span);
    scale.appendChild(option);
  }

  wrapper.appendChild(scale);

  const labels = document.createElement("div");
  labels.className = "likert-scale-labels";
  labels.innerHTML = `<span>${ETIQUETAS_ESCALA[0]}</span><span>${ETIQUETAS_ESCALA[4]}</span>`;
  wrapper.appendChild(labels);

  return wrapper;
}

function capituloEstaCompleto() {
  const capitulo = estado.capitulos[estado.capituloActual];
  return capitulo.preguntas.every((p) => estado.respuestasLikert.has(p.id));
}

function actualizarTextoBotonSiguiente() {
  const boton = document.getElementById("btn-likert-next");
  const esUltimo = estado.capituloActual === estado.capitulos.length - 1;
  boton.textContent = esUltimo ? "Continuar a preguntas abiertas" : "Siguiente";
}

document.getElementById("btn-likert-back").addEventListener("click", () => {
  if (estado.capituloActual === 0) return;
  estado.capituloActual -= 1;
  renderCapituloLikert();
});

document.getElementById("btn-likert-next").addEventListener("click", () => {
  if (!capituloEstaCompleto()) {
    let primera = null;
    document.querySelectorAll("#likert-questions .likert-item").forEach((item) => {
      const falta = !estado.respuestasLikert.has(Number(item.dataset.preguntaId)) &&
        !estado.respuestasLikert.has(item.dataset.preguntaId);
      item.dataset.falta = String(falta);
      if (falta && !primera) primera = item;
    });
    document.getElementById("likert-aviso").hidden = false;
    primera?.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }

  if (estado.capituloActual < estado.capitulos.length - 1) {
    estado.capituloActual += 1;
    renderCapituloLikert();
    return;
  }

  irAAbiertas();
});

function irAAbiertas() {
  estado.pantalla = "abiertas";
  guardarAvance(estado);
  renderPreguntasAbiertas();
  mostrarPantalla("abiertas");
}

// ---------------------------------------------------------------------
// Pantalla 3 — Preguntas abiertas
// ---------------------------------------------------------------------

function renderPreguntasAbiertas() {
  const contenedor = document.getElementById("abiertas-questions");
  contenedor.innerHTML = "";
  document.getElementById("abiertas-aviso").hidden = true;

  for (const pregunta of estado.preguntasAbiertas) {
    const wrapper = document.createElement("div");
    wrapper.className = "abierta-item";

    const label = document.createElement("label");
    label.setAttribute("for", `abierta-${pregunta.id}`);
    label.textContent = pregunta.texto;

    const textarea = document.createElement("textarea");
    textarea.id = `abierta-${pregunta.id}`;
    textarea.value = estado.respuestasAbiertas.get(pregunta.id) || "";
    textarea.addEventListener("input", () => {
      estado.respuestasAbiertas.set(pregunta.id, textarea.value);
      registrarCambio();
    });

    wrapper.appendChild(label);
    wrapper.appendChild(textarea);
    contenedor.appendChild(wrapper);
  }

  renderTalento();
  renderSelectorAreas();
}

// ---------------------------------------------------------------------
// Talento — lo que practica en serio. Es opcional y las preguntas de detalle
// solo aparecen si contesta que sí.
// ---------------------------------------------------------------------

const PREGUNTAS_TALENTO = [
  { clave: "tipo", titulo: "¿Practicas algún deporte o arte?", opciones: [
    ["no", "No"], ["deporte", "Un deporte"], ["arte", "Música, danza, teatro u otro arte"], ["ambos", "Las dos cosas"]] },
  { clave: "tiempo", titulo: "¿Hace cuánto?", opciones: [
    ["menos1", "Menos de 1 año"], ["1a3", "Entre 1 y 3 años"], ["mas3", "Más de 3 años"]] },
  { clave: "nivel", titulo: "¿A qué nivel?", opciones: [
    ["gusto", "Por gusto, a mi ritmo"], ["academia", "En un equipo, escuela o academia"], ["compite", "Compito o me presento en público"]] },
];

function renderTalento() {
  const contenedor = document.getElementById("talento");
  contenedor.innerHTML = "";
  const practica = estado.talento && estado.talento.tipo !== "no";

  for (const { clave, titulo, opciones } of PREGUNTAS_TALENTO) {
    if (clave !== "tipo" && !practica) break;
    const grupo = document.createElement("fieldset");
    grupo.className = "areas-grupo areas-grupo--interes";
    grupo.innerHTML = `<legend>${titulo}</legend><p class="areas-grupo__ayuda">${
      clave === "tipo" ? "Opcional. Si lo haces en serio, agregamos esas carreras a tu resultado." : ""}</p>`;
    const lista = document.createElement("div");
    lista.className = "areas-opciones";
    for (const [valor, texto] of opciones) {
      const opcion = document.createElement("label");
      opcion.className = "area-opcion";
      opcion.innerHTML = `<input type="radio" name="talento-${clave}" value="${valor}"><span class="area-opcion__texto"><strong>${texto}</strong></span>`;
      const input = opcion.querySelector("input");
      input.checked = estado.talento?.[clave] === valor;
      input.addEventListener("change", () => {
        estado.talento = clave === "tipo" && valor === "no" ? { tipo: "no" } : { ...estado.talento, [clave]: valor };
        registrarCambio();
        if (clave !== "tipo") return;
        renderTalento();
        contenedor.querySelector(`input[value="${valor}"]`)?.focus({ preventScroll: true });
      });
      lista.appendChild(opcion);
    }
    grupo.appendChild(lista);
    contenedor.appendChild(grupo);

    if (clave === "tipo" && practica) {
      const cual = document.createElement("div");
      cual.className = "abierta-item";
      cual.innerHTML = `<label for="talento-cual">¿Cuál?</label><input type="text" id="talento-cual" maxlength="80" placeholder="Por ejemplo: fútbol, guitarra">`;
      const campo = cual.querySelector("input");
      campo.value = estado.talento.cual ?? "";
      campo.addEventListener("input", () => {
        estado.talento.cual = campo.value;
        registrarCambio();
      });
      contenedor.appendChild(cual);
    }
  }
}

// ---------------------------------------------------------------------
// Pantalla 3b — Carreras que ya tiene en mente y las que no quiere.
// Se escogen de la lista de áreas (no se adivina desde el texto libre), así
// el resultado puede ponerlas arriba o quitarlas sin equivocarse.
// ---------------------------------------------------------------------

function renderSelectorAreas() {
  const contenedor = document.getElementById("areas-selector");
  if (!contenedor) return;
  contenedor.innerHTML = "";
  if (!estado.areas.length) {
    contenedor.hidden = true;
    return;
  }
  contenedor.hidden = false;

  contenedor.appendChild(
    grupoAreas({
      tipo: "interes",
      titulo: "¿Ya tienes alguna carrera en mente?",
      ayuda: `Opcional. Marca hasta ${MAX_AREAS_INTERES}. Te las mostramos de primeras en tu resultado.`,
      seleccion: estado.areasInteres,
      otra: estado.areasDescartadas,
      maximo: MAX_AREAS_INTERES,
    }),
  );
  contenedor.appendChild(
    grupoAreas({
      tipo: "descartada",
      titulo: "¿Hay alguna que definitivamente no quieras estudiar?",
      ayuda: "Opcional. No te la vamos a recomendar.",
      seleccion: estado.areasDescartadas,
      otra: estado.areasInteres,
      maximo: Infinity,
    }),
  );
}

function grupoAreas({ tipo, titulo, ayuda, seleccion, otra, maximo }) {
  const fieldset = document.createElement("fieldset");
  fieldset.className = `areas-grupo areas-grupo--${tipo}`;
  fieldset.innerHTML = `<legend>${titulo}</legend><p class="areas-grupo__ayuda">${ayuda}</p>`;

  const lista = document.createElement("div");
  lista.className = "areas-opciones";

  for (const { nombre, carreras } of estado.areas) {
    const opcion = document.createElement("label");
    opcion.className = "area-opcion";
    const ejemplos = carreras.filter((c) => c !== nombre).slice(0, 3);
    opcion.title = carreras.join(", ");

    const input = document.createElement("input");
    input.type = "checkbox";
    input.value = nombre;
    input.checked = seleccion.has(nombre);
    input.disabled = otra.has(nombre);
    input.addEventListener("change", () => {
      if (input.checked && seleccion.size >= maximo) {
        input.checked = false;
        return;
      }
      if (input.checked) seleccion.add(nombre);
      else seleccion.delete(nombre);
      registrarCambio();
      // Una misma área no puede estar en las dos listas.
      renderSelectorAreas();
      document
        .querySelector(`.areas-grupo--${tipo} input[value="${CSS.escape(nombre)}"]`)
        ?.focus({ preventScroll: true });
    });

    const texto = document.createElement("span");
    texto.className = "area-opcion__texto";
    texto.innerHTML = `<strong></strong>${ejemplos.length ? "<small></small>" : ""}`;
    texto.querySelector("strong").textContent = nombre;
    if (ejemplos.length) texto.querySelector("small").textContent = `También: ${ejemplos.join(", ")}`;

    opcion.appendChild(input);
    opcion.appendChild(texto);
    lista.appendChild(opcion);
  }

  fieldset.appendChild(lista);
  return fieldset;
}

document.getElementById("btn-abiertas-back").addEventListener("click", () => {
  estado.capituloActual = estado.capitulos.length - 1;
  renderCapituloLikert();
  mostrarPantalla("likert");
});

document.getElementById("btn-abiertas-submit").addEventListener("click", enviarTest);

async function enviarTest() {
  const todasRespondidas = estado.preguntasAbiertas.every((p) => {
    const texto = estado.respuestasAbiertas.get(p.id);
    return texto && texto.trim().length > 0;
  });

  if (!todasRespondidas) {
    document.getElementById("abiertas-aviso").hidden = false;
    return;
  }
  document.getElementById("abiertas-aviso").hidden = true;

  mostrarPantalla("cargando");
  // El id se guarda antes de enviar: si algo falla, el reintento usa el mismo.
  estado.sesionId ??= crypto.randomUUID();
  guardarAvance(estado);

  try {
    const respuestasLikert = [...estado.respuestasLikert.entries()].map(([pregunta_id, valor]) => ({
      pregunta_id,
      valor,
    }));
    const respuestasAbiertas = [...estado.respuestasAbiertas.entries()].map(([pregunta_id, respuesta]) => ({
      pregunta_id,
      respuesta,
    }));

    const datos = await completarTest({
      sesionId: estado.sesionId,
      presupuestoMax: estado.presupuesto.presupuestoMax,
      estrato: estado.presupuesto.estrato,
      sisbenGrupo: estado.presupuesto.sisbenGrupo,
      ciudadPreferida: estado.presupuesto.ciudadPreferida,
      respuestasLikert,
      preguntasLikert: estado.preguntasLikert,
      respuestasAbiertas,
      areasInteres: [...estado.areasInteres],
      areasDescartadas: [...estado.areasDescartadas],
      talento: estado.talento,
      email: estado.presupuesto.email,
    });

    renderResultado(document.getElementById("resultado-contenido"), datos);
    borrarAvance();
    mostrarPantalla("resultado");
  } catch (error) {
    mostrarError(error, enviarTest);
  }
}

// ---------------------------------------------------------------------
// Pantalla 5 — Resultado (el dibujo está en resultado.js)
// ---------------------------------------------------------------------

document.getElementById("btn-imprimir").addEventListener("click", () => window.print());

document.getElementById("btn-reiniciar").addEventListener("click", reiniciar);

function limpiarRespuestas() {
  estado.capituloActual = 0;
  estado.respuestasLikert.clear();
  estado.respuestasAbiertas.clear();
  estado.areasInteres.clear();
  estado.areasDescartadas.clear();
  estado.talento = null;
  estado.sesionId = null;
  borrarAvance();
}

function reiniciar() {
  limpiarRespuestas();
  document.getElementById("resultado-contenido").innerHTML = "";
  mostrarOpcionContinuar();
  mostrarPantalla("intro");
}

// ---------------------------------------------------------------------
// Pantalla de error — reintentar o volver al inicio, sin borrar respuestas
// ---------------------------------------------------------------------

document.getElementById("btn-error-reintentar").addEventListener("click", () => accionReintentar?.());
document.getElementById("btn-error-inicio").addEventListener("click", () => {
  mostrarOpcionContinuar();
  mostrarPantalla("intro");
});
