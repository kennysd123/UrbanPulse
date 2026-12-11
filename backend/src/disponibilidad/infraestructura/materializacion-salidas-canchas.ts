import type { DatabaseSync } from "node:sqlite";
import { enEscritura } from "../../piloto/infraestructura/base-https.js";

/**
 * D-08 (ADM01): materializa en M03 la salida de las canchas retiradas o separadas cuya vigencia ya llegó.
 *
 * Una cancha está fuera de la distribución cuando figuró en alguna revisión espacial ya vigente y no figura en la
 * revisión vigente. La materialización solo desactiva (`activo = 0`): nunca borra recursos, unidades, revisiones ni
 * Reservas, y es idempotente. No depende de la sesión del propietario: la ejecuta el backend al arrancar,
 * periódicamente y antes de leer o escribir la configuración. Devuelve cuántas canchas desactivó.
 */
export type MaterializacionSalidas = (establecimientoId: string | undefined, ahora: number) => number;

export function fueraDeDistribucion(revisiones: readonly Readonly<{ desde: number; asignaciones: readonly Readonly<{ recursoId: string }>[] }>[],
  ahora: number): Set<string> {
  const aplicadas = [...revisiones].filter(r => r.desde <= ahora).sort((a, b) => a.desde - b.desde);
  const vigente = aplicadas.at(-1);
  if (!vigente) return new Set();
  const presentes = new Set(vigente.asignaciones.map(a => a.recursoId));
  const fuera = new Set<string>();
  for (const r of aplicadas) for (const a of r.asignaciones) if (!presentes.has(a.recursoId)) fuera.add(a.recursoId);
  return fuera;
}

export function crearMaterializacionSalidas(db: DatabaseSync): MaterializacionSalidas {
  const efecto = (establecimientoId: string | undefined, ahora: number): number => {
    const tabla = db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='cf01_espacio'").get();
    if (!tabla) return 0;
    const ids = establecimientoId !== undefined ? [establecimientoId]
      : db.prepare("SELECT DISTINCT establecimiento_id FROM cf01_espacio ORDER BY establecimiento_id").all().map(f => String(f.establecimiento_id));
    let desactivadas = 0;
    for (const id of ids) {
      const revisiones = db.prepare("SELECT desde, asignaciones FROM cf01_espacio WHERE establecimiento_id=? ORDER BY desde").all(id)
        .map(f => ({ desde: Number(f.desde), asignaciones: JSON.parse(String(f.asignaciones)) as { recursoId: string }[] }));
      for (const recursoId of fueraDeDistribucion(revisiones, ahora)) {
        desactivadas += Number(db.prepare("UPDATE recursos SET activo=0 WHERE establecimiento_id=? AND id=? AND activo=1")
          .run(id, recursoId).changes);
      }
    }
    return desactivadas;
  };
  return (establecimientoId, ahora) => db.isTransaction ? efecto(establecimientoId, ahora)
    : enEscritura(db, () => efecto(establecimientoId, ahora));
}
