import type { DatabaseSync } from "node:sqlite";
import type { AmbitoContinuidad, ContinuidadGras, LectorVigenciaM05 } from "../aplicacion/continuidad-gras.js";
import type { Corte } from "../aplicacion/obligacion-inicio-gras.js";
import { AMBIENTE_MP_AISLADO, CheckoutPreferencias, pausaDe, PlanificadorReconsultas, type PoliticaComision,
  type PoliticaReconsulta, type PuertoPreferencias } from "../aplicacion/preferencias.js";
import { VinculosPreferencias, type CampanaIdentidad, type ResultadoVinculo } from "../aplicacion/vinculos-preferencias.js";
import { CheckoutPagosApi } from "../aplicacion/checkout-pagos-api.js";
import { crearHttpPreferencias, type HabilitacionPreferencias, type PeticionHttp } from "../presentacion/http-preferencias.js";
import { openapiPreferenciasMp } from "../presentacion/openapi-preferencias.js";
import { AcreditacionFinancieraMp, AdaptadorOAuthHttp, AdaptadorPreferenciasHttp, ErrorProveedor,
  type AtestacionFinanciera, type ConfiguracionPreferenciasHttp, type Transporte } from "./adaptador-preferencias-http.js";
import { AdaptadorPagosApiHttp } from "./adaptador-pagos-api-http.js";
import { CustodiaOAuthSql } from "./custodia-preferencias.js";
import { RepositorioContinuidadGrasSql } from "./repositorio-continuidad-gras-sql.js";
import { RegistroPreferenciasSql } from "./repositorio-preferencias.js";
import type { ClavesCustodia } from "./seguridad-preferencias.js";

// Raíz de composición modular de R2B. M01 (sesión y rol), M02 (titularidad) y M05 (vigencia de la
// retención) llegan como puertos: M08 no importa otros módulos. El agregador HTTPS compartido la
// invoca en la integración conjunta y monta `atender`; aquí no se monta ninguna ruta.
export type PuertasPreferencias = Readonly<{
  // SANDBOX_CONFIRMED: sin él no hay OAuth, consultas remotas ni renovaciones.
  sandboxConfirmado: boolean;
  // ALLOW_ORDER_CREATION: sin él ninguna preferencia se crea.
  permitirCreacion: boolean;
  // Criterio para live_mode=false explícito.
  criterioAmbienteAprobado: boolean;
  recibirAvisos: boolean;
  // DH-MP-03 nivel 1: campaña sandbox de identidad sintética (live_mode ausente). null = cerrada.
  campanaIdentidad: CampanaIdentidad | null;
  // DH-MP-03 nivel 2: criterio DH-MP-02 de ambiente financiero condicionado.
  criterioFinanciero: boolean;
  // DH-PAY-01: pago con tarjeta (Checkout API Payments). Además exige sandboxConfirmado y permitirCreacion.
  permitirPagosTarjeta?: boolean;
}>;
export const PUERTAS_CERRADAS: PuertasPreferencias = Object.freeze({ sandboxConfirmado: false,
  permitirCreacion: false, criterioAmbienteAprobado: false, recibirAvisos: false, campanaIdentidad: null,
  criterioFinanciero: false, permitirPagosTarjeta: false });

// "propietario:vendedor,..." con identificadores exactos. Cualquier formato dudoso cierra la campaña.
export function campanaDesdeEntorno(activa: boolean, lista: string | undefined): CampanaIdentidad | null {
  if (!activa || !lista) return null;
  const vendedores: Record<string, string> = Object.create(null);
  const usados = new Set<string>();
  for (const par of lista.split(",")) {
    const m = /^([A-Za-z0-9_-]{1,128}):([0-9]{5,20})$/.exec(par.trim());
    if (!m || m[1]! in vendedores || usados.has(m[2]!)) return null;
    vendedores[m[1]!] = m[2]!;
    usados.add(m[2]!);
  }
  return Object.freeze({ vendedores: Object.freeze(vendedores), sitio: "MPE" as const });
}

// Lectura de puertas desde configuración externa: solo el literal "true" abre cada una.
export function puertasDesdeEntorno(env: Readonly<Record<string, string | undefined>>): PuertasPreferencias {
  const si = (clave: string) => env[clave] === "true";
  return Object.freeze({ sandboxConfirmado: si("SANDBOX_CONFIRMED"), permitirCreacion: si("ALLOW_ORDER_CREATION"),
    criterioAmbienteAprobado: si("URBANPULSE_MP_CRITERIO_AMBIENTE_APROBADO"),
    recibirAvisos: si("URBANPULSE_MP_RECIBIR_AVISOS"),
    campanaIdentidad: campanaDesdeEntorno(si("URBANPULSE_MP_DH_MP_03_IDENTIDAD"), env.URBANPULSE_MP_VENDEDORES_SINTETICOS),
    criterioFinanciero: si("URBANPULSE_MP_DH_MP_02_FINANCIERO"), permitirPagosTarjeta: si("URBANPULSE_MP_PAGOS_TARJETA") });
}

export type ConfiguracionComposicionMp = Readonly<{
  app: string; integradorId: string; redirectUri: string; alcancesRequeridos: readonly string[];
  ttlEstadoMs: number; secretoApp: () => string | null;
  preferencias: Omit<ConfiguracionPreferenciasHttp, "app" | "reloj">;
  graciaCustodiaMs: number; margenRenovacionMs: number; leaseAvisoMs: number;
  reconsulta: PoliticaReconsulta;
  // Checkout API Payments. Sin esta sección no se compone el pago con tarjeta (rutas 503).
  pagos?: Readonly<{ descripcion: string; margenRechazoMs: number; hostsDesafio: readonly string[];
    tamanoPagina: number; maxPaginas: number; notificacion: string | null }>;
}>;

export type DependenciasPreferencias<A> = Readonly<{
  db: DatabaseSync;
  demostracion?: ContinuidadGras<A>;
  coordinador: AmbitoContinuidad & { resolverDb(scope: object, escritura: boolean): DatabaseSync };
  m05: LectorVigenciaM05;
  // M01: revalidación por corte de la sesión con rol cliente y titularidad del cliente fijado.
  autorizarCliente: (corte: Corte, actor: A, clienteId: string) => string | null;
  // M01: revalidación por corte del rol propietario; devuelve su identificador de cuenta.
  identificarPropietario: (corte: Corte, actor: A) => string | null;
  // M02: el propietario es titular vigente de al menos un establecimiento.
  titularidad: (corte: Corte, propietarioId: string) => boolean;
  servicio: A;
  esServicio: (actor: A) => boolean;
  http: Readonly<{ leerSesion: (req: PeticionHttp) => string | undefined; autenticar: (token: string) => Promise<A | null>;
    desafio: string; origen: string; retornoVinculo: string }>;
  transporte: Transporte;
  claves: ClavesCustodia;
  config: ConfiguracionComposicionMp;
  puertas?: PuertasPreferencias;
  politica: () => PoliticaComision | null;
  reloj: () => number;
  nuevoId: () => string;
  azar?: () => number;
  // DH-MP-03 nivel 2: atestación externa de preflight de solo lectura y comprador sintético acreditado.
  // Sin ella ningún vínculo de identidad sintética alcanza el ambiente financiero.
  atestacionFinanciera?: (vendedor: string) => AtestacionFinanciera | null;
  // DH-PAY-03: correo del pagador de prueba custodiado por la integración. Nunca proviene del navegador.
  correoPagador?: (corte: Corte, actor: A) => string | null;
}>;

export type ResultadoCiclo = Readonly<{ avisos: { procesados: number; aislados: number } | null;
  reconsulta: { consultados: number; aplazados: number; cerrados: number } | null;
  renovaciones: readonly ResultadoVinculo[]; renovacionesSuspendidas: number;
  custodia: { verificadores: number; credenciales: number } }>;

export function componerPreferenciasMp<A>(d: DependenciasPreferencias<A>) {
  const puertas = d.puertas ?? PUERTAS_CERRADAS;
  const resolver = (s: object, w: boolean) => d.coordinador.resolverDb(s, w);
  const base = new RepositorioContinuidadGrasSql(d.db, resolver);
  const registro = new RegistroPreferenciasSql(d.db, resolver);
  const custodia = new CustodiaOAuthSql(d.db, resolver, d.claves, d.reloj);

  const http = new AdaptadorPreferenciasHttp(d.transporte, custodia, { ...d.config.preferencias, app: d.config.app,
    reloj: d.reloj });
  const planificador = new PlanificadorReconsultas(d.config.reconsulta, d.azar);
  // Las lecturas remotas, sean del ciclo o de un cliente, respetan la misma pausa por Retry-After.
  // La creación no se limita aquí: su permiso ya se consumió y un rechazo local la dejaría incierta.
  const limitada = async <T>(fn: () => Promise<T>): Promise<T> => {
    const ahora = d.reloj();
    if (planificador.pausado(ahora)) throw new ErrorProveedor("limite", 429, planificador.pausaRestante(ahora));
    try { return await fn(); }
    catch (e) {
      const pausa = pausaDe(e);
      if (pausa !== null) planificador.pausar(d.reloj(), pausa);
      throw e;
    }
  };
  const remoto: PuertoPreferencias = {
    autenticar: (n, ahora) => http.autenticar(n, ahora),
    crear: (s, acceso) => http.crear(s, acceso),
    consultar: (s, acceso, avisados) => limitada(() => http.consultar(s, acceso, avisados)),
    consultarPago: (acceso, pago) => limitada(() => http.consultarPago(acceso, pago)),
  };
  const oauth = new AdaptadorOAuthHttp(d.transporte, custodia, { app: d.config.app, secretoApp: d.config.secretoApp,
    limiteMs: d.config.preferencias.limiteMs, limiteBytes: d.config.preferencias.limiteBytes, reloj: d.reloj });

  // El servicio solo recupera: nunca despacha en nombre de un cliente.
  const autorizar = (corte: Corte, actor: A, _ctx: unknown, accion: "despachar" | "recuperar", clienteId: string) =>
    d.esServicio(actor) ? (accion === "recuperar" ? "servicio" : null) : d.autorizarCliente(corte, actor, clienteId);
  const nivelFinanciero = new AcreditacionFinancieraMp(d.transporte, custodia, { app: d.config.app,
    criterioFinanciero: puertas.criterioFinanciero, atestacion: d.atestacionFinanciera ?? (() => null),
    limiteMs: d.config.preferencias.limiteMs, limiteBytes: d.config.preferencias.limiteBytes, reloj: d.reloj });
  // Payments: mismas puertas que Preferencias más la puerta específica; cerrado por defecto.
  const habilitacionPagos = () => ({
    creacion: puertas.sandboxConfirmado && puertas.permitirCreacion && puertas.permitirPagosTarjeta === true,
    consulta: puertas.sandboxConfirmado });
  const cfgPagos = d.config.pagos;
  const pagosHttp = cfgPagos ? new AdaptadorPagosApiHttp(d.transporte, custodia, { limiteMs: d.config.preferencias.limiteMs,
    limiteBytes: d.config.preferencias.limiteBytes, tamanoPagina: cfgPagos.tamanoPagina, maxPaginas: cfgPagos.maxPaginas,
    notificacion: cfgPagos.notificacion }) : null;
  const pagosTarjeta = cfgPagos && pagosHttp && d.correoPagador ? new CheckoutPagosApi<A>(d.coordinador, base, registro,
    d.m05, autorizar, {
      // La creación no se limita (su permiso ya se consumió); las lecturas comparten la pausa por Retry-After.
      crear: (a, s, t) => pagosHttp.crear(a, s, t),
      consultar: (a, p) => limitada(() => pagosHttp.consultar(a, p)),
      buscar: (a, r) => limitada(() => pagosHttp.buscar(a, r)),
    }, d.politica, d.nuevoId, d.correoPagador, { margenMinimoMs: 0, descripcion: cfgPagos.descripcion,
      margenRechazoMs: cfgPagos.margenRechazoMs, hostsDesafio: cfgPagos.hostsDesafio, nivelFinanciero,
      habilitacion: habilitacionPagos }) : null;
  const checkout = new CheckoutPreferencias<A>(d.coordinador, base, registro, d.m05, autorizar, remoto, d.politica,
    d.nuevoId, { margenMinimoMs: 0, leaseAvisoMs: d.config.leaseAvisoMs, nivelFinanciero,
      ...(pagosTarjeta ? { alterno: pagosTarjeta } : {}) });

  const propietarioTitular = (corte: Corte, actor: A) => {
    if (d.esServicio(actor)) return null;
    const p = d.identificarPropietario(corte, actor);
    return p && d.titularidad(corte, p) ? p : null;
  };
  const vinculos = new VinculosPreferencias<A>(d.coordinador, registro, custodia, oauth, (corte, actor, receptor) => {
    const p = propietarioTitular(corte, actor);
    return p && registro.receptorDe(corte, p) === receptor ? { actorId: p, propietario: p } : null;
  }, { app: d.config.app, redirectUri: d.config.redirectUri, integradorId: d.config.integradorId,
    alcancesRequeridos: d.config.alcancesRequeridos, ttlEstadoMs: d.config.ttlEstadoMs, prueba: true,
    criterioAmbienteAprobado: puertas.criterioAmbienteAprobado, campanaIdentidad: puertas.campanaIdentidad },
  { identificar: propietarioTitular, nuevoReceptor: d.nuevoId });

  const habilitacion = (): HabilitacionPreferencias => ({ vinculacion: puertas.sandboxConfirmado,
    creacion: puertas.sandboxConfirmado && puertas.permitirCreacion, avisos: puertas.recibirAvisos,
    consulta: puertas.sandboxConfirmado });

  const atender = crearHttpPreferencias<A>({ ...d.http, app: d.config.app, redirectUri: d.config.redirectUri,
    vinculos, checkout, habilitacion, pagosTarjeta, demostracion: d.demostracion });

  // Un ciclo de mantenimiento: avisos pendientes, reconsultas, renovaciones y depuración de custodia.
  // Sin SANDBOX_CONFIRMED no hay llamadas remotas; la depuración local siempre corre.
  async function ciclo(): Promise<ResultadoCiclo> {
    const renovacionesSuspendidas = vinculos.recuperarRenovaciones();
    let avisos: ResultadoCiclo["avisos"] = null;
    let reconsulta: ResultadoCiclo["reconsulta"] = null;
    let renovaciones: readonly ResultadoVinculo[] = [];
    if (puertas.sandboxConfirmado) {
      avisos = await checkout.procesarAvisos(d.servicio, 20);
      reconsulta = await checkout.reconsultar(d.servicio, planificador);
      renovaciones = await vinculos.renovarProximos(d.config.margenRenovacionMs);
    }
    const resultado = d.coordinador.enEscritura((s, ahora) => custodia.depurar(s, ahora, d.config.graciaCustodiaMs));
    return { avisos, reconsulta, renovaciones, renovacionesSuspendidas, custodia: resultado };
  }

  // Programación sin solapamiento y sin retener el proceso. La integración decide si la activa.
  function iniciarCiclos(intervaloMs: number): () => void {
    if (!Number.isSafeInteger(intervaloMs) || intervaloMs < 1000) throw new RangeError("intervalo");
    let corriendo = false;
    const t = setInterval(() => {
      if (corriendo) return;
      corriendo = true;
      ciclo().catch(() => undefined).finally(() => { corriendo = false; });
    }, intervaloMs);
    t.unref?.();
    return () => clearInterval(t);
  }

  return { ambiente: AMBIENTE_MP_AISLADO, checkout, pagosTarjeta, vinculos, custodia, registro, planificador, habilitacion,
    atender, openapi: openapiPreferenciasMp(), ciclo, iniciarCiclos };
}
