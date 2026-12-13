import {
  aprobacionConcordante,
  esMotivoEvaluacionDurable,
  mismaIdentidad,
  motivoPorAplicacionRechazada,
  motivoPorSituacion,
  retencionVigente,
  type MotivoNoConfirmacion,
} from "../dominio/confirmacion-gras.js";
import { esIdPublicoValido } from "../dominio/seleccion-gras.js";
import { esErrorContencion } from "./iniciar-operacion-gras.js";
import type {
  Actor,
  AmbitoInicioGras,
  Corte,
  Escritura,
  Id,
  LecturaTitularM02,
  MsUtc,
  RegistroOperacionPersistidaM05,
  RepositorioInicioGras,
} from "./puertos-inicio-gras.js";
import type {
  AplicacionConfirmacionPuertoM08,
  AutoridadDestinoM05,
  AutorizacionServicioConfirmacion,
  DisponibilidadExternaConfirmacion,
  GeneradorIdsReserva,
  IdentidadA3,
  LectorEvaluacionesM05,
  LectorVigenciaM05,
  OrigenConfirmacion,
  PrincipalServicioConfirmacion,
  RevalidacionSesionM01,
  SituacionFinancieraM08,
  SituacionFinancieraPuertoM08,
  SujetoM05,
} from "./puertos-confirmacion-gras.js";
import type { RepositorioReservasGras, ReservaPersistida } from "./repositorio-reservas-gras.js";

export type ErrorConfirmacion =
  | "ENTRADA_INVALIDA"
  | "SESION_REQUERIDA"
  | "ROL_NO_PERMITIDO"
  | "NO_ENCONTRADO"
  | "CONFIRMACION_NO_PROCEDENTE"
  | "CONTENCION_TEMPORAL"
  | "RESULTADO_INCIERTO";

export type ReservaConfirmadaDto = Readonly<{
  reservaId: Id;
  procesoId: Id;
  estado: "confirmada";
  confirmadaEn: string;
}>;

export type ResultadoConfirmacion =
  | Readonly<{ ok: true; replay: boolean; reserva: ReservaConfirmadaDto }>
  | Readonly<{ ok: false; error: ErrorConfirmacion; motivo?: MotivoNoConfirmacion }>;

export type DependenciasConfirmacionGras = Readonly<{
  ambito: AmbitoInicioGras;
  repoInicio: RepositorioInicioGras;
  repoReservas: RepositorioReservasGras;
  m02: LecturaTitularM02;
  disponibilidad: DisponibilidadExternaConfirmacion;
  situacionM08: SituacionFinancieraPuertoM08;
  aplicacionM08: AplicacionConfirmacionPuertoM08;
  autorizacion: RevalidacionSesionM01;
  /** T2: ausente ⇒ el disparador de servicio no está habilitado (contrato §11). */
  autorizacionServicio?: AutorizacionServicioConfirmacion;
  generadorIds: GeneradorIdsReserva;
}>;

export interface ConfirmacionReservasGras {
  confirmarComoCliente(actor: Actor, procesoId: Id): ResultadoConfirmacion;
  confirmarComoServicio(principal: PrincipalServicioConfirmacion, procesoId: Id): ResultadoConfirmacion;
}

/** Señal interna para revertir Tx-C completa (cero efectos) tras una respuesta M08 o integridad. */
class AbortoTxC extends Error {
  constructor(readonly resultado: MotivoNoConfirmacion | "integridad") {
    super(`Tx-C revertida: ${resultado}`);
  }
}

function dto(reserva: ReservaPersistida): ReservaConfirmadaDto {
  return {
    reservaId: reserva.reservaId,
    procesoId: reserva.identidad.procesoId,
    estado: "confirmada",
    confirmadaEn: new Date(reserva.confirmadaEnMs).toISOString(),
  };
}

function identidadDe(op: RegistroOperacionPersistidaM05): IdentidadA3 {
  return {
    procesoId: op.instantanea.procesoId,
    retencionId: op.instantanea.retencionId,
    obligacionId: op.obligacionId,
    operacionId: op.operacionId,
  };
}

function noProcede(motivo: MotivoNoConfirmacion): ResultadoConfirmacion {
  return { ok: false, error: "CONFIRMACION_NO_PROCEDENTE", motivo };
}

/**
 * Confirmación consistente de gras (Tx-C, contrato común §8). Una sola frontera de escritura del
 * coordinador; sin E/S externa; aplicación M08 participante; cero efectos ante fallo técnico.
 */
export function crearConfirmacionReservasGras(deps: DependenciasConfirmacionGras): Readonly<{
  confirmacion: ConfirmacionReservasGras;
  autoridadDestino: AutoridadDestinoM05;
  lectorVigencia: LectorVigenciaM05;
  lectorEvaluaciones: LectorEvaluacionesM05;
}> {
  const { ambito, repoInicio, repoReservas, m02, disponibilidad, situacionM08, aplicacionM08 } = deps;

  // Pases emitidos por esta instancia solo tras superar las guardas M05 dentro del scope vigente.
  const pases = new WeakMap<object, Set<Id>>();

  function impedimentoInterno(scope: Corte, op: RegistroOperacionPersistidaM05, ahoraMs: MsUtc): boolean {
    const ins = op.instantanea;
    const retenciones = repoInicio
      .retencionesActivasPorUnidades(scope, ins.establecimientoId, ins.unidades, ins.inicioUsoMs, ins.finUsoMs, ahoraMs)
      .filter((r) => r.retencionId !== ins.retencionId);
    if (retenciones.length > 0) return true;
    const reservas = repoReservas
      .reservasConfirmadasPorUnidades(scope, ins.establecimientoId, ins.unidades, ins.inicioUsoMs, ins.finUsoMs)
      .filter((r) => r.procesoId !== ins.procesoId);
    return reservas.length > 0;
  }

  function mantieneHorario(scope: Corte, op: RegistroOperacionPersistidaM05, ahoraMs: MsUtc): boolean {
    const { establecimientoId, recursoId, bloques } = op.instantanea;
    return disponibilidad.horario(scope, { establecimientoId, recursoId, claves: bloques.map(b => b.clave), ahoraMs });
  }

  function guardaM05(scope: Escritura, op: RegistroOperacionPersistidaM05, ahoraMs: MsUtc): MotivoNoConfirmacion | null {
    const ins = op.instantanea;
    if (!retencionVigente(ins.venceEnMs, ahoraMs)) return "RETENCION_EXPIRADA";
    const titular = m02.titular(scope, ins.establecimientoId);
    if (!titular || titular.propietarioId !== ins.propietarioId || titular.revisionTitular !== ins.revisiones.titular) {
      return "TITULARIDAD_CAMBIADA";
    }
    if (impedimentoInterno(scope, op, ahoraMs)) return "DISPONIBILIDAD_INCOMPATIBLE";
    if (!mantieneHorario(scope, op, ahoraMs)) return "COBERTURA_INSUFICIENTE";
    const externa = disponibilidad.evaluar(scope, {
      establecimientoId: ins.establecimientoId,
      recursoId: ins.recursoId,
      unidades: ins.unidades,
      inicioMs: ins.inicioUsoMs,
      finMs: ins.finUsoMs,
      ahoraMs,
    });
    if (externa === "impedimento") return "DISPONIBILIDAD_INCOMPATIBLE";
    if (externa !== "acreditada") return "COBERTURA_INSUFICIENTE";
    return null;
  }

  function registrarSiAprobado(
    scope: Escritura,
    situacion: SituacionFinancieraM08 | null,
    procesoId: Id,
    motivo: MotivoNoConfirmacion,
    origen: OrigenConfirmacion,
    ahoraMs: MsUtc,
  ): void {
    if (situacion?.tipo !== "aprobado_verificado" || !esMotivoEvaluacionDurable(motivo)) return;
    repoReservas.registrarEvaluacion(scope, {
      procesoId,
      resultado: motivo,
      origen,
      intentoId: situacion.intentoId,
      evaluadaEnMs: ahoraMs,
    });
  }

  function txC(
    origen: OrigenConfirmacion,
    procesoId: Id,
    autorizar: (scope: Escritura, ahoraMs: MsUtc) => ResultadoConfirmacion | null,
    propietarioDe: (op: RegistroOperacionPersistidaM05) => boolean,
  ): ResultadoConfirmacion {
    if (!esIdPublicoValido(procesoId)) return { ok: false, error: "ENTRADA_INVALIDA" };
    try {
      return ambito.enEscritura((scope, ahoraMs) => {
        // 1. Actor y autorización (antes de cualquier lectura).
        const denegado = autorizar(scope, ahoraMs);
        if (denegado) return denegado;
        // 2. Operación propia comprometida (A3).
        const op = repoInicio.leerOperacionPorProceso(scope, procesoId);
        if (!op || !propietarioDe(op)) return { ok: false, error: "NO_ENCONTRADO" };
        const identidad = identidadDe(op);
        const sujeto: SujetoM05 = { autoridad: "M05", procesoId };
        // 3. Recuperación idempotente.
        const previa = repoReservas.reservaPorProceso(scope, procesoId);
        if (previa) {
          if (!mismaIdentidad(previa.identidad, identidad)) return { ok: false, error: "RESULTADO_INCIERTO" };
          return { ok: true, replay: true, reserva: dto(previa) };
        }
        // 4–6. Vigencia, titularidad y disponibilidad física/cobertura (sin recálculo económico).
        const motivoM05 = guardaM05(scope, op, ahoraMs);
        // 7. Situación financiera autorizada (también para conservar evidencia N08 ante guarda fallida).
        const situacion = situacionM08.situacion(scope, sujeto);
        if (motivoM05) {
          registrarSiAprobado(scope, situacion, procesoId, motivoM05, origen, ahoraMs);
          return noProcede(motivoM05);
        }
        // Sujeto sin contexto financiero M08 para una operación A3 comprometida: anomalía, sin efectos.
        if (!situacion) return { ok: false, error: "RESULTADO_INCIERTO" };
        const motivoFinanciero = motivoPorSituacion(situacion.tipo);
        if (motivoFinanciero === "integridad") return { ok: false, error: "RESULTADO_INCIERTO" };
        if (motivoFinanciero) return noProcede(motivoFinanciero);
        if (situacion.tipo !== "aprobado_verificado") return { ok: false, error: "RESULTADO_INCIERTO" };
        // 8. Aprobación verificada concordante.
        if (
          !aprobacionConcordante(situacion, {
            identidad,
            requeridoCentimos: op.instantanea.requeridoCentimos,
            huellaInstantanea: op.instantanea.huella,
          })
        ) {
          registrarSiAprobado(scope, situacion, procesoId, "PAGO_DISCORDANTE", origen, ahoraMs);
          return noProcede("PAGO_DISCORDANTE");
        }
        // 9. Pase de destino: solo esta escritura y este proceso, tras las guardas.
        let emitidos = pases.get(scope);
        if (!emitidos) pases.set(scope, (emitidos = new Set()));
        emitidos.add(procesoId);
        // 10. Aplicación participante M08 (no abre ni confirma transacción).
        const aplicacion = aplicacionM08.aplicarParaConfirmar(scope, {
          identidad,
          intentoId: situacion.intentoId,
          destino: sujeto,
          huellaInstantanea: op.instantanea.huella,
          requeridoCentimos: op.instantanea.requeridoCentimos,
          receptorId: situacion.receptorId,
          moneda: "PEN",
        });
        if (!aplicacion.ok) throw new AbortoTxC(motivoPorAplicacionRechazada(aplicacion.motivo));
        const c = aplicacion.constancia;
        if (
          aplicacion.replay ||
          c.destino.autoridad !== "M05" ||
          c.destino.procesoId !== procesoId ||
          c.operacionId !== identidad.operacionId ||
          c.intentoId !== situacion.intentoId ||
          c.importeCentimos !== op.instantanea.requeridoCentimos ||
          c.moneda !== "PEN" ||
          !esIdPublicoValido(c.aplicacionId)
        ) {
          throw new AbortoTxC("integridad");
        }
        // 11. Reserva y evaluación de éxito; 12. commit conjunto por el coordinador.
        const reserva: ReservaPersistida = {
          reservaId: deps.generadorIds.nuevaReservaId(),
          identidad,
          clienteId: op.instantanea.clienteId,
          establecimientoId: op.instantanea.establecimientoId,
          aplicacionId: c.aplicacionId,
          origen,
          confirmadaEnMs: ahoraMs,
          instantanea: op.instantanea,
        };
        repoReservas.insertarReserva(scope, reserva);
        repoReservas.registrarEvaluacion(scope, {
          procesoId,
          resultado: "CONFIRMADA",
          origen,
          intentoId: situacion.intentoId,
          evaluadaEnMs: ahoraMs,
        });
        return { ok: true, replay: false, reserva: dto(reserva) };
      });
    } catch (error) {
      if (error instanceof AbortoTxC) {
        return error.resultado === "integridad"
          ? { ok: false, error: "RESULTADO_INCIERTO" }
          : noProcede(error.resultado);
      }
      if (esErrorContencion(error)) return { ok: false, error: "CONTENCION_TEMPORAL" };
      return { ok: false, error: "RESULTADO_INCIERTO" };
    }
  }

  const confirmacion: ConfirmacionReservasGras = {
    confirmarComoCliente(actor, procesoId) {
      if (!actor || !esIdPublicoValido(actor.id)) return { ok: false, error: "SESION_REQUERIDA" };
      if (actor.rol !== "cliente") return { ok: false, error: "ROL_NO_PERMITIDO" };
      return txC(
        "cliente",
        procesoId,
        (scope, ahoraMs) => {
          const auth = deps.autorizacion.revalidar(scope, ahoraMs, actor, "cliente");
          if (!auth.ok) {
            return { ok: false, error: auth.error === "ROL_NO_PERMITIDO" ? "ROL_NO_PERMITIDO" : "SESION_REQUERIDA" };
          }
          if (auth.valor.id !== actor.id) return { ok: false, error: "SESION_REQUERIDA" };
          return null;
        },
        (op) => op.instantanea.clienteId === actor.id,
      );
    },

    confirmarComoServicio(principal, procesoId) {
      const servicio = deps.autorizacionServicio;
      if (!servicio) return { ok: false, error: "ROL_NO_PERMITIDO" };
      return txC(
        "servicio",
        procesoId,
        (scope, ahoraMs) => (servicio.autoriza(scope, ahoraMs, principal) ? null : { ok: false, error: "ROL_NO_PERMITIDO" }),
        () => true,
      );
    },
  };

  const autoridadDestino: AutoridadDestinoM05 = {
    acreditaDestino(scope, identidad, destino) {
      try {
        if (destino?.autoridad !== "M05" || destino.procesoId !== identidad?.procesoId) return false;
        if (!pases.get(scope)?.has(destino.procesoId)) return false;
        const op = repoInicio.leerOperacionPorProceso(scope, destino.procesoId);
        if (!op || !mismaIdentidad(identidadDe(op), identidad)) return false;
        return repoReservas.reservaPorProceso(scope, destino.procesoId) === null;
      } catch {
        return false;
      }
    },
  };

  const lectorVigencia: LectorVigenciaM05 = {
    vigencia(corte, sujeto, ahoraMs) {
      if (sujeto?.autoridad !== "M05" || !esIdPublicoValido(sujeto.procesoId)) return null;
      const op = repoInicio.leerOperacionPorProceso(corte, sujeto.procesoId);
      if (!op) return null;
      const reserva = repoReservas.reservaPorProceso(corte, sujeto.procesoId);
      // M08 no debe abrir un nuevo cobro si M04 ya no acredita los bloques retenidos.
      if (!reserva && retencionVigente(op.instantanea.venceEnMs, ahoraMs) && !mantieneHorario(corte, op, ahoraMs)) return null;
      return {
        venceEnMs: op.instantanea.venceEnMs,
        retenida: reserva === null && retencionVigente(op.instantanea.venceEnMs, ahoraMs),
        reservaId: reserva?.reservaId ?? null,
      };
    },
  };

  const lectorEvaluaciones: LectorEvaluacionesM05 = {
    evaluaciones(corte, sujeto) {
      if (sujeto?.autoridad !== "M05" || !esIdPublicoValido(sujeto.procesoId)) return [];
      return repoReservas.evaluaciones(corte, sujeto.procesoId);
    },
  };

  return { confirmacion, autoridadDestino, lectorVigencia, lectorEvaluaciones };
}
