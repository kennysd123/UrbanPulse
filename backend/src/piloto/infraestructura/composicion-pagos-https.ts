import { randomUUID } from "node:crypto";
import type { IncomingMessage } from "node:http";
import { DatabaseSync } from "node:sqlite";
import type { RepositorioEstablecimientosHttps } from "../../establecimientos/infraestructura/repositorio-establecimientos-https.js";
import { clavesCustodiaDesdeTexto } from "../../pagos/infraestructura/seguridad-preferencias.js";
import type { DependenciasPreferencias } from "../../pagos/infraestructura/composicion-preferencias.js";
import { componerPreferenciasMp, PUERTAS_CERRADAS } from "../../pagos/infraestructura/composicion-preferencias.js";
import type { ConsultaProveedor, ProveedorPagos, ReferenciaProveedor } from "../../pagos/aplicacion/puertos.js";
import type { componerInicioComercialGras } from "../../reservas/infraestructura/composicion-inicio-gras.js";
import { DESAFIO_SESION, leerToken } from "../../usuarios/presentacion/http-usuarios.js";

const AMBIENTE_DEMO = { proveedor: "urbanpulse-demostracion", entorno: "demostracion-m08" } as const;

type InicioGras = ReturnType<typeof componerInicioComercialGras>;
type Actor = NonNullable<Awaited<ReturnType<InicioGras["autenticarActor"]>>>;
type ModoPagos = "deshabilitado" | "demostracion" | "sandbox";

export function entornoPagos(valor = "deshabilitado"): ModoPagos {
  if (valor === "deshabilitado" || valor === "demostracion" || valor === "sandbox") return valor;
  throw new Error("Modo financiero no disponible");
}

export function proveedorDemostracion(rutaBase: string) {
  const db = new DatabaseSync(rutaBase + ".pagos-demostracion.sqlite", { timeout: 1000 });
  db.exec(`CREATE TABLE IF NOT EXISTS emision_demostracion (
    intento TEXT PRIMARY KEY, referencia TEXT NOT NULL
  ) STRICT`);
  const buscar = db.prepare("SELECT referencia FROM emision_demostracion WHERE intento=?");
  const emitir = db.prepare("INSERT OR IGNORE INTO emision_demostracion VALUES (?,?)");
  const canon = (r: ReferenciaProveedor) => JSON.stringify([
    r.intentoId, r.correlacion, r.operacionId, r.receptorId, r.importeCentimos, r.moneda,
  ]);
  const consultar = (r: ReferenciaProveedor): ConsultaProveedor => {
    if (buscar.get(r.intentoId)?.referencia !== canon(r)) return { tipo: "incierto" };
    return { tipo: "acreditado", evidencia: {
      ...AMBIENTE_DEMO, eventoId: r.intentoId, pagoId: r.intentoId, correlacion: r.correlacion,
      estado: "aprobado_verificado", operacionId: r.operacionId, receptorId: r.receptorId,
      importeCentimos: r.importeCentimos, moneda: r.moneda,
    } };
  };
  const proveedor: ProveedorPagos = {
    async iniciar(r, clave) {
      if (clave !== r.correlacion) return { tipo: "incierto" };
      emitir.run(r.intentoId, canon(r));
      return consultar(r);
    },
    async consultar(r) { return consultar(r); },
    async verificarNotificacion() { return { tipo: "indisponible" }; },
  };
  return { proveedor, ambiente: AMBIENTE_DEMO, cerrar: () => db.close() };
}

export function componerPagosHttps(db: DatabaseSync, inicio: InicioGras, origen: string,
    establecimientos: RepositorioEstablecimientosHttps, modo: ModoPagos) {
  const env = modo === "sandbox" ? process.env : {};
  const retorno = new URL("/propietario", origen).href;
  const config: DependenciasPreferencias<Actor>["config"] = {
    app: env.URBANPULSE_MP_CLIENT_ID || "deshabilitado",
    integradorId: env.URBANPULSE_MP_INTEGRADOR_ID || "urbanpulse",
    redirectUri: env.URBANPULSE_MP_REDIRECT_URI || new URL("/oauth/mercadopago/callback", origen).href,
    secretoApp: () => env.URBANPULSE_MP_CLIENT_SECRET || null,
    alcancesRequeridos: [], ttlEstadoMs: 300_000,
    preferencias: {
      titulo: "Reserva UrbanPulse", limiteMs: 10_000, limiteBytes: 64_000, maxPaginas: 4, tamanoPagina: 25,
      backUrls: { success: origen, pending: origen, failure: origen },
      campoUrl: "sandbox_init_point", hostsSalida: [new URL(origen).hostname],
      toleranciaFirmaMs: 300_000, claveFirma: () => env.URBANPULSE_MP_WEBHOOK_SECRETO || "",
    },
    ...(modo === "sandbox" ? { pagos: {
      descripcion: "Reserva UrbanPulse", margenRechazoMs: 30_000,
      hostsDesafio: (env.URBANPULSE_MP_HOSTS_3DS ?? "").split(",").map(host => host.trim())
        .filter(host => /^(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(host)),
      tamanoPagina: 25, maxPaginas: 4, notificacion: env.URBANPULSE_MP_WEBHOOK_URL || null,
    } } : {}),
    graciaCustodiaMs: 86_400_000, margenRenovacionMs: 3_600_000, leaseAvisoMs: 60_000,
    reconsulta: { baseMs: 2_500, maxMs: 60_000, maxPausaMs: 300_000,
      horizonteMs: 86_400_000, lote: 10, ventana: 20 },
  };
  const servicio: Actor = { id: "mantenimiento-m08", rol: "administrador" };
  return componerPreferenciasMp<Actor>({
    db, coordinador: inicio.coordinador,
    m05: { vigencia: (corte, sujeto, ahora) => {
      inicio.coordinador.resolverDb(corte, false);
      type CorteM05 = Parameters<InicioGras["lectorVigenciaM05"]["vigencia"]>[0];
      return inicio.lectorVigenciaM05.vigencia(corte as unknown as CorteM05, sujeto, ahora);
    } },
    demostracion: modo === "demostracion" ? inicio.continuidadM08 : undefined,
    autorizarCliente: (corte, actor, cliente) => inicio.revalidarActor(corte, actor, "cliente") === cliente ? cliente : null,
    identificarPropietario: (corte, actor) => inicio.revalidarActor(corte, actor, "propietario"),
    titularidad: (corte, propietario) => {
      inicio.coordinador.resolverDb(corte, false);
      return establecimientos.tieneTitularidadVigente(propietario);
    },
    servicio, esServicio: actor => actor === servicio,
    http: { leerSesion: req => leerToken(req as IncomingMessage), autenticar: inicio.autenticarActor,
      desafio: DESAFIO_SESION, origen, retornoVinculo: retorno },
    transporte: async () => { throw new Error("Transporte financiero cerrado"); },
    config, puertas: PUERTAS_CERRADAS,
    claves: env.URBANPULSE_MP_CLAVES_CUSTODIA
      ? clavesCustodiaDesdeTexto(env.URBANPULSE_MP_CLAVES_CUSTODIA, Number(env.URBANPULSE_MP_CUSTODIA_VERSION))
      : { actual: 0, claves: new Map() },
    politica: () => null, reloj: Date.now, nuevoId: randomUUID,
  });
}
