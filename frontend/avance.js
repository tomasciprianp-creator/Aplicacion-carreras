// avance.js
//
// Guarda el avance del test en el navegador del estudiante, para que no lo
// pierda si se recarga la página, se cierra o falla el envío.
//
// - Se queda en el dispositivo: no se manda a ninguna parte.
// - No guarda el correo.
// - Se borra al ver el resultado, al empezar de nuevo o a los 7 días (muchos
//   estudiantes comparten computador).
// - Si el navegador bloquea el almacenamiento, el test funciona igual.

const CLAVE = "avance-test-v1";
const DIAS_VIGENCIA = 7;

export function guardarAvance(estado) {
  const { email, ...presupuesto } = estado.presupuesto ?? {};
  try {
    localStorage.setItem(CLAVE, JSON.stringify({
      guardadoEn: Date.now(),
      presupuesto,
      pantalla: estado.pantalla,
      capituloActual: estado.capituloActual,
      respuestasLikert: [...estado.respuestasLikert],
      respuestasAbiertas: [...estado.respuestasAbiertas],
      areasInteres: [...estado.areasInteres],
      areasDescartadas: [...estado.areasDescartadas],
      talento: estado.talento,
      sesionId: estado.sesionId,
    }));
  } catch (error) {
    console.warn("No se pudo guardar el avance:", error);
  }
}

// Devuelve el avance guardado, o null si no hay, está vencido o está dañado.
export function leerAvance() {
  try {
    const avance = JSON.parse(localStorage.getItem(CLAVE));
    if (!avance) return null;
    const vencido = Date.now() - avance.guardadoEn > DIAS_VIGENCIA * 24 * 60 * 60 * 1000;
    const valido = avance.presupuesto && Array.isArray(avance.respuestasLikert) &&
      Array.isArray(avance.respuestasAbiertas) && avance.respuestasLikert.length > 0;
    if (vencido || !valido) {
      borrarAvance();
      return null;
    }
    return avance;
  } catch {
    borrarAvance();
    return null;
  }
}

export function borrarAvance() {
  try {
    localStorage.removeItem(CLAVE);
  } catch { /* sin almacenamiento no hay nada que borrar */ }
}
