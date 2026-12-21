// node supabase/functions/interpretar-resultado/costos.pruebas.mjs
import assert from "node:assert/strict";
import { costoParaEstudiante as costo } from "./costos.ts";
const o = (...c) => c.map((carrera_id) => ({ universidad_id: "u", carrera_id }));
const p = (e) => Object.entries(e).map(([carrera_id, c]) => ({ universidad_id: "u", carrera_id, costo: c }));
assert.deepEqual(costo("u", null, o("a", "b"), p({ a: 9, b: 5 })), { valor: 5, desde: true });
assert.deepEqual(costo("u", 7, o("a", "b"), p({ a: 9 })), { valor: 7, desde: true }); // b usa el general
assert.deepEqual(costo("u", 7, o("a"), p({ b: 1 })), { valor: 7, desde: false }); // b no se la ofrecen
assert.deepEqual(costo("u", 7, o("a", "a"), p({ a: 6 })), { valor: 6, desde: false });
assert.equal(costo("u", null, o("a"), []), null); // precio de otra ciudad: no se inventa
console.log("costos: 5 pruebas ok");
