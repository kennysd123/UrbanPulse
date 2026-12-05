import { createHash, randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { TestContext } from "node:test";
import { GestionPagos } from "../src/pagos/aplicacion/gestion-pagos.js";
import type { AutoridadesPagos, ContextoEconomico, Permiso, Principal,
  RepositorioPagos, VinculoExperimental } from "../src/pagos/aplicacion/puertos.js";
import type { Evidencia, Intento, Sujeto } from "../src/pagos/dominio/pago.js";
import { prepararEsquemaPagos } from "../src/pagos/infraestructura/esquema-pagos.js";
import { RepositorioPagosSql } from "../src/pagos/infraestructura/repositorio-pagos-sql.js";

export const SUJETO: Sujeto = { autoridad: "M05", procesoId: "proceso-gras" };
export const CLIENTE: Principal = { id: "cliente", rol: "cliente" };
export const PROPIETARIO: Principal = { id: "propietario", rol: "propietario" };
export const AJENO: Principal = { id: "ajeno", rol: "cliente" };
export const SERVICIO: Principal = { id: "servicio", rol: "servicio" };
export const DESTINO = "destino-acreditado";

export function conectar(ruta: string, timeout = 5000) {
  return new DatabaseSync(ruta, { enableForeignKeyConstraints: true, timeout });
}

export function fixture(db: DatabaseSync, opciones?: {
  repo: RepositorioPagos;
  vinculoActual: (propietarioId: string) => VinculoExperimental | null;
}) {
  const condiciones: ContextoEconomico = {
    modalidad: "gras", clienteId: CLIENTE.id, propietarioId: PROPIETARIO.id, receptorId: "receptor",
    recursoId: "cancha", version: "v1", moneda: "PEN", totalCentimos: 10_000,
    politica: { modo: "eleccion", adelanto: { tipo: "fijo", centimos: 2500 } },
    aceptacionInterna: false,
  };
  const revocados = new Set<string>();
  const estado = {
    contexto: condiciones as ContextoEconomico | null,
    destinos: new Set([DESTINO]),
    denegados: new Set<Permiso>(),
  };
  const autoridades: AutoridadesPagos<Principal> = {
    identificar: credencial => revocados.has(credencial.id) ? null : credencial,
    permite: (_principal, accion) => !estado.denegados.has(accion),
    condiciones: () => estado.contexto,
    acreditaDestino: (_s, destino) => estado.destinos.has(destino),
  };
  const ahora = () => 1710000000000;
  const repo = opciones?.repo ?? new RepositorioPagosSql(db, ahora);
  const pagos = new GestionPagos(repo, autoridades, randomUUID, ahora,
    entrada => createHash("sha256").update(entrada).digest("hex"), opciones?.vinculoActual);
  return { pagos, estado, revocados };
}

export function baseTemporal(t: TestContext, preparar = true) {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-m08-"));
  const ruta = join(dir, "prueba.sqlite");
  const conexiones: DatabaseSync[] = [];
  const abrirConexion = () => {
    const conexion = conectar(ruta);
    conexiones.push(conexion);
    return conexion;
  };
  let db: DatabaseSync | undefined;
  t.after(() => {
    for (const conexion of conexiones) {
      if (conexion.isOpen) conexion.close();
    }
    rmSync(dir, { recursive: true, force: true });
  });
  if (preparar) {
    db = abrirConexion();
    prepararEsquemaPagos(db);
  }
  return { ruta, abrirConexion, get db() {
    if (!db) throw new Error("Base sin inicializar");
    return db;
  } };
}

export function evidencia(i: Intento, cambios: Partial<Evidencia> = {}): Evidencia {
  return {
    proveedor: "doble", entorno: "prueba", eventoId: "evento-1", pagoId: "pago-1",
    correlacion: i.correlacion, estado: "aprobado_verificado", operacionId: i.operacionId,
    receptorId: "receptor", importeCentimos: 2500, moneda: "PEN", ...cambios,
  };
}
