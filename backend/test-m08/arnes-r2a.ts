import assert from "node:assert/strict";
import { existsSync, writeFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import type { DatabaseSync } from "node:sqlite";
import {
  ENTORNO_M08_R2A, type AdaptadorExperimental, type ConsultaProveedor,
  type DespachoExperimental, type VinculoExperimental,
} from "../src/pagos/aplicacion/puertos.js";
import type { Evidencia } from "../src/pagos/dominio/pago.js";
import { RepositorioPagosSql } from "../src/pagos/infraestructura/repositorio-pagos-sql.js";
import { CLIENTE, conectar, DESTINO, fixture, PROPIETARIO, SERVICIO } from "./fixture.js";

type Corte = "antes_commit" | "despues_commit" | "despues_envio";

class RepositorioArnes extends RepositorioPagosSql {
  corte?: Corte;

  override escritura<T>(efecto: () => T): T {
    const resultado = super.escritura(() => {
      const datos = efecto();
      if (this.corte === "antes_commit") process.exit(41);
      return datos;
    });
    if (this.corte === "despues_commit") process.exit(42);
    return resultado;
  }
}

export function arnesR2A(db: DatabaseSync, corte?: Corte) {
  db.exec(`
    CREATE TEMP TABLE m08_r2a_arnes (activo INTEGER NOT NULL CHECK (activo = 1)) STRICT;
    INSERT INTO m08_r2a_arnes VALUES (1);
    CREATE TABLE IF NOT EXISTS m08_r2a_despachos (
      intento_id TEXT PRIMARY KEY REFERENCES m08_intentos(id),
      despacho TEXT NOT NULL CHECK (json_valid(despacho)),
      comprometido INTEGER NOT NULL DEFAULT 0 CHECK (comprometido IN (0,1))
    ) STRICT;
  `);
  const vinculo: VinculoExperimental = {
    version: "vinculo-1", propietarioId: PROPIETARIO.id, receptorId: "receptor",
    proveedor: "doble-r2a", entorno: ENTORNO_M08_R2A, identidadRemotaAcreditada: true,
    identidadSinteticaAcreditada: true, ambienteAcreditado: true, consentimientoVigente: true,
    accesoDisponible: true, autorizadoParaOperar: true, revocado: false,
  };
  const repo = new RepositorioArnes(db, () => 1710000000000, "arnes-r2a");
  repo.corte = corte;
  return { ...fixture(db, { repo, vinculoActual: id => id === PROPIETARIO.id ? vinculo : null }),
    vinculo, registro: repo.despachosExperimentales! };
}

export function observacion(despacho: DespachoExperimental, cambios: Partial<Evidencia> = {}): ConsultaProveedor {
  return { tipo: "acreditado", evidencia: {
    proveedor: despacho.vinculo.proveedor, entorno: ENTORNO_M08_R2A, eventoId: null,
    pagoId: "pago-sintetico", operacionId: despacho.operacionId, receptorId: despacho.receptorId,
    correlacion: despacho.correlacion, moneda: despacho.moneda, importeCentimos: despacho.importeCentimos,
    estado: "aprobado_verificado", ...cambios,
  } };
}

export class DobleR2A implements AdaptadorExperimental {
  emisiones: DespachoExperimental[] = [];
  consultas: DespachoExperimental[] = [];
  private senales = new WeakMap<object, { eventoId: string; pagoId: string }>();

  constructor(private readonly db: DatabaseSync,
    public resultado: (d: DespachoExperimental) => ConsultaProveedor = observacion,
    public enviar: (d: DespachoExperimental) => Promise<"recibido" | "incierto"> =
      async () => "recibido") {}

  async iniciar(despacho: DespachoExperimental) {
    assert.equal(this.db.isTransaction, false, "Emisión fuera de SQLite");
    this.emisiones.push(despacho);
    return this.enviar(despacho);
  }

  async consultar(despacho: DespachoExperimental) {
    assert.equal(this.db.isTransaction, false, "Consulta fuera de SQLite");
    this.consultas.push(despacho);
    return this.resultado(despacho);
  }

  async autenticar(senal: unknown) {
    assert.equal(this.db.isTransaction, false, "Autenticación fuera de SQLite");
    return typeof senal === "object" && senal ? this.senales.get(senal) ?? null : null;
  }

  senal(eventoId: string, pagoId = "pago-sintetico") {
    const senal = {};
    this.senales.set(senal, { eventoId, pagoId });
    return senal;
  }
}

if (process.argv[2] === "interrumpir-r2a") {
  const [, , , ruta, intentoId, archivoEfecto, corte] = process.argv;
  const db = conectar(ruta);
  const arnes = arnesR2A(db, corte as Corte);
  const doble = new DobleR2A(db, observacion, async despacho => {
    assert.equal(existsSync(archivoEfecto), false);
    writeFileSync(archivoEfecto, despacho.correlacion, { flag: "wx" });
    process.exit(43);
  });
  try {
    await arnes.pagos.emitirDespacho(CLIENTE, intentoId, doble);
    throw new Error("El proceso de prueba debía interrumpirse");
  } finally {
    db.close();
  }
}

if (process.argv[2] === "competir-r2a") {
  const [, , , ruta, intentoId, barrera, etiqueta, operacion] = process.argv;
  const db = conectar(ruta);
  try {
    const { pagos } = arnesR2A(db);
    writeFileSync(barrera + etiqueta, "listo");
    const limite = Date.now() + 10_000;
    while (!existsSync(barrera)) {
      assert.ok(Date.now() < limite, "Venció la barrera de concurrencia");
      await setTimeout(10);
    }
    if (operacion === "aplicar") {
      console.log(pagos.aplicar(SERVICIO, etiqueta, intentoId, DESTINO).id);
    } else {
      const doble = new DobleR2A(db);
      try {
        await pagos.emitirDespacho(CLIENTE, intentoId, doble);
        assert.equal(doble.emisiones.length, 1);
        console.log("ganador");
      } catch (error) {
        assert.match(String(error), /conflicto/u);
        assert.equal(doble.emisiones.length, 0);
        console.log("colision");
      }
    }
  } finally {
    db.close();
  }
}
