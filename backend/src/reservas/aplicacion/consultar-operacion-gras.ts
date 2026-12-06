import { esIdPublicoValido, proyectarOperacion } from "../dominio/seleccion-gras.js";
import type {
  Actor,
  AmbitoInicioGras,
  Corte,
  Escritura,
  FuenteAcreditacionCoberturaM05,
  Id,
  InstantaneaSellada,
  LectorProvisionalM05,
  LecturaRetencionesM05,
  Operacion,
  OperacionesM05,
  RepositorioInicioGras,
  Resultado,
  RevalidacionAutorizacionM01,
  Sujeto,
} from "./puertos-inicio-gras.js";
import { esErrorContencion } from "./iniciar-operacion-gras.js";

export type DependenciasConsultaGras = Readonly<{
  ambito: AmbitoInicioGras;
  repo: RepositorioInicioGras;
  autorizacion?: RevalidacionAutorizacionM01;
}>;

export function crearConsultarOperacionGras(
  deps: DependenciasConsultaGras,
): Pick<OperacionesM05, "consultar"> {
  const { ambito, repo, autorizacion } = deps;

  return {
    consultar(actor: Actor, procesoId: Id): Resultado<Operacion> {
      if (!actor || !esIdPublicoValido(actor.id)) {
        return { ok: false, error: "SESION_REQUERIDA" };
      }
      if (actor.rol !== "cliente") {
        return { ok: false, error: "ROL_NO_PERMITIDO" };
      }
      if (!esIdPublicoValido(procesoId)) {
        return { ok: false, error: "ENTRADA_INVALIDA" };
      }

      try {
        return ambito.enLectura((corte, ahoraMs) => {
          if (autorizacion) {
            const auth = autorizacion.revalidar(corte, ahoraMs, actor);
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

          const persistida = repo.leerOperacionPorProceso(corte, procesoId);
          if (!persistida || persistida.instantanea.clienteId !== actor.id) {
            return { ok: false, error: "NO_ENCONTRADO" };
          }
          return {
            ok: true,
            valor: proyectarOperacion(
              persistida.instantanea,
              persistida.obligacionId,
              persistida.operacionId,
              ahoraMs,
            ),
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

export function crearLecturaRetencionesM05(
  repo: RepositorioInicioGras,
  acreditacion: FuenteAcreditacionCoberturaM05,
): LecturaRetencionesM05 {
  return {
    leer(corte: Corte, consulta) {
      const retenciones = repo.retencionesActivasPorUnidades(
        corte,
        consulta.establecimientoId,
        consulta.unidades,
        consulta.inicioMs,
        consulta.finMs,
        consulta.ahoraMs,
      );
      const evidencia = acreditacion.evaluarCobertura(corte, consulta, retenciones);
      return {
        evidencia,
        retenciones,
      };
    },
  };
}

export function crearLectorProvisionalM05(
  repo: RepositorioInicioGras,
): LectorProvisionalM05 {
  return {
    leerProvisional(scope: Escritura, sujeto: Sujeto): InstantaneaSellada | null {
      if (sujeto.autoridad !== "M05") {
        return null;
      }
      return repo.leerInstantaneaPorProceso(scope, sujeto.procesoId);
    },
  };
}
