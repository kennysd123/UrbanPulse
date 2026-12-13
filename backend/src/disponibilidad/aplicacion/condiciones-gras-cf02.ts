// CF02 · Resolución de cobertura y condiciones comerciales de una selección de gras (tarea 1.2).
// Implementa FuenteCondicionesCF02 del bootstrap. Solo lee: no escribe, no retiene, no llama al caso
// de uso que inicia ni a M08. Consume M02/M03 (A1), malla/CF01 y ámbito OBS01 (A4) y el lector de
// retenciones M05 (A2) por puertos; la versión canónica se obtiene del CanonGrasV2 inyectado por A4.

import type {
  Centimos, ControlAmbito, Corte, Escritura, FechaCivil, Id, LecturaPoliticaM02, MsUtc, Revision, Sha256, VerificadorCortes,
} from "../../establecimientos/aplicacion/politica-comercial-gras.js";
import {
  esOpcion, fechaCivilValida, revisionAplicable, type Adelanto, type Modo, type Opcion, type PoliticaGras,
} from "../../establecimientos/dominio/politica-comercial-gras.js";
import { unidadesDeSeleccion, type LecturaConfiguracionM03 } from "../../recursos/aplicacion/configuracion-comercial-gras.js";
import { politicaEfectiva } from "../../recursos/dominio/configuracion-comercial-gras.js";
import {
  calcularAdelanto, coberturaCompleta, historialCoherente, incompatible, leerClave, ordenarSeleccion, resolverOpcion,
  retencionActiva, tarifarPorBloque, temporalmenteElegible, validarClaves, type BloqueMalla,
} from "../dominio/resolver-condiciones-gras.js";

export type { Opcion, Modo, Adelanto };
export type Revisiones = Readonly<{
  titular: string; politica: Revision; configuracion: Revision | null; espacio: Revision; malla: Sha256;
}>;
export type Evidencia = Readonly<{
  productor: string; revision: string; huella: Sha256; estado: "cubierto" | "excluido"; desdeMs: MsUtc; hastaMs: MsUtc;
}>;
export type Bloque = Readonly<{
  clave: string; inicioMs: MsUtc; finMs: MsUtc; revisionMalla: Revision;
  franja: "diurna" | "nocturna"; tarifaCentimos: Centimos;
}>;
export type Seleccion = Readonly<{ establecimientoId: Id; recursoId: Id; clavesDeBloque: readonly string[] }>;
export type ConsultaCondiciones = Readonly<{
  recursoId: Id; fecha: FechaCivil; clavesDeBloque: readonly string[]; opcion?: Opcion;
}>;
export type Oferta = Readonly<{
  establecimientoId: Id; recursoId: Id; propietarioId: Id; revisiones: Revisiones;
  huellaComposicion: Sha256; evidencias: readonly Evidencia[]; bloques: readonly Bloque[];
  unidades: readonly Id[]; moneda: "PEN"; modalidad: Modo; adelanto: Adelanto | null;
  totalCentimos: Centimos; adelantoCentimos: Centimos | null;
}>;
/** DH-UX02-03: atribución interna del impedimento conocido; no forma parte de la vista `condiciones-gras` ni del canon. */
export type ImpedimentoConocido = "reserva" | "ocupacion" | "retencion";
export type Condiciones =
  | Readonly<{ cobertura: "Libre"; oferta: Oferta; condicionesVersion: Sha256;
      opcionEfectiva: Opcion | null; requeridoCentimos: Centimos | null }>
  | Readonly<{ cobertura: "No disponible"; recursoId: Id; impedimentos?: readonly ImpedimentoConocido[] }>
  | Readonly<{ cobertura: "Por verificar"; recursoId: Id }>;
export type ErrorInicio =
  | "ENTRADA_INVALIDA" | "SESION_REQUERIDA" | "ROL_NO_PERMITIDO" | "NO_ENCONTRADO"
  | "SELECCION_INCOMPATIBLE" | "REVISION_COMERCIAL_DESACTUALIZADA" | "COBERTURA_INSUFICIENTE"
  | "CLAVE_IDEMPOTENTE_INCONGRUENTE" | "RETENCION_ACTIVA_EXISTENTE" | "LIMITE_INICIOS_EXCEDIDO"
  | "CONTENCION_TEMPORAL" | "RESULTADO_INCIERTO";
export type Resultado<T> = Readonly<{ ok: true; valor: T }> |
  Readonly<{ ok: false; error: ErrorInicio; retryAfterSegundos?: number }>;
export type Canon = Readonly<{ bytes: Uint8Array; sha256: Sha256 }>;

/** Subconjunto del CanonGrasV2 común que CF02 consume (A4 inyecta la única implementación). */
export interface CanonCondicionesV2 {
  canonCondiciones(entrada: Oferta): Canon;
}

/** Productor CF02 → M05 y lectura HTTP A1 (bootstrap). */
export interface FuenteCondicionesCF02 {
  consultar(corte: Corte, entrada: ConsultaCondiciones): Resultado<Condiciones>;
  reevaluar(scope: Escritura, seleccion: Seleccion, opcion?: Opcion): Resultado<Condiciones>;
}

/** Lector M05 de solo lectura (bootstrap); sin referencia al orquestador que inicia. */
export interface LecturaRetencionesM05 {
  leer(corte: Corte, consulta: Readonly<{ establecimientoId: Id; unidades: readonly Id[];
    inicioMs: MsUtc; finMs: MsUtc; ahoraMs: MsUtc }>): Readonly<{
    evidencia: readonly Evidencia[];
    retenciones: readonly Readonly<{ retencionId: Id; unidades: readonly Id[];
      inicioMs: MsUtc; finMs: MsUtc; venceMs: MsUtc }>[];
  }>;
}

export type BloqueMallaCF01 = Readonly<{ clave: string; inicioMs: MsUtc; finMs: MsUtc; revisionMalla: Revision }>;
export type CorteMalla =
  | Readonly<{ estado: "acreditada"; malla: Sha256; huellaComposicion: Sha256;
      bloques: readonly BloqueMallaCF01[]; evidencia: readonly Evidencia[] }>
  | Readonly<{ estado: "no_acreditada" }>;

/**
 * Consumo M04/CF01 (composición A4): cada clave se resuelve individualmente en M04, incluso al cruzar
 * medianoche; las ocupaciones CF01 informan impedimento conocido y su evidencia de alcance.
 */
export interface LecturaMallaCF01 {
  bloques(corte: Corte, consulta: Readonly<{ establecimientoId: Id; recursoId: Id; claves: readonly string[]; ahoraMs: MsUtc }>): CorteMalla;
  ocupaciones(corte: Corte, consulta: Readonly<{ establecimientoId: Id; unidades: readonly Id[];
    inicioMs: MsUtc; finMs: MsUtc; ahoraMs: MsUtc }>): Readonly<{ evidencia: readonly Evidencia[]; impedimento: boolean }>;
}

/** Ámbito OBS01 vigente para composición, escritores y ventana (A4 lo acredita). */
export interface AmbitoObs01 {
  evaluar(corte: Corte, consulta: Readonly<{ establecimientoId: Id; recursoId: Id; desdeMs: MsUtc; hastaMs: MsUtc; ahoraMs: MsUtc }>):
    Readonly<{ estado: "acreditado"; evidencia: readonly Evidencia[] }> | Readonly<{ estado: "no_acreditado" | "revocado" | "vencido" }>;
}

/** Productores con evidencia obligatoria; OBS01 es además una puerta de ámbito que A4 puede exigir como productor. */
export const PRODUCTORES_REQUERIDOS = ["cf01", "m04", "m05"] as const;
const SHA256 = /^[a-f0-9]{64}$/;

export type DependenciasCF02 = Readonly<{
  verificador: VerificadorCortes;
  m02: LecturaPoliticaM02;
  m03: LecturaConfiguracionM03;
  malla: LecturaMallaCF01;
  retenciones: LecturaRetencionesM05;
  reservasConfirmadas?: Readonly<{
    leer(corte: Corte, consulta: Readonly<{
      establecimientoId: Id;
      unidades: readonly Id[];
      inicioMs: MsUtc;
      finMs: MsUtc;
      ahoraMs: MsUtc;
    }>): Readonly<{
      evidencia: readonly Evidencia[];
      reservas: readonly Readonly<{ reservaId: Id; unidades: readonly Id[]; inicioMs: MsUtc; finMs: MsUtc }>[];
    }>;
  }>;
  obs01: AmbitoObs01;
  canon: CanonCondicionesV2;
  reloj: () => MsUtc;
  productoresRequeridos?: readonly string[];
}>;

const fallo = (error: ErrorInicio): Resultado<Condiciones> => ({ ok: false, error });
const sin = (cobertura: "No disponible" | "Por verificar", recursoId: Id): Resultado<Condiciones> =>
  ({ ok: true, valor: { cobertura, recursoId } });

/** Resolución CF02 en un corte coherente. Nunca escribe; la ausencia material degrada a Por verificar. */
export class CondicionesGrasCF02 implements FuenteCondicionesCF02 {
  private readonly requeridos: readonly string[];

  constructor(private readonly d: DependenciasCF02) {
    this.requeridos = [...(d.productoresRequeridos ?? PRODUCTORES_REQUERIDOS)];
    if (!this.requeridos.length || new Set(this.requeridos).size !== this.requeridos.length) {
      throw new Error("Productores requeridos inválidos");
    }
  }

  consultar(corte: Corte, entrada: ConsultaCondiciones): Resultado<Condiciones> {
    this.d.verificador.exigirCorte(corte);
    if (!entrada || typeof entrada !== "object" || !fechaCivilValida(entrada.fecha)) return fallo("ENTRADA_INVALIDA");
    return this.resolver(corte, entrada.recursoId, entrada.clavesDeBloque, entrada.opcion, entrada.fecha, undefined);
  }

  reevaluar(scope: Escritura, seleccion: Seleccion, opcion?: Opcion): Resultado<Condiciones> {
    this.d.verificador.exigirEscritura(scope);
    if (!seleccion || typeof seleccion !== "object" || typeof seleccion.establecimientoId !== "string") {
      return fallo("ENTRADA_INVALIDA");
    }
    return this.resolver(scope, seleccion.recursoId, seleccion.clavesDeBloque, opcion, undefined, seleccion.establecimientoId);
  }

  private resolver(corte: Corte, recursoId: Id, clavesDeBloque: readonly string[], opcion: Opcion | undefined,
    fecha: FechaCivil | undefined, establecimientoEsperado: Id | undefined): Resultado<Condiciones> {
    if (opcion !== undefined && !esOpcion(opcion)) return fallo("ENTRADA_INVALIDA");
    const claves = validarClaves(recursoId, clavesDeBloque);
    if (typeof claves === "string") return fallo(claves);
    const ahoraMs = this.d.reloj();
    if (!Number.isSafeInteger(ahoraMs) || ahoraMs < 0) throw new Error("Reloj backend inválido");

    // Relación recurso/establecimiento acreditada por M03 y ficha M02 publicada de cancha.
    const recurso = this.d.m03.recurso(corte, recursoId);
    if (!recurso || !recurso.activo || recurso.modalidad !== "gras_sintetico"
      || (establecimientoEsperado !== undefined && recurso.establecimientoId !== establecimientoEsperado)) {
      return fallo("NO_ENCONTRADO");
    }
    const { establecimientoId } = recurso;
    const ficha = this.d.m02.establecimiento(corte, establecimientoId);
    if (!ficha || ficha.categoria !== "cancha" || ficha.estadoPublicacion !== "publicado") return fallo("NO_ENCONTRADO");

    // Malla M04: cada bloque se resuelve en el corte; la clave sola nunca acredita horario ni continuidad.
    const malla = this.d.malla.bloques(corte, { establecimientoId, recursoId, claves: claves.map(c => c.clave), ahoraMs });
    if (malla.estado !== "acreditada" || !SHA256.test(malla.malla) || !SHA256.test(malla.huellaComposicion)) {
      return sin("Por verificar", recursoId);
    }
    const bloques = ordenarSeleccion(claves, malla.bloques as readonly BloqueMalla[]);
    if (typeof bloques === "string") return fallo(bloques);
    if (fecha !== undefined && leerClave(bloques[0].clave)?.fecha !== fecha) return fallo("SELECCION_INCOMPATIBLE");
    // DF-A02/DF-A07: sin oferta utilizable para bloques pasados o fuera del horizonte civil (consultar y reevaluar).
    if (!temporalmenteElegible(bloques, ahoraMs)) return fallo("SELECCION_INCOMPATIBLE");
    const inicioMs = bloques[0].inicioMs;
    const finMs = bloques.at(-1)!.finMs;

    // Unidades M03 sobre una sola revisión espacial.
    const unidades = unidadesDeSeleccion(this.d.m03, corte, { establecimientoId, recursoId, inicioMs, finMs });
    if (unidades.estado === "cambio" || unidades.estado === "ambigua") return fallo("SELECCION_INCOMPATIBLE");
    if (unidades.estado === "fuera") return sin("No disponible", recursoId);
    if (unidades.estado !== "resuelta") return sin("Por verificar", recursoId);
    const periodo = { unidades: unidades.unidades, inicioMs, finMs };

    // Impedimentos conocidos (CF01, retenciones M05 vigentes y reservas confirmadas M05) permiten No disponible aunque falte evidencia.
    const ocupaciones = this.d.malla.ocupaciones(corte, { establecimientoId, ...periodo, ahoraMs });
    const inventario = this.d.retenciones.leer(corte, { establecimientoId, ...periodo, ahoraMs });
    const confirmadas = this.d.reservasConfirmadas?.leer(corte, { establecimientoId, ...periodo, ahoraMs });
    const reservado = confirmadas?.reservas.some(r => incompatible(r, periodo)) ?? false;
    // DH-UX02-03 (atribución interna): la retención que originó una Reserva confirmada comparte intervalo y unidades
    // con ella y no se atribuye como retención aparte. No cambia la cobertura: la Reserva ya impide.
    const huellaUso = (r: Readonly<{ unidades: readonly Id[]; inicioMs: MsUtc; finMs: MsUtc }>) =>
      `${r.inicioMs}|${r.finMs}|${[...r.unidades].sort().join(",")}`;
    const deReservas = new Set((confirmadas?.reservas ?? []).map(huellaUso));
    const retenido = inventario.retenciones.some(r => retencionActiva(r.venceMs, ahoraMs) && incompatible(r, periodo)
      && !(reservado && deReservas.has(huellaUso(r))));
    if (ocupaciones.impedimento || retenido || reservado) {
      const impedimentos: ImpedimentoConocido[] = [
        ...(reservado ? ["reserva" as const] : []),
        ...(ocupaciones.impedimento ? ["ocupacion" as const] : []),
        ...(retenido ? ["retencion" as const] : []),
      ];
      return { ok: true, valor: { cobertura: "No disponible", recursoId, impedimentos } };
    }

    // Cobertura íntegra: OBS01 vigente y todos los productores requeridos con evidencia propia.
    const ambito = this.d.obs01.evaluar(corte, { establecimientoId, recursoId, desdeMs: inicioMs, hastaMs: finMs, ahoraMs });
    if (ambito.estado !== "acreditado") return sin("Por verificar", recursoId);
    const evidencias = [
      ...malla.evidencia,
      ...ocupaciones.evidencia,
      ...inventario.evidencia,
      ...(confirmadas?.evidencia ?? []),
      ...ambito.evidencia,
    ];
    if (!coberturaCompleta(evidencias, this.requeridos, inicioMs, finMs)) return sin("Por verificar", recursoId);

    const titular = this.d.m02.titular(corte, establecimientoId);
    if (!titular) return sin("Por verificar", recursoId);

    // D4 mínima: revisiones M02/M03 aplicables al inicio civil de cada bloque sobre historiales solo de
    // anexión sin ambigüedad; política efectiva por bloque (M03 específicos > M02 heredables, restricciones
    // M02 del mismo bloque); fuente ausente, ambigua o inválida → Por verificar.
    const politicas = this.d.m02.politicas(corte, establecimientoId);
    const configuraciones = this.d.m03.configuraciones(corte, recursoId);
    if (!historialCoherente(politicas) || !historialCoherente(configuraciones)) return sin("Por verificar", recursoId);
    const efectivas: PoliticaGras[] = [];
    for (const b of bloques) {
      const generalBloque = revisionAplicable(politicas, b.inicioMs);
      if (!generalBloque) return sin("Por verificar", recursoId);
      const especificaBloque = revisionAplicable(configuraciones, b.inicioMs);
      const efectivaBloque = politicaEfectiva(generalBloque.politica, especificaBloque?.especificos ?? null);
      if (!efectivaBloque.ok) return sin("Por verificar", recursoId);
      efectivas.push(efectivaBloque.politica);
    }
    // Tarifa individual sin prorrateo, suma exacta PEN y modalidad/adelanto idénticos (compatible = idéntico).
    const tarifa = tarifarPorBloque(bloques, efectivas);
    if (tarifa === "condiciones_incompatibles") return fallo("SELECCION_INCOMPATIBLE");
    if (typeof tarifa === "string") return sin("Por verificar", recursoId);
    // Revisiones.politica/configuracion = revisiones aplicables al último bloque (rÚlt); las de los bloques
    // anteriores se reconstruyen de forma determinista desde rÚlt y el historial inmutable.
    const ultimoInicio = bloques.at(-1)!.inicioMs;
    const general = revisionAplicable(politicas, ultimoInicio)!;
    const especifica = revisionAplicable(configuraciones, ultimoInicio);
    // Adelanto calculado una sola vez sobre el total (DF-M08, un único redondeo).
    const adelantoCentimos = calcularAdelanto(tarifa.totalCentimos, tarifa.modalidadPago, tarifa.adelanto);
    if (adelantoCentimos === "adelanto_invalido") return sin("Por verificar", recursoId);
    const opcionEfectiva = resolverOpcion(tarifa.modalidadPago, opcion);
    if (opcionEfectiva === "ENTRADA_INVALIDA") return fallo("ENTRADA_INVALIDA");

    const oferta: Oferta = {
      establecimientoId, recursoId, propietarioId: titular.propietarioId,
      revisiones: { titular: titular.revisionTitular, politica: general.revision,
        configuracion: especifica?.revision ?? null, espacio: unidades.revision, malla: malla.malla },
      huellaComposicion: malla.huellaComposicion,
      evidencias: [...evidencias].sort((a, b) => a.productor < b.productor ? -1 : a.productor > b.productor ? 1 : 0),
      bloques: tarifa.bloques, unidades: unidades.unidades, moneda: "PEN",
      modalidad: tarifa.modalidadPago, adelanto: tarifa.adelanto,
      totalCentimos: tarifa.totalCentimos, adelantoCentimos,
    };
    const condicionesVersion = this.d.canon.canonCondiciones(oferta).sha256;
    if (typeof condicionesVersion !== "string" || !SHA256.test(condicionesVersion)) {
      throw new Error("Versión canónica inválida");
    }
    const requeridoCentimos = opcionEfectiva === "total" ? tarifa.totalCentimos
      : opcionEfectiva === "adelanto" ? adelantoCentimos : null;
    return { ok: true, valor: { cobertura: "Libre", oferta, condicionesVersion, opcionEfectiva, requeridoCentimos } };
  }
}

/** Consulta pública sin efectos: abre un corte de lectura y delega en la fuente CF02. */
export class ConsultaPublicaCondicionesGras {
  constructor(private readonly fuente: FuenteCondicionesCF02, private readonly ambito: Pick<ControlAmbito, "leer">) {}

  consultar(entrada: ConsultaCondiciones): Resultado<Condiciones> {
    return this.ambito.leer(corte => this.fuente.consultar(corte, entrada));
  }
}
