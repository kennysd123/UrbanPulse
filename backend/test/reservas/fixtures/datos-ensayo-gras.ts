import { seleccionarBloques, type AutoridadesEnsayo, type BloqueGras, type PeticionEnsayo } from "../../../src/reservas/dominio/seleccion-gras-ensayo.js";

const unidades = { A: ["a"], B: ["b"], C: ["a", "b"], D: ["d"] } as const;
export type Cancha = keyof typeof unidades;
export const ambito = "fixture-gras";
const origen = Date.UTC(2026, 11, 4, 20);

function extremo(horas: number) {
  const civil = new Date(origen + horas * 3_600_000).toISOString();
  return { fecha: civil.slice(0, 10), hora: civil.slice(11, 16) };
}

export function peticion(recurso: string, desde = 0, cantidad = 2, actor = "actor-1", clave = "clave-1"): PeticionEnsayo {
  const bloques: BloqueGras[] = Array.from({ length: cantidad }, (_, i) => {
    const indice = i + desde;
    return { id: recurso + "-" + indice, recurso, inicio: extremo(indice), fin: extremo(indice + 1) };
  });
  return { ambito, actor, clave, recurso, bloques };
}

export function autoridad(recurso: Cancha): AutoridadesEnsayo {
  const p = peticion(recurso, 0, 12);
  return {
    ambito, recurso, cobertura: seleccionarBloques(p)!.periodo,
    inventario: ["a", "b", "d"].map(id => ({ id, ambito })),
    composiciones: [{ ambito, revision: "espacio-1", completa: true, unidades: unidades[recurso] }],
    horario: p.bloques.map((b, i) => ({ ...b, revision: i < 4 ? "horario-1" : "horario-2" })),
  };
}
