// costos.ts
//
// Qué precio le corresponde a una universidad para este estudiante. Es la
// misma regla de clasificarUniversidades (frontend/test-engine.js): entre las
// carreras recomendadas que la universidad ofrece en la ciudad escogida, la más
// barata. Así la IA nunca cita una cifra distinta de la que ve el estudiante.

export interface FilaOferta { universidad_id: string; carrera_id: string }
export interface FilaPrecio { universidad_id: string; carrera_id: string; costo: number | string }

// costoGeneral: el precio único de la universidad, o null si no aplica (por
// ejemplo, porque es el de la sede de otra ciudad).
export function costoParaEstudiante(
  universidadId: string,
  costoGeneral: number | null,
  oferta: FilaOferta[],
  precios: FilaPrecio[],
): { valor: number; desde: boolean } | null {
  const propios = new Map(
    precios.filter((p) => p.universidad_id === universidadId).map((p) => [p.carrera_id, Number(p.costo)]),
  );
  const carreras = new Set(oferta.filter((o) => o.universidad_id === universidadId).map((o) => o.carrera_id));
  const valores = new Set<number>();
  for (const carrera of carreras) {
    const valor = propios.get(carrera) ?? costoGeneral;
    if (valor != null) valores.add(valor);
  }
  if (valores.size === 0) return costoGeneral == null ? null : { valor: costoGeneral, desde: false };
  return { valor: Math.min(...valores), desde: valores.size > 1 };
}
