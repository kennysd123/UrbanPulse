import {
  MAX_BLOQUES_OPERACION_GRAS,
  MAX_INICIOS_VENTANA,
  RETENCION_GRAS_MS,
  VENTANA_CUOTA_MS,
  esClaveHttpValida,
  esIdPublicoValido,
  proyectarOperacion,
  validarCoberturaEvidencias,
  validarEntradaInicioHttp,
  validarImporteYOpconEfectiva,
  validarSeleccionOferta,
} from "../dominio/seleccion-gras.js";
import type {
  Actor,
  AmbitoInicioGras,
  CanonGrasV2,
  ConfirmacionPersistidaM05,
  FuenteCondicionesCF02,
  GeneradorIdsInicioGras,
  InicioHttp,
  Instantanea,
  InstantaneaSellada,
  LecturaTitularM02,
  ObligacionInicioM08,
  Operacion,
  OperacionesM05,
  RepositorioInicioGras,
  Resultado,
  RevalidacionAutorizacionM01,
} from "./puertos-inicio-gras.js";

export type DependenciasInicioGras = Readonly<{
  ambito: AmbitoInicioGras;
  repo: RepositorioInicioGras;
  cf02: FuenteCondicionesCF02;
  m02: LecturaTitularM02;
  m08: ObligacionInicioM08;
  canon: CanonGrasV2;
  generadorIds: GeneradorIdsInicioGras;
  autorizacion?: RevalidacionAutorizacionM01;
  /**
   * UX02 FINAL-REMEDIATION-M05-01: confirmación persistida de M05-B. Sin ella (composición sin tramo M05-B no hay
   * Reservas confirmadas), toda retención vigente cuenta, como en la regla anterior.
   */
  confirmaciones?: ConfirmacionPersistidaM05;
}>;

export function esErrorContencion(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const err = error as { code?: unknown; errcode?: unknown; message?: unknown };
  return (
    err.code === "ERR_SQLITE_ERROR" &&
    (err.errcode === 5 ||
      err.errcode === 6 ||
      (typeof err.message === "string" && /busy|locked/i.test(err.message)))
  );
}

export function crearIniciarOperacionGras(
  deps: DependenciasInicioGras,
): Pick<OperacionesM05, "iniciar"> {
  const { ambito, repo, cf02, m02, m08, canon, generadorIds, autorizacion, confirmaciones } = deps;

  return {
    iniciar(
      actor: Actor,
      claveHttp: string,
      entrada: InicioHttp,
    ): Resultado<Readonly<{ replay: boolean; operacion: Operacion }>> {
      if (!actor || !esIdPublicoValido(actor.id)) {
        return { ok: false, error: "SESION_REQUERIDA" };
      }
      if (actor.rol !== "cliente") {
        return { ok: false, error: "ROL_NO_PERMITIDO" };
      }
      if (!esClaveHttpValida(claveHttp)) {
        return { ok: false, error: "ENTRADA_INVALIDA" };
      }

      const validada = validarEntradaInicioHttp(entrada);
      if (!validada.ok) {
        return validada;
      }
      const entradaHttp = validada.valor;
      const canonHttp = canon.canonHttp(entradaHttp);
      const canonJson = new TextDecoder("utf-8", { fatal: true }).decode(canonHttp.bytes);

      try {
        return ambito.enEscritura((scope, ahoraMs) => {
          if (autorizacion) {
            const auth = autorizacion.revalidar(scope, ahoraMs, actor);
            if (!auth.ok) {
              return auth;
            }
            if (auth.valor.id !== actor.id) {
              return { ok: false, error: "SESION_REQUERIDA" };
            }
            if (auth.valor.rol !== "cliente") {
              return { ok: false, error: "ROL_NO_PERMITIDO" };
            }
          }

          const previa = repo.buscarIdempotencia(scope, actor.id, claveHttp);
          if (previa) {
            if (previa.huella !== canonHttp.sha256) {
              return { ok: false, error: "CLAVE_IDEMPOTENTE_INCONGRUENTE" };
            }
            const persistida = repo.leerOperacionPorProceso(scope, previa.procesoId);
            if (!persistida) {
              return { ok: false, error: "RESULTADO_INCIERTO" };
            }
            return {
              ok: true,
              valor: {
                replay: true,
                operacion: proyectarOperacion(
                  persistida.instantanea,
                  persistida.obligacionId,
                  persistida.operacionId,
                  ahoraMs,
                ),
              },
            };
          }

          if (entradaHttp.clavesDeBloque.length > MAX_BLOQUES_OPERACION_GRAS) {
            return { ok: false, error: "SELECCION_INCOMPATIBLE" };
          }

          // Una operación pendiente por cliente. Desde UX02 FINAL-REMEDIATION-M05-01, la retención de un proceso con
          // Reserva confirmada y persistida por M05 ya no cuenta como pendiente: su ocupación la sostiene la Reserva.
          // La lectura ocurre en el mismo ámbito de escritura que la nueva retención (atomicidad y concurrencia).
          const pendientes = repo
            .procesosConRetencionActivaCliente(scope, actor.id, ahoraMs)
            .filter((procesoId) => !confirmaciones?.reservaConfirmada(scope, procesoId));
          if (pendientes.length > 0) {
            return { ok: false, error: "RETENCION_ACTIVA_EXISTENTE" };
          }

          const recientes = repo.adquisicionesRecientesCliente(
            scope,
            actor.id,
            ahoraMs - VENTANA_CUOTA_MS,
          );
          if (recientes.length >= MAX_INICIOS_VENTANA) {
            const masAntigua = recientes[recientes.length - MAX_INICIOS_VENTANA];
            const restanteMs = masAntigua + VENTANA_CUOTA_MS - ahoraMs;
            const retryAfterSegundos = Math.max(1, Math.ceil(restanteMs / 1000));
            return {
              ok: false,
              error: "LIMITE_INICIOS_EXCEDIDO",
              retryAfterSegundos,
            };
          }

          const resCondiciones = cf02.reevaluar(
            scope,
            {
              establecimientoId: entradaHttp.establecimientoId,
              recursoId: entradaHttp.recursoId,
              clavesDeBloque: entradaHttp.clavesDeBloque,
            },
            entradaHttp.opcion,
          );
          if (!resCondiciones.ok) {
            return resCondiciones;
          }
          if (resCondiciones.valor.cobertura !== "Libre") {
            return { ok: false, error: "COBERTURA_INSUFICIENTE" };
          }

          const { oferta, condicionesVersion, opcionEfectiva, requeridoCentimos } =
            resCondiciones.valor;

          if (
            condicionesVersion !== entradaHttp.condicionesVersion ||
            canon.canonCondiciones(oferta).sha256 !== condicionesVersion
          ) {
            return { ok: false, error: "REVISION_COMERCIAL_DESACTUALIZADA" };
          }

          const titularidad = m02.titular(scope, entradaHttp.establecimientoId);
          if (!titularidad) {
            return { ok: false, error: "NO_ENCONTRADO" };
          }
          if (
            titularidad.propietarioId !== oferta.propietarioId ||
            titularidad.revisionTitular !== oferta.revisiones.titular
          ) {
            return { ok: false, error: "REVISION_COMERCIAL_DESACTUALIZADA" };
          }

          const selRes = validarSeleccionOferta(entradaHttp, oferta, ahoraMs);
          if (!selRes.ok) {
            return selRes;
          }

          if (
            !validarCoberturaEvidencias(
              oferta.evidencias,
              selRes.valor.inicioUsoMs,
              selRes.valor.finUsoMs,
            )
          ) {
            return { ok: false, error: "COBERTURA_INSUFICIENTE" };
          }

          const errImporte = validarImporteYOpconEfectiva(
            oferta,
            entradaHttp.opcion,
            opcionEfectiva,
            requeridoCentimos,
          );
          if (errImporte) {
            return { ok: false, error: errImporte };
          }

          const unidadesOrdenadas = [...oferta.unidades].sort((a, b) =>
            a < b ? -1 : a > b ? 1 : 0,
          );
          const colisiones = repo.retencionesActivasPorUnidades(
            scope,
            oferta.establecimientoId,
            unidadesOrdenadas,
            selRes.valor.inicioUsoMs,
            selRes.valor.finUsoMs,
            ahoraMs,
          );
          if (colisiones.length > 0) {
            return { ok: false, error: "COBERTURA_INSUFICIENTE" };
          }

          const procesoId = generadorIds.nuevoProcesoId();
          const retencionId = generadorIds.nuevaRetencionId();
          const venceEnMs = ahoraMs + RETENCION_GRAS_MS;

          const instantanea: Instantanea = {
            procesoId,
            clienteId: actor.id,
            retencionId,
            establecimientoId: oferta.establecimientoId,
            recursoId: oferta.recursoId,
            propietarioId: oferta.propietarioId,
            revisiones: oferta.revisiones,
            huellaComposicion: oferta.huellaComposicion,
            evidencias: oferta.evidencias,
            bloques: selRes.valor.bloques,
            unidades: unidadesOrdenadas,
            condicionesVersion,
            inicioUsoMs: selRes.valor.inicioUsoMs,
            finUsoMs: selRes.valor.finUsoMs,
            adquiridaEnMs: ahoraMs,
            venceEnMs,
            moneda: "PEN",
            modoPago: oferta.modalidad,
            opcionEfectiva: opcionEfectiva!,
            totalCentimos: oferta.totalCentimos,
            adelantoCentimos: oferta.adelantoCentimos,
            requeridoCentimos: requeridoCentimos!,
          };

          const huellaInstantanea = canon.canonInstantanea(instantanea).sha256;
          const sellada: InstantaneaSellada = { ...instantanea, huella: huellaInstantanea };

          repo.guardarPadresEInstantanea(scope, sellada);

          const claveInterna = canon.canonClaveInterna({
            perfil: "https",
            procesoId,
          }).sha256;

          const referencia = m08.fijarEnInicio(scope, {
            sujeto: { autoridad: "M05", procesoId },
            canon: {
              version: 2,
              perfil: "https",
              claveInterna,
              huellaInstantanea,
            },
          });

          repo.guardarResultadoEIdempotencia(scope, {
            actorId: actor.id,
            claveHttp,
            canonJson,
            huellaHttp: canonHttp.sha256,
            procesoId,
            retencionId,
            operacionId: referencia.operacionId,
            obligacionId: referencia.obligacionId,
          });

          return {
            ok: true,
            valor: {
              replay: false,
              operacion: proyectarOperacion(
                instantanea,
                referencia.obligacionId,
                referencia.operacionId,
                ahoraMs,
              ),
            },
          };
        });
      } catch (error) {
        if (esErrorContencion(error)) {
          return { ok: false, error: "CONTENCION_TEMPORAL" };
        }
        return { ok: false, error: "RESULTADO_INCIERTO" };
      }
    },
  };
}
