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
  ClaseEfecto,
  ClaseConsulta,
  Faltante,
  LimiteFaltante,
  MotivoIndeterminado,
} from "./contrato-evaluacion-cancha.js";

type MotivoRespaldo = "insuficiente" | "contradictorio" | "vision-no-coherente";

type Fundamento = {
  hechos: Set<string>;
  referencias: Set<string>;
  fuentes: Set<string>;
};

type SeparacionEspacial = {
  respaldos: readonly [Respaldo, Respaldo];
  referencias: readonly string[];
  ambitos: readonly Ambito<PeriodoPreparado>[];
};

function primerMotivo(motivos: ReadonlySet<MotivoRespaldo>): MotivoRespaldo | undefined {
  const precedencia: readonly MotivoRespaldo[] = ["contradictorio", "vision-no-coherente", "insuficiente"];
  return precedencia.find((motivo) => motivos.has(motivo));
}

function mismoRecursoUso(
  a: Ambito<PeriodoPreparado>,
  b: Ambito<PeriodoPreparado>,
): boolean {
  return a.recursoId === b.recursoId && a.uso === b.uso;
}

function ambitoCubre(
  ambito: Ambito<PeriodoPreparado>,
  periodo: PeriodoValidado,
): boolean {
  return esPeriodoValido(ambito.periodo) &&
    fechaIgual(ambito.fecha, ambito.periodo.periodo.inicio.fecha) &&
    contienePeriodo(ambito.periodo.periodo, periodo);
}

function mismosLimites(
  a: LimiteFaltante<PeriodoPreparado>,
  b: LimiteFaltante<PeriodoPreparado>,
): boolean {
  return a.faltanteId === b.faltanteId &&
    a.clase === b.clase &&
    mismosElementos(a.afectados, b.afectados, (ambito, otro) =>
      esPeriodoValido(ambito.periodo) &&
      compararAmbitoInventario(otro, ambito, ambito.periodo.periodo) === undefined
    ) &&
    mismosElementos(a.objetivosAfectados, b.objetivosAfectados, (objetivo, otro) =>
      otro.tipo === objetivo.tipo &&
      (objetivo.tipo === "seleccion" || ("id" in otro && otro.id === objetivo.id))
    );
}

function mismosElementos<T>(
  a: readonly T[], b: readonly T[], iguales: (a: T, b: T) => boolean,
): boolean {
  if (a.length !== b.length) return false;
  const porComparar = [...b];
  for (const elemento of a) {
    const indice = porComparar.findIndex((otro) => iguales(elemento, otro));
    if (indice < 0) return false;
    porComparar.splice(indice, 1);
  }
  return true;
}

function motivoDeEvidencia(motivo: MotivoRespaldo, insuficiencia: MotivoIndeterminado): MotivoIndeterminado {
  if (motivo === "contradictorio") return "evidencia-contradictoria";
  if (motivo === "vision-no-coherente") return motivo;
  return insuficiencia;
}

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
  periodoEsperado: PeriodoValidado | undefined,
): "insuficiente" | "contradictorio" | undefined {
  if (
    ambito.recursoId !== esperado.recursoId ||
    ambito.uso !== esperado.uso ||
    !fechaIgual(ambito.fecha, esperado.fecha)
  ) {
    return "contradictorio";
  }
  if (!periodoEsperado || !esPeriodoValido(ambito.periodo)) return "insuficiente";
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

export type FundamentoImpedimentoCancha = Readonly<{
  hechoId: string;
  efectoId: string;
  clase: ClaseEfecto;
  periodo: PeriodoValidado;
}>;

export type ResultadoCanchaConFundamentos = ResultadoPuroCancha | Readonly<{
  tipo: "impedido";
  motivo: "uso-incompatible";
  fundamentos: readonly FundamentoImpedimentoCancha[];
}>;

export function sinFundamentosCancha(resultado: ResultadoCanchaConFundamentos): ResultadoPuroCancha {
  return "fundamentos" in resultado
    ? { tipo: resultado.tipo, motivo: resultado.motivo }
    : resultado;
}

export function evaluarDisponibilidadCancha(
  entrada: EntradaEvaluacionCancha,
  paquete: PaqueteEvidencias<PeriodoPreparado>,
): ResultadoPuroCancha {
  return sinFundamentosCancha(evaluarDisponibilidadCanchaConFundamentos(entrada, paquete));
}

export function evaluarDisponibilidadCanchaConFundamentos(
  entrada: EntradaEvaluacionCancha,
  paquete: PaqueteEvidencias<PeriodoPreparado>,
): ResultadoCanchaConFundamentos {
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

  if (fuentesCorte.size !== fuentesCoherencia.size) {
    return { tipo: "no-determinable", motivos: ["vision-no-coherente"] };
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

  for (const ref of [mecanismoRef, coherenciaRef]) {
    const motivo = verificarProcedencia(ref.procedencia);
    if (motivo) return { tipo: "no-determinable", motivos: [motivoDeEvidencia(motivo, "vision-no-coherente")] };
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

  function verificarProcedencia(
    procedencia: HechoSintetico<PeriodoPreparado>["procedencia"],
  ): MotivoRespaldo | undefined {
    if (
      procedencia.visionId !== corte.visionId ||
      !esVersionValidaEnCorte(procedencia.fuenteId, procedencia.revision)
    ) return "vision-no-coherente";
    if (
      procedencia.conjuntoId !== paquete.baseSintetica.conjuntoId ||
      procedencia.naturaleza !== "sintetica"
    ) return "contradictorio";
  }

  // Una insuficiencia del respaldo no vuelve irrelevante una referencia resoluble.
  function diagnosticarProcedenciaRespaldo(
    respaldo: Respaldo,
    ...referenciasAdicionales: string[]
  ): MotivoRespaldo | undefined {
    const motivos = new Set<MotivoRespaldo>();
    if (!esVersionValidaEnCorte(respaldo.fuenteId, respaldo.revision)) {
      motivos.add("vision-no-coherente");
    }
    for (const id of [
      respaldo.criterioRef,
      respaldo.acreditacionRef,
      respaldo.vigenciaRef,
      ...referenciasAdicionales,
    ]) {
      const referencia = referenciasMap.get(id);
      if (!referencia) continue;
      const motivo = verificarProcedencia(referencia.procedencia);
      if (motivo) motivos.add(motivo);
      if (referencia.clase === "acreditacion") {
        const concesion = concesionesMap.get(referencia.concesionId);
        if (concesion && !esVersionValidaEnCorte(concesion.fuenteId, concesion.revision)) {
          motivos.add("vision-no-coherente");
        }
      }
    }
    return primerMotivo(motivos);
  }

  function agregarReferencias(fundamento: Fundamento, referencias: Iterable<string>): void {
    for (const id of referencias) {
      fundamento.referencias.add(id);
      const referencia = referenciasMap.get(id);
      if (referencia) fundamento.fuentes.add(referencia.procedencia.fuenteId);
      if (referencia?.clase === "acreditacion") {
        const concesion = concesionesMap.get(referencia.concesionId);
        if (concesion) fundamento.fuentes.add(concesion.fuenteId);
      }
    }
  }

  function agregarRespaldo(fundamento: Fundamento, respaldo: Respaldo): void {
    fundamento.hechos.add(respaldo.hechoId);
    fundamento.fuentes.add(respaldo.fuenteId);
    agregarReferencias(fundamento, [respaldo.criterioRef, respaldo.acreditacionRef, respaldo.vigenciaRef]);
    const hecho = hechosMap.get(respaldo.hechoId);
    if (hecho?.datos.clase === "inventario") {
      const universo = universosMap.get(hecho.datos.universoRef);
      if (universo) fundamento.fuentes.add(universo.procedencia.fuenteId);
    }
  }

  function agregarCobertura(fundamento: Fundamento, referencias: Iterable<string>): void {
    agregarReferencias(fundamento, referencias);
    for (const id of referencias) {
      const referencia = referenciasMap.get(id);
      if (referencia?.clase === "cobertura" && referencia.respaldoInventario) {
        agregarRespaldo(fundamento, referencia.respaldoInventario);
      }
    }
  }

  function testigosDelRespaldo(
    respaldo: Respaldo,
    hecho: HechoSintetico<PeriodoPreparado>,
  ): Ambito<PeriodoPreparado>[] {
    const ambitos = [hecho.ambito];
    const vigencia = hecho.vigencia.periodo;
    if (esPeriodoValido(vigencia)) {
      ambitos.push({ ...hecho.ambito, fecha: vigencia.periodo.inicio.fecha, periodo: vigencia });
    }
    for (const id of [respaldo.criterioRef, respaldo.acreditacionRef, respaldo.vigenciaRef]) {
      const referencia = referenciasMap.get(id);
      if (referencia) ambitos.push(referencia.ambito);
      if (referencia?.clase === "acreditacion") {
        const concesion = concesionesMap.get(referencia.concesionId);
        if (concesion) ambitos.push(concesion.ambito);
      }
    }
    return ambitos;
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

    const procedencia = verificarProcedencia(hecho.procedencia);
    if (procedencia) return { valido: false, motivo: procedencia };
    if (hecho.procedencia.fuenteId !== respaldo.fuenteId || hecho.procedencia.revision !== respaldo.revision) {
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
    if (!concesion) {
      return { valido: false, motivo: "insuficiente" };
    }

    if (!esVersionValidaEnCorte(concesion.fuenteId, concesion.revision)) {
      return { valido: false, motivo: "vision-no-coherente" };
    }

    if (concesion.estado !== "habilitada") {
      return { valido: false, motivo: "insuficiente" };
    }

    if (
      concesion.emisorId !== hecho.emisorId ||
      concesion.fuenteId !== hecho.procedencia.fuenteId ||
      concesion.revision !== hecho.procedencia.revision ||
      !concesion.clases.includes(claseEsperada) ||
      !mismoRecursoUso(concesion.ambito, hecho.ambito) ||
      !ambitoCubre(concesion.ambito, periodoAcreditado)
    ) {
      return { valido: false, motivo: "insuficiente" };
    }

    if (!ambitoCubre(hecho.ambito, periodoAcreditado)) {
      return {
        valido: false,
        motivo:
          (claseEsperada === "configuracion" || claseEsperada === "inventario") &&
          esPeriodoValido(hecho.ambito.periodo)
            ? "contradictorio"
            : "insuficiente",
      };
    }

    // Vigencia
    const vigenciaRef = referenciasMap.get(respaldo.vigenciaRef);
    if (!vigenciaRef || vigenciaRef.clase !== "vigencia") {
      return { valido: false, motivo: "insuficiente" };
    }
    if (vigenciaRef.hechoId !== hecho.hechoId) {
      return { valido: false, motivo: "contradictorio" };
    }

    for (const referencia of [critRef, acreditacionRef, vigenciaRef]) {
      const motivo = verificarProcedencia(referencia.procedencia);
      if (motivo) return { valido: false, motivo };
      if (referencia.procedencia.fuenteId !== hecho.procedencia.fuenteId) {
        return { valido: false, motivo: "contradictorio" };
      }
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

  function verificarAmbitosDelRespaldo(
    respaldo: Respaldo,
    hecho: HechoSintetico<PeriodoPreparado>,
    periodos: readonly PeriodoValidado[],
  ): MotivoRespaldo | undefined {
    const motivoHecho = verificarProcedencia(hecho.procedencia);
    if (motivoHecho) return motivoHecho;
    for (const id of [respaldo.criterioRef, respaldo.acreditacionRef, respaldo.vigenciaRef]) {
      const referencia = referenciasMap.get(id);
      if (!referencia) return "insuficiente";
      const motivo = verificarProcedencia(referencia.procedencia);
      if (motivo) return motivo;
      if (
        referencia.procedencia.fuenteId !== hecho.procedencia.fuenteId ||
        !mismoRecursoUso(referencia.ambito, hecho.ambito)
      ) return "contradictorio";
      if (
        !periodos.every((periodo) => ambitoCubre(referencia.ambito, periodo))
      ) return "insuficiente";
    }
    const acreditacion = referenciasMap.get(respaldo.acreditacionRef);
    const concesion = acreditacion?.clase === "acreditacion"
      ? concesionesMap.get(acreditacion.concesionId)
      : undefined;
    if (!concesion || !mismoRecursoUso(concesion.ambito, hecho.ambito)) {
      return "insuficiente";
    }
    if (!periodos.every((periodo) =>
      ambitoCubre(hecho.ambito, periodo) &&
      ambitoCubre(concesion.ambito, periodo) &&
      esPeriodoValido(hecho.vigencia.periodo) &&
      contienePeriodo(hecho.vigencia.periodo.periodo, periodo)
    )) return "insuficiente";
  }

  function verificarLimiteFaltante(faltante: Faltante<PeriodoPreparado>): MotivoRespaldo | undefined {
    if (faltante.delimitacion.estado !== "acotada") return "insuficiente";
    const { limite, respaldo } = faltante.delimitacion;
    if (limite.faltanteId !== faltante.faltanteId || limite.clase !== faltante.clase) {
      return "contradictorio";
    }
    const periodos: PeriodoValidado[] = [];
    for (const ambito of limite.afectados) {
      if (!esPeriodoValido(ambito.periodo)) return "insuficiente";
      if (!fechaIgual(ambito.fecha, ambito.periodo.periodo.inicio.fecha)) return "contradictorio";
      periodos.push(ambito.periodo.periodo);
    }
    const verificacion = verificarRespaldo(respaldo, "limite-faltante", periodos[0], "igualdad-con-testigo");
    if (!verificacion.valido) return verificacion.motivo;
    const { hecho } = verificacion;
    if (hecho.datos.clase !== "limite-faltante") return "contradictorio";
    if (hecho.datos.limite.afectados.some((ambito) => !esPeriodoValido(ambito.periodo))) {
      return "insuficiente";
    }
    if (!mismosLimites(limite, hecho.datos.limite)) return "contradictorio";
    if (!limite.afectados.every((ambito) => mismoRecursoUso(ambito, hecho.ambito))) {
      return "insuficiente";
    }
    return verificarAmbitosDelRespaldo(respaldo, hecho, periodos);
  }

  function examinarFaltantes(
    fundamento: Fundamento,
    faltantes: readonly Faltante<PeriodoPreparado>[],
    seleccion: PeriodoValidado,
    tramo: PeriodoValidado,
    consultarEspacio: () => ReturnType<typeof evaluarEvidenciaEspacial>,
  ): MotivoRespaldo | undefined {
    const motivos = new Set<MotivoRespaldo>();
    const limitesAcreditados: LimiteFaltante<PeriodoPreparado>[] = [];
    for (const faltante of faltantes) {
      const motivo = verificarLimiteFaltante(faltante);
      if (motivo || faltante.delimitacion.estado !== "acotada") {
        motivos.add(motivo ?? "insuficiente");
        continue;
      }
      const { limite, respaldo } = faltante.delimitacion;
      limitesAcreditados.push(limite);
      agregarRespaldo(fundamento, respaldo);
      for (const ambito of limite.afectados) {
        if (!esPeriodoValido(ambito.periodo)) {
          motivos.add("insuficiente");
          continue;
        }
        const periodo = ambito.periodo.periodo;
        if (
          interseccionTemporal(seleccion, periodo).tipo === "sin-cruce" &&
          interseccionTemporal(tramo, periodo).tipo === "sin-cruce"
        ) continue;
        if (ambito.recursoId === entrada.recursoId || ambito.uso !== "cancha") {
          motivos.add("insuficiente");
          continue;
        }
        const espacio = consultarEspacio();
        const separacion = espacio.independientes.get(ambito.recursoId);
        if (!separacion) {
          if (espacio.motivo === "evidencia-contradictoria") motivos.add("contradictorio");
          else if (espacio.motivo === "vision-no-coherente") motivos.add("vision-no-coherente");
          else motivos.add("insuficiente");
          continue;
        }
        if (
          !separacion.ambitos.every((testigo) =>
            [seleccion, tramo, periodo].every((tramoComparado) =>
              ambitoCubre(testigo, tramoComparado)
            )
          )
        ) {
          motivos.add("insuficiente");
          continue;
        }
        for (const respaldoEspacial of separacion.respaldos) {
          agregarRespaldo(fundamento, respaldoEspacial);
        }
        agregarCobertura(fundamento, separacion.referencias);
      }
    }
    // Se compara contra la unión, de modo que un faltante también pueda
    // invalidar un testigo de límite o separación usado para otro.
    for (const limite of limitesAcreditados) {
      for (const objetivo of limite.objetivosAfectados) {
        switch (objetivo.tipo) {
          case "seleccion":
            motivos.add("insuficiente");
            break;
          case "hecho":
            if (fundamento.hechos.has(objetivo.id) || !hechosMap.has(objetivo.id)) {
              motivos.add("insuficiente");
            }
            break;
          case "referencia":
            if (fundamento.referencias.has(objetivo.id) || !referenciasMap.has(objetivo.id)) {
              motivos.add("insuficiente");
            }
            break;
          case "fuente":
            if (
              fundamento.fuentes.has(objetivo.id) ||
              !fuentesCorte.has(objetivo.id)
            ) motivos.add("insuficiente");
            break;
        }
      }
    }
    return primerMotivo(motivos);
  }

  function esContradiccionPertinente(
    fundamentoBase: Fundamento,
    referencias: readonly string[],
    seleccion: PeriodoValidado,
    tramo: PeriodoValidado,
    consultarEspacio: () => ReturnType<typeof evaluarEvidenciaEspacial>,
  ): boolean {
    const fundamento: Fundamento = {
      hechos: new Set(fundamentoBase.hechos),
      referencias: new Set(fundamentoBase.referencias),
      fuentes: new Set(fundamentoBase.fuentes),
    };
    const separacionesUsadas: SeparacionEspacial[] = [];

    function ambitoSeparado(ambito: Ambito<PeriodoPreparado>): boolean {
      if (!esPeriodoValido(ambito.periodo)) return false;
      const periodo = ambito.periodo.periodo;
      if (
        interseccionTemporal(seleccion, periodo).tipo === "sin-cruce" &&
        interseccionTemporal(tramo, periodo).tipo === "sin-cruce"
      ) {
        return true;
      }
      if (ambito.recursoId === entrada.recursoId || ambito.uso !== "cancha") {
        return false;
      }
      const espacio = consultarEspacio();
      const separacion = espacio.independientes.get(ambito.recursoId);
      if (!separacion) return false;
      if (
        !separacion.ambitos.every((testigo) =>
          [seleccion, tramo, periodo].every((tramoComparado) =>
            ambitoCubre(testigo, tramoComparado),
          ),
        )
      ) {
        return false;
      }
      separacionesUsadas.push(separacion);
      return true;
    }

    function referenciaEsAjena(refId: string): boolean {
      if (fundamento.referencias.has(refId)) return false;
      const referencia = referenciasMap.get(refId);
      if (!referencia) return false;
      if (verificarProcedencia(referencia.procedencia) !== undefined) return false;
      if (fundamento.fuentes.has(referencia.procedencia.fuenteId)) return false;

      const ambitos: Ambito<PeriodoPreparado>[] = [referencia.ambito];
      const hechosAsociados: string[] = [];

      switch (referencia.clase) {
        case "acreditacion": {
          hechosAsociados.push(referencia.hechoId);
          const concesion = concesionesMap.get(referencia.concesionId);
          if (!concesion || fundamento.fuentes.has(concesion.fuenteId)) return false;
          ambitos.push(concesion.ambito);
          break;
        }
        case "vigencia":
        case "espacio":
        case "incompatibilidad":
          hechosAsociados.push(referencia.hechoId);
          break;
        case "cobertura":
          hechosAsociados.push(referencia.inventarioId);
          if (referencia.respaldoInventario) {
            const resp = referencia.respaldoInventario;
            if (
              fundamento.hechos.has(resp.hechoId) ||
              fundamento.fuentes.has(resp.fuenteId) ||
              fundamento.referencias.has(resp.criterioRef) ||
              fundamento.referencias.has(resp.acreditacionRef) ||
              fundamento.referencias.has(resp.vigenciaRef)
            ) {
              return false;
            }
          }
          break;
        case "alcance":
          hechosAsociados.push(...referencia.hechosEspaciales);
          break;
        case "coherencia":
        case "mecanismo":
          return false;
      }

      for (const hechoId of hechosAsociados) {
        if (fundamento.hechos.has(hechoId)) return false;
        const hecho = hechosMap.get(hechoId);
        if (!hecho) return false;
        if (verificarProcedencia(hecho.procedencia) !== undefined) return false;
        if (fundamento.fuentes.has(hecho.procedencia.fuenteId)) return false;
        ambitos.push(hecho.ambito);
        if (esPeriodoValido(hecho.vigencia.periodo)) {
          ambitos.push({
            ...hecho.ambito,
            fecha: hecho.vigencia.periodo.periodo.inicio.fecha,
            periodo: hecho.vigencia.periodo,
          });
        }
      }

      return ambitos.every((ambito) => ambitoSeparado(ambito));
    }

    for (const refId of referencias) {
      if (!referenciaEsAjena(refId)) return true;
    }

    if (separacionesUsadas.length > 0) {
      for (const separacion of separacionesUsadas) {
        for (const respaldoEspacial of separacion.respaldos) {
          agregarRespaldo(fundamento, respaldoEspacial);
        }
        agregarCobertura(fundamento, separacion.referencias);
      }
      for (const refId of referencias) {
        if (!referenciaEsAjena(refId)) return true;
      }
    }

    return false;
  }

  function* respaldosTipados(): Iterable<Respaldo> {
    const { recurso, configuracion, espacial, ocupaciones } = paquete;
    for (const evidencia of [recurso, configuracion, espacial, ocupaciones]) {
      if (evidencia.estado === "conocida") yield evidencia.respaldo;
    }

    const faltantes: Faltante<PeriodoPreparado>[] = [];
    if (configuracion.estado === "conocida" && configuracion.contenido.cobertura.estado === "parcial") {
      faltantes.push(...configuracion.contenido.cobertura.faltantes);
    }
    if (espacial.estado === "conocida") {
      for (const relacion of espacial.contenido.relaciones) yield relacion.respaldo;
      const cobertura = espacial.contenido.coberturaRelaciones;
      if (cobertura.estado === "parcial") faltantes.push(...cobertura.relacionesPendientes);
    }
    if (ocupaciones.estado === "conocida") {
      for (const efecto of ocupaciones.contenido.efectos) {
        if (efecto.estado === "conocida") yield efecto.respaldo;
      }
      for (const cobertura of Object.values(ocupaciones.contenido.cobertura)) {
        if (cobertura.estado === "completa" || cobertura.estado === "no-aplicable") {
          yield cobertura.respaldo;
        } else if (cobertura.estado === "parcial") {
          faltantes.push(...cobertura.faltantes);
        }
      }
    }
    for (const faltante of faltantes) {
      if (faltante.delimitacion.estado === "acotada") yield faltante.delimitacion.respaldo;
    }
  }

  function hayColisionDeEvidencia(inventarioId: string, seleccionado: Respaldo): boolean {
    const pertinentes = [seleccionado];
    for (const respaldo of respaldosTipados()) {
      if (respaldo.hechoId === inventarioId) pertinentes.push(respaldo);
    }
    for (const referencia of paquete.referencias) {
      if (
        referencia.clase === "cobertura" &&
        referencia.respaldoInventario &&
        (referencia.inventarioId === inventarioId ||
          referencia.respaldoInventario.hechoId === inventarioId)
      ) {
        pertinentes.push(referencia.respaldoInventario);
      }
    }

    // El primer valor sirve solo para comparar. Un conflicto invalida el
    // conjunto y la selección del respaldo explícito permanece intacta.
    const porIdentidad = new Map<string, Respaldo>();
    for (const respaldo of pertinentes) {
      const anterior = porIdentidad.get(respaldo.evidenciaId);
      if (!anterior) {
        porIdentidad.set(respaldo.evidenciaId, respaldo);
        continue;
      }
      if (
        anterior.hechoId !== respaldo.hechoId ||
        anterior.fuenteId !== respaldo.fuenteId ||
        anterior.revision !== respaldo.revision ||
        anterior.criterioRef !== respaldo.criterioRef ||
        anterior.acreditacionRef !== respaldo.acreditacionRef ||
        anterior.vigenciaRef !== respaldo.vigenciaRef
      ) return true;
    }
    return false;
  }

  // Función B3 para verificar inventario y cobertura
  function verificarInventarioCobertura(
    consultaEsperada: ClaseConsulta,
    inventarioId: string,
    respaldoInventario: Respaldo | undefined,
    elementosEsperados: readonly string[],
    periodoAcreditado: PeriodoValidado,
    estadoCobertura?: "completa" | "no-aplicable",
    exigirProyeccionElementos = true,
  ):
    | { valido: true; referenciasPertinentes: ReadonlySet<string> }
    | { valido: false; motivo: MotivoRespaldo } {
    if (!respaldoInventario) {
      return { valido: false, motivo: "insuficiente" };
    }

    if (
      respaldoInventario.hechoId !== inventarioId ||
      hayColisionDeEvidencia(inventarioId, respaldoInventario)
    ) {
      return { valido: false, motivo: "contradictorio" };
    }

    const motivos = new Set<MotivoRespaldo>();
    const respaldoEnCorte = esVersionValidaEnCorte(
      respaldoInventario.fuenteId,
      respaldoInventario.revision,
    );
    if (!respaldoEnCorte) {
      motivos.add("vision-no-coherente");
    } else {
      const checkRespaldo = verificarRespaldo(
        respaldoInventario,
        "inventario",
        periodoAcreditado,
        "proyeccion-exhaustiva",
      );
      if (!checkRespaldo.valido) {
        if (checkRespaldo.motivo === "contradictorio") {
          return { valido: false, motivo: "contradictorio" };
        }
        motivos.add(checkRespaldo.motivo);
      }
    }

    const motivoRespaldo = diagnosticarProcedenciaRespaldo(respaldoInventario);
    if (motivoRespaldo === "contradictorio") {
      return { valido: false, motivo: "contradictorio" };
    }
    if (motivoRespaldo) motivos.add(motivoRespaldo);

    const hechoInv = hechosMap.get(inventarioId);
    const datos = hechoInv?.datos;
    const procedenciaHecho = hechoInv?.procedencia;
    const motivoProcedenciaHecho = procedenciaHecho && verificarProcedencia(procedenciaHecho);
    if (motivoProcedenciaHecho) motivos.add(motivoProcedenciaHecho);

    if (
      datos && (datos.clase !== "inventario" || datos.consulta !== consultaEsperada)
    ) {
      return { valido: false, motivo: "contradictorio" };
    }

    if (
      hechoInv?.vigencia.estado === "retirado" ||
      paquete.baseSintetica.hechos.some(
        (h) =>
          h.hechoId === inventarioId &&
          h !== hechoInv &&
          h.vigencia.estado === "retirado",
      )
    ) {
      return { valido: false, motivo: "contradictorio" };
    }

    const ambito = hechoInv?.ambito;
    if (
      ambito &&
      (ambito.recursoId !== entrada.recursoId ||
        ambito.uso !== "cancha" ||
        !fechaIgual(ambito.fecha, entrada.fecha))
    ) {
      return { valido: false, motivo: "contradictorio" };
    }
    const periodoInventario = ambito && esPeriodoValido(ambito.periodo)
      ? ambito.periodo.periodo
      : undefined;
    if (!periodoInventario) motivos.add("insuficiente");
    if (
      ambito && periodoInventario &&
      (!fechaIgual(ambito.fecha, periodoInventario.inicio.fecha) ||
        !contienePeriodo(periodoInventario, periodoAcreditado))
    ) {
      return { valido: false, motivo: "contradictorio" };
    }

    function verificarProcedenciaInventario(
      procedencia: HechoSintetico<PeriodoPreparado>["procedencia"],
    ): MotivoRespaldo | undefined {
      const motivoBase = verificarProcedencia(procedencia);
      if (motivoBase) {
        return motivoBase;
      }
      if (
        procedenciaHecho && motivoProcedenciaHecho === undefined &&
        (procedencia.fuenteId !== procedenciaHecho.fuenteId ||
          procedencia.revision !== procedenciaHecho.revision)
      ) {
        return "contradictorio";
      }
    }

    if (
      respaldoEnCorte && procedenciaHecho && motivoProcedenciaHecho === undefined &&
      (respaldoInventario.fuenteId !== procedenciaHecho.fuenteId ||
        respaldoInventario.revision !== procedenciaHecho.revision)
    ) {
      return { valido: false, motivo: "contradictorio" };
    }

    const universo = datos && universosMap.get(datos.universoRef);
    if (universo && ambito) {
      if (universo.consulta !== consultaEsperada) {
        return { valido: false, motivo: "contradictorio" };
      }
      const motivoProcedencia = verificarProcedenciaInventario(universo.procedencia);
      const motivoAmbito = compararAmbitoInventario(universo.ambito, ambito, periodoInventario);
      if (motivoProcedencia) motivos.add(motivoProcedencia);
      if (motivoAmbito) motivos.add(motivoAmbito);

      for (const otro of universosMap.values()) {
        if (
          otro !== universo &&
          otro.consulta === consultaEsperada &&
          verificarProcedencia(universo.procedencia) === undefined &&
          verificarProcedencia(otro.procedencia) === undefined &&
          otro.procedencia.fuenteId === universo.procedencia.fuenteId &&
          otro.procedencia.revision === universo.procedencia.revision &&
          compararAmbitoInventario(otro.ambito, ambito, periodoInventario) === undefined
        ) {
          return { valido: false, motivo: "contradictorio" };
        }
      }
    } else {
      motivos.add("insuficiente");
    }

    // B1.5 y B3.1: universo, inventario y (cuando se exige compatibilidad) proyección deben concordar.
    if (
      datos &&
      (new Set(datos.miembros).size !== datos.miembros.length ||
        (universo && !conjuntosIguales(universo.miembros, datos.miembros)) ||
        (exigirProyeccionElementos && !conjuntosIguales(datos.miembros, elementosEsperados)))
    ) {
      return { valido: false, motivo: "contradictorio" };
    }

    const inventarioNoAplicable = datos?.estado === "no-aplicable";
    if (
      datos &&
      ((universo && inventarioNoAplicable !== (universo.aplicabilidad === "no-aplica")) ||
        (estadoCobertura !== undefined && (estadoCobertura === "no-aplicable") !== inventarioNoAplicable) ||
        (inventarioNoAplicable && datos.miembros.length > 0))
    ) {
      return { valido: false, motivo: "contradictorio" };
    }

    const referenciasPertinentes = new Set([
      respaldoInventario.criterioRef,
      respaldoInventario.acreditacionRef,
      respaldoInventario.vigenciaRef,
    ]);

    function verificarReferenciasDelInventario(respaldo: Respaldo): MotivoRespaldo | undefined {
      const motivosReferencias = new Set<MotivoRespaldo>();
      for (const id of [respaldo.criterioRef, respaldo.acreditacionRef, respaldo.vigenciaRef]) {
        const referencia = referenciasMap.get(id);
        if (!referencia) {
          motivosReferencias.add("insuficiente");
          continue;
        }
        const motivo = verificarProcedenciaInventario(referencia.procedencia);
        if (motivo) motivosReferencias.add(motivo);

        if (!ambito) continue;
        const alcance = referencia.ambito;
        if (
          alcance.recursoId !== ambito.recursoId ||
          alcance.uso !== ambito.uso ||
          !fechaIgual(alcance.fecha, ambito.fecha)
        ) {
          return "contradictorio";
        }
        if (
          !periodoInventario || !esPeriodoValido(alcance.periodo) ||
          !contienePeriodo(alcance.periodo.periodo, periodoInventario)
        ) {
          motivosReferencias.add("insuficiente");
        }
      }
      return primerMotivo(motivosReferencias);
    }

    const elementosReferenciaEsperados = exigirProyeccionElementos
      ? elementosEsperados
      : datos?.miembros;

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
        (elementosReferenciaEsperados &&
          !conjuntosIguales(elementosReferenciaEsperados, afirmacion.elementosIds))
      ) {
        motivos.add("contradictorio");
        continue;
      }
      const motivoProcedencia = verificarProcedenciaInventario(afirmacion.procedencia);
      const motivoAmbito = ambito && compararAmbitoInventario(afirmacion.ambito, ambito, periodoInventario);
      if (motivoProcedencia) motivos.add(motivoProcedencia);
      if (motivoAmbito) motivos.add(motivoAmbito);

      const respaldo = afirmacion.respaldoInventario;
      if (!respaldo) {
        motivos.add("insuficiente");
        continue;
      }
      if (respaldo.hechoId !== inventarioId) {
        motivos.add("contradictorio");
        continue;
      }
      const motivoRespaldoAfirmacion = diagnosticarProcedenciaRespaldo(respaldo);
      const motivoReferencias = verificarReferenciasDelInventario(respaldo);
      if (motivoRespaldoAfirmacion) motivos.add(motivoRespaldoAfirmacion);
      if (motivoReferencias) motivos.add(motivoReferencias);

      if (!periodoInventario) continue;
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
      if (motivoProcedencia || motivoAmbito || motivoRespaldoAfirmacion || motivoReferencias) continue;
      referenciasPertinentes.add(afirmacion.ref);
      referenciasPertinentes.add(respaldo.criterioRef);
      referenciasPertinentes.add(respaldo.acreditacionRef);
      referenciasPertinentes.add(respaldo.vigenciaRef);
    }

    const motivo = primerMotivo(motivos);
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
  const identidad = paquete.recurso.contenido;
  if (
    datosRecurso.clase !== "identidad" ||
    datosRecurso.recursoId !== identidad.recursoId ||
    datosRecurso.establecimientoId !== identidad.establecimientoId ||
    datosRecurso.modalidad !== identidad.modalidad
  ) {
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

  if (vRecurso.hecho.ambito.recursoId !== entrada.recursoId) {
    return { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };
  }

  const motivoAmbitoIdentidad = verificarAmbitosDelRespaldo(
    paquete.recurso.respaldo, vRecurso.hecho, [periodoSeleccionado],
  );
  if (motivoAmbitoIdentidad) {
    return {
      tipo: "no-determinable",
      motivos: [motivoDeEvidencia(motivoAmbitoIdentidad, "recurso-sin-acreditar")],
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


  // El alcance se consulta después de la selección, o al justificar un
  // faltante que pueda afectar la prueba de ausencia del bloque.
  function evaluarEvidenciaEspacial(seleccion: PeriodoValidado) {
    const independientes = new Map<string, SeparacionEspacial>();
    const compartidos = new Set<string>();
    const insuficiencia = "evidencia-espacial-insuficiente";
    const falta = (motivo: MotivoIndeterminado = insuficiencia) => ({
      independientes: new Map<string, SeparacionEspacial>(),
      compartidos: new Set<string>(),
      motivo,
    });

    const espacial = paquete.espacial;
    if (espacial.estado === "contradictoria") return falta("evidencia-contradictoria");
    if (espacial.estado !== "conocida") return falta();

    const evidencia = espacial.contenido;
    const asignacion = verificarRespaldo(
      espacial.respaldo, "espacio", seleccion, "igualdad-con-testigo",
    );
    if (!asignacion.valido) return falta(motivoDeEvidencia(asignacion.motivo, insuficiencia));
    const seleccionado = asignacion.hecho;
    if (
      seleccionado.datos.clase !== "espacio" ||
      seleccionado.ambito.recursoId !== entrada.recursoId ||
      seleccionado.ambito.uso !== "cancha" ||
      !mismoRecursoUso(evidencia.ambito, seleccionado.ambito)
    ) return falta("evidencia-contradictoria");
    if (!ambitoCubre(evidencia.ambito, seleccion)) return falta();

    const motivoAmbitos = verificarAmbitosDelRespaldo(espacial.respaldo, seleccionado, [seleccion]);
    if (motivoAmbitos) return falta(motivoDeEvidencia(motivoAmbitos, insuficiencia));
    const espacio = referenciasMap.get(evidencia.espacioEvaluadoRef);
    if (!espacio) return falta();
    if (
      espacio.clase !== "espacio" || espacio.hechoId !== seleccionado.hechoId ||
      espacio.procedencia.fuenteId !== seleccionado.procedencia.fuenteId ||
      !mismoRecursoUso(espacio.ambito, seleccionado.ambito)
    ) return falta("evidencia-contradictoria");
    const motivoEspacio = verificarProcedencia(espacio.procedencia);
    if (motivoEspacio) return falta(motivoDeEvidencia(motivoEspacio, insuficiencia));
    if (!ambitoCubre(espacio.ambito, seleccion)) return falta();

    if (evidencia.coberturaRelaciones.estado !== "completa") return falta();
    const cobertura = referenciasMap.get(evidencia.coberturaRelaciones.delimitacionRef);
    if (!cobertura) return falta();
    if (cobertura.clase !== "cobertura" || cobertura.consulta !== "relaciones") {
      return falta("evidencia-contradictoria");
    }
    const recursos = evidencia.relaciones.map(relacion => relacion.otroRecursoId);
    const miembros = [seleccionado.hechoId, ...evidencia.relaciones.map(relacion => relacion.respaldo.hechoId)];
    if (new Set(recursos).size !== recursos.length || new Set(miembros).size !== miembros.length) return falta("evidencia-contradictoria");

    if (miembros.some(id => !hechosMap.has(id))) return falta();
    const inventario = verificarInventarioCobertura(
      "relaciones", cobertura.inventarioId, cobertura.respaldoInventario, miembros, seleccion,
    );
    if (!inventario.valido) return falta(motivoDeEvidencia(inventario.motivo, insuficiencia));

    const unidadesSeleccionadas = seleccionado.datos.unidadesUso;
    if (new Set(unidadesSeleccionadas).size !== unidadesSeleccionadas.length) {
      return falta("evidencia-contradictoria");
    }
    const respaldoSeleccionado = espacial.respaldo;
    const referenciaEspacio = espacio.ref;
    const ambitoEspacio = espacio.ambito;
    const ambitoCobertura = cobertura.ambito;
    const referenciasInventario = inventario.referenciasPertinentes;
    const motivos = new Set<MotivoRespaldo>();
    for (const relacion of evidencia.relaciones) {
      const verificacion = verificarRelacion(relacion);
      if (typeof verificacion === "string") {
        motivos.add(verificacion);
      } else if (verificacion) {
        independientes.set(relacion.otroRecursoId, verificacion);
      } else {
        compartidos.add(relacion.otroRecursoId);
      }
    }
    const motivo = primerMotivo(motivos);
    if (motivo) return falta(motivoDeEvidencia(motivo, insuficiencia));
    return { independientes, compartidos, motivo: undefined };

    function verificarRelacion(
      relacion: (typeof evidencia.relaciones)[number],
    ): MotivoRespaldo | SeparacionEspacial | undefined {
      const hecho = hechosMap.get(relacion.respaldo.hechoId);
      if (hecho && hecho.ambito.recursoId !== relacion.otroRecursoId) return "contradictorio";
      const asignacion = verificarRespaldo(
        relacion.respaldo, "espacio", seleccion, "igualdad-con-testigo",
      );
      if (!asignacion.valido) return asignacion.motivo;
      const relacionado = asignacion.hecho;
      if (relacionado.datos.clase !== "espacio" || relacionado.ambito.uso !== "cancha") {
        return "contradictorio";
      }
      const alcance = referenciasMap.get(relacion.alcanceRef);
      if (!alcance) return "insuficiente";
      if (
        alcance.clase !== "alcance" ||
        !conjuntosIguales(alcance.hechosEspaciales, [seleccionado.hechoId, relacionado.hechoId]) ||
        !mismoRecursoUso(alcance.ambito, seleccionado.ambito)
      ) return "contradictorio";
      const motivoAlcance = verificarProcedencia(alcance.procedencia);
      if (motivoAlcance) return motivoAlcance;
      if (
        esPeriodoValido(alcance.ambito.periodo) &&
        !fechaIgual(alcance.ambito.fecha, alcance.ambito.periodo.periodo.inicio.fecha)
      ) return "contradictorio";
      if (!ambitoCubre(alcance.ambito, seleccion)) return "insuficiente";
      const motivoRelacion = verificarAmbitosDelRespaldo(relacion.respaldo, relacionado, [seleccion]);
      if (motivoRelacion) return motivoRelacion;
      const unidadesRelacionadas = relacionado.datos.unidadesUso;
      if (new Set(unidadesRelacionadas).size !== unidadesRelacionadas.length) return "contradictorio";
      if (!unidadesSeleccionadas.length || !unidadesRelacionadas.length) return "insuficiente";
      if (
        relacion.relacion !== "independencia-acreditada" ||
        !conjuntosDisjuntos(unidadesSeleccionadas, unidadesRelacionadas)
      ) return;

      const respaldos = [respaldoSeleccionado, relacion.respaldo] as const;
      return {
        respaldos,
        referencias: [referenciaEspacio, alcance.ref, ...referenciasInventario],
        ambitos: [
          ...testigosDelRespaldo(respaldoSeleccionado, seleccionado),
          ...testigosDelRespaldo(relacion.respaldo, relacionado),
          evidencia.ambito, ambitoEspacio, alcance.ambito, ambitoCobertura,
        ],
      };
    }
  }

  let espacioEvaluado: ReturnType<typeof evaluarEvidenciaEspacial> | undefined;
  const obtenerEspacio = () => (espacioEvaluado ??= evaluarEvidenciaEspacial(periodoSeleccionado));
  const faltantesDelPaquete: Faltante<PeriodoPreparado>[] = [];
  const coberturaConfiguracion = paquete.configuracion.contenido.cobertura;
  if (coberturaConfiguracion.estado === "parcial") {
    faltantesDelPaquete.push(...coberturaConfiguracion.faltantes);
  }
  if (paquete.espacial.estado === "conocida") {
    const cobertura = paquete.espacial.contenido.coberturaRelaciones;
    if (cobertura.estado === "parcial") {
      faltantesDelPaquete.push(...cobertura.relacionesPendientes);
    }
  }
  let coberturaOcupacionesDesconocida = paquete.ocupaciones.estado === "desconocida";
  if (paquete.ocupaciones.estado === "conocida") {
    for (const cobertura of Object.values(paquete.ocupaciones.contenido.cobertura)) {
      if (cobertura.estado === "parcial") faltantesDelPaquete.push(...cobertura.faltantes);
      if (cobertura.estado === "desconocida" || cobertura.estado === "no-inicializada") {
        coberturaOcupacionesDesconocida = true;
      }
    }
  }

  const clasesEfecto: readonly (keyof EvidenciaOcupacionesContenido["cobertura"])[] = [
    "compromiso-confirmado",
    "compromiso-externo",
    "restriccion-operativa",
    "efecto-de-recurso-relacionado",
    "tiempo-operativo",
  ];

  type EvidenciaOcupacionesContenido = Extract<
    PaqueteEvidencias<PeriodoPreparado>["ocupaciones"],
    { estado: "conocida" }
  >["contenido"];
  type EfectoConocidoEvidencia = Extract<
    EvidenciaOcupacionesContenido["efectos"][number],
    { estado: "conocida" }
  >;

  function verificarEfectoConocido(
    efectoEvidencia: EfectoConocidoEvidencia,
    efectosVistos: Set<string>,
  ):
    | { valido: true; periodoEfecto: PeriodoValidado; fundIncompRef: string }
    | { valido: false; motivo: MotivoRespaldo } {
    const ef = efectoEvidencia.contenido;
    if (efectosVistos.has(ef.efectoId)) {
      return { valido: false, motivo: "contradictorio" };
    }
    efectosVistos.add(ef.efectoId);

    if (!esPeriodoValido(ef.periodo)) {
      return { valido: false, motivo: "insuficiente" };
    }

    const vEf = verificarRespaldo(
      efectoEvidencia.respaldo,
      "efecto",
      ef.periodo.periodo,
      "cruce-mismo-uso",
    );
    if (!vEf.valido) {
      return { valido: false, motivo: vEf.motivo };
    }

    const motivoAmbito = verificarAmbitosDelRespaldo(
      efectoEvidencia.respaldo,
      vEf.hecho,
      [ef.periodo.periodo],
    );
    if (motivoAmbito) {
      return { valido: false, motivo: motivoAmbito };
    }

    const fundIncomp = referenciasMap.get(ef.fundamentoIncompatibilidadRef);
    if (
      !fundIncomp ||
      fundIncomp.clase !== "incompatibilidad" ||
      fundIncomp.efectoId !== ef.efectoId ||
      fundIncomp.hechoId !== vEf.hecho.hechoId ||
      vEf.hecho.datos.clase !== "efecto" ||
      vEf.hecho.datos.efectoId !== ef.efectoId ||
      vEf.hecho.datos.claseEfecto !== ef.clase ||
      vEf.hecho.datos.recursoAfectadoId !== ef.recursoAfectadoId ||
      vEf.hecho.ambito.recursoId !== ef.recursoAfectadoId ||
      vEf.hecho.ambito.uso !== "cancha" ||
      !mismoRecursoUso(fundIncomp.ambito, vEf.hecho.ambito)
    ) {
      return { valido: false, motivo: "contradictorio" };
    }

    const periodoEfecto = ef.periodo.periodo;
    const periodoTestigo = vEf.hecho.datos.periodo;
    if (!esPeriodoValido(periodoTestigo)) {
      return { valido: false, motivo: "insuficiente" };
    }
    if (
      !extremoIgual(periodoEfecto.inicio, periodoTestigo.periodo.inicio) ||
      !extremoIgual(periodoEfecto.fin, periodoTestigo.periodo.fin)
    ) {
      return { valido: false, motivo: "contradictorio" };
    }

    const motivoProcedencia = verificarProcedencia(fundIncomp.procedencia);
    if (motivoProcedencia === "vision-no-coherente") {
      return { valido: false, motivo: "vision-no-coherente" };
    }
    if (
      motivoProcedencia === "contradictorio" ||
      fundIncomp.procedencia.fuenteId !== vEf.hecho.procedencia.fuenteId
    ) {
      return { valido: false, motivo: "contradictorio" };
    }
    if (!ambitoCubre(fundIncomp.ambito, periodoEfecto)) {
      return { valido: false, motivo: "insuficiente" };
    }

    return { valido: true, periodoEfecto, fundIncompRef: fundIncomp.ref };
  }

  function diagnosticarEfectoConocido(
    efecto: EfectoConocidoEvidencia,
    efectosVistos: Set<string>,
  ): ReturnType<typeof verificarEfectoConocido> {
    const verificacion = verificarEfectoConocido(efecto, efectosVistos);
    if (!verificacion.valido && verificacion.motivo === "contradictorio") return verificacion;

    const motivos = new Set<MotivoRespaldo>();
    if (!verificacion.valido) motivos.add(verificacion.motivo);
    const motivoRespaldo = diagnosticarProcedenciaRespaldo(
      efecto.respaldo,
      efecto.contenido.fundamentoIncompatibilidadRef,
    );
    if (motivoRespaldo) motivos.add(motivoRespaldo);
    const testigo = hechosMap.get(efecto.respaldo.hechoId);
    const motivoTestigo = testigo && verificarProcedencia(testigo.procedencia);
    if (motivoTestigo) motivos.add(motivoTestigo);

    const motivo = primerMotivo(motivos);
    return motivo ? { valido: false, motivo } : verificacion;
  }

  function diagnosticarAnomaliasDeOcupaciones(
    incluirEfectosConocidos: boolean,
  ): "contradictorio" | "vision-no-coherente" | undefined {
    if (paquete.ocupaciones.estado !== "conocida") {
      return undefined;
    }

    const motivos = new Set<MotivoRespaldo>();
    const registrarAnomalia = (motivo: MotivoRespaldo | undefined): void => {
      if (motivo === "contradictorio" || motivo === "vision-no-coherente") {
        motivos.add(motivo);
      }
    };

    const ocupaciones = paquete.ocupaciones.contenido;
    const respaldoExterior = paquete.ocupaciones.respaldo;
    if (hayColisionDeEvidencia(respaldoExterior.hechoId, respaldoExterior)) {
      motivos.add("contradictorio");
    }
    registrarAnomalia(diagnosticarProcedenciaRespaldo(respaldoExterior));

    const testigoExterior = hechosMap.get(respaldoExterior.hechoId);
    if (testigoExterior) {
      const inventarioExterior = testigoExterior.datos;
      if (
        inventarioExterior.clase !== "inventario" ||
        inventarioExterior.consulta === "bloques" ||
        inventarioExterior.consulta === "relaciones" ||
        !mismoRecursoUso(ocupaciones.ambito, testigoExterior.ambito)
      ) {
        motivos.add("contradictorio");
      } else {
        const verificacionExterior = verificarInventarioCobertura(
          inventarioExterior.consulta,
          respaldoExterior.hechoId,
          respaldoExterior,
          [],
          periodoSeleccionado,
          undefined,
          false,
        );
        if (!verificacionExterior.valido) {
          registrarAnomalia(verificacionExterior.motivo);
        }
      }
    }

    for (const clase of clasesEfecto) {
      const cob = ocupaciones.cobertura[clase];
      if (cob.estado !== "completa" && cob.estado !== "no-aplicable") {
        continue;
      }
      const verificacion = verificarInventarioCobertura(
        clase,
        cob.respaldo.hechoId,
        cob.respaldo,
        [],
        periodoSeleccionado,
        cob.estado,
        false,
      );
      if (!verificacion.valido) {
        registrarAnomalia(verificacion.motivo);
      }
    }

    if (incluirEfectosConocidos) {
      const efectosVistos = new Set<string>();
      for (const efectoEvidencia of ocupaciones.efectos) {
        if (efectoEvidencia.estado !== "conocida") continue;
        const diagEfecto = diagnosticarEfectoConocido(efectoEvidencia, efectosVistos);
        if (!diagEfecto.valido) {
          registrarAnomalia(diagEfecto.motivo);
        }
      }
    }

    const elegido = primerMotivo(motivos);
    return elegido === "contradictorio" || elegido === "vision-no-coherente"
      ? elegido
      : undefined;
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

      const fundamento: Fundamento = { hechos: new Set(), referencias: new Set(), fuentes: new Set() };
      agregarRespaldo(fundamento, paquete.recurso.respaldo);
      agregarRespaldo(fundamento, paquete.configuracion.respaldo);
      // El inventario validado tiene un respaldo explícito.
      if (fundRef.respaldoInventario) agregarRespaldo(fundamento, fundRef.respaldoInventario);
      agregarCobertura(fundamento, vInvBloques.referenciasPertinentes);
      agregarReferencias(fundamento, [mecanismoRef.ref, coherenciaRef.ref]);
      const motivoFaltante = examinarFaltantes(
        fundamento, faltantesDelPaquete, periodoSeleccionado, periodoSeleccionado, obtenerEspacio,
      );
      const hayContradiccionEnOcupaciones =
        paquete.ocupaciones.estado === "contradictoria"
          ? esContradiccionPertinente(
              fundamento,
              paquete.ocupaciones.referencias,
              periodoSeleccionado,
              periodoSeleccionado,
              obtenerEspacio,
            )
          : paquete.ocupaciones.estado === "conocida" &&
            paquete.ocupaciones.contenido.efectos.some(
              (efecto) =>
                efecto.estado === "contradictoria" &&
                esContradiccionPertinente(
                  fundamento,
                  efecto.referencias,
                  periodoSeleccionado,
                  periodoSeleccionado,
                  obtenerEspacio,
                ),
            );
      const anomaliaOcupaciones = diagnosticarAnomaliasDeOcupaciones(true);
      if (
        motivoFaltante === "contradictorio" ||
        hayContradiccionEnOcupaciones ||
        anomaliaOcupaciones === "contradictorio"
      ) {
        return {
          tipo: "no-determinable",
          motivos: ["evidencia-contradictoria"],
        };
      }
      if (
        motivoFaltante === "vision-no-coherente" ||
        anomaliaOcupaciones === "vision-no-coherente"
      ) {
        return {
          tipo: "no-determinable",
          motivos: ["vision-no-coherente"],
        };
      }
      const hayEfectoDeAmbitoDesconocido =
        paquete.ocupaciones.estado === "conocida" &&
        paquete.ocupaciones.contenido.efectos.some((efecto) => efecto.estado === "desconocida");
      if (motivoFaltante || coberturaOcupacionesDesconocida || hayEfectoDeAmbitoDesconocido) {
        return {
          tipo: "no-determinable",
          motivos: [motivoDeEvidencia(motivoFaltante ?? "insuficiente", "configuracion-desconocida")],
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
  const espacio = obtenerEspacio();
  const espacioValido = espacio.motivo === undefined;
  const motivoEspacialNoValido = espacio.motivo ?? "evidencia-espacial-insuficiente";
  const recursosIndependientesAcreditados = espacio.independientes;
  const recursosConDependenciaCompartida = espacio.compartidos;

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
  const anomaliaOcupaciones = diagnosticarAnomaliasDeOcupaciones(false);
  const fundamentos: FundamentoImpedimentoCancha[] = [];
  let hayContradiccionPertinente = anomaliaOcupaciones === "contradictorio";
  let hayVisionIncoherente = anomaliaOcupaciones === "vision-no-coherente";
  let hayDependenciaFueraDelAlcance = false;
  let hayInsuficienciaEspacial = false;
  let hayInsuficienciaOcupaciones = false;
  let hayEfectoDeAmbitoDesconocido = false;

  const efectosVistos = new Set<string>();

  for (const efectoEvidencia of paquete.ocupaciones.contenido.efectos) {
    if (efectoEvidencia.estado !== "conocida") {
      if (efectoEvidencia.estado === "contradictoria") {
        hayContradiccionPertinente = true;
      } else {
        // B2: un efecto desconocido carece de ámbito para acreditar su ajenidad.
        hayEfectoDeAmbitoDesconocido = true;
      }
      continue;
    }

    const ef = efectoEvidencia.contenido;
    const diagEfecto = diagnosticarEfectoConocido(efectoEvidencia, efectosVistos);
    if (!diagEfecto.valido) {
      if (diagEfecto.motivo === "contradictorio") hayContradiccionPertinente = true;
      else if (diagEfecto.motivo === "vision-no-coherente") hayVisionIncoherente = true;
      else hayInsuficienciaOcupaciones = true;
      continue;
    }

    const cruce = interseccionTemporal(
      periodoSeleccionado,
      diagEfecto.periodoEfecto,
    );
    if (cruce.tipo === "sin-cruce") {
      // Adyacente o disjunto en tiempo, no constituye impedimento
      continue;
    }

    // Cruce temporal con la selección
    if (ef.recursoAfectadoId === entrada.recursoId) {
      const fundamento: Fundamento = { hechos: new Set(), referencias: new Set(), fuentes: new Set() };
      agregarRespaldo(fundamento, paquete.recurso.respaldo);
      agregarRespaldo(fundamento, paquete.configuracion.respaldo);
      agregarRespaldo(fundamento, efectoEvidencia.respaldo);
      agregarReferencias(fundamento, [diagEfecto.fundIncompRef, mecanismoRef.ref, coherenciaRef.ref]);
      const motivoFaltante = examinarFaltantes(
        fundamento, faltantesDelPaquete, periodoSeleccionado, diagEfecto.periodoEfecto,
        obtenerEspacio,
      );
      if (motivoFaltante === "contradictorio") hayContradiccionPertinente = true;
      else if (motivoFaltante === "vision-no-coherente") hayVisionIncoherente = true;
      else if (motivoFaltante || coberturaOcupacionesDesconocida) hayInsuficienciaOcupaciones = true;
      else fundamentos.push({
        hechoId: efectoEvidencia.respaldo.hechoId,
        efectoId: ef.efectoId,
        clase: ef.clase,
        periodo: diagEfecto.periodoEfecto,
      });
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

  // Paso 11: ambos motivos espaciales se registran solo para cruces
  // acreditados de otros recursos sin independencia demostrada.
  if (
    fundamentos.length > 0 &&
    !hayEfectoDeAmbitoDesconocido &&
    !hayInsuficienciaEspacial &&
    !hayDependenciaFueraDelAlcance
  ) {
    return {
      tipo: "impedido",
      motivo: "uso-incompatible",
      fundamentos,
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
  if (hayInsuficienciaOcupaciones || hayEfectoDeAmbitoDesconocido) {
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

  const respaldoExterior = paquete.ocupaciones.respaldo;
  const testigoExterior = hechosMap.get(respaldoExterior.hechoId);
  if (!testigoExterior) {
    return { tipo: "no-determinable", motivos: ["cobertura-de-ocupaciones-insuficiente"] };
  }
  const inventarioExterior = testigoExterior.datos;
  if (
    inventarioExterior.clase !== "inventario" ||
    inventarioExterior.consulta === "bloques" ||
    inventarioExterior.consulta === "relaciones" ||
    !mismoRecursoUso(ocupaciones.ambito, testigoExterior.ambito)
  ) {
    return { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };
  }
  if (!ambitoCubre(ocupaciones.ambito, periodoSeleccionado)) {
    return { tipo: "no-determinable", motivos: ["cobertura-de-ocupaciones-insuficiente"] };
  }

  for (const clase of clasesEfecto) {
    const cob = ocupaciones.cobertura[clase];
    if (cob.estado !== "completa" && cob.estado !== "no-aplicable") {
      return {
        tipo: "no-determinable",
        motivos: ["cobertura-de-ocupaciones-insuficiente"],
      };
    }

    const efectosDeEstaClase = ocupaciones.efectos.flatMap(efecto =>
      efecto.estado === "conocida" && efecto.contenido.clase === clase ? [efecto.respaldo.hechoId] : [],
    );

    // La compatibilidad requiere el respaldo declarado de la colección y
    // el de cada clase. El exterior solo respalda su propia proyección.
    const respaldos = clase === inventarioExterior.consulta
      ? [cob.respaldo, respaldoExterior]
      : [cob.respaldo];
    for (const respaldo of respaldos) {
      const verificacion = verificarInventarioCobertura(
        clase, respaldo.hechoId, respaldo, efectosDeEstaClase, periodoSeleccionado, cob.estado,
      );
      if (!verificacion.valido) {
        return {
          tipo: "no-determinable",
          motivos: [motivoDeEvidencia(verificacion.motivo, "cobertura-de-ocupaciones-insuficiente")],
        };
      }
    }
  }

  // Paso 13: Compatible según evidencia
  if (coberturaConfiguracion.estado === "parcial") {
    return { tipo: "no-determinable", motivos: ["configuracion-desconocida"] };
  }

  return {
    tipo: "compatible-segun-evidencia",
    recursoId: entrada.recursoId,
    bloqueId: entrada.bloque.bloqueId,
  };
}
