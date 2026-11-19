import {
  evaluarPeriodo,
  compararExtremos,
} from "./periodo-temporal.js";
import type {
  FechaCivil,
  ExtremoCompleto,
  PeriodoValidado,
} from "./periodo-temporal.js";
import { interseccionTemporal } from "./interseccion-temporal.js";
import type {
  Ambito,
  EntradaEvaluacionCancha,
  PaqueteEvidencias,
  PeriodoPreparado,
  ResultadoPuroCancha,
  Respaldo,
  HechoSintetico,
  ConcesionSintetica,
  UniversoSintetico,
  ReferenciaResuelta,
  ClaseHecho,
  ClaseConsulta,
  Faltante,
  MotivoIndeterminado,
} from "./contrato-evaluacion-cancha.js";

type MotivoRespaldo = "insuficiente" | "contradictorio" | "vision-no-coherente";

function fechaIgual(a: FechaCivil, b: FechaCivil): boolean {
  return a.anio === b.anio && a.mes === b.mes && a.dia === b.dia;
}

function extremoIgual(a: ExtremoCompleto, b: ExtremoCompleto): boolean {
  return (
    fechaIgual(a.fecha, b.fecha) &&
    a.hora.hora === b.hora.hora &&
    a.hora.minuto === b.hora.minuto
  );
}

function esPeriodoValido(
  p: PeriodoPreparado,
): p is Readonly<{ estado: "valido"; periodo: PeriodoValidado }> {
  return p.estado === "valido";
}

function contienePeriodo(
  contenedor: PeriodoValidado,
  contenido: PeriodoValidado,
): boolean {
  return (
    compararExtremos(contenedor.inicio, contenido.inicio) <= 0 &&
    compararExtremos(contenido.fin, contenedor.fin) <= 0
  );
}

function compararAmbitoInventario(
  ambito: Ambito<PeriodoPreparado>,
  esperado: Ambito<PeriodoPreparado>,
  periodoEsperado: PeriodoValidado,
): "insuficiente" | "contradictorio" | undefined {
  if (
    ambito.recursoId !== esperado.recursoId ||
    ambito.uso !== esperado.uso ||
    !fechaIgual(ambito.fecha, esperado.fecha)
  ) {
    return "contradictorio";
  }
  if (!esPeriodoValido(ambito.periodo)) return "insuficiente";
  if (
    !extremoIgual(ambito.periodo.periodo.inicio, periodoEsperado.inicio) ||
    !extremoIgual(ambito.periodo.periodo.fin, periodoEsperado.fin)
  ) {
    return "contradictorio";
  }
}

function conjuntosDisjuntos(
  a: readonly string[],
  b: readonly string[],
): boolean {
  const setA = new Set(a);
  return !b.some((elem) => setA.has(elem));
}

function conjuntosIguales(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const miembrosA = new Set(a);
  return (
    miembrosA.size === a.length &&
    new Set(b).size === b.length &&
    b.every((miembro) => miembrosA.has(miembro))
  );
}

export function evaluarDisponibilidadCancha(
  entrada: EntradaEvaluacionCancha,
  paquete: PaqueteEvidencias<PeriodoPreparado>,
): ResultadoPuroCancha {
  // 1. Validación intrínseca de entrada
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

  const periodoSeleccionado = evalPeriodoEntrada.periodo;

  if (!fechaIgual(entrada.fecha, periodoSeleccionado.inicio.fecha)) {
    return {
      tipo: "entrada-invalida",
      causas: ["fecha-distinta-del-inicio"],
    };
  }

  // Comprobar naturaleza homogénea y sintética
  if (paquete.naturaleza !== "sintetica") {
    return {
      tipo: "no-determinable",
      motivos: ["vision-no-coherente"],
    };
  }

  // 2. D4 - Manifiesto y Coherencia de Visión / Corte
  if (paquete.coherencia.estado !== "acreditada") {
    return {
      tipo: "no-determinable",
      motivos: ["vision-no-coherente"],
    };
  }

  const corte = paquete.baseSintetica.corte;
  if (
    paquete.coherencia.visionId !== corte.visionId ||
    !paquete.coherencia.revisiones.every((rev) =>
      corte.versiones.some(
        (cv) => cv.fuenteId === rev.fuenteId && cv.revision === rev.revision,
      ),
    )
  ) {
    return {
      tipo: "no-determinable",
      motivos: ["vision-no-coherente"],
    };
  }

  // Fuentes únicas en corte y coherencia
  const fuentesCorte = new Set<string>();
  for (const v of corte.versiones) {
    if (fuentesCorte.has(v.fuenteId)) {
      return {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      };
    }
    fuentesCorte.add(v.fuenteId);
  }

  const fuentesCoherencia = new Set<string>();
  for (const rev of paquete.coherencia.revisiones) {
    if (fuentesCoherencia.has(rev.fuenteId)) {
      return {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      };
    }
    fuentesCoherencia.add(rev.fuenteId);
  }

  // Construir índices y detectar duplicidades prohibidas
  const referenciasMap = new Map<string, ReferenciaResuelta<PeriodoPreparado>>();
  for (const ref of paquete.referencias) {
    if (referenciasMap.has(ref.ref)) {
      return {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      };
    }
    referenciasMap.set(ref.ref, ref);
  }

  const mecanismoRef = referenciasMap.get(paquete.coherencia.mecanismoRef);
  const coherenciaRef = referenciasMap.get(paquete.coherencia.respaldoRef);
  if (
    !mecanismoRef ||
    mecanismoRef.clase !== "mecanismo" ||
    mecanismoRef.corteId !== corte.corteId ||
    !coherenciaRef ||
    coherenciaRef.clase !== "coherencia" ||
    coherenciaRef.corteId !== corte.corteId
  ) {
    return {
      tipo: "no-determinable",
      motivos: ["vision-no-coherente"],
    };
  }

  const hechosMap = new Map<string, HechoSintetico<PeriodoPreparado>>();
  for (const hecho of paquete.baseSintetica.hechos) {
    if (hechosMap.has(hecho.hechoId)) {
      return {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      };
    }
    hechosMap.set(hecho.hechoId, hecho);
  }

  const concesionesMap = new Map<
    string,
    ConcesionSintetica<PeriodoPreparado>
  >();
  for (const conc of paquete.baseSintetica.concesiones) {
    if (concesionesMap.has(conc.concesionId)) {
      return {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      };
    }
    concesionesMap.set(conc.concesionId, conc);
  }

  const universosMap = new Map<
    string,
    UniversoSintetico<PeriodoPreparado>
  >();
  for (const univ of paquete.baseSintetica.universos) {
    if (universosMap.has(univ.universoId)) {
      return {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      };
    }
    universosMap.set(univ.universoId, univ);
  }

  // Función interna para validar un corte sobre una procedencia
  function esVersionValidaEnCorte(fuenteId: string, revision: string): boolean {
    const versionCorte = corte.versiones.find((v) => v.fuenteId === fuenteId);
    return versionCorte !== undefined && versionCorte.revision === revision;
  }

  // Función interna para verificar un respaldo B1.1–B1.3
  function verificarRespaldo(
    respaldo: Respaldo,
    claseEsperada: ClaseHecho,
    periodoAcreditado: PeriodoValidado,
    reglaEsperada?: string,
  ):
    | { valido: true; hecho: HechoSintetico<PeriodoPreparado> }
    | {
        valido: false;
        motivo: MotivoRespaldo;
      } {
    const hecho = hechosMap.get(respaldo.hechoId);
    if (!hecho) return { valido: false, motivo: "insuficiente" };

    if (!esVersionValidaEnCorte(respaldo.fuenteId, respaldo.revision)) {
      return { valido: false, motivo: "vision-no-coherente" };
    }

    if (
      hecho.procedencia.fuenteId !== respaldo.fuenteId ||
      hecho.procedencia.revision !== respaldo.revision ||
      hecho.procedencia.visionId !== corte.visionId ||
      !esVersionValidaEnCorte(
        hecho.procedencia.fuenteId,
        hecho.procedencia.revision,
      )
    ) {
      return { valido: false, motivo: "contradictorio" };
    }

    if (hecho.datos.clase !== claseEsperada) {
      return { valido: false, motivo: "contradictorio" };
    }

    // Criterio
    const critRef = referenciasMap.get(respaldo.criterioRef);
    if (!critRef || critRef.clase !== "criterio") {
      return {
        valido: false,
        motivo: critRef !== undefined ? "contradictorio" : "insuficiente",
      };
    }
    if (reglaEsperada && critRef.regla !== reglaEsperada) {
      return { valido: false, motivo: "insuficiente" };
    }

    // Acreditación y Concesión
    const acreditacionRef = referenciasMap.get(respaldo.acreditacionRef);
    if (!acreditacionRef || acreditacionRef.clase !== "acreditacion") {
      return { valido: false, motivo: "insuficiente" };
    }
    if (acreditacionRef.hechoId !== hecho.hechoId) {
      return { valido: false, motivo: "contradictorio" };
    }

    const concesion = concesionesMap.get(acreditacionRef.concesionId);
    if (!concesion || concesion.estado !== "habilitada") {
      return { valido: false, motivo: "insuficiente" };
    }

    if (!esVersionValidaEnCorte(concesion.fuenteId, concesion.revision)) {
      return { valido: false, motivo: "vision-no-coherente" };
    }

    if (
      concesion.emisorId !== hecho.emisorId ||
      concesion.fuenteId !== hecho.procedencia.fuenteId ||
      concesion.revision !== hecho.procedencia.revision ||
      !concesion.clases.includes(claseEsperada) ||
      !esPeriodoValido(concesion.ambito.periodo) ||
      !contienePeriodo(concesion.ambito.periodo.periodo, periodoAcreditado)
    ) {
      return { valido: false, motivo: "insuficiente" };
    }

    // Vigencia
    const vigenciaRef = referenciasMap.get(respaldo.vigenciaRef);
    if (!vigenciaRef || vigenciaRef.clase !== "vigencia") {
      return { valido: false, motivo: "insuficiente" };
    }
    if (vigenciaRef.hechoId !== hecho.hechoId) {
      return { valido: false, motivo: "contradictorio" };
    }

    if (
      hecho.vigencia.estado !== "vigente" ||
      !esPeriodoValido(hecho.vigencia.periodo) ||
      !contienePeriodo(hecho.vigencia.periodo.periodo, periodoAcreditado)
    ) {
      return {
        valido: false,
        motivo:
          hecho.vigencia.estado === "retirado" ? "contradictorio" : "insuficiente",
      };
    }

    // Verificar si algún otro hecho retira la vigencia
    const conflictoVigencia = paquete.baseSintetica.hechos.some(
      (h) =>
        h.hechoId === hecho.hechoId &&
        h !== hecho &&
        h.vigencia.estado === "retirado",
    );
    if (conflictoVigencia) {
      return { valido: false, motivo: "contradictorio" };
    }

    return { valido: true, hecho };
  }

  // Función B3 para verificar inventario y cobertura
  function verificarInventarioCobertura(
    consultaEsperada: ClaseConsulta,
    inventarioId: string,
    respaldoInventario: Respaldo | undefined,
    elementosEsperados: readonly string[],
    periodoAcreditado: PeriodoValidado,
  ):
    | { valido: true; referenciasPertinentes: ReadonlySet<string> }
    | { valido: false; motivo: MotivoRespaldo } {
    if (!respaldoInventario) {
      return { valido: false, motivo: "insuficiente" };
    }

    if (respaldoInventario.hechoId !== inventarioId) {
      return { valido: false, motivo: "contradictorio" };
    }

    if (
      !esVersionValidaEnCorte(
        respaldoInventario.fuenteId,
        respaldoInventario.revision,
      )
    ) {
      return { valido: false, motivo: "vision-no-coherente" };
    }

    const checkRespaldo = verificarRespaldo(
      respaldoInventario,
      "inventario",
      periodoAcreditado,
      "proyeccion-exhaustiva",
    );
    if (!checkRespaldo.valido) {
      return {
        valido: false,
        motivo: checkRespaldo.motivo,
      };
    }

    const hechoInv = checkRespaldo.hecho;
    if (hechoInv.datos.clase !== "inventario") {
      return { valido: false, motivo: "contradictorio" };
    }

    if (hechoInv.datos.consulta !== consultaEsperada) {
      return { valido: false, motivo: "contradictorio" };
    }

    const ambito = hechoInv.ambito;
    if (
      ambito.recursoId !== entrada.recursoId ||
      ambito.uso !== "cancha" ||
      !fechaIgual(ambito.fecha, entrada.fecha)
    ) {
      return { valido: false, motivo: "contradictorio" };
    }
    if (!esPeriodoValido(ambito.periodo)) {
      return { valido: false, motivo: "insuficiente" };
    }
    const periodoInventario = ambito.periodo.periodo;
    if (
      !fechaIgual(ambito.fecha, periodoInventario.inicio.fecha) ||
      !contienePeriodo(periodoInventario, periodoAcreditado)
    ) {
      return { valido: false, motivo: "contradictorio" };
    }

    const universo = universosMap.get(hechoInv.datos.universoRef);
    if (!universo) {
      return { valido: false, motivo: "insuficiente" };
    }

    function verificarProcedenciaInventario(
      procedencia: HechoSintetico<PeriodoPreparado>["procedencia"],
    ): MotivoRespaldo | undefined {
      if (
        procedencia.visionId !== corte.visionId ||
        !esVersionValidaEnCorte(procedencia.fuenteId, procedencia.revision)
      ) {
        return "vision-no-coherente";
      }
      if (
        procedencia.naturaleza !== hechoInv.procedencia.naturaleza ||
        procedencia.conjuntoId !== hechoInv.procedencia.conjuntoId ||
        procedencia.fuenteId !== hechoInv.procedencia.fuenteId ||
        procedencia.revision !== hechoInv.procedencia.revision
      ) {
        return "contradictorio";
      }
    }

    if (universo.consulta !== consultaEsperada) {
      return { valido: false, motivo: "contradictorio" };
    }
    const motivoUniverso =
      verificarProcedenciaInventario(universo.procedencia) ??
      compararAmbitoInventario(universo.ambito, ambito, periodoInventario);
    if (motivoUniverso) return { valido: false, motivo: motivoUniverso };

    // B1.5 y B3.1: universo, inventario, proyección y afirmación deben concordar.
    if (
      !conjuntosIguales(universo.miembros, hechoInv.datos.miembros) ||
      !conjuntosIguales(hechoInv.datos.miembros, elementosEsperados)
    ) {
      return { valido: false, motivo: "contradictorio" };
    }

    if (
      hechoInv.datos.estado === "no-aplicable" &&
      (universo.aplicabilidad !== "no-aplica" ||
        hechoInv.datos.miembros.length > 0)
    ) {
      return { valido: false, motivo: "contradictorio" };
    }

    const referenciasPertinentes = new Set([
      respaldoInventario.criterioRef,
      respaldoInventario.acreditacionRef,
      respaldoInventario.vigenciaRef,
    ]);

    function verificarReferenciasDelInventario(respaldo: Respaldo): MotivoRespaldo | undefined {
      for (const id of [respaldo.criterioRef, respaldo.acreditacionRef, respaldo.vigenciaRef]) {
        const referencia = referenciasMap.get(id);
        if (!referencia) return "insuficiente";
        const motivo = verificarProcedenciaInventario(referencia.procedencia);
        if (motivo) return motivo;

        const alcance = referencia.ambito;
        if (
          alcance.recursoId !== ambito.recursoId ||
          alcance.uso !== ambito.uso ||
          !fechaIgual(alcance.fecha, ambito.fecha)
        ) {
          return "contradictorio";
        }
        if (
          !esPeriodoValido(alcance.periodo) ||
          !contienePeriodo(alcance.periodo.periodo, periodoInventario)
        ) {
          return "insuficiente";
        }
      }
    }

    const motivos = new Set<MotivoRespaldo>();
    for (const afirmacion of paquete.referencias) {
      if (
        afirmacion.clase !== "cobertura" ||
        (afirmacion.inventarioId !== inventarioId &&
          afirmacion.respaldoInventario?.hechoId !== inventarioId)
      ) {
        continue;
      }
      // Un vínculo explícito al inventario usado hace pertinente la afirmación.
      if (
        afirmacion.inventarioId !== inventarioId ||
        afirmacion.consulta !== consultaEsperada ||
        !conjuntosIguales(elementosEsperados, afirmacion.elementosIds)
      ) {
        motivos.add("contradictorio");
        continue;
      }
      const motivoAfirmacion =
        verificarProcedenciaInventario(afirmacion.procedencia) ??
        compararAmbitoInventario(afirmacion.ambito, ambito, periodoInventario);
      if (motivoAfirmacion) {
        motivos.add(motivoAfirmacion);
        continue;
      }

      const respaldo = afirmacion.respaldoInventario;
      if (!respaldo) {
        motivos.add("insuficiente");
        continue;
      }
      if (respaldo.hechoId !== inventarioId) {
        motivos.add("contradictorio");
        continue;
      }
      const verificacion = verificarRespaldo(
        respaldo,
        "inventario",
        periodoInventario,
        "proyeccion-exhaustiva",
      );
      if (!verificacion.valido) {
        motivos.add(verificacion.motivo);
        continue;
      }
      const motivoReferencias = verificarReferenciasDelInventario(respaldo);
      if (motivoReferencias) {
        motivos.add(motivoReferencias);
        continue;
      }
      referenciasPertinentes.add(afirmacion.ref);
      referenciasPertinentes.add(respaldo.criterioRef);
      referenciasPertinentes.add(respaldo.acreditacionRef);
      referenciasPertinentes.add(respaldo.vigenciaRef);
    }

    const precedencia: readonly MotivoRespaldo[] = [
      "contradictorio",
      "vision-no-coherente",
      "insuficiente",
    ];
    const motivo = precedencia.find((m) => motivos.has(m));
    if (motivo) return { valido: false, motivo };
    return { valido: true, referenciasPertinentes };
  }

  // 3. Recurso / Identidad
  if (paquete.recurso.estado !== "conocida") {
    return {
      tipo: "no-determinable",
      motivos: [
        paquete.recurso.estado === "contradictoria"
          ? "evidencia-contradictoria"
          : "recurso-sin-acreditar",
      ],
    };
  }

  const vRecurso = verificarRespaldo(
    paquete.recurso.respaldo,
    "identidad",
    periodoSeleccionado,
    "igualdad-con-testigo",
  );
  if (!vRecurso.valido) {
    return {
      tipo: "no-determinable",
      motivos: [
        vRecurso.motivo === "contradictorio"
          ? "evidencia-contradictoria"
          : vRecurso.motivo === "vision-no-coherente"
            ? "vision-no-coherente"
            : "recurso-sin-acreditar",
      ],
    };
  }

  const datosRecurso = vRecurso.hecho.datos;
  if (datosRecurso.clase !== "identidad") {
    return {
      tipo: "no-determinable",
      motivos: ["evidencia-contradictoria"],
    };
  }

  if (datosRecurso.recursoId !== entrada.recursoId) {
    return {
      tipo: "no-determinable",
      motivos: ["recurso-sin-acreditar"],
    };
  }

  // 4. Modalidad
  if (datosRecurso.modalidad !== "cancha") {
    return {
      tipo: "fuera-de-alcance",
      motivo: "modalidad-no-incluida",
    };
  }

  // 5. Configuración
  if (paquete.configuracion.estado !== "conocida") {
    return {
      tipo: "no-determinable",
      motivos: [
        paquete.configuracion.estado === "contradictoria"
          ? "evidencia-contradictoria"
          : "configuracion-desconocida",
      ],
    };
  }

  const vConfig = verificarRespaldo(
    paquete.configuracion.respaldo,
    "configuracion",
    periodoSeleccionado,
    "igualdad-con-testigo",
  );
  if (!vConfig.valido) {
    return {
      tipo: "no-determinable",
      motivos: [
        vConfig.motivo === "contradictorio"
          ? "evidencia-contradictoria"
          : vConfig.motivo === "vision-no-coherente"
            ? "vision-no-coherente"
            : "configuracion-desconocida",
      ],
    };
  }

  const configHecho = vConfig.hecho;
  const configDatos = configHecho.datos;
  const configContenido = paquete.configuracion.contenido;
  const ambitoConfig = configHecho.ambito;
  if (
    configDatos.clase !== "configuracion" ||
    configContenido.recursoId !== entrada.recursoId ||
    ambitoConfig.recursoId !== configContenido.recursoId ||
    ambitoConfig.uso !== "cancha" ||
    !fechaIgual(configContenido.fecha, entrada.fecha) ||
    !fechaIgual(ambitoConfig.fecha, configContenido.fecha) ||
    configContenido.revisionConfiguracion !== configDatos.revisionConfiguracion
  ) {
    return {
      tipo: "no-determinable",
      motivos: ["evidencia-contradictoria"],
    };
  }

  if (!esPeriodoValido(ambitoConfig.periodo)) {
    return {
      tipo: "no-determinable",
      motivos: ["configuracion-desconocida"],
    };
  }

  if (
    !fechaIgual(ambitoConfig.fecha, ambitoConfig.periodo.periodo.inicio.fecha) ||
    !contienePeriodo(ambitoConfig.periodo.periodo, periodoSeleccionado)
  ) {
    return {
      tipo: "no-determinable",
      motivos: ["evidencia-contradictoria"],
    };
  }

  // 6. Revisión de configuración
  if (
    configDatos.revisionConfiguracion !==
    entrada.bloque.revisionSeleccionada
  ) {
    return {
      tipo: "no-determinable",
      motivos: ["seleccion-desactualizada"],
    };
  }

  // 7. Concordancia con el hecho y unicidad estricta (B1.1, D6)
  const bloquesConfig = configContenido.bloques;
  const periodosPorBloque = new Map(
    configDatos.bloques.map(({ bloqueId, periodo }) => [bloqueId, periodo]),
  );
  if (
    bloquesConfig.length !== configDatos.bloques.length ||
    periodosPorBloque.size !== configDatos.bloques.length
  ) {
    return {
      tipo: "no-determinable",
      motivos: ["evidencia-contradictoria"],
    };
  }

  let hayPeriodoSinAcreditar = false;
  for (const { bloqueId, periodo } of bloquesConfig) {
    const periodoHecho = periodosPorBloque.get(bloqueId);
    // Consumir la entrada del índice local también detecta IDs repetidos en el contenido.
    if (periodoHecho === undefined) {
      return {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      };
    }
    periodosPorBloque.delete(bloqueId);

    if (!esPeriodoValido(periodo) || !esPeriodoValido(periodoHecho)) {
      hayPeriodoSinAcreditar = true;
      continue;
    }
    if (
      !extremoIgual(periodo.periodo.inicio, periodoHecho.periodo.inicio) ||
      !extremoIgual(periodo.periodo.fin, periodoHecho.periodo.fin)
    ) {
      return {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      };
    }
  }
  if (hayPeriodoSinAcreditar) {
    return {
      tipo: "no-determinable",
      motivos: ["configuracion-desconocida"],
    };
  }

  // 8 y 9. Existencia y correspondencia del bloque
  const bloqueElegido = bloquesConfig.find(
    (b) => b.bloqueId === entrada.bloque.bloqueId,
  );

  if (!bloqueElegido) {
    // 8. Bloque ausente
    if (paquete.configuracion.contenido.cobertura.estado === "completa") {
      const fundRef = referenciasMap.get(
        paquete.configuracion.contenido.cobertura.fundamentoRef,
      );
      if (
        !fundRef ||
        fundRef.clase !== "cobertura" ||
        fundRef.consulta !== "bloques"
      ) {
        return {
          tipo: "no-determinable",
          motivos: ["configuracion-desconocida"],
        };
      }

      const vInvBloques = verificarInventarioCobertura(
        "bloques",
        fundRef.inventarioId,
        fundRef.respaldoInventario,
        bloquesConfig.map((b) => b.bloqueId),
        periodoSeleccionado,
      );
      if (!vInvBloques.valido) {
        return {
          tipo: "no-determinable",
          motivos: [
            vInvBloques.motivo === "contradictorio"
              ? "evidencia-contradictoria"
              : vInvBloques.motivo === "vision-no-coherente"
                ? "vision-no-coherente"
                : "configuracion-desconocida",
          ],
        };
      }

      // Comprobar si hay algún faltante B2/B3 J que afecte la prueba de ausencia
      const todosFaltantes: Faltante<PeriodoPreparado>[] = [
        ...(paquete.espacial.estado === "conocida" &&
        paquete.espacial.contenido.coberturaRelaciones.estado === "parcial"
          ? paquete.espacial.contenido.coberturaRelaciones.relacionesPendientes
          : []),
      ];

      const faltanteAfectaAusencia = todosFaltantes.some((f) => {
        if (f.delimitacion.estado !== "acotada") return true;
        return f.delimitacion.limite.objetivosAfectados.some((obj) => {
          if (obj.tipo === "seleccion") return true;
          if (
            obj.tipo === "hecho" &&
            (obj.id === fundRef.inventarioId ||
              obj.id === configHecho.hechoId)
          )
            return true;
          if (
            obj.tipo === "referencia" &&
            vInvBloques.referenciasPertinentes.has(obj.id)
          )
            return true;
          if (
            obj.tipo === "fuente" &&
            obj.id === fundRef.respaldoInventario?.fuenteId
          )
            return true;
          return false;
        });
      });

      if (faltanteAfectaAusencia) {
        return {
          tipo: "no-determinable",
          motivos: ["configuracion-desconocida"],
        };
      }

      return {
        tipo: "impedido",
        motivo: "bloque-no-configurado",
      };
    } else {
      return {
        tipo: "no-determinable",
        motivos: ["configuracion-desconocida"],
      };
    }
  }

  // 9. Bloque existente: comprobar correspondencia exacta de extremos
  if (!esPeriodoValido(bloqueElegido.periodo)) {
    return {
      tipo: "no-determinable",
      motivos: ["configuracion-desconocida"],
    };
  }

  if (
    !extremoIgual(bloqueElegido.periodo.periodo.inicio, periodoSeleccionado.inicio) ||
    !extremoIgual(bloqueElegido.periodo.periodo.fin, periodoSeleccionado.fin)
  ) {
    return {
      tipo: "entrada-invalida",
      causas: ["seleccion-no-corresponde-al-bloque"],
    };
  }

  // 10, 11, 12 & 13. Evaluación espacial, ocupaciones e impedimentos (D2, D3, D5)
  // Verificación exhaustiva de evidencia espacial (D2 / B4)
  let espacioValido = false;
  let hechoEspC1: HechoSintetico<PeriodoPreparado> | undefined = undefined;
  const recursosIndependientesAcreditados = new Set<string>();
  const recursosConDependenciaCompartida = new Set<string>();
  let motivoEspacialNoValido: MotivoIndeterminado = "evidencia-espacial-insuficiente";

  if (paquete.espacial.estado === "contradictoria") {
    motivoEspacialNoValido = "evidencia-contradictoria";
  } else if (paquete.espacial.estado === "conocida") {
    const esp = paquete.espacial.contenido;
    const vEsp1 = verificarRespaldo(
      paquete.espacial.respaldo,
      "espacio",
      periodoSeleccionado,
      "igualdad-con-testigo",
    );
    if (!vEsp1.valido) {
      motivoEspacialNoValido =
        vEsp1.motivo === "contradictorio"
          ? "evidencia-contradictoria"
          : vEsp1.motivo === "vision-no-coherente"
            ? "vision-no-coherente"
            : "evidencia-espacial-insuficiente";
    } else {
      hechoEspC1 = vEsp1.hecho;
      const espacioEvaluadoRef = referenciasMap.get(esp.espacioEvaluadoRef);
      if (
        !espacioEvaluadoRef ||
        espacioEvaluadoRef.clase !== "espacio" ||
        espacioEvaluadoRef.hechoId !== hechoEspC1.hechoId
      ) {
        motivoEspacialNoValido = "evidencia-contradictoria";
      } else if (
        hechoEspC1.ambito.recursoId !== entrada.recursoId ||
        hechoEspC1.datos.clase !== "espacio"
      ) {
        motivoEspacialNoValido = "evidencia-espacial-insuficiente";
      } else if (esp.coberturaRelaciones.estado !== "completa") {
        motivoEspacialNoValido = "evidencia-espacial-insuficiente";
      } else {
        const delRelRef = referenciasMap.get(
          esp.coberturaRelaciones.delimitacionRef,
        );
        if (
          !delRelRef ||
          delRelRef.clase !== "cobertura" ||
          delRelRef.consulta !== "relaciones"
        ) {
          motivoEspacialNoValido = "evidencia-espacial-insuficiente";
        } else {
          // Primero comprobar duplicados en relaciones (H4)
          const relacionesVistas = new Set<string>();
          let hayDuplicadoRel = false;
          for (const rel of esp.relaciones) {
            if (relacionesVistas.has(rel.otroRecursoId)) {
              hayDuplicadoRel = true;
              break;
            }
            relacionesVistas.add(rel.otroRecursoId);
          }

          if (hayDuplicadoRel) {
            motivoEspacialNoValido = "evidencia-contradictoria";
          } else {
            const vInvRel = verificarInventarioCobertura(
              "relaciones",
              delRelRef.inventarioId,
              delRelRef.respaldoInventario,
              esp.relaciones.map((r) => r.otroRecursoId),
              periodoSeleccionado,
            );
            if (!vInvRel.valido) {
              motivoEspacialNoValido =
                vInvRel.motivo === "vision-no-coherente"
                  ? "vision-no-coherente"
                  : vInvRel.motivo === "contradictorio"
                    ? "evidencia-contradictoria"
                    : "evidencia-espacial-insuficiente";
            } else {
              // Validar cada relación individualmente
              let relacionesOk = true;
              for (const rel of esp.relaciones) {
                const hechoEsp2Directo = paquete.baseSintetica.hechos.find(
                  (h) => h.hechoId === rel.respaldo.hechoId,
                );
                if (
                  hechoEsp2Directo &&
                  hechoEsp2Directo.ambito.recursoId !== rel.otroRecursoId
                ) {
                  motivoEspacialNoValido = "evidencia-contradictoria";
                  relacionesOk = false;
                  break;
                }

              const vEsp2 = verificarRespaldo(
                rel.respaldo,
                "espacio",
                periodoSeleccionado,
                "igualdad-con-testigo",
              );
              if (!vEsp2.valido) {
                motivoEspacialNoValido =
                  vEsp2.motivo === "contradictorio"
                    ? "evidencia-contradictoria"
                    : vEsp2.motivo === "vision-no-coherente"
                      ? "vision-no-coherente"
                      : "evidencia-espacial-insuficiente";
                relacionesOk = false;
                break;
              }

              const hechoEsp2 = vEsp2.hecho;
              if (
                hechoEsp2.ambito.recursoId !== rel.otroRecursoId ||
                hechoEsp2.datos.clase !== "espacio"
              ) {
                motivoEspacialNoValido = "evidencia-contradictoria";
                relacionesOk = false;
                break;
              }

              const alcanceRef = referenciasMap.get(rel.alcanceRef);
              if (!alcanceRef || alcanceRef.clase !== "alcance") {
                motivoEspacialNoValido = "evidencia-contradictoria";
                relacionesOk = false;
                break;
              }

              const [hA, hB] = alcanceRef.hechosEspaciales;
              const esParejaExacta =
                (hA === hechoEspC1.hechoId && hB === hechoEsp2.hechoId) ||
                (hA === hechoEsp2.hechoId && hB === hechoEspC1.hechoId);
              if (!esParejaExacta || hA === hB) {
                motivoEspacialNoValido = "evidencia-contradictoria";
                relacionesOk = false;
                break;
              }

              const unidadesC1 = hechoEspC1.datos.unidadesUso;
              const unidadesC2 = hechoEsp2.datos.unidadesUso;
              if (conjuntosDisjuntos(unidadesC1, unidadesC2)) {
                if (rel.relacion === "independencia-acreditada") {
                  recursosIndependientesAcreditados.add(rel.otroRecursoId);
                } else {
                  recursosConDependenciaCompartida.add(rel.otroRecursoId);
                }
              } else {
                recursosConDependenciaCompartida.add(rel.otroRecursoId);
              }
            }

            if (relacionesOk) {
              espacioValido = true;
            }
          }
        }
      }
    }
  }
}

  // Ocupaciones conocidas
  if (paquete.ocupaciones.estado !== "conocida") {
    return {
      tipo: "no-determinable",
      motivos: [
        paquete.ocupaciones.estado === "contradictoria"
          ? "evidencia-contradictoria"
          : "cobertura-de-ocupaciones-insuficiente",
      ],
    };
  }

  // Evaluar efectos candidatos de impedimento (independiente del orden de llegada)
  let hayImpedimentoConcluyente = false;
  let hayContradiccionPertinente = false;
  let hayVisionIncoherente = false;
  let hayDependenciaFueraDelAlcance = false;
  let hayInsuficienciaEspacial = false;
  let hayInsuficienciaOcupaciones = false;

  const efectosVistos = new Set<string>();

  for (const efectoEvidencia of paquete.ocupaciones.contenido.efectos) {
    if (efectoEvidencia.estado !== "conocida") {
      if (efectoEvidencia.estado === "contradictoria") {
        hayContradiccionPertinente = true;
      } else {
        hayInsuficienciaOcupaciones = true;
      }
      continue;
    }

    const ef = efectoEvidencia.contenido;
    if (efectosVistos.has(ef.efectoId)) {
      hayContradiccionPertinente = true;
      continue;
    }
    efectosVistos.add(ef.efectoId);

    if (!esPeriodoValido(ef.periodo)) {
      hayInsuficienciaOcupaciones = true;
      continue;
    }

    const cruce = interseccionTemporal(
      periodoSeleccionado,
      ef.periodo.periodo,
    );
    if (cruce.tipo === "sin-cruce") {
      // Adyacente o disjunto en tiempo, no constituye impedimento
      continue;
    }

    // Cruce temporal con la selección
    if (ef.recursoAfectadoId === entrada.recursoId) {
      // Candidato sobre la misma cancha
      const vEf = verificarRespaldo(
        efectoEvidencia.respaldo,
        "efecto",
        ef.periodo.periodo,
      );
      if (!vEf.valido) {
        if (vEf.motivo === "contradictorio") hayContradiccionPertinente = true;
        else if (vEf.motivo === "vision-no-coherente") hayVisionIncoherente = true;
        else hayInsuficienciaOcupaciones = true;
        continue;
      }

      const fundIncomp = referenciasMap.get(ef.fundamentoIncompatibilidadRef);
      if (
        !fundIncomp ||
        fundIncomp.clase !== "incompatibilidad" ||
        fundIncomp.efectoId !== ef.efectoId
      ) {
        hayContradiccionPertinente = true;
        continue;
      }

      // Comprobar si algún faltante o contradicción pertinente afecta este candidato i (B2)
      const fuentesImpedimento = new Set<string>([
        efectoEvidencia.respaldo.fuenteId,
        vConfig.hecho.procedencia.fuenteId,
      ]);
      const hechosImpedimento = new Set<string>([
        vEf.hecho.hechoId,
        configHecho.hechoId,
      ]);
      const refsImpedimento = new Set<string>([
        ef.fundamentoIncompatibilidadRef,
        efectoEvidencia.respaldo.criterioRef,
        efectoEvidencia.respaldo.acreditacionRef,
        efectoEvidencia.respaldo.vigenciaRef,
      ]);

      let candidatoAfectadoPorFaltante = false;
      for (const clase of Object.keys(
        paquete.ocupaciones.contenido.cobertura,
      ) as (keyof typeof paquete.ocupaciones.contenido.cobertura)[]) {
        const cob = paquete.ocupaciones.contenido.cobertura[clase];
        if (cob.estado === "parcial") {
          for (const f of cob.faltantes) {
            if (f.delimitacion.estado !== "acotada") {
              candidatoAfectadoPorFaltante = true;
              break;
            }
            const lim = f.delimitacion.limite;
            // B2.2
            const tocaFundamento = lim.objetivosAfectados.some((obj) => {
              if (obj.tipo === "seleccion") return true;
              if (obj.tipo === "hecho" && hechosImpedimento.has(obj.id))
                return true;
              if (obj.tipo === "referencia" && refsImpedimento.has(obj.id))
                return true;
              if (obj.tipo === "fuente" && fuentesImpedimento.has(obj.id))
                return true;
              return false;
            });
            if (tocaFundamento) {
              candidatoAfectadoPorFaltante = true;
              break;
            }
            // B2.3: comprobación estricta de separación para cada ámbito
            for (const amb of lim.afectados) {
              if (!esPeriodoValido(amb.periodo)) {
                candidatoAfectadoPorFaltante = true;
                break;
              }
              const cruceSel = interseccionTemporal(
                periodoSeleccionado,
                amb.periodo.periodo,
              );
              const cruceEf = interseccionTemporal(
                ef.periodo.periodo,
                amb.periodo.periodo,
              );
              const hayCruceTemporal =
                cruceSel.tipo !== "sin-cruce" || cruceEf.tipo !== "sin-cruce";
              if (hayCruceTemporal) {
                if (amb.recursoId === entrada.recursoId) {
                  candidatoAfectadoPorFaltante = true;
                  break;
                } else {
                  // Exige independencia espacial acreditada (B1.6 / B4)
                  if (!recursosIndependientesAcreditados.has(amb.recursoId)) {
                    candidatoAfectadoPorFaltante = true;
                    break;
                  }
                }
              }
            }
            if (candidatoAfectadoPorFaltante) break;
          }
        } else if (
          cob.estado === "desconocida" ||
          cob.estado === "no-inicializada"
        ) {
          candidatoAfectadoPorFaltante = true;
          break;
        }
        if (candidatoAfectadoPorFaltante) break;
      }

      if (!candidatoAfectadoPorFaltante) {
        hayImpedimentoConcluyente = true;
      } else {
        hayInsuficienciaOcupaciones = true;
      }
    } else {
      // Cruce temporal con otro recurso
      if (recursosIndependientesAcreditados.has(ef.recursoAfectadoId)) {
        // Independencia espacial demostrada y disjunta: no constituye impedimento
        continue;
      } else if (recursosConDependenciaCompartida.has(ef.recursoAfectadoId)) {
        hayDependenciaFueraDelAlcance = true;
      } else {
        // No figura en relaciones o evidencia espacial no concluyente
        if (!espacioValido) {
          if (motivoEspacialNoValido === "evidencia-contradictoria") {
            hayContradiccionPertinente = true;
          } else if (motivoEspacialNoValido === "vision-no-coherente") {
            hayVisionIncoherente = true;
          } else {
            hayInsuficienciaEspacial = true;
          }
        } else {
          hayDependenciaFueraDelAlcance = true;
        }
      }
    }
  }

  // Precedencia D5
  // Paso 10: Contradicción pertinente o incoherencia de visión
  if (hayContradiccionPertinente) {
    return {
      tipo: "no-determinable",
      motivos: ["evidencia-contradictoria"],
    };
  }
  if (hayVisionIncoherente) {
    return {
      tipo: "no-determinable",
      motivos: ["vision-no-coherente"],
    };
  }

  // Paso 11: si hay al menos un candidato concluyente coherente -> IMPEDIDO
  if (hayImpedimentoConcluyente) {
    return {
      tipo: "impedido",
      motivo: "uso-incompatible",
    };
  }

  // Paso 12: Sin impedimento concluyente pero cobertura espacial/ocupaciones insuficiente
  if (hayInsuficienciaEspacial) {
    return {
      tipo: "no-determinable",
      motivos: ["evidencia-espacial-insuficiente"],
    };
  }
  if (hayDependenciaFueraDelAlcance) {
    return {
      tipo: "no-determinable",
      motivos: ["dependencia-fuera-del-alcance"],
    };
  }
  if (hayInsuficienciaOcupaciones) {
    return {
      tipo: "no-determinable",
      motivos: ["cobertura-de-ocupaciones-insuficiente"],
    };
  }

  // Paso 12: Sin impedimento concluyente, verificar suficiencia espacial y de ocupaciones
  if (!espacioValido) {
    return {
      tipo: "no-determinable",
      motivos: [motivoEspacialNoValido],
    };
  }

  const ocupaciones = paquete.ocupaciones.contenido;
  const clasesEfecto: (keyof typeof ocupaciones.cobertura)[] = [
    "compromiso-confirmado",
    "compromiso-externo",
    "restriccion-operativa",
    "efecto-de-recurso-relacionado",
    "tiempo-operativo",
  ];

  for (const clase of clasesEfecto) {
    const cob = ocupaciones.cobertura[clase];
    if (cob.estado !== "completa" && cob.estado !== "no-aplicable") {
      return {
        tipo: "no-determinable",
        motivos: ["cobertura-de-ocupaciones-insuficiente"],
      };
    }

    const efectosDeEstaClase = ocupaciones.efectos
      .filter(
        (e) =>
          e.estado === "conocida" &&
          e.contenido.clase === clase &&
          e.contenido.recursoAfectadoId === entrada.recursoId,
      )
      .map((e) => (e.estado === "conocida" ? e.contenido.efectoId : ""));

    const vCob = verificarInventarioCobertura(
      clase,
      cob.respaldo.hechoId,
      cob.respaldo,
      efectosDeEstaClase,
      periodoSeleccionado,
    );
    if (!vCob.valido) {
      return {
        tipo: "no-determinable",
        motivos: [
          vCob.motivo === "contradictorio"
            ? "evidencia-contradictoria"
            : vCob.motivo === "vision-no-coherente"
              ? "vision-no-coherente"
              : "cobertura-de-ocupaciones-insuficiente",
        ],
      };
    }
  }

  // Paso 13: Compatible según evidencia
  return {
    tipo: "compatible-segun-evidencia",
    recursoId: entrada.recursoId,
    bloqueId: entrada.bloque.bloqueId,
  };
}
