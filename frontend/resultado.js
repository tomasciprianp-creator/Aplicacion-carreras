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
      .map(({ area, enPerfil, carreras }) => `
        <div class="area-carreras">
          <div class="pedida__head">
            <span class="chip">${escapeHtml(area)}</span>
            <span class="pedida__ajuste pedida__ajuste--${enPerfil ? "si" : "no"}">${enPerfil ? "Va con tu perfil" : "Tu perfil apunta a otras áreas"}</span>
          </div>
          ${carreras.length ? `<div class="carreras-tags">${carreras.map((c) => `<span>${escapeHtml(c)}</span>`).join("")}</div>` : ""}
        </div>`)
      .join("");
    const algunaFuera = pedidas.some((p) => !p.enPerfil);
    const notaFuera = algunaFuera
      ? `<p class="nota">Que una carrera no salga de tus respuestas no significa que no puedas estudiarla. Solo quiere decir que lo que contestaste se parece más a otras áreas. Si te llama la atención, averigua el plan de estudios y habla con alguien que la esté estudiando.</p>`
      : "";
    contenedor.appendChild(
      bloque({
        titulo: pedidas.length === 1 ? "La carrera que tienes en mente" : "Las carreras que tienes en mente",
        badge: ["calc", "Sin IA"],
        sub: "Las marcaste al final del test. Aquí ves si van con lo que respondiste.",
        html: pedidasHtml + notaFuera,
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
        sub: "Salen de cruzar tus dimensiones más fuertes con nuestra lista de 55 carreras.",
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
        sub: "Salen de cruzar tus dimensiones más fuertes con nuestra lista de 55 carreras.",
        html: areasHtml + notaQuitadas,
      }),
    );
  }

  // 4. Universidades en tres grupos.
  const { dentro = [], encima = [], publicas = [] } = universidades ?? {};
  let uniHtml = "";

  if (!dentro.length && !encima.length && !publicas.length) {
    uniHtml = "<p>Todavía no tenemos universidades con precio en tu ciudad que ofrezcan estas carreras. Estamos agregando más; mientras tanto, puedes repetir el test escogiendo una ciudad cercana.</p>";
  } else {
    uniHtml += grupoUniversidades(
      "dentro",
      "Dentro de tu presupuesto",
      dentro,
      (u) => `${u.desde ? "desde " : ""}${formatoPesos(u.costo)} por semestre`,
      dentro.length ? "" : `<p class="universidad-card__meta">Ninguna universidad privada de la lista cabe en tu presupuesto. Mira los otros grupos.</p>`,
    );

    if (encima.length) {
      uniHtml += grupoUniversidades(
        "encima",
        "Un poco por encima",
        encima,
        (u) => `${u.desde ? "desde " : ""}${formatoPesos(u.costo)} por semestre · ${u.porcentajeEncima}% más de lo que pusiste`,
        `<p class="nota">Pueden ser alcanzables con un crédito educativo (por ejemplo, ICETEX) o con la financiación de cada universidad. Pregunta antes de descartarlas.</p>`,
      );
    }

    if (dentro.length || encima.length) {
      uniHtml += `<p class="nota">Estos precios no incluyen descuentos. Antes de matricularte pregunta si te toca alguno: muchas privadas rebajan una parte si un hermano ya estudia ahí, si tu papá o tu mamá es egresado, o si tu familia está en una caja de compensación con convenio. Hay que pedirlo; no se aplica solo.</p>`;
    }

    if (publicas.length) {
      const califica = publicas.some((u) => u.califica);
      const detalle = califica ? "Gratis para ti con Matrícula Cero" : "Matrícula según los ingresos de tu familia";
      const notaPublicas = califica
        ? `<p class="nota">Con tu estrato o grupo de Sisbén entras a Matrícula Cero: no pagas matrícula. Lo difícil es el cupo, porque el examen de admisión es exigente.</p>`
        : `<p class="nota">La Matrícula Cero cubre estratos 1 a 3 y Sisbén A a C. Con tus datos no aplica, pero una pública suele costar mucho menos que una privada.</p>`;
      uniHtml += grupoUniversidades("publica", "Universidades públicas", publicas, () => detalle, notaPublicas);
    }
  }

  contenedor.appendChild(
    bloque({
      titulo: "Universidades",
      badge: ["calc", "Sin IA"],
      sub: "Solo las que ofrecen tus carreras en la ciudad que escogiste, filtradas con tu presupuesto. El precio es el de la carrera más barata de las que ofrece.",
      html: uniHtml,
    }),
  );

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

// Lo que cuesta la carrera completa, carrera por carrera. Sin precio propio o
// sin duración no se inventa un total: se dice qué falta.
function costoTotalHtml(u) {
  const filas = u.costosPorCarrera;
  if (!filas.some((c) => c.total)) {
    return `<p class="universidad-card__confirmar">No calculamos el total de la carrera: nos falta su precio exacto o su duración.</p>`;
  }
  const items = filas
    .map((c) => {
      const datos = c.semestre == null
        ? "Precio de esta carrera por confirmar"
        : `${formatoPesos(c.semestre)} por semestre · ${c.semestres ? `${rango(c.semestres)} semestres` : "duración por confirmar"}`;
      const excede = c.excede ? `<span class="costo-carrera__excede">Pasa tu presupuesto por semestre</span>` : "";
      return `
        <li class="costo-carrera">
          <span class="costo-carrera__nombre">${escapeHtml(c.nombre)}</span>
          ${c.total ? `<strong class="costo-carrera__total">${rango(c.total, enMillones)} millones</strong>` : ""}
          <span class="costo-carrera__datos">${datos}${c.verificada === false ? " · cifra por confirmar" : ""}</span>
          ${excede}
        </li>`;
    })
    .join("");
  return `
    <details class="beca__detalle">
      <summary>Cuánto cuesta la carrera completa</summary>
      <ul class="costo-carreras">${items}</ul>
      <p class="universidad-card__confirmar">Solo matrícula, a precios de hoy. Suele subir cada año, y faltan transporte, comida y materiales.</p>
    </details>`;
}

function grupoUniversidades(tipo, titulo, lista, detalle, pie = "") {
  const tarjetas = lista
    .map((u) => `
      <div class="universidad-card">
        <p class="universidad-card__nombre">${escapeHtml(u.nombre)}</p>
        <p class="universidad-card__meta">${escapeHtml(u.municipio || u.ciudad || "")} · ${escapeHtml(detalle(u))}</p>
        ${u.carreras?.length ? `<p class="universidad-card__carreras">Ofrece: ${escapeHtml(u.carreras.join(", "))}</p>` : ""}
        ${u.verificada ? "" : `<p class="universidad-card__confirmar">Cifra por confirmar en la página de la universidad</p>`}
        ${u.costosPorCarrera ? costoTotalHtml(u) : ""}
      </div>`)
    .join("");
  return `
    <div class="uni-grupo">
      <p class="uni-grupo__titulo"><span class="dot dot--${tipo}"></span>${escapeHtml(titulo)} <span class="count">${lista.length}</span></p>
      ${tarjetas}${pie}
    </div>`;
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
