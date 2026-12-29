// resultado.js
//
// Dibuja la pantalla de resultado. Separa lo que se calcula con las
// respuestas (sin IA) de lo que escribe la IA, para que el estudiante vea
// cuál es cuál.
//
// `datos` viene de completarTest (test-engine.js):
//   perfil           → { puntajes: [{ dimension, suma, puntaje }], destacadas: [nombres] }
//   resultado        → lo que devuelve la Edge Function: resumen_perfil,
//                      explicacion_areas, nota_respuestas_no_conectadas,
//                      disclaimer y fuente ("ia" o "fallback").
//   carrerasPorArea  → [{ area, carreras: [nombres] }]
//   universidades    → { dentro, encima, publicas }
//   becas            → { generales, porUniversidad }
//   pedidas          → [{ area, enPerfil, carreras }] las que el estudiante marcó
//   quitadas         → áreas que habrían salido pero dijo que no quiere

const DESCRIPCION_DIMENSION = {
  "Analítico": "Te gusta entender cómo funcionan las cosas, con números y lógica.",
  "Técnico": "Te gusta trabajar con herramientas, máquinas o tecnología y ver algo funcionar.",
  "Social": "Te gusta ayudar, enseñar o trabajar con otras personas.",
  "Creativo": "Te gusta crear cosas nuevas: ideas, diseños, historias o formas de hacer algo.",
  "Organizacional": "Te gusta planear, ordenar y que las cosas salgan como se decidieron.",
  "Investigativo": "Te gusta preguntar por qué, buscar información y llegar al fondo de un tema.",
};

const AVISO_FIJO =
  "Esta es una herramienta de orientación inicial, no un test psicométrico certificado. " +
  "Confirma siempre los costos y las ayudas en la página oficial de cada universidad.";

const formatoPesos = (valor) => "$" + Number(valor).toLocaleString("es-CO");

export function renderResultado(contenedor, { perfil, resultado, carrerasPorArea, universidades, becas, pedidas = [], quitadas = [] }) {
  contenedor.innerHTML = "";
  const destacadas = perfil?.destacadas ?? [];

  // 0. Encabezado con las dimensiones más fuertes.
  const hero = document.createElement("div");
  hero.className = "resultado-hero";
  hero.innerHTML = `
    <p class="eyebrow">Tu resultado</p>
    <h2>Tu perfil es ${destacadas.map(escapeHtml).join(" + ") || "—"}</h2>
    <div class="resultado-hero__chips">${destacadas.map((d) => `<span>${escapeHtml(d)}</span>`).join("")}</div>`;
  contenedor.appendChild(hero);

  // 0b. Aviso si respondió casi igual en todo el test: el perfil no es
  // confiable y conviene repetirlo antes de tomar en serio las áreas.
  if (perfil?.esRespuestaPlana) {
    const aviso = document.createElement("p");
    aviso.className = "nota nota--clave";
    aviso.innerHTML =
      "<strong>Tus respuestas fueron muy parecidas entre sí</strong>, así que el test no logra ver qué te atrae más. " +
      "Te recomendamos repetirlo respondiendo con más contraste: usa el 1 y el 2 para lo que no te gusta y el 5 solo para lo que de verdad te encanta.";
    contenedor.appendChild(aviso);
  }

  // 0c. Las carreras que el estudiante pidió, de primeras.
  if (pedidas.length) {
    const pedidasHtml = pedidas
      .map(({ area, enPerfil, porTalento, sinMedir, carreras }) => `
        <div class="area-carreras">
          <div class="pedida__head">
            <span class="chip">${escapeHtml(area)}</span>
            <span class="pedida__ajuste pedida__ajuste--${enPerfil ? "si" : "no"}">${enPerfil ? "Va con tu perfil" : porTalento ? "Por lo que practicas" : sinMedir ? "El test no mide lo deportivo" : "Tu perfil apunta a otras áreas"}</span>
          </div>
          ${carreras.length ? `<div class="carreras-tags">${carreras.map((c) => `<span>${escapeHtml(c)}</span>`).join("")}</div>` : ""}
        </div>`)
      .join("");
    const algunaFuera = pedidas.some((p) => !p.enPerfil && !p.porTalento && !p.sinMedir);
    const notaTalento = pedidas.some((p) => p.porTalento)
      ? `<p class="nota">Vivir de un deporte o de un arte es difícil y no depende solo del talento. Estas carreras también llevan a enseñar, entrenar, producir o administrar.</p>`
      : "";
    const notaFuera = algunaFuera
      ? `<p class="nota">Que una carrera no salga de tus respuestas no significa que no puedas estudiarla. Solo quiere decir que lo que contestaste se parece más a otras áreas. Si te llama la atención, averigua el plan de estudios y habla con alguien que la esté estudiando.</p>`
      : "";
    contenedor.appendChild(
      bloque({
        titulo: pedidas.every((p) => p.porTalento) ? "Carreras por lo que practicas" : pedidas.length === 1 ? "La carrera que tienes en mente" : "Las carreras que tienes en mente",
        badge: ["calc", "Sin IA"],
        sub: "Salen de lo que marcaste y de lo que practicas. Aquí ves si van con tu perfil.",
        html: pedidasHtml + notaTalento + notaFuera,
      }),
    );
  }

  // 1. Perfil calculado con las respuestas (sin IA).
  if (perfil?.puntajes?.length) {
    const barras = perfil.puntajes
      .map(({ dimension, puntaje }) => {
        const esDestacada = destacadas.includes(dimension);
        const valor = Math.round(puntaje);
        return `
          <div class="dim" data-destacada="${esDestacada}">
            <div class="dim__top">
              <span class="dim__nombre">${escapeHtml(dimension)}</span>
              <span class="dim__valor">${valor} / 100</span>
            </div>
            <div class="dim__bar"><div class="dim__fill" style="width:${Math.max(valor, 2)}%"></div></div>
            ${esDestacada && DESCRIPCION_DIMENSION[dimension] ? `<p class="dim__desc">${DESCRIPCION_DIMENSION[dimension]}</p>` : ""}
          </div>`;
      })
      .join("");
    contenedor.appendChild(
      bloque({
        titulo: "Tu perfil",
        badge: ["calc", "Sin IA"],
        sub: "Calculado directamente con tus 42 respuestas. Las marcadas con ★ son las que definen tus áreas.",
        html: `<div class="dim-list">${barras}</div>`,
      }),
    );
  }

  // 2. Interpretación de la IA, en su propia sección.
  if (resultado?.fuente === "ia") {
    const nota = resultado.nota_respuestas_no_conectadas
      ? `<p class="nota">${escapeHtml(resultado.nota_respuestas_no_conectadas)}</p>`
      : "";
    contenedor.appendChild(
      bloque({
        titulo: "Lo que vemos en tus respuestas",
        badge: ["ia", "Con IA"],
        sub: "Escrito por inteligencia artificial a partir de tu perfil y tus respuestas abiertas.",
        html:
          (resultado.resumen_perfil ? `<p>${escapeHtml(resultado.resumen_perfil)}</p>` : "") +
          (resultado.explicacion_areas ? `<p>${escapeHtml(resultado.explicacion_areas)}</p>` : "") +
          nota,
        extraClase: "resultado-bloque--ia",
      }),
    );
  }

  // 3. Áreas y carreras.
  const notaQuitadas = quitadas.length
    ? `<p class="nota">No incluimos ${escapeHtml(listaNatural(quitadas))} porque marcaste que no ${quitadas.length === 1 ? "la" : "las"} quieres estudiar.</p>`
    : "";
  if (!carrerasPorArea?.length && quitadas.length) {
    contenedor.appendChild(
      bloque({
        titulo: "Áreas y carreras para ti",
        badge: ["calc", "Sin IA"],
        sub: "Salen de cruzar tus dimensiones más fuertes con nuestra lista de 76 carreras.",
        html: `<p>Todas las áreas que salían de tus respuestas las marcaste como que no te interesan. Prueba hacer el test otra vez respondiendo con más contraste.</p>${notaQuitadas}`,
      }),
    );
  }
  if (carrerasPorArea?.length) {
    const areasHtml = carrerasPorArea
      .map(({ area, carreras }) => `
        <div class="area-carreras">
          <span class="chip">${escapeHtml(area)}</span>
          ${carreras.length ? `<div class="carreras-tags">${carreras.map((c) => `<span>${escapeHtml(c)}</span>`).join("")}</div>` : ""}
        </div>`)
      .join("");
    contenedor.appendChild(
      bloque({
        titulo: "Áreas y carreras para ti",
        badge: ["calc", "Sin IA"],
        sub: "Salen de cruzar tus dimensiones más fuertes con nuestra lista de 76 carreras.",
        html: areasHtml + notaQuitadas,
      }),
    );
  }

  // 4. Universidades: filtro por carrera y tres grupos.
  const bloqueUni = bloque({
    titulo: "Universidades",
    badge: ["calc", "Sin IA"],
    sub: "Solo las que ofrecen tus carreras en la ciudad que escogiste, de la más barata a la más cara. Toca una para ver el detalle.",
    html: "",
  });
  dibujarUniversidades(bloqueUni, universidades ?? {});
  contenedor.appendChild(bloqueUni);

  // 5. Becas y créditos para llegar a las que no caben en el presupuesto.
  const generales = becas?.generales ?? [];
  const porUniversidad = becas?.porUniversidad ?? [];
  if (generales.length || porUniversidad.length) {
    let becasHtml = `<p class="nota nota--clave">Casi todas dependen de tu puntaje en el <strong>Saber 11</strong>, que presentas en grado 11. Prepararlo bien es lo que más puertas abre.</p>`;
    if (porUniversidad.length) {
      becasHtml += `<p class="becas-subtitulo">De cada universidad</p>` + porUniversidad.map(tarjetaBeca).join("");
    }
    if (generales.length) {
      becasHtml += `<p class="becas-subtitulo">Para varias universidades</p>` + generales.map(tarjetaBeca).join("");
    }
    contenedor.appendChild(
      bloque({
        titulo: "Becas para llegar más lejos",
        badge: ["calc", "Sin IA"],
        sub: "Ayudas para universidades que hoy se salen de tu presupuesto. Las fechas cambian cada año: confírmalas en la fuente.",
        html: becasHtml,
      }),
    );
  }

  // 6. Aviso final: el de la IA si lo hay; si no, uno fijo.
  const aviso = document.createElement("p");
  aviso.className = "disclaimer";
  aviso.textContent = resultado?.fuente === "ia" && resultado.disclaimer ? resultado.disclaimer : AVISO_FIJO;
  contenedor.appendChild(aviso);
}

const ETIQUETA_TIPO = { beca: "Beca", credito: "Crédito", beca_con_compromiso: "Beca con compromiso" };

function tarjetaBeca(b) {
  const fila = (etiqueta, texto) => `<div class="beca__fila"><span>${etiqueta}</span><p>${escapeHtml(texto)}</p></div>`;
  return `
    <div class="beca">
      <div class="beca__head">
        <div>
          ${b.universidad ? `<p class="beca__uni">${escapeHtml(b.universidad)}</p>` : ""}
          <p class="beca__nombre">${escapeHtml(b.nombre)}</p>
        </div>
        <span class="beca__tipo beca__tipo--${escapeHtml(b.tipo)}">${escapeHtml(ETIQUETA_TIPO[b.tipo] ?? "Ayuda")}</span>
      </div>
      <p class="beca__cobertura">${escapeHtml(b.cobertura)}</p>
      <details class="beca__detalle">
        <summary>Cómo acceder</summary>
        ${fila("Para quién", b.paraQuien)}
        ${fila("Cómo", b.comoAcceder)}
        ${fila("Cuándo", b.cuando)}
        <a class="beca__fuente" href="${escapeHtml(b.fuente)}" target="_blank" rel="noopener">${b.verificada ? "Ver fuente oficial" : "Ver fuente (confirma los datos)"} ↗</a>
      </details>
    </div>`;
}

const enMillones = (n) => `$${(n / 1e6).toLocaleString("es-CO", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`;
const rango = ([a, b], f = String) => (a === b ? f(a) : `${f(a)} a ${f(b)}`);

const VISIBLES = 4; // tarjetas por grupo antes de "Ver más"

// Las mismas universidades, vistas desde UNA carrera: solo las que la ofrecen,
// ubicadas y ordenadas por el precio de esa carrera, no por el de la más barata.
export function universidadesParaCarrera({ dentro = [], encima = [], publicas = [], presupuestoMax, limiteEncima }, carrera) {
  const r = { dentro: [], encima: [], fuera: [], sinPrecio: [], publicas: [] };
  for (const u of [...dentro, ...encima]) {
    const c = u.costosPorCarrera.find((x) => x.nombre === carrera);
    if (!c) continue;
    const item = { ...u, carrera: c };
    if (c.semestre == null) r.sinPrecio.push(item);
    else if (c.semestre <= presupuestoMax) r.dentro.push(item);
    else if (c.semestre <= limiteEncima) r.encima.push(item);
    else r.fuera.push(item);
  }
  for (const g of [r.dentro, r.encima, r.fuera]) g.sort((a, b) => a.carrera.semestre - b.carrera.semestre);
  r.publicas = publicas.filter((u) => u.carreras.includes(carrera));
  return r;
}

function dibujarUniversidades(el, universidades) {
  const { dentro = [], encima = [], publicas = [] } = universidades;
  const todas = [...dentro, ...encima, ...publicas];
  const cuerpo = document.createElement("div");
  if (!todas.length) {
    cuerpo.innerHTML = "<p>Todavía no tenemos universidades con precio en tu ciudad que ofrezcan estas carreras. Estamos agregando más; mientras tanto, puedes repetir el test escogiendo una ciudad cercana.</p>";
    el.appendChild(cuerpo);
    return;
  }

  const carreras = [...new Set(todas.flatMap((u) => u.carreras))].sort((a, b) => a.localeCompare(b, "es"));
  if (carreras.length > 1) {
    const filtro = document.createElement("div");
    filtro.className = "field uni-filtro";
    filtro.innerHTML = `
      <label for="uni-carrera">¿Qué carrera quieres comparar?</label>
      <select id="uni-carrera">
        <option value="">Todas mis carreras</option>
        ${carreras.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("")}
      </select>`;
    filtro.querySelector("select").addEventListener("change", (ev) => {
      cuerpo.innerHTML = gruposHtml(universidades, ev.target.value);
    });
    el.appendChild(filtro);
  }
  cuerpo.innerHTML = gruposHtml(universidades, "");
  el.appendChild(cuerpo);
}

function gruposHtml(universidades, carrera) {
  const g = carrera
    ? universidadesParaCarrera(universidades, carrera)
    : { dentro: [], encima: [], publicas: [], ...universidades, fuera: [], sinPrecio: [] };
  const hayPrivadas = g.dentro.length + g.encima.length + g.fuera.length + g.sinPrecio.length > 0;
  let html = "";

  if (g.dentro.length || !carrera || hayPrivadas) {
    html += grupoUniversidades("dentro", "Dentro de tu presupuesto", g.dentro,
      g.dentro.length ? "" : `<p class="universidad-card__meta">Ninguna universidad privada de la lista cabe en tu presupuesto${carrera ? " con esta carrera" : ""}. Mira los otros grupos.</p>`);
  }
  if (g.encima.length) {
    html += grupoUniversidades("encima", "Un poco por encima", g.encima,
      `<p class="nota">Pueden ser alcanzables con un crédito educativo (por ejemplo, ICETEX) o con la financiación de cada universidad. Pregunta antes de descartarlas.</p>`);
  }
  if (g.sinPrecio.length) html += grupoUniversidades("sinprecio", "Precio de esta carrera por confirmar", g.sinPrecio);
  if (g.fuera.length) html += grupoUniversidades("fuera", "Se salen de tu presupuesto", g.fuera);

  if (g.publicas.length) {
    const nota = g.publicas.some((u) => u.califica)
      ? `<p class="nota">Con tu estrato o grupo de Sisbén entras a Matrícula Cero: no pagas matrícula. Lo difícil es el cupo, porque el examen de admisión es exigente.</p>`
      : `<p class="nota">La Matrícula Cero cubre estratos 1 a 3 y Sisbén A a C. Con tus datos no aplica, pero una pública suele costar mucho menos que una privada.</p>`;
    html += grupoUniversidades("publica", "Universidades públicas", g.publicas, nota);
  }
  if (hayPrivadas) {
    html += `
      <details class="nota uni-notas">
        <summary>Qué incluyen los precios y cómo pedir descuentos</summary>
        <p>Es solo la matrícula, a precios de hoy. Suele subir cada año, y faltan transporte, comida y materiales.</p>
        <p>Los descuentos no están incluidos. Antes de matricularte pregunta si te toca alguno: muchas privadas rebajan una parte si un hermano ya estudia ahí, si tu papá o tu mamá es egresado, o si tu familia está en una caja de compensación con convenio. Hay que pedirlo; no se aplica solo.</p>
      </details>`;
  }
  return html;
}

function grupoUniversidades(tipo, titulo, lista, pie = "") {
  const tarjetas = lista.map(tarjetaUniversidad);
  // Si solo sobra una, se muestra: esconderla no ahorra espacio.
  const corte = tarjetas.length > VISIBLES + 1 ? VISIBLES : tarjetas.length;
  const resto = tarjetas.slice(corte);
  return `
    <div class="uni-grupo">
      <p class="uni-grupo__titulo"><span class="dot dot--${tipo}"></span>${escapeHtml(titulo)} <span class="count">${lista.length}</span></p>
      ${tarjetas.slice(0, corte).join("")}
      ${resto.length ? `<details class="uni-mas"><summary>Ver ${resto.length} más</summary>${resto.join("")}</details>` : ""}
      ${pie}
    </div>`;
}

// Cerrada: nombre, lugar y precio. Abierta: el detalle de cada carrera.
function tarjetaUniversidad(u) {
  const c = u.carrera;
  let precio, unidad = "por semestre";
  if (!u.costosPorCarrera) {
    precio = u.califica ? "Gratis" : "Según ingresos";
    unidad = u.califica ? "con Matrícula Cero" : "de tu familia";
  } else if (c) {
    precio = c.semestre == null ? "Por confirmar" : formatoPesos(c.semestre);
    if (c.semestre == null) unidad = "";
  } else {
    precio = `${u.desde ? "desde " : ""}${formatoPesos(u.costo)}`;
  }
  const n = u.carreras.length;
  const lugar = u.municipio || u.ciudad || "";
  const meta = c
    ? [lugar, c.semestres && `${rango(c.semestres)} semestres`, c.total && `${rango(c.total, enMillones)} millones en total`]
    : [lugar, `${n} ${n === 1 ? "carrera tuya" : "de tus carreras"}`, u.porcentajeEncima && `${u.porcentajeEncima}% sobre tu presupuesto`];
  const porConfirmar = c ? c.verificada === false : !u.verificada;
  const detalle = u.costosPorCarrera
    ? `<ul class="costo-carreras">${u.costosPorCarrera.map(filaCarrera).join("")}</ul>`
    : `<p class="universidad-card__carreras">Ofrece: ${escapeHtml(u.carreras.join(", "))}</p>`;
  return `
    <details class="universidad-card">
      <summary>
        <span class="universidad-card__nombre">${escapeHtml(u.nombre)}</span>
        <span class="universidad-card__precio"><strong>${escapeHtml(precio)}</strong>${unidad ? `<small>${unidad}</small>` : ""}</span>
        <span class="universidad-card__meta">${escapeHtml(meta.filter(Boolean).join(" · "))}</span>
      </summary>
      ${porConfirmar ? `<p class="universidad-card__confirmar">Precio por confirmar en la página de la universidad</p>` : ""}
      ${detalle}
    </details>`;
}

// Sin precio propio o sin duración no se inventa un total: se dice qué falta.
function filaCarrera(c) {
  const datos = c.semestre == null
    ? "Precio de esta carrera por confirmar"
    : `${formatoPesos(c.semestre)} por semestre · ${c.semestres ? `${rango(c.semestres)} semestres` : "duración por confirmar"}`;
  return `
    <li class="costo-carrera">
      <span class="costo-carrera__nombre">${escapeHtml(c.nombre)}</span>
      ${c.total ? `<strong class="costo-carrera__total">${rango(c.total, enMillones)} millones</strong>` : ""}
      <span class="costo-carrera__datos">${datos}${c.verificada === false ? " · cifra por confirmar" : ""}</span>
      ${c.excede ? `<span class="costo-carrera__excede">Pasa tu presupuesto por semestre</span>` : ""}
    </li>`;
}

// Al imprimir o guardar en PDF se abre todo, y después queda como estaba.
if (typeof window !== "undefined") {
  let abiertas = [];
  window.addEventListener("beforeprint", () => {
    abiertas = [...document.querySelectorAll("#resultado-contenido details:not([open])")];
    abiertas.forEach((d) => { d.open = true; });
  });
  window.addEventListener("afterprint", () => abiertas.forEach((d) => { d.open = false; }));
}

function bloque({ titulo, badge, sub, html, extraClase = "" }) {
  const el = document.createElement("div");
  el.className = `resultado-bloque ${extraClase}`.trim();
  const [tipo, texto] = badge;
  el.innerHTML = `
    <div class="resultado-bloque__head">
      <h3>${escapeHtml(titulo)}</h3>
      <span class="badge badge--${tipo}">${escapeHtml(texto)}</span>
    </div>
    <p class="resultado-bloque__sub">${escapeHtml(sub)}</p>
    ${html}`;
  return el;
}

function listaNatural(items) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} y ${items[items.length - 1]}`;
}

function escapeHtml(texto) {
  const div = document.createElement("div");
  div.textContent = texto ?? "";
  return div.innerHTML;
}
