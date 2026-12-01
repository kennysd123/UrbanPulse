import { evaluarPeriodo } from "../dominio/periodo-temporal.js";
import type {
  EntradaPeriodo,
  FechaCivil,
} from "../dominio/periodo-temporal.js";
import type {
  EntradaEvaluacionCancha,
  PaqueteEvidencias,
  PeriodoPreparado,
  ResultadoPuroCancha,
  Respaldo,
  Afirmacion,
  ReferenciaResuelta,
  ClaseHecho,
  ClaseEfecto,
  ClaseConsulta,
  HechoSintetico,
  ConcesionSintetica,
  UniversoSintetico,
  Faltante,
  ConfiguracionCancha,
  EvidenciaEspacial,
  EvidenciaOcupaciones,
  CoherenciaEvidencia,
} from "../dominio/contrato-evaluacion-cancha.js";
import {
  evaluarDisponibilidadCanchaConFundamentos, sinFundamentosCancha,
  type ResultadoCanchaConFundamentos,
} from "../dominio/evaluar-disponibilidad-cancha.js";
import type {
  PuertoEvidenciasDisponibilidadCancha,
  ResultadoConsultaDisponibilidadCancha,
  FalloTecnico,
} from "./puerto-evidencias-disponibilidad-cancha.js";

function fechaIgual(a: FechaCivil, b: FechaCivil): boolean {
  return a.anio === b.anio && a.mes === b.mes && a.dia === b.dia;
}

function esObjeto(val: unknown): val is Record<string, unknown> {
  return typeof val === "object" && val !== null && !Array.isArray(val);
}

function esStringNoVacio(val: unknown): val is string {
  return typeof val === "string" && val.length > 0;
}

function esModalidadValida(val: unknown): boolean {
  return val === "cancha" || val === "karaoke" || val === "salon" || val === "recreo";
}

function esArregloDeStrings(val: unknown): val is string[] {
  if (!Array.isArray(val)) return false;
  for (const elemento of val) {
    if (typeof elemento !== "string") return false;
  }
  return true;
}

function esArregloDeIdentificadores(val: unknown): val is string[] {
  return esArregloDeStrings(val) && val.every(id => id.trim().length > 0);
}

function esFechaCivilValida(val: unknown): val is FechaCivil {
  if (!esObjeto(val)) return false;
  return (
    typeof val.anio === "number" &&
    typeof val.mes === "number" &&
    typeof val.dia === "number"
  );
}

function esRespaldoEstructuralmenteValido(val: unknown): val is Respaldo {
  if (!esObjeto(val)) return false;
  return (
    esStringNoVacio(val.evidenciaId) &&
    esStringNoVacio(val.fuenteId) &&
    esStringNoVacio(val.revision) &&
    esStringNoVacio(val.hechoId) &&
    esStringNoVacio(val.criterioRef) &&
    esStringNoVacio(val.acreditacionRef) &&
    esStringNoVacio(val.vigenciaRef)
  );
}

function validarVarianteEvidencia(val: unknown): val is Record<string, unknown> {
  if (!esObjeto(val)) return false;
  switch (val.estado) {
    case "conocida":
      return esRespaldoEstructuralmenteValido(val.respaldo);
    case "desconocida":
      return val.causa === "ausente" ||
        val.causa === "no-inicializada" ||
        val.causa === "sin-acreditacion" ||
        val.causa === "vigencia-no-acreditada";
    case "contradictoria":
      return esArregloDeStrings(val.referencias) &&
        val.referencias.length > 0 &&
        val.referencias.every(esStringNoVacio);
    default:
      return false;
  }
}

function validarProcedencia(val: unknown): boolean {
  if (!esObjeto(val)) return false;
  return (
    (val.naturaleza === "sintetica" || val.naturaleza === "operativa") &&
    esStringNoVacio(val.conjuntoId) &&
    esStringNoVacio(val.visionId) &&
    esStringNoVacio(val.fuenteId) &&
    esStringNoVacio(val.revision)
  );
}

function validarAmbito(val: unknown): boolean {
  if (!esObjeto(val)) return false;
  return (
    esStringNoVacio(val.recursoId) &&
    val.uso === "cancha" &&
    esFechaCivilValida(val.fecha) &&
    validarPeriodoRecibido(val.periodo)
  );
}

function validarPeriodoRecibido(val: unknown): boolean {
  if (!esObjeto(val)) return false;
  for (const extremo of [val.inicio, val.fin]) {
    if (extremo === undefined) continue;
    if (!esObjeto(extremo)) return false;
    if (extremo.fecha !== undefined && !esFechaCivilValida(extremo.fecha)) return false;
    if (
      extremo.hora !== undefined &&
      (!esObjeto(extremo.hora) ||
        typeof extremo.hora.hora !== "number" ||
        typeof extremo.hora.minuto !== "number")
    ) return false;
  }
  const referencia = val.referencia;
  if (referencia === undefined) return true;
  if (!esObjeto(referencia)) return false;
  return referencia.estado === "acreditada"
    ? esStringNoVacio(referencia.zona)
    : referencia.estado === "ambigua" ||
        referencia.estado === "contradictoria" ||
        referencia.estado === "sin-acreditar";
}

const CLASES_HECHO_VALIDAS = new Set<ClaseHecho>([
  "identidad",
  "configuracion",
  "espacio",
  "efecto",
  "limite-faltante",
  "inventario",
]);

const CLASES_EFECTO_VALIDAS = new Set<ClaseEfecto>([
  "compromiso-confirmado",
  "compromiso-externo",
  "restriccion-operativa",
  "efecto-de-recurso-relacionado",
  "tiempo-operativo",
]);

const CONSULTAS_VALIDAS = new Set<unknown>([
  "bloques",
  "relaciones",
  ...CLASES_EFECTO_VALIDAS,
]);

const CLASES_FALTANTE_VALIDAS = new Set<unknown>([
  "configuracion", "espacial", ...CLASES_EFECTO_VALIDAS,
]);

function validarLimiteFaltante(val: unknown): boolean {
  if (
    !esObjeto(val) ||
    !esStringNoVacio(val.faltanteId) ||
    !CLASES_FALTANTE_VALIDAS.has(val.clase) ||
    !Array.isArray(val.afectados) ||
    val.afectados.length === 0 ||
    !Array.isArray(val.objetivosAfectados)
  ) return false;
  for (const ambito of val.afectados) {
    if (!validarAmbito(ambito)) {
      return false;
    }
  }
  for (const objetivo of val.objetivosAfectados) {
    if (!esObjeto(objetivo)) return false;
    if (objetivo.tipo === "seleccion") continue;
    if (
      (objetivo.tipo !== "hecho" && objetivo.tipo !== "referencia" && objetivo.tipo !== "fuente") ||
      !esStringNoVacio(objetivo.id)
    ) return false;
  }
  return true;
}

function validarFaltantes(val: unknown): boolean {
  if (!Array.isArray(val) || val.length === 0) return false;
  for (const faltante of val) {
    if (
      !esObjeto(faltante) ||
      !esStringNoVacio(faltante.faltanteId) ||
      !CLASES_FALTANTE_VALIDAS.has(faltante.clase) ||
      !esObjeto(faltante.delimitacion)
    ) return false;
    const { estado, limite, respaldo } = faltante.delimitacion;
    if (estado === "desconocida") continue;
    if (
      estado !== "acotada" ||
      !validarLimiteFaltante(limite) ||
      !esRespaldoEstructuralmenteValido(respaldo)
    ) return false;
  }
  return true;
}

const REGLAS_CRITERIO_VALIDAS = new Set([
  "igualdad-con-testigo",
  "proyeccion-exhaustiva",
  "huellas-disjuntas",
  "cruce-mismo-uso",
]);

function validarEstructuraAfirmacion(val: unknown): val is Afirmacion {
  if (!esObjeto(val)) return false;
  switch (val.clase) {
    case "criterio":
      return typeof val.regla === "string" && REGLAS_CRITERIO_VALIDAS.has(val.regla);
    case "acreditacion":
      return (
        esStringNoVacio(val.hechoId) && esStringNoVacio(val.concesionId)
      );
    case "vigencia":
    case "espacio":
      return esStringNoVacio(val.hechoId);
    case "cobertura": {
      if (
        !esStringNoVacio(val.inventarioId) ||
        !CONSULTAS_VALIDAS.has(val.consulta) ||
        !esArregloDeIdentificadores(val.elementosIds)
      ) {
        return false;
      }
      if (val.respaldoInventario !== undefined) {
        if (!esRespaldoEstructuralmenteValido(val.respaldoInventario)) {
          return false;
        }
      }
      return true;
    }
    case "alcance":
      if (!Array.isArray(val.hechosEspaciales)) return false;
      if (val.hechosEspaciales.length !== 2) return false;
      return (
        esStringNoVacio(val.hechosEspaciales[0]) &&
        esStringNoVacio(val.hechosEspaciales[1])
      );
    case "incompatibilidad":
      return (
        esStringNoVacio(val.hechoId) && esStringNoVacio(val.efectoId)
      );
    case "coherencia":
    case "mecanismo":
      return esStringNoVacio(val.corteId);
    default:
      return false;
  }
}

function validarEstructuraPaquete(
  paquete: unknown,
): paquete is PaqueteEvidencias<EntradaPeriodo> {
  if (!esObjeto(paquete)) return false;
  if (
    paquete.naturaleza !== "sintetica" &&
    paquete.naturaleza !== "operativa"
  ) {
    return false;
  }

  // baseSintetica
  const base = paquete.baseSintetica;
  if (!esObjeto(base)) return false;
  if (!esStringNoVacio(base.conjuntoId)) return false;
  if (!esObjeto(base.corte)) return false;
  if (
    !esStringNoVacio(base.corte.corteId) ||
    !esStringNoVacio(base.corte.visionId) ||
    !Array.isArray(base.corte.versiones) ||
    base.corte.versiones.length === 0
  ) {
    return false;
  }
  for (const v of base.corte.versiones) {
    if (
      !esObjeto(v) ||
      !esStringNoVacio(v.fuenteId) ||
      !esStringNoVacio(v.revision)
    ) {
      return false;
    }
  }

  // concesiones
  if (!Array.isArray(base.concesiones)) return false;
  for (const c of base.concesiones) {
    if (!esObjeto(c)) return false;
    if (
      !esStringNoVacio(c.concesionId) ||
      !esStringNoVacio(c.emisorId) ||
      !esStringNoVacio(c.fuenteId) ||
      !esStringNoVacio(c.revision) ||
      !esArregloDeStrings(c.clases) ||
      c.clases.length === 0 ||
      !c.clases.every((clase) => CLASES_HECHO_VALIDAS.has(clase as ClaseHecho)) ||
      !validarAmbito(c.ambito) ||
      (c.estado !== "habilitada" && c.estado !== "retirada")
    ) {
      return false;
    }
  }

  // universos
  if (!Array.isArray(base.universos)) return false;
  for (const u of base.universos) {
    if (!esObjeto(u)) return false;
    if (
      !esStringNoVacio(u.universoId) ||
      !validarProcedencia(u.procedencia) ||
      !validarAmbito(u.ambito) ||
      !CONSULTAS_VALIDAS.has(u.consulta) ||
      (u.aplicabilidad !== "aplica" && u.aplicabilidad !== "no-aplica") ||
      !esArregloDeIdentificadores(u.miembros)
    ) {
      return false;
    }
  }

  // hechos
  if (!Array.isArray(base.hechos)) return false;
  for (const h of base.hechos) {
    if (!esObjeto(h)) return false;
    if (
      !esStringNoVacio(h.hechoId) ||
      !validarProcedencia(h.procedencia) ||
      !validarAmbito(h.ambito) ||
      !esStringNoVacio(h.emisorId) ||
      !esObjeto(h.vigencia) ||
      (h.vigencia.estado !== "vigente" && h.vigencia.estado !== "retirado") ||
      !validarPeriodoRecibido(h.vigencia.periodo) ||
      !esObjeto(h.datos) ||
      !CLASES_HECHO_VALIDAS.has(h.datos.clase as any)
    ) {
      return false;
    }
    const d = h.datos;
    if (d.clase === "identidad") {
      if (
        !esStringNoVacio(d.recursoId) ||
        !esStringNoVacio(d.establecimientoId) ||
        !esModalidadValida(d.modalidad)
      ) {
        return false;
      }
    } else if (d.clase === "configuracion") {
      if (
        !esStringNoVacio(d.revisionConfiguracion) ||
        !Array.isArray(d.bloques)
      ) {
        return false;
      }
      for (const b of d.bloques) {
        if (
          !esObjeto(b) ||
          !esStringNoVacio(b.bloqueId) ||
          !validarPeriodoRecibido(b.periodo)
        ) {
          return false;
        }
      }
    } else if (d.clase === "espacio") {
      if (!esArregloDeIdentificadores(d.unidadesUso) || d.unidadesUso.length === 0) return false;
    } else if (d.clase === "efecto") {
      if (
        !esStringNoVacio(d.efectoId) ||
        !CLASES_EFECTO_VALIDAS.has(d.claseEfecto as any) ||
        !esStringNoVacio(d.recursoAfectadoId) ||
        !validarPeriodoRecibido(d.periodo)
      ) {
        return false;
      }
    } else if (d.clase === "limite-faltante") {
      if (!validarLimiteFaltante(d.limite)) {
        return false;
      }
    } else if (d.clase === "inventario") {
      if (
        !CONSULTAS_VALIDAS.has(d.consulta) ||
        !esStringNoVacio(d.universoRef) ||
        (d.estado !== "enumerado" && d.estado !== "no-aplicable") ||
        !esArregloDeIdentificadores(d.miembros)
      ) {
        return false;
      }
    }
  }

  // referencias
  if (!Array.isArray(paquete.referencias)) return false;
  for (const ref of paquete.referencias) {
    if (!esObjeto(ref)) return false;
    if (!esStringNoVacio(ref.ref)) return false;
    if (!validarProcedencia(ref.procedencia) || !validarAmbito(ref.ambito)) {
      return false;
    }
    if (!validarEstructuraAfirmacion(ref)) return false;
  }

  // recurso
  if (!validarVarianteEvidencia(paquete.recurso)) return false;
  if (paquete.recurso.estado === "conocida") {
    const rCont = paquete.recurso.contenido;
    if (
      !esObjeto(rCont) ||
      !esStringNoVacio(rCont.recursoId) ||
      !esStringNoVacio(rCont.establecimientoId) ||
      !esModalidadValida(rCont.modalidad)
    ) {
      return false;
    }
  }

  // configuracion
  if (!validarVarianteEvidencia(paquete.configuracion)) return false;
  if (paquete.configuracion.estado === "conocida") {
    const cfgCont = paquete.configuracion.contenido;
    if (
      !esObjeto(cfgCont) ||
      !esStringNoVacio(cfgCont.recursoId) ||
      !esFechaCivilValida(cfgCont.fecha) ||
      !esStringNoVacio(cfgCont.revisionConfiguracion) ||
      !esObjeto(cfgCont.cobertura) ||
      !(cfgCont.cobertura.estado === "completa"
        ? esStringNoVacio(cfgCont.cobertura.fundamentoRef)
        : cfgCont.cobertura.estado === "parcial" &&
          validarFaltantes(cfgCont.cobertura.faltantes)) ||
      !Array.isArray(cfgCont.bloques)
    ) {
      return false;
    }
    for (const b of cfgCont.bloques) {
      if (
        !esObjeto(b) ||
        !esStringNoVacio(b.bloqueId) ||
        !validarPeriodoRecibido(b.periodo)
      ) {
        return false;
      }
    }
  }

  // espacial
  if (!validarVarianteEvidencia(paquete.espacial)) return false;
  if (paquete.espacial.estado === "conocida") {
    const espCont = paquete.espacial.contenido;
    if (
      !esObjeto(espCont) ||
      !validarAmbito(espCont.ambito) ||
      !esStringNoVacio(espCont.espacioEvaluadoRef) ||
      !esObjeto(espCont.coberturaRelaciones) ||
      !(espCont.coberturaRelaciones.estado === "completa"
        ? esStringNoVacio(espCont.coberturaRelaciones.delimitacionRef)
        : espCont.coberturaRelaciones.estado === "parcial" &&
          validarFaltantes(espCont.coberturaRelaciones.relacionesPendientes)) ||
      !Array.isArray(espCont.relaciones)
    ) {
      return false;
    }
    for (const rel of espCont.relaciones) {
      if (!esObjeto(rel)) return false;
      if (
        !esStringNoVacio(rel.otroRecursoId) ||
        !esStringNoVacio(rel.alcanceRef) ||
        (rel.relacion !== "independencia-acreditada" &&
          rel.relacion !== "interferencia-acreditada") ||
        !esRespaldoEstructuralmenteValido(rel.respaldo)
      ) {
        return false;
      }
    }
  }

  // ocupaciones
  if (!validarVarianteEvidencia(paquete.ocupaciones)) return false;
  if (paquete.ocupaciones.estado === "conocida") {
    const ocuCont = paquete.ocupaciones.contenido;
    if (
      !esObjeto(ocuCont) ||
      !validarAmbito(ocuCont.ambito) ||
      !esObjeto(ocuCont.cobertura) ||
      !Array.isArray(ocuCont.efectos)
    ) {
      return false;
    }
    for (const clase of CLASES_EFECTO_VALIDAS) {
      const cob = (ocuCont.cobertura as Record<string, unknown>)[clase];
      if (!esObjeto(cob)) return false;
      if (cob.estado === "completa" || cob.estado === "no-aplicable") {
        if (!esRespaldoEstructuralmenteValido(cob.respaldo)) {
          return false;
        }
      } else if (cob.estado === "parcial") {
        if (!validarFaltantes(cob.faltantes)) return false;
      } else if (cob.estado !== "desconocida" && cob.estado !== "no-inicializada") {
        return false;
      }
    }
    for (const ef of ocuCont.efectos) {
      if (!validarVarianteEvidencia(ef)) return false;
      if (ef.estado === "conocida") {
        const c = ef.contenido;
        if (
          !esObjeto(c) ||
          !esStringNoVacio(c.efectoId) ||
          !CLASES_EFECTO_VALIDAS.has(c.clase as any) ||
          !esStringNoVacio(c.recursoAfectadoId) ||
          !validarPeriodoRecibido(c.periodo) ||
          !esStringNoVacio(c.fundamentoIncompatibilidadRef)
        ) {
          return false;
        }
      }
    }
  }

  // coherencia
  if (!esObjeto(paquete.coherencia)) return false;
  if (
    paquete.coherencia.estado !== "acreditada" &&
    paquete.coherencia.estado !== "no-acreditada"
  ) {
    return false;
  }
  if (paquete.coherencia.estado === "acreditada") {
    if (
      !esStringNoVacio(paquete.coherencia.visionId) ||
      !esStringNoVacio(paquete.coherencia.mecanismoRef) ||
      !esStringNoVacio(paquete.coherencia.respaldoRef) ||
      !Array.isArray(paquete.coherencia.revisiones) ||
      paquete.coherencia.revisiones.length === 0
    ) {
      return false;
    }
    for (const rev of paquete.coherencia.revisiones) {
      if (
        !esObjeto(rev) ||
        !esStringNoVacio(rev.fuenteId) ||
        !esStringNoVacio(rev.revision)
      ) {
        return false;
      }
    }
  } else if (
    paquete.coherencia.causa !== "cambio-detectado" &&
    paquete.coherencia.causa !== "revisiones-incompatibles" &&
    paquete.coherencia.causa !== "cobertura-de-revisiones-insuficiente"
  ) {
    return false;
  }

  return true;
}

function prepararPeriodo(entrada: EntradaPeriodo): PeriodoPreparado {
  const evaluado = evaluarPeriodo(entrada);
  if (evaluado.estado === "valido") {
    return {
      estado: "valido",
      periodo: evaluado.periodo,
    };
  }
  return {
    estado: "no-acreditado",
    causas: evaluado.causas,
  };
}

function prepararPaquete(
  paquete: PaqueteEvidencias<EntradaPeriodo>,
): PaqueteEvidencias<PeriodoPreparado> {
  const baseSintetica: any = {
    ...paquete.baseSintetica,
    concesiones: paquete.baseSintetica.concesiones.map((c) => ({
      ...c,
      ambito: {
        ...c.ambito,
        periodo: prepararPeriodo(c.ambito.periodo),
      },
    })),
    universos: paquete.baseSintetica.universos.map((u) => ({
      ...u,
      ambito: {
        ...u.ambito,
        periodo: prepararPeriodo(u.ambito.periodo),
      },
    })),
    hechos: paquete.baseSintetica.hechos.map((h) => {
      let datosPreparados: any = h.datos;
      if (h.datos.clase === "configuracion") {
        datosPreparados = {
          ...h.datos,
          bloques: h.datos.bloques.map((b) => ({
            ...b,
            periodo: prepararPeriodo(b.periodo),
          })),
        };
      } else if (h.datos.clase === "efecto") {
        datosPreparados = {
          ...h.datos,
          periodo: prepararPeriodo(h.datos.periodo),
        };
      } else if (h.datos.clase === "limite-faltante") {
        datosPreparados = {
          ...h.datos,
          limite: {
            ...h.datos.limite,
            afectados: h.datos.limite.afectados.map((a) => ({
              ...a,
              periodo: prepararPeriodo(a.periodo),
            })),
          },
        };
      }
      return {
        ...h,
        ambito: {
          ...h.ambito,
          periodo: prepararPeriodo(h.ambito.periodo),
        },
        vigencia: {
          ...h.vigencia,
          periodo: prepararPeriodo(h.vigencia.periodo),
        },
        datos: datosPreparados,
      };
    }),
  };

  const referencias: any = paquete.referencias.map((r) => ({
    ...r,
    ambito: {
      ...r.ambito,
      periodo: prepararPeriodo(r.ambito.periodo),
    },
  }));

  const recurso: any = paquete.recurso;

  let configuracion: any = paquete.configuracion;
  if (paquete.configuracion.estado === "conocida") {
    configuracion = {
      ...paquete.configuracion,
      contenido: {
        ...paquete.configuracion.contenido,
        bloques: paquete.configuracion.contenido.bloques.map((b) => ({
          ...b,
          periodo: prepararPeriodo(b.periodo),
        })),
        cobertura:
          paquete.configuracion.contenido.cobertura.estado === "parcial"
            ? {
                ...paquete.configuracion.contenido.cobertura,
                faltantes:
                  paquete.configuracion.contenido.cobertura.faltantes.map(
                    (f) =>
                      f.delimitacion.estado === "acotada"
                        ? {
                            ...f,
                            delimitacion: {
                              ...f.delimitacion,
                              limite: {
                                ...f.delimitacion.limite,
                                afectados:
                                  f.delimitacion.limite.afectados.map((a) => ({
                                    ...a,
                                    periodo: prepararPeriodo(a.periodo),
                                  })),
                              },
                            },
                          }
                        : f,
                  ),
              }
            : paquete.configuracion.contenido.cobertura,
      },
    };
  }

  let espacial: any = paquete.espacial;
  if (paquete.espacial.estado === "conocida") {
    espacial = {
      ...paquete.espacial,
      contenido: {
        ...paquete.espacial.contenido,
        ambito: {
          ...paquete.espacial.contenido.ambito,
          periodo: prepararPeriodo(paquete.espacial.contenido.ambito.periodo),
        },
        coberturaRelaciones:
          paquete.espacial.contenido.coberturaRelaciones.estado === "parcial"
            ? {
                ...paquete.espacial.contenido.coberturaRelaciones,
                relacionesPendientes:
                  paquete.espacial.contenido.coberturaRelaciones.relacionesPendientes.map(
                    (f) =>
                      f.delimitacion.estado === "acotada"
                        ? {
                            ...f,
                            delimitacion: {
                              ...f.delimitacion,
                              limite: {
                                ...f.delimitacion.limite,
                                afectados:
                                  f.delimitacion.limite.afectados.map((a) => ({
                                    ...a,
                                    periodo: prepararPeriodo(a.periodo),
                                  })),
                              },
                            },
                          }
                        : f,
                  ),
              }
            : paquete.espacial.contenido.coberturaRelaciones,
      },
    };
  }

  let ocupaciones: any = paquete.ocupaciones;
  if (paquete.ocupaciones.estado === "conocida") {
    const ocuCont = paquete.ocupaciones.contenido;
    const cobPreparada: Record<string, unknown> = {};
    for (const k of CLASES_EFECTO_VALIDAS) {
      const v = ocuCont.cobertura[k];
      if (v.estado === "parcial") {
        cobPreparada[k] = {
          ...v,
          faltantes: v.faltantes.map((f) =>
            f.delimitacion.estado === "acotada"
              ? {
                  ...f,
                  delimitacion: {
                    ...f.delimitacion,
                    limite: {
                      ...f.delimitacion.limite,
                      afectados: f.delimitacion.limite.afectados.map((a) => ({
                        ...a,
                        periodo: prepararPeriodo(a.periodo),
                      })),
                    },
                  },
                }
              : f,
          ),
        };
      } else {
        cobPreparada[k] = v;
      }
    }

    ocupaciones = {
      ...paquete.ocupaciones,
      contenido: {
        ...ocuCont,
        ambito: {
          ...ocuCont.ambito,
          periodo: prepararPeriodo(ocuCont.ambito.periodo),
        },
        cobertura: cobPreparada,
        efectos: ocuCont.efectos.map((e) =>
          e.estado === "conocida"
            ? {
                ...e,
                contenido: {
                  ...e.contenido,
                  periodo: prepararPeriodo(e.contenido.periodo),
                },
              }
            : e,
        ),
      },
    };
  }

  return {
    naturaleza: paquete.naturaleza,
    baseSintetica,
    referencias,
    recurso,
    configuracion,
    espacial,
    ocupaciones,
    coherencia: paquete.coherencia,
  } as PaqueteEvidencias<PeriodoPreparado>;
}

export async function consultarDisponibilidadCancha(
  entrada: EntradaEvaluacionCancha,
  puerto: PuertoEvidenciasDisponibilidadCancha,
): Promise<ResultadoConsultaDisponibilidadCancha> {
  const resultado = await consultarDisponibilidadCanchaConFundamentos(entrada, puerto);
  return resultado.tipo === "fallo-tecnico" ? resultado : sinFundamentosCancha(resultado);
}

export async function consultarDisponibilidadCanchaConFundamentos(
  entrada: EntradaEvaluacionCancha,
  puerto: PuertoEvidenciasDisponibilidadCancha,
): Promise<ResultadoCanchaConFundamentos | FalloTecnico> {
  // Pre-validación de entrada (sin llamar al puerto si es intrínsecamente inválida)
  if (
    !esObjeto(entrada) ||
    !esFechaCivilValida(entrada.fecha) ||
    !validarPeriodoRecibido(entrada.periodoSeleccionado)
  ) {
    return { tipo: "entrada-invalida", causas: ["estructura"] };
  }

  if (
    typeof entrada.recursoId !== "string" ||
    entrada.recursoId.trim() === "" ||
    typeof entrada.bloque?.bloqueId !== "string" ||
    entrada.bloque.bloqueId.trim() === "" ||
    typeof entrada.bloque?.revisionSeleccionada !== "string" ||
    entrada.bloque.revisionSeleccionada.trim() === ""
  ) {
    return {
      tipo: "entrada-invalida",
      causas: ["identificador"],
    };
  }

  const evalPeriodoEntrada = evaluarPeriodo(entrada.periodoSeleccionado);
  if (evalPeriodoEntrada.estado !== "valido") {
    const causas = evalPeriodoEntrada.causas;
    return {
      tipo: "entrada-invalida",
      causas: [causas[0], ...causas.slice(1)],
    };
  }

  if (!fechaIgual(entrada.fecha, evalPeriodoEntrada.periodo.inicio.fecha)) {
    return {
      tipo: "entrada-invalida",
      causas: ["fecha-distinta-del-inicio"],
    };
  }

  // Adquisición única
  let respuestaPuerto: any;
  try {
    respuestaPuerto = await puerto.obtener(entrada);
  } catch {
    return {
      tipo: "fallo-tecnico",
      causa: "lectura-fallida",
    };
  }

  if (!esObjeto(respuestaPuerto) || typeof respuestaPuerto.tipo !== "string") {
    return {
      tipo: "fallo-tecnico",
      causa: "contrato-de-evidencia-invalido",
    };
  }

  if (respuestaPuerto.tipo === "fallo-tecnico") {
    if (
      respuestaPuerto.causa === "lectura-fallida" ||
      respuestaPuerto.causa === "contrato-de-evidencia-invalido"
    ) {
      return {
        tipo: "fallo-tecnico",
        causa: respuestaPuerto.causa,
      };
    }
    return {
      tipo: "fallo-tecnico",
      causa: "contrato-de-evidencia-invalido",
    };
  }

  if (
    respuestaPuerto.tipo !== "obtenida" ||
    !esObjeto(respuestaPuerto.paquete)
  ) {
    return {
      tipo: "fallo-tecnico",
      causa: "contrato-de-evidencia-invalido",
    };
  }

  const paqueteCrudo = respuestaPuerto.paquete;

  // Validación de estructura runtime
  if (!validarEstructuraPaquete(paqueteCrudo)) {
    return {
      tipo: "fallo-tecnico",
      causa: "contrato-de-evidencia-invalido",
    };
  }

  // Preparación temporal
  const paquetePreparado = prepararPaquete(paqueteCrudo);

  // Invocación de evaluación pura en Dominio
  return evaluarDisponibilidadCanchaConFundamentos(entrada, paquetePreparado);
}
