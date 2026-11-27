import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluarDisponibilidadCancha } from "../../../src/disponibilidad/dominio/evaluar-disponibilidad-cancha.js";
import type {
  EntradaEvaluacionCancha,
  PaqueteEvidencias,
  PeriodoPreparado,
  Respaldo,
  ReferenciaResuelta,
  HechoSintetico,
  ConcesionSintetica,
  UniversoSintetico,
  ClaseEfecto,
} from "../../../src/disponibilidad/dominio/contrato-evaluacion-cancha.js";
import { evaluarPeriodo } from "../../../src/disponibilidad/dominio/periodo-temporal.js";
import type {
  ExtremoCompleto,
  PeriodoValidado,
} from "../../../src/disponibilidad/dominio/periodo-temporal.js";
import { REFERENCIA_FUNCIONAL } from "../../../src/disponibilidad/dominio/referencia-temporal.js";

const refLima = { estado: "acreditada", zona: REFERENCIA_FUNCIONAL } as const;

function extremo(hora: number, minuto: number, dia = 18): ExtremoCompleto {
  return {
    fecha: { anio: 2026, mes: 11, dia },
    hora: { hora, minuto },
  };
}

function periodoVal(inicio: ExtremoCompleto, fin: ExtremoCompleto): PeriodoValidado {
  const res = evaluarPeriodo({ inicio, fin, referencia: refLima });
  if (res.estado !== "valido") throw new Error("Periodo de prueba inválido");
  return res.periodo;
}

function prep(inicio: ExtremoCompleto, fin: ExtremoCompleto): PeriodoPreparado {
  return { estado: "valido", periodo: periodoVal(inicio, fin) };
}

function prepNoAcred(): PeriodoPreparado {
  return {
    estado: "no-acreditado",
    causas: [{ tipo: "duracion-cero" }],
  };
}

const pDiaCompleto = prep(extremo(0, 0), extremo(23, 59));
const pSeleccion = prep(extremo(9, 0), extremo(10, 30));

function respaldo(
  evidenciaId: string,
  hechoId: string,
  criterioRef: string,
  acreditacionRef: string,
  vigenciaRef: string,
  revision = "r1",
  fuenteId = "fuente-1",
): Respaldo {
  return {
    evidenciaId,
    fuenteId,
    revision,
    hechoId,
    criterioRef,
    acreditacionRef,
    vigenciaRef,
  };
}

export function crearPaqueteBase(): {
  entrada: EntradaEvaluacionCancha;
  paquete: any;
} {
  const entrada: EntradaEvaluacionCancha = {
    recursoId: "C1",
    fecha: { anio: 2026, mes: 11, dia: 18 },
    bloque: { bloqueId: "B1", revisionSeleccionada: "r1" },
    periodoSeleccionado: {
      inicio: extremo(9, 0),
      fin: extremo(10, 30),
      referencia: refLima,
    },
  };

  const corte = {
    corteId: "corte-1",
    visionId: "vis-1",
    versiones: [{ fuenteId: "fuente-1", revision: "r1" }] as const,
  };

  const proc = {
    naturaleza: "sintetica" as const,
    conjuntoId: "conj-1",
    visionId: "vis-1",
    fuenteId: "fuente-1",
    revision: "r1",
  };

  const ambitoC1 = {
    recursoId: "C1",
    uso: "cancha" as const,
    fecha: { anio: 2026, mes: 11, dia: 18 },
    periodo: pDiaCompleto,
  };

  const concesiones: ConcesionSintetica<PeriodoPreparado>[] = [
    {
      concesionId: "conc-id",
      emisorId: "emisor-1",
      fuenteId: "fuente-1",
      revision: "r1",
      clases: ["identidad"],
      ambito: ambitoC1,
      estado: "habilitada",
    },
    {
      concesionId: "conc-cfg",
      emisorId: "emisor-1",
      fuenteId: "fuente-1",
      revision: "r1",
      clases: ["configuracion"],
      ambito: ambitoC1,
      estado: "habilitada",
    },
    {
      concesionId: "conc-esp",
      emisorId: "emisor-1",
      fuenteId: "fuente-1",
      revision: "r1",
      clases: ["espacio"],
      ambito: ambitoC1,
      estado: "habilitada",
    },
    {
      concesionId: "conc-inv",
      emisorId: "emisor-1",
      fuenteId: "fuente-1",
      revision: "r1",
      clases: ["inventario"],
      ambito: ambitoC1,
      estado: "habilitada",
    },
    {
      concesionId: "conc-rel",
      emisorId: "emisor-1",
      fuenteId: "fuente-1",
      revision: "r1",
      clases: ["inventario"],
      ambito: ambitoC1,
      estado: "habilitada",
    },
    {
      concesionId: "conc-ef",
      emisorId: "emisor-1",
      fuenteId: "fuente-1",
      revision: "r1",
      clases: ["efecto"],
      ambito: ambitoC1,
      estado: "habilitada",
    },
  ];

  const universos: UniversoSintetico<PeriodoPreparado>[] = [
    {
      universoId: "u-bloques",
      procedencia: proc,
      ambito: ambitoC1,
      consulta: "bloques",
      aplicabilidad: "aplica",
      miembros: ["B1"],
    },
    {
      universoId: "u-rel",
      procedencia: proc,
      ambito: ambitoC1,
      consulta: "relaciones",
      aplicabilidad: "aplica",
      miembros: ["h-esp-c1"],
    },
    {
      universoId: "u-conf",
      procedencia: proc,
      ambito: ambitoC1,
      consulta: "compromiso-confirmado",
      aplicabilidad: "aplica",
      miembros: [],
    },
    {
      universoId: "u-ext",
      procedencia: proc,
      ambito: ambitoC1,
      consulta: "compromiso-externo",
      aplicabilidad: "aplica",
      miembros: [],
    },
    {
      universoId: "u-rest",
      procedencia: proc,
      ambito: ambitoC1,
      consulta: "restriccion-operativa",
      aplicabilidad: "aplica",
      miembros: [],
    },
    {
      universoId: "u-reloc",
      procedencia: proc,
      ambito: ambitoC1,
      consulta: "efecto-de-recurso-relacionado",
      aplicabilidad: "aplica",
      miembros: [],
    },
    {
      universoId: "u-top",
      procedencia: proc,
      ambito: ambitoC1,
      consulta: "tiempo-operativo",
      aplicabilidad: "aplica",
      miembros: [],
    },
  ];

  const hechos: HechoSintetico<PeriodoPreparado>[] = [
    {
      hechoId: "h-id",
      procedencia: proc,
      ambito: ambitoC1,
      emisorId: "emisor-1",
      vigencia: { estado: "vigente", periodo: pDiaCompleto },
      datos: {
        clase: "identidad",
        recursoId: "C1",
        establecimientoId: "E1",
        modalidad: "cancha",
      },
    },
    {
      hechoId: "h-cfg",
      procedencia: proc,
      ambito: ambitoC1,
      emisorId: "emisor-1",
      vigencia: { estado: "vigente", periodo: pDiaCompleto },
      datos: {
        clase: "configuracion",
        revisionConfiguracion: "r1",
        bloques: [{ bloqueId: "B1", periodo: pSeleccion }],
      },
    },
    {
      hechoId: "h-esp-c1",
      procedencia: proc,
      ambito: ambitoC1,
      emisorId: "emisor-1",
      vigencia: { estado: "vigente", periodo: pDiaCompleto },
      datos: { clase: "espacio", unidadesUso: ["u1"] },
    },
    {
      hechoId: "h-inv-bloques",
      procedencia: proc,
      ambito: ambitoC1,
      emisorId: "emisor-1",
      vigencia: { estado: "vigente", periodo: pDiaCompleto },
      datos: {
        clase: "inventario",
        consulta: "bloques",
        estado: "enumerado",
        miembros: ["B1"],
        universoRef: "u-bloques",
      },
    },
    {
      hechoId: "h-inv-rel",
      procedencia: proc,
      ambito: ambitoC1,
      emisorId: "emisor-1",
      vigencia: { estado: "vigente", periodo: pDiaCompleto },
      datos: {
        clase: "inventario",
        consulta: "relaciones",
        estado: "enumerado",
        miembros: ["h-esp-c1"],
        universoRef: "u-rel",
      },
    },
    {
      hechoId: "h-inv-conf",
      procedencia: proc,
      ambito: ambitoC1,
      emisorId: "emisor-1",
      vigencia: { estado: "vigente", periodo: pDiaCompleto },
      datos: {
        clase: "inventario",
        consulta: "compromiso-confirmado",
        estado: "enumerado",
        miembros: [],
        universoRef: "u-conf",
      },
    },
    {
      hechoId: "h-inv-ext",
      procedencia: proc,
      ambito: ambitoC1,
      emisorId: "emisor-1",
      vigencia: { estado: "vigente", periodo: pDiaCompleto },
      datos: {
        clase: "inventario",
        consulta: "compromiso-externo",
        estado: "enumerado",
        miembros: [],
        universoRef: "u-ext",
      },
    },
    {
      hechoId: "h-inv-rest",
      procedencia: proc,
      ambito: ambitoC1,
      emisorId: "emisor-1",
      vigencia: { estado: "vigente", periodo: pDiaCompleto },
      datos: {
        clase: "inventario",
        consulta: "restriccion-operativa",
        estado: "enumerado",
        miembros: [],
        universoRef: "u-rest",
      },
    },
    {
      hechoId: "h-inv-reloc",
      procedencia: proc,
      ambito: ambitoC1,
      emisorId: "emisor-1",
      vigencia: { estado: "vigente", periodo: pDiaCompleto },
      datos: {
        clase: "inventario",
        consulta: "efecto-de-recurso-relacionado",
        estado: "enumerado",
        miembros: [],
        universoRef: "u-reloc",
      },
    },
    {
      hechoId: "h-inv-top",
      procedencia: proc,
      ambito: ambitoC1,
      emisorId: "emisor-1",
      vigencia: { estado: "vigente", periodo: pDiaCompleto },
      datos: {
        clase: "inventario",
        consulta: "tiempo-operativo",
        estado: "enumerado",
        miembros: [],
        universoRef: "u-top",
      },
    },
  ];

  const referencias: ReferenciaResuelta<PeriodoPreparado>[] = [
    {
      ref: "ref-mec",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "mecanismo",
      corteId: "corte-1",
    },
    {
      ref: "ref-coh",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "coherencia",
      corteId: "corte-1",
    },
    {
      ref: "ref-c-igualdad",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "criterio",
      regla: "igualdad-con-testigo",
    },
    {
      ref: "ref-c-proy",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "criterio",
      regla: "proyeccion-exhaustiva",
    },
    {
      ref: "ref-c-huellas",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "criterio",
      regla: "huellas-disjuntas",
    },
    {
      ref: "ref-c-cruce",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "criterio",
      regla: "cruce-mismo-uso",
    },
    {
      ref: "ref-a-id",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "acreditacion",
      hechoId: "h-id",
      concesionId: "conc-id",
    },
    {
      ref: "ref-v-id",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "vigencia",
      hechoId: "h-id",
    },
    {
      ref: "ref-a-cfg",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "acreditacion",
      hechoId: "h-cfg",
      concesionId: "conc-cfg",
    },
    {
      ref: "ref-v-cfg",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "vigencia",
      hechoId: "h-cfg",
    },
    {
      ref: "ref-a-esp",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "acreditacion",
      hechoId: "h-esp-c1",
      concesionId: "conc-esp",
    },
    {
      ref: "ref-v-esp",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "vigencia",
      hechoId: "h-esp-c1",
    },
    {
      ref: "ref-esp-evaluado",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "espacio",
      hechoId: "h-esp-c1",
    },
    {
      ref: "ref-a-inv",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "acreditacion",
      hechoId: "h-inv-bloques",
      concesionId: "conc-inv",
    },
    {
      ref: "ref-v-inv",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "vigencia",
      hechoId: "h-inv-bloques",
    },
    {
      ref: "ref-a-rel",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "acreditacion",
      hechoId: "h-inv-rel",
      concesionId: "conc-rel",
    },
    {
      ref: "ref-v-rel",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "vigencia",
      hechoId: "h-inv-rel",
    },
    {
      ref: "ref-a-conf",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "acreditacion",
      hechoId: "h-inv-conf",
      concesionId: "conc-inv",
    },
    {
      ref: "ref-v-conf",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "vigencia",
      hechoId: "h-inv-conf",
    },
    {
      ref: "ref-a-ext",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "acreditacion",
      hechoId: "h-inv-ext",
      concesionId: "conc-inv",
    },
    {
      ref: "ref-v-ext",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "vigencia",
      hechoId: "h-inv-ext",
    },
    {
      ref: "ref-a-rest",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "acreditacion",
      hechoId: "h-inv-rest",
      concesionId: "conc-inv",
    },
    {
      ref: "ref-v-rest",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "vigencia",
      hechoId: "h-inv-rest",
    },
    {
      ref: "ref-a-reloc",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "acreditacion",
      hechoId: "h-inv-reloc",
      concesionId: "conc-inv",
    },
    {
      ref: "ref-v-reloc",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "vigencia",
      hechoId: "h-inv-reloc",
    },
    {
      ref: "ref-a-top",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "acreditacion",
      hechoId: "h-inv-top",
      concesionId: "conc-inv",
    },
    {
      ref: "ref-v-top",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "vigencia",
      hechoId: "h-inv-top",
    },
    {
      ref: "ref-fund-bloques",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "cobertura",
      inventarioId: "h-inv-bloques",
      consulta: "bloques",
      elementosIds: ["B1"],
      respaldoInventario: respaldo(
        "ev-inv-bloques",
        "h-inv-bloques",
        "ref-c-proy",
        "ref-a-inv",
        "ref-v-inv",
      ),
    },
    {
      ref: "ref-del-rel",
      ambito: ambitoC1,
      procedencia: proc,
      clase: "cobertura",
      inventarioId: "h-inv-rel",
      consulta: "relaciones",
      elementosIds: ["h-esp-c1"],
      respaldoInventario: respaldo(
        "ev-inv-rel",
        "h-inv-rel",
        "ref-c-proy",
        "ref-a-rel",
        "ref-v-rel",
      ),
    },
  ];

  const coberturaOcupaciones = {
    "compromiso-confirmado": {
      estado: "completa" as const,
      respaldo: respaldo(
        "ev-cob-conf",
        "h-inv-conf",
        "ref-c-proy",
        "ref-a-conf",
        "ref-v-conf",
      ),
    },
    "compromiso-externo": {
      estado: "completa" as const,
      respaldo: respaldo(
        "ev-cob-ext",
        "h-inv-ext",
        "ref-c-proy",
        "ref-a-ext",
        "ref-v-ext",
      ),
    },
    "restriccion-operativa": {
      estado: "completa" as const,
      respaldo: respaldo(
        "ev-cob-rest",
        "h-inv-rest",
        "ref-c-proy",
        "ref-a-rest",
        "ref-v-rest",
      ),
    },
    "efecto-de-recurso-relacionado": {
      estado: "completa" as const,
      respaldo: respaldo(
        "ev-cob-reloc",
        "h-inv-reloc",
        "ref-c-proy",
        "ref-a-reloc",
        "ref-v-reloc",
      ),
    },
    "tiempo-operativo": {
      estado: "completa" as const,
      respaldo: respaldo(
        "ev-cob-top",
        "h-inv-top",
        "ref-c-proy",
        "ref-a-top",
        "ref-v-top",
      ),
    },
  };

  const paquete: PaqueteEvidencias<PeriodoPreparado> = {
    naturaleza: "sintetica",
    baseSintetica: {
      conjuntoId: "conj-1",
      corte,
      concesiones,
      universos,
      hechos,
    },
    referencias,
    recurso: {
      estado: "conocida",
      respaldo: respaldo(
        "ev-id",
        "h-id",
        "ref-c-igualdad",
        "ref-a-id",
        "ref-v-id",
      ),
      contenido: {
        recursoId: "C1",
        establecimientoId: "E1",
        modalidad: "cancha",
      },
    },
    configuracion: {
      estado: "conocida",
      respaldo: respaldo(
        "ev-cfg",
        "h-cfg",
        "ref-c-igualdad",
        "ref-a-cfg",
        "ref-v-cfg",
      ),
      contenido: {
        recursoId: "C1",
        fecha: { anio: 2026, mes: 11, dia: 18 },
        revisionConfiguracion: "r1",
        cobertura: {
          estado: "completa",
          fundamentoRef: "ref-fund-bloques",
        },
        bloques: [{ bloqueId: "B1", periodo: pSeleccion }],
      },
    },
    espacial: {
      estado: "conocida",
      respaldo: respaldo(
        "ev-esp",
        "h-esp-c1",
        "ref-c-igualdad",
        "ref-a-esp",
        "ref-v-esp",
      ),
      contenido: {
        ambito: ambitoC1,
        espacioEvaluadoRef: "ref-esp-evaluado",
        coberturaRelaciones: {
          estado: "completa",
          delimitacionRef: "ref-del-rel",
        },
        relaciones: [],
      },
    },
    ocupaciones: {
      estado: "conocida",
      respaldo: respaldo(
        "ev-ocu",
        "h-inv-conf",
        "ref-c-proy",
        "ref-a-conf",
        "ref-v-conf",
      ),
      contenido: {
        ambito: ambitoC1,
        cobertura: coberturaOcupaciones,
        efectos: [],
      },
    },
    coherencia: {
      estado: "acreditada",
      visionId: "vis-1",
      mecanismoRef: "ref-mec",
      respaldoRef: "ref-coh",
      revisiones: [{ fuenteId: "fuente-1", revision: "r1" }],
    },
  };

  return { entrada, paquete };
}

export function prepararC2Independiente(unidadesC2: string[] = ["u2"]) {
  const { entrada, paquete } = crearPaqueteBase();
  const proc = {
    naturaleza: "sintetica" as const,
    conjuntoId: "conj-1",
    visionId: "vis-1",
    fuenteId: "fuente-1",
    revision: "r1",
  };
  const ambitoC2 = {
    recursoId: "C2",
    uso: "cancha" as const,
    fecha: { anio: 2026, mes: 11, dia: 18 },
    periodo: pDiaCompleto,
  };

  paquete.baseSintetica.hechos.push({
    hechoId: "h-esp-c2",
    procedencia: proc,
    ambito: ambitoC2,
    emisorId: "emisor-1",
    vigencia: { estado: "vigente", periodo: pDiaCompleto },
    datos: { clase: "espacio", unidadesUso: unidadesC2 as any },
  });

  paquete.baseSintetica.concesiones.push({
    concesionId: "conc-esp-c2",
    emisorId: "emisor-1",
    fuenteId: "fuente-1",
    revision: "r1",
    clases: ["espacio"],
    ambito: ambitoC2,
    estado: "habilitada",
  });

  paquete.referencias.push(
    {
      ref: "ref-c-igualdad-c2",
      ambito: ambitoC2,
      procedencia: proc,
      clase: "criterio",
      regla: "igualdad-con-testigo",
    },
    {
      ref: "ref-a-esp-c2",
      ambito: ambitoC2,
      procedencia: proc,
      clase: "acreditacion",
      hechoId: "h-esp-c2",
      concesionId: "conc-esp-c2",
    },
    {
      ref: "ref-v-esp-c2",
      ambito: ambitoC2,
      procedencia: proc,
      clase: "vigencia",
      hechoId: "h-esp-c2",
    },
    {
      ref: "ref-alcance-c1-c2",
      ambito: {
        recursoId: "C1",
        uso: "cancha",
        fecha: { anio: 2026, mes: 11, dia: 18 },
        periodo: pDiaCompleto,
      },
      procedencia: proc,
      clase: "alcance",
      hechosEspaciales: ["h-esp-c1", "h-esp-c2"],
    },
  );

  (paquete.espacial as any).contenido.relaciones = [
    {
      otroRecursoId: "C2",
      alcanceRef: "ref-alcance-c1-c2",
      respaldo: respaldo(
        "ev-esp-c2",
        "h-esp-c2",
        "ref-c-igualdad-c2",
        "ref-a-esp-c2",
        "ref-v-esp-c2",
      ),
      relacion: "independencia-acreditada",
    },
  ];

  const univRel = paquete.baseSintetica.universos.find(
    (u: any) => u.universoId === "u-rel",
  )!;
  (univRel as any).miembros = ["h-esp-c1", "h-esp-c2"];
  const hechoInvRel = paquete.baseSintetica.hechos.find(
    (h: any) => h.hechoId === "h-inv-rel",
  )!;
  (hechoInvRel.datos as any).miembros = ["h-esp-c1", "h-esp-c2"];
  const refDelRel = paquete.referencias.find(
    (r: any) => r.ref === "ref-del-rel",
  )!;
  (refDelRel as any).elementosIds = ["h-esp-c1", "h-esp-c2"];

  paquete.baseSintetica.hechos.push({
    hechoId: "h-ef-c2",
    procedencia: proc,
    ambito: ambitoC2,
    emisorId: "emisor-1",
    vigencia: { estado: "vigente", periodo: pDiaCompleto },
    datos: {
      clase: "efecto",
      efectoId: "ef-c2",
      claseEfecto: "compromiso-confirmado",
      recursoAfectadoId: "C2",
      periodo: pSeleccion,
    },
  });
  paquete.baseSintetica.universos.find((u: UniversoSintetico<PeriodoPreparado>) => u.universoId === "u-conf").miembros = ["h-ef-c2"];
  paquete.baseSintetica.hechos.find((h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-inv-conf").datos.miembros = ["h-ef-c2"];
  paquete.baseSintetica.concesiones.push({
    concesionId: "conc-ocupacion-c2", emisorId: "emisor-1", fuenteId: "fuente-1",
    revision: "r1", clases: ["efecto"], ambito: ambitoC2, estado: "habilitada",
  });
  paquete.referencias.push(
    { ref: "ref-criterio-ocupacion-c2", ambito: ambitoC2, procedencia: proc, clase: "criterio", regla: "cruce-mismo-uso" },
    {
      ref: "ref-a-ef-c2",
      ambito: ambitoC2,
      procedencia: proc,
      clase: "acreditacion",
      hechoId: "h-ef-c2",
      concesionId: "conc-ocupacion-c2",
    },
    {
      ref: "ref-v-ef-c2",
      ambito: ambitoC2,
      procedencia: proc,
      clase: "vigencia",
      hechoId: "h-ef-c2",
    },
    {
      ref: "ref-incomp-c2",
      ambito: ambitoC2,
      procedencia: proc,
      clase: "incompatibilidad",
      hechoId: "h-ef-c2",
      efectoId: "ef-c2",
    },
  );

  (paquete.ocupaciones as any).contenido.efectos = [
    {
      estado: "conocida",
      respaldo: respaldo(
        "ev-ef-c2",
        "h-ef-c2",
        "ref-criterio-ocupacion-c2",
        "ref-a-ef-c2",
        "ref-v-ef-c2",
      ),
      contenido: {
        efectoId: "ef-c2",
        clase: "compromiso-confirmado",
        recursoAfectadoId: "C2",
        periodo: pSeleccion,
        fundamentoIncompatibilidadRef: "ref-incomp-c2",
      },
    },
  ];

  return { entrada, paquete };
}


// Regresiones del cotejo posterior al commit R4.
function agregarEfectoSeleccionado(
  paquete: ReturnType<typeof crearPaqueteBase>["paquete"],
  sufijo = "remediacion",
) {
  const ambito = paquete.baseSintetica.hechos[0].ambito;
  const procedencia = paquete.baseSintetica.hechos[0].procedencia;
  const hechoId = `h-ef-${sufijo}`;
  const efectoId = `ef-${sufijo}`;
  paquete.baseSintetica.hechos.push({
    hechoId, ambito, procedencia, emisorId: "emisor-1",
    vigencia: { estado: "vigente", periodo: pDiaCompleto },
    datos: {
      clase: "efecto", efectoId, claseEfecto: "compromiso-confirmado",
      recursoAfectadoId: "C1", periodo: pSeleccion,
    },
  });
  paquete.referencias.push(
    { ref: `ref-a-${sufijo}`, ambito, procedencia, clase: "acreditacion", hechoId, concesionId: "conc-ef" },
    { ref: `ref-v-${sufijo}`, ambito, procedencia, clase: "vigencia", hechoId },
    { ref: `ref-i-${sufijo}`, ambito, procedencia, clase: "incompatibilidad", hechoId, efectoId },
  );
  paquete.ocupaciones.contenido.efectos.push({
    estado: "conocida",
    respaldo: respaldo(`ev-${sufijo}`, hechoId, "ref-c-cruce", `ref-a-${sufijo}`, `ref-v-${sufijo}`),
    contenido: {
      efectoId, clase: "compromiso-confirmado", recursoAfectadoId: "C1",
      periodo: pSeleccion, fundamentoIncompatibilidadRef: `ref-i-${sufijo}`,
    },
  });
}

export function acreditarLimite(
  paquete: ReturnType<typeof crearPaqueteBase>["paquete"],
  limite: import("../../../src/disponibilidad/dominio/contrato-evaluacion-cancha.js").LimiteFaltante<PeriodoPreparado>,
) {
  const ambito = limite.afectados[0];
  const procedencia = paquete.baseSintetica.hechos[0].procedencia;
  const hechoId = `h-limite-${limite.faltanteId}`;
  const concesionId = `conc-${hechoId}`;
  const acreditacionRef = `ref-a-${hechoId}`;
  const vigenciaRef = `ref-v-${hechoId}`;
  const criterioRef = `ref-c-${hechoId}`;
  paquete.baseSintetica.hechos.push({
    hechoId, ambito, procedencia, emisorId: "emisor-1",
    vigencia: { estado: "vigente", periodo: ambito.periodo },
    datos: { clase: "limite-faltante", limite: { ...limite } },
  });
  paquete.baseSintetica.concesiones.push({
    concesionId, ambito, emisorId: "emisor-1", fuenteId: procedencia.fuenteId,
    revision: procedencia.revision, clases: ["limite-faltante"], estado: "habilitada",
  });
  paquete.referencias.push(
    { ref: acreditacionRef, ambito, procedencia, clase: "acreditacion", hechoId, concesionId },
    { ref: vigenciaRef, ambito, procedencia, clase: "vigencia", hechoId },
    { ref: criterioRef, ambito, procedencia, clase: "criterio", regla: "igualdad-con-testigo" },
  );
  return respaldo(`ev-${hechoId}`, hechoId, criterioRef, acreditacionRef, vigenciaRef);
}

export function prepararFaltanteAcreditado() {
  const { entrada, paquete } = prepararC2Independiente();
  agregarEfectoSeleccionado(paquete);
  const limite = {
    faltanteId: "f-remediacion",
    clase: "tiempo-operativo" as const,
    afectados: [{
      recursoId: "C2", uso: "cancha", fecha: entrada.fecha, periodo: pSeleccion,
    }] as const,
    objetivosAfectados: [],
  };
  const faltante = crearFaltanteAcotado(paquete, limite);
  paquete.ocupaciones.contenido.cobertura["tiempo-operativo"] = {
    estado: "parcial", faltantes: [faltante],
  };
  return { entrada, paquete, faltante };
}

function crearFaltanteAcotado(
  paquete: ReturnType<typeof crearPaqueteBase>["paquete"],
  limite: import("../../../src/disponibilidad/dominio/contrato-evaluacion-cancha.js").LimiteFaltante<PeriodoPreparado>,
) {
  return {
    faltanteId: limite.faltanteId,
    clase: limite.clase,
    delimitacion: {
      estado: "acotada" as const,
      limite,
      respaldo: acreditarLimite(paquete, limite),
    },
  };
}


describe("Aceptación R4 — B1.7", () => {
  const impedido = { tipo: "impedido", motivo: "uso-incompatible" };
  const contradiccion = { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };

  it("Aceptación B1.7: la referencia identifica el efecto y su hecho", () => {
    const { entrada, paquete } = crearPaqueteBase();
    agregarEfectoSeleccionado(paquete);
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), impedido);
  });

  it("Aceptación B1.7: mismo efectoId con hechoId de otro hecho existente", () => {
    const { entrada, paquete } = crearPaqueteBase();
    agregarEfectoSeleccionado(paquete);
    const referencia = paquete.referencias.find((ref: { ref: string }) =>
      ref.ref === "ref-i-remediacion"
    );
    referencia.hechoId = "h-id";
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
  });

  it("Aceptación B1.7: el hecho correcto debe identificar el mismo efecto", () => {
    const { entrada, paquete } = crearPaqueteBase();
    agregarEfectoSeleccionado(paquete);
    paquete.baseSintetica.hechos.at(-1).datos.efectoId = "ef-distinto";
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
  });

  it("Aceptación B1.7: el impedimento de otro efecto no oculta la contradicción", () => {
    const { entrada, paquete } = crearPaqueteBase();
    agregarEfectoSeleccionado(paquete);
    agregarEfectoSeleccionado(paquete, "alternativo");
    const referencia = paquete.referencias.find((ref: { ref: string }) =>
      ref.ref === "ref-i-remediacion"
    );
    referencia.hechoId = "h-ef-alternativo";
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
    paquete.ocupaciones.contenido.efectos.reverse();
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
  });
});

describe("B1.4 — criterio de incompatibilidad del efecto", () => {
  const impedido = { tipo: "impedido", motivo: "uso-incompatible" };
  const insuficiente = { tipo: "no-determinable", motivos: ["cobertura-de-ocupaciones-insuficiente"] };

  for (const [caso, usarIgualdad, segundoValido, invertir, esperado] of [
    ["criterio correcto", false, false, false, impedido],
    ["criterio de igualdad aislado", true, false, false, insuficiente],
    ["segundo efecto acreditado, orden directo", true, true, false, impedido],
    ["segundo efecto acreditado, orden inverso", true, true, true, impedido],
  ] as const) {
    it("B1.4 REM03: " + caso, () => {
      const { entrada, paquete } = crearPaqueteBase();
      agregarEfectoSeleccionado(paquete);
      const respaldo = paquete.ocupaciones.contenido.efectos.at(-1).respaldo;
      assert.equal(respaldo.criterioRef, "ref-c-cruce");
      if (usarIgualdad) {
        const criterio = paquete.referencias.find((r: { ref: string }) => r.ref === "ref-c-igualdad");
        assert.equal(criterio.clase, "criterio");
        assert.equal(criterio.regla, "igualdad-con-testigo");
        respaldo.criterioRef = criterio.ref;
      }
      if (segundoValido) agregarEfectoSeleccionado(paquete, "alternativo");
      if (invertir) paquete.ocupaciones.contenido.efectos.reverse();
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
    });
  }
});

describe("Remediación 03 H1 — concordancia del efecto y su fundamento", () => {
  function preparar() {
    const { entrada, paquete } = crearPaqueteBase();
    agregarEfectoSeleccionado(paquete);
    return {
      entrada,
      paquete,
      hecho: paquete.baseSintetica.hechos.at(-1),
      referencia: paquete.referencias.at(-1),
    };
  }

  const casos = [
    ["recurso del hecho discordante", ({ hecho }) => {
      hecho.datos.recursoAfectadoId = "C2";
    }, "evidencia-contradictoria"],
    ["período del hecho discordante", ({ hecho }) => {
      hecho.datos.periodo = prep(extremo(9, 15), extremo(10, 30));
    }, "evidencia-contradictoria"],
    ["recurso del fundamento discordante", ({ referencia }) => {
      referencia.ambito = { ...referencia.ambito, recursoId: "C2" };
    }, "evidencia-contradictoria"],
    ["período insuficiente del fundamento", ({ referencia }) => {
      referencia.ambito = {
        ...referencia.ambito, periodo: prep(extremo(9, 15), extremo(10, 30)),
      };
    }, "cobertura-de-ocupaciones-insuficiente"],
    ["revisión del fundamento fuera de corte", ({ referencia }) => {
      referencia.procedencia = { ...referencia.procedencia, revision: "r-fuera" };
    }, "vision-no-coherente"],
    ["fuente del fundamento fuera de corte", ({ referencia }) => {
      referencia.procedencia = { ...referencia.procedencia, fuenteId: "fuera-de-corte" };
    }, "vision-no-coherente"],
  ] satisfies readonly (readonly [
    string, (fixture: ReturnType<typeof preparar>) => void, string,
  ])[];

  for (const [caso, mutar, motivo] of casos) {
    it("Remediación 03 H1: " + caso, () => {
      const fixture = preparar();
      mutar(fixture);
      assert.deepEqual(evaluarDisponibilidadCancha(fixture.entrada, fixture.paquete), {
        tipo: "no-determinable", motivos: [motivo],
      });
    });
  }

  it("Remediación 03 H1: efecto y fundamento concordantes", () => {
    const { entrada, paquete } = preparar();
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), {
      tipo: "impedido", motivo: "uso-incompatible",
    });
  });

  for (const [orden, invertir] of [["directo", false], ["inverso", true]] as const) {
    it("Remediación 03 H1: contradicción antes de impedimento válido, orden " + orden, () => {
      const { entrada, paquete, hecho } = preparar();
      hecho.datos.recursoAfectadoId = "C2";
      agregarEfectoSeleccionado(paquete, "alternativo");
      if (invertir) paquete.ocupaciones.contenido.efectos.reverse();
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), {
        tipo: "no-determinable", motivos: ["evidencia-contradictoria"],
      });
    });
  }
});

describe("Remediación R4 — Dominio", () => {

  const compatible = { tipo: "compatible-segun-evidencia", recursoId: "C1", bloqueId: "B1" };
  const noDetermina = (motivo: string) => ({ tipo: "no-determinable", motivos: [motivo] });

  for (const invertir of [false, true]) {
    it(`R4 B4: pareja acreditada en orden ${invertir ? "inverso" : "directo"}`, () => {
      const { entrada, paquete } = prepararC2Independiente();
      const alcance = paquete.referencias.find((ref: { clase: string }) => ref.clase === "alcance");
      if (invertir) alcance.hechosEspaciales.reverse();
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), compatible);
    });
  }

  const variantesAlcance = [
    ["visión distinta del corte", { visionId: "otra-vision" }, {}, "vision-no-coherente"],
    ["fuente ajena al corte", { fuenteId: "otra-fuente" }, {}, "vision-no-coherente"],
    ["otro recurso en el ámbito", {}, { recursoId: "C3" }, "evidencia-contradictoria"],
    ["fecha incompatible", {}, { fecha: extremo(9, 0, 19).fecha }, "evidencia-contradictoria"],
    ["periodo insuficiente", {}, { periodo: prep(extremo(9, 0), extremo(9, 30)) }, "evidencia-espacial-insuficiente"],
    ["periodo no acreditado", {}, { periodo: prepNoAcred() }, "evidencia-espacial-insuficiente"],
  ] as const;

  for (const [caso, procedencia, ambito, motivo] of variantesAlcance) {
    it(`R4 B4 alcance: ${caso}`, () => {
      const { entrada, paquete } = prepararC2Independiente();
      const alcance = paquete.referencias.find((ref: { clase: string }) => ref.clase === "alcance");
      alcance.procedencia = { ...alcance.procedencia, ...procedencia };
      alcance.ambito = { ...alcance.ambito, ...ambito };
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noDetermina(motivo));
    });
  }

  it("R4 B4 E: otro hecho espacial no sustituye un miembro acreditado", () => {
    const { entrada, paquete } = prepararC2Independiente();
    const hecho = paquete.baseSintetica.hechos.find((h: { hechoId: string }) => h.hechoId === "h-esp-c2");
    paquete.baseSintetica.hechos.push({ ...hecho, hechoId: "h-esp-c3", ambito: { ...hecho.ambito, recursoId: "C3" } });
    const alcance = paquete.referencias.find((ref: { clase: string }) => ref.clase === "alcance");
    alcance.hechosEspaciales = ["h-esp-c1", "h-esp-c3"];
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noDetermina("evidencia-contradictoria"));
    alcance.hechosEspaciales = ["h-esp-c1", "h-esp-c2"];
    paquete.espacial.contenido.relaciones[0].respaldo.hechoId = "h-esp-c3";
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noDetermina("evidencia-contradictoria"));
  });

  for (const [caso, campo, valor] of [
    ["B acreditación exterior colgante", "acreditacionRef", "inexistente"],
    ["F criterio exterior incompatible", "criterioRef", "ref-c-huellas"],
  ] as const) {
    it(`R4 B4 ${caso}`, () => {
      const { entrada, paquete } = prepararC2Independiente();
      paquete.espacial.respaldo[campo] = valor;
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noDetermina("evidencia-espacial-insuficiente"));
    });
  }

  it("R4 B4 C: concesión retirada de C2", () => {
    const { entrada, paquete } = prepararC2Independiente();
    const concesion = paquete.baseSintetica.concesiones.find(
      (c: { concesionId: string }) => c.concesionId === "conc-esp-c2",
    );
    concesion.estado = "retirada";
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noDetermina("evidencia-espacial-insuficiente"));
  });

  it("R4 B4 G: criterio de igualdad no sustituye el testigo de alcance", () => {
    const { entrada, paquete } = prepararC2Independiente();
    paquete.espacial.contenido.relaciones[0].alcanceRef = "ref-c-igualdad";
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noDetermina("evidencia-contradictoria"));
  });

  it("R4 B4: referencia de alcance colgante produce insuficiencia", () => {
    const { entrada, paquete } = prepararC2Independiente();
    paquete.espacial.contenido.relaciones[0].alcanceRef = "inexistente";
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noDetermina("evidencia-espacial-insuficiente"));
  });

  for (const periodo of [prep(extremo(9, 0), extremo(9, 30)), prepNoAcred()]) {
    it(`R4 B4 I: ámbito de la asignación C2 ${periodo.estado === "valido" ? "demasiado corto" : "no acreditado"}`, () => {
      const { entrada, paquete } = prepararC2Independiente();
      const hecho = paquete.baseSintetica.hechos.find((h: { hechoId: string }) => h.hechoId === "h-esp-c2");
      hecho.ambito = { ...hecho.ambito, periodo };
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noDetermina("evidencia-espacial-insuficiente"));
    });
  }

  it("R4 B4 J: la proyección de relaciones omite un miembro del universo", () => {
    const { entrada, paquete } = prepararC2Independiente();
    const proyeccion = paquete.referencias.find((ref: { ref: string }) => ref.ref === "ref-del-rel");
    proyeccion.elementosIds = [];
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noDetermina("evidencia-contradictoria"));
  });

  for (const objetivo of [
    { tipo: "seleccion" },
    { tipo: "hecho", id: "h-id" },
    { tipo: "hecho", id: "h-esp-c2" },
    { tipo: "referencia", id: "ref-alcance-c1-c2" },
    { tipo: "hecho", id: "h-inv-rel" },
    { tipo: "referencia", id: "ref-del-rel" },
    { tipo: "hecho", id: "h-no-resuelto" },
  ] as const) {
    it(`R4 B2: impide concluir si el objetivo es ${"id" in objetivo ? objetivo.id : objetivo.tipo}`, () => {
      const { entrada, paquete, faltante } = prepararFaltanteAcreditado();
      const limite = { ...faltante.delimitacion.limite, objetivosAfectados: [objetivo] };
      const testigo = paquete.baseSintetica.hechos.at(-1);
      testigo.datos = { clase: "limite-faltante", limite };
      const delimitacion = { ...faltante.delimitacion, limite };
      paquete.ocupaciones.contenido.cobertura["tiempo-operativo"].faltantes = [{ ...faltante, delimitacion }];
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noDetermina("cobertura-de-ocupaciones-insuficiente"));
    });
  }

  it("R4 B2: un límite sin concesión habilitada no sirve para separar", () => {
    const { entrada, paquete } = prepararFaltanteAcreditado();
    paquete.baseSintetica.concesiones.at(-1).estado = "retirada";
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noDetermina("cobertura-de-ocupaciones-insuficiente"));
  });

  it("R4 B2: la concesión del límite debe cubrir todos los recursos afectados", () => {
    const { entrada, paquete, faltante } = prepararFaltanteAcreditado();
    const ambitoC2 = faltante.delimitacion.limite.afectados[0];
    // Los testigos cubren ambas horas. Solo falta ámbito para el recurso C3.
    const ambitoDiaC2 = { ...ambitoC2, periodo: pDiaCompleto };
    const hecho = paquete.baseSintetica.hechos.at(-1);
    hecho.ambito = ambitoDiaC2;
    hecho.vigencia.periodo = pDiaCompleto;
    paquete.baseSintetica.concesiones.at(-1).ambito = ambitoDiaC2;
    for (const referencia of paquete.referencias.slice(-3)) referencia.ambito = ambitoDiaC2;
    const limite = {
      ...faltante.delimitacion.limite,
      afectados: [ambitoC2, {
        ...ambitoC2, recursoId: "C3", periodo: prep(extremo(11, 0), extremo(12, 0)),
      }],
    };
    paquete.baseSintetica.hechos.at(-1).datos.limite = limite;
    paquete.ocupaciones.contenido.cobertura["tiempo-operativo"].faltantes = [{
      ...faltante, delimitacion: { ...faltante.delimitacion, limite },
    }];
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noDetermina("cobertura-de-ocupaciones-insuficiente"));
  });

  it("R4 B2: un recurso distinto con cruce exige separación espacial acreditada", () => {
    const { entrada, paquete } = prepararFaltanteAcreditado();
    paquete.ocupaciones.contenido.efectos.shift();
    paquete.espacial = { estado: "desconocida", causa: "sin-acreditacion" };
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noDetermina("cobertura-de-ocupaciones-insuficiente"));
  });

  it("R4 B2: un respaldo fuera del corte impide acreditar la visión", () => {
    const { entrada, paquete, faltante } = prepararFaltanteAcreditado();
    Object.assign(faltante.delimitacion.respaldo, { revision: "fuera-del-corte" });
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noDetermina("vision-no-coherente"));
  });

  it("R4 B2/B3: el bloque ausente usa la separación acreditada y protege su inventario", () => {
    const { entrada, paquete, faltante } = prepararFaltanteAcreditado();
    const seleccionAusente = { ...entrada, bloque: { ...entrada.bloque, bloqueId: "inexistente" } };
    assert.deepEqual(evaluarDisponibilidadCancha(seleccionAusente, paquete), {
      tipo: "impedido", motivo: "bloque-no-configurado",
    });
    const limite = {
      ...faltante.delimitacion.limite,
      objetivosAfectados: [{ tipo: "referencia", id: "ref-fund-bloques" }],
    };
    paquete.baseSintetica.hechos.at(-1).datos.limite = limite;
    paquete.ocupaciones.contenido.cobertura["tiempo-operativo"].faltantes = [{
      ...faltante, delimitacion: { ...faltante.delimitacion, limite },
    }];
    assert.deepEqual(evaluarDisponibilidadCancha(seleccionAusente, paquete), noDetermina("configuracion-desconocida"));
  });

  it("R4 B2/B4: una separación fuera de corte bloquea el candidato que la necesita", () => {
    const { entrada, paquete } = prepararFaltanteAcreditado();
    paquete.ocupaciones.contenido.efectos.shift();
    const alcance = paquete.referencias.find((ref: { clase: string }) => ref.clase === "alcance");
    alcance.procedencia = { ...alcance.procedencia, revision: "fuera-del-corte" };
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noDetermina("vision-no-coherente"));
  });

  it("R4 B2: un límite no puede afectar el testigo utilizado por otro", () => {
    const { entrada, paquete, faltante } = prepararFaltanteAcreditado();
    const otro = crearFaltanteAcotado(paquete, {
      ...faltante.delimitacion.limite, faltanteId: "f-segundo",
      objetivosAfectados: [{ tipo: "hecho", id: faltante.delimitacion.respaldo.hechoId }],
    });
    const cobertura = paquete.ocupaciones.contenido.cobertura["tiempo-operativo"];
    cobertura.faltantes.push(otro);
    const esperado = noDetermina("cobertura-de-ocupaciones-insuficiente");
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
    cobertura.faltantes.reverse();
    paquete.ocupaciones.contenido.efectos.reverse();
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
  });

  it("R4 B2/D5: una contradicción pertinente prevalece aunque otro faltante sea insuficiente", () => {
    const { entrada, paquete, faltante } = prepararFaltanteAcreditado();
    const otro = crearFaltanteAcotado(paquete, {
      ...faltante.delimitacion.limite, faltanteId: "f-contradictorio",
    });
    paquete.baseSintetica.hechos.at(-1).datos.limite = {
      ...otro.delimitacion.limite, objetivosAfectados: [{ tipo: "seleccion" }],
    };
    Object.assign(faltante.delimitacion.respaldo, { acreditacionRef: "inexistente" });
    const cobertura = paquete.ocupaciones.contenido.cobertura["tiempo-operativo"];
    cobertura.faltantes.push(otro);
    const esperado = noDetermina("evidencia-contradictoria");
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
    cobertura.faltantes.reverse();
    paquete.ocupaciones.contenido.efectos.reverse();
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
  });
  it("R4 aislado B4: alcance con revisión fuera del corte", () => {
    const { entrada, paquete } = prepararC2Independiente();
    const alcance = paquete.referencias.find((ref: { clase: string }) => ref.clase === "alcance");
    alcance.procedencia = { ...alcance.procedencia, revision: "fuera-del-corte" };
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), {
      tipo: "no-determinable", motivos: ["vision-no-coherente"],
    });
  });

  it("R4 aislado B2: no se usa un límite con respaldo colgante", () => {
    const { entrada, paquete, faltante } = prepararFaltanteAcreditado();
    Object.assign(faltante.delimitacion.respaldo, { acreditacionRef: "inexistente" });
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), {
      tipo: "no-determinable", motivos: ["cobertura-de-ocupaciones-insuficiente"],
    });
  });

  it("R4 aislado B2: un límite acreditado ajeno conserva el impedimento", () => {
    const { entrada, paquete } = prepararFaltanteAcreditado();
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), {
      tipo: "impedido", motivo: "uso-incompatible",
    });
  });
});

describe("Evaluador Interno de Disponibilidad de Cancha — Dominio", () => {
  describe("D1 — Selección exacta de cancha", () => {
    it("Scenario: Bloque exacto", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("Scenario: Fecha distinta", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const entradaMod = {
        ...entrada,
        fecha: { anio: 2026, mes: 11, dia: 19 },
      };
      const res = evaluarDisponibilidadCancha(entradaMod, paquete);
      assert.deepEqual(res, {
        tipo: "entrada-invalida",
        causas: ["fecha-distinta-del-inicio"],
      });
    });

    it("Scenario: Medianoche explícita", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const pMedianoche = prep(extremo(23, 0, 18), extremo(1, 0, 19));
      const pDosDias = prep(extremo(0, 0, 18), extremo(23, 59, 19));
      for (const h of paquete.baseSintetica.hechos) {
        (h as any).vigencia.periodo = pDosDias;
      }
      for (const c of paquete.baseSintetica.concesiones) {
        (c.ambito as any).periodo = pDosDias;
      }
      const hCfg = paquete.baseSintetica.hechos.find(
        (h: any) => h.hechoId === "h-cfg",
      )!;
      (hCfg.datos as any).bloques = [{ bloqueId: "B1", periodo: pMedianoche }];

      const entradaMed: EntradaEvaluacionCancha = {
        ...entrada,
        fecha: { anio: 2026, mes: 11, dia: 18 },
        periodoSeleccionado: {
          inicio: extremo(23, 0, 18),
          fin: extremo(1, 0, 19),
          referencia: refLima,
        },
      };
      // Actualizar bloque en configuración
      paquete.configuracion = {
        ...paquete.configuracion,
        contenido: {
          ...(paquete.configuracion as { contenido: any }).contenido,
          bloques: [{ bloqueId: "B1", periodo: pMedianoche }],
        },
      } as any;
      const res = evaluarDisponibilidadCancha(entradaMed, paquete);
      assert.deepEqual(res, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("Scenario: Selección desactualizada", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const entradaDesactualizada = {
        ...entrada,
        bloque: { bloqueId: "B1", revisionSeleccionada: "r0" },
      };
      const res = evaluarDisponibilidadCancha(entradaDesactualizada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["seleccion-desactualizada"],
      });
    });

    it("Scenario: Extremos distintos", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const entradaExtremosDistintos: EntradaEvaluacionCancha = {
        ...entrada,
        periodoSeleccionado: {
          inicio: extremo(9, 30),
          fin: extremo(11, 0),
          referencia: refLima,
        },
      };
      const res = evaluarDisponibilidadCancha(entradaExtremosDistintos, paquete);
      assert.deepEqual(res, {
        tipo: "entrada-invalida",
        causas: ["seleccion-no-corresponde-al-bloque"],
      });
    });

    it("Scenario: Modalidad excluida", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const hechoId = paquete.baseSintetica.hechos.find(
        (h: any) => h.hechoId === "h-id",
      )!;
      (hechoId.datos as any).modalidad = "karaoke";
      paquete.recurso.contenido.modalidad = "karaoke";
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "fuera-de-alcance",
        motivo: "modalidad-no-incluida",
      });
    });
  });

  describe("D2 — Evidencia espacial y precisión B4", () => {
    it("Scenario: Independencia respaldada", () => {
      const { entrada, paquete } = prepararC2Independiente(["u2"]);
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("Scenario: Relación desconocida", () => {
      const { entrada, paquete } = prepararC2Independiente(["u2"]);
      (paquete.espacial as any).contenido.relaciones = [];
      const uRel = paquete.baseSintetica.universos.find(
        (u: any) => u.universoId === "u-rel",
      )!;
      (uRel as any).miembros = ["h-esp-c1"];
      const hechoInvRel = paquete.baseSintetica.hechos.find(
        (h: any) => h.hechoId === "h-inv-rel",
      )!;
      (hechoInvRel.datos as any).miembros = ["h-esp-c1"];
      const refDelRel = paquete.referencias.find(
        (r: any) => r.ref === "ref-del-rel",
      )!;
      (refDelRel as any).elementosIds = ["h-esp-c1"];
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["dependencia-fuera-del-alcance"],
      });
    });

    it("Scenario: Lista vacía sin respaldo", () => {
      const { entrada, paquete } = crearPaqueteBase();
      (paquete.espacial as any).contenido.coberturaRelaciones = {
        estado: "parcial",
        relacionesPendientes: [{ delimitacion: { estado: "desconocida" } }],
      };
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-espacial-insuficiente"],
      });
    });

    it("Scenario: Dependencia compartida", () => {
      const { entrada, paquete } = prepararC2Independiente(["u1", "u2"]); // unidad u1 compartida
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["dependencia-fuera-del-alcance"],
      });
    });

    it("Scenario: B4 A — Dos asignaciones acreditadas y disjuntas", () => {
      const { entrada, paquete } = prepararC2Independiente(["u2"]);
      // Permutar pareja en hechosEspaciales [C2, C1]
      const refAlc = paquete.referencias.find(
        (r: any) => r.ref === "ref-alcance-c1-c2",
      )!;
      (refAlc as any).hechosEspaciales = ["h-esp-c2", "h-esp-c1"];
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("Scenario: B4 B — Asignación seleccionada sin acreditación", () => {
      const { entrada, paquete } = prepararC2Independiente(["u2"]);
      (paquete.espacial as any).estado = "desconocida";
      (paquete.espacial as any).causa = "sin-acreditacion";
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-espacial-insuficiente"],
      });
    });

    it("Scenario: B4 C — Asignación del otro recurso sin acreditación", () => {
      const { entrada, paquete } = prepararC2Independiente(["u2"]);
      const rel = (paquete.espacial as any).contenido.relaciones[0];
      rel.respaldo.acreditacionRef = "ref-a-inexistente";
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-espacial-insuficiente"],
      });
    });

    it("Scenario: B4 D — Respaldo dirigido al recurso incorrecto", () => {
      const { entrada, paquete } = prepararC2Independiente(["u2"]);
      const rel = (paquete.espacial as any).contenido.relaciones[0];
      rel.respaldo.hechoId = "h-esp-c1"; // apunta a C1 en vez de C2
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });
    });

    it("Scenario: B4 E — Alcance distinto de los hechos respaldados", () => {
      const { entrada, paquete } = prepararC2Independiente(["u2"]);
      const refAlc = paquete.referencias.find(
        (r: any) => r.ref === "ref-alcance-c1-c2",
      )!;
      (refAlc as any).hechosEspaciales = ["h-esp-c1", "h-esp-c1"]; // repite el mismo
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });
    });

    it("Scenario: B4 F — Criterio incorrecto del respaldo espacial", () => {
      const { entrada, paquete } = prepararC2Independiente(["u2"]);
      const rel = (paquete.espacial as any).contenido.relaciones[0];
      rel.respaldo.criterioRef = "ref-c-huellas"; // criterio huellas-disjuntas en vez de igualdad-con-testigo
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-espacial-insuficiente"],
      });
    });

    it("Scenario: B4 G — Criterio incorrecto de alcance", () => {
      const { entrada, paquete } = prepararC2Independiente(["u2"]);
      const rel = (paquete.espacial as any).contenido.relaciones[0];
      rel.alcanceRef = "ref-c-huellas"; // clase criterio en vez de clase alcance
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });
    });

    it("Scenario: B4 H — Asignaciones con unidades compartidas", () => {
      const { entrada, paquete } = prepararC2Independiente(["u1", "u9"]);
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["dependencia-fuera-del-alcance"],
      });
    });

    it("Scenario: B4 I — Periodos o revisiones espaciales incoherentes", () => {
      // Variante 1: Insuficiencia temporal en vigencia de asignación espacial
      const { entrada: e1, paquete: p1 } = prepararC2Independiente(["u2"]);
      const hEspC2 = p1.baseSintetica.hechos.find(
        (h: any) => h.hechoId === "h-esp-c2",
      )!;
      hEspC2.vigencia.periodo = prep(extremo(9, 0), extremo(9, 30)); // 30 min, no cubre las 1h30 requeridas
      const res1 = evaluarDisponibilidadCancha(e1, p1);
      assert.deepEqual(res1, {
        tipo: "no-determinable",
        motivos: ["evidencia-espacial-insuficiente"],
      });

      // Variante 2: Revisión incompatible con el corte
      const { entrada: e2, paquete: p2 } = prepararC2Independiente(["u2"]);
      const rel2 = (p2.espacial as any).contenido.relaciones[0];
      rel2.respaldo.revision = "r2"; // revisión incompatible con el corte
      const res2 = evaluarDisponibilidadCancha(e2, p2);
      assert.deepEqual(res2, {
        tipo: "no-determinable",
        motivos: ["vision-no-coherente"],
      });
    });

    it("Scenario: B4 J — Inventario de relaciones incompleto", () => {
      const { entrada, paquete } = prepararC2Independiente(["u2"]);
      const refDelRel = paquete.referencias.find(
        (r: any) => r.ref === "ref-del-rel",
      )!;
      delete (refDelRel as any).respaldoInventario; // falta respaldoInventario
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-espacial-insuficiente"],
      });
    });
  });

  describe("D3 — Cobertura de ocupaciones e impedimentos", () => {
    it("Scenario: Vacío acreditado", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("Scenario: Fuente parcial", () => {
      const { entrada, paquete } = crearPaqueteBase();
      (paquete.ocupaciones.contenido.cobertura as any)["compromiso-confirmado"] =
        {
          estado: "parcial",
          faltantes: [{ delimitacion: { estado: "desconocida" } }],
        };
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["cobertura-de-ocupaciones-insuficiente"],
      });
    });

    it("Scenario: Canal externo no cubierto", () => {
      const { entrada, paquete } = crearPaqueteBase();
      (paquete.ocupaciones.contenido.cobertura as any)["compromiso-externo"] = {
        estado: "desconocida",
      };
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["cobertura-de-ocupaciones-insuficiente"],
      });
    });

    it("Scenario: Impedimento con faltante ajeno", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const versionAjena = { fuenteId: "fuente-ajena", revision: "r1" };
      paquete.baseSintetica.corte.versiones.push(versionAjena);
      paquete.coherencia.revisiones = [...paquete.coherencia.revisiones, versionAjena];
      // Efecto coincidente en C1
      const proc = paquete.baseSintetica.hechos[0].procedencia;
      paquete.baseSintetica.hechos.push({
        hechoId: "h-ef-c1",
        procedencia: proc,
        ambito: paquete.baseSintetica.hechos[0].ambito,
        emisorId: "emisor-1",
        vigencia: { estado: "vigente", periodo: pDiaCompleto },
        datos: {
          clase: "efecto",
          efectoId: "ef-1",
          claseEfecto: "compromiso-confirmado",
          recursoAfectadoId: "C1",
          periodo: pSeleccion,
        },
      });
      paquete.referencias.push(
        {
          ref: "ref-a-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "acreditacion",
          hechoId: "h-ef-c1",
          concesionId: "conc-ef",
        },
        {
          ref: "ref-v-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "vigencia",
          hechoId: "h-ef-c1",
        },
        {
          ref: "ref-incomp-c1",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "incompatibilidad",
          hechoId: "h-ef-c1",
          efectoId: "ef-1",
        },
      );
      (paquete.ocupaciones as any).contenido.efectos = [
        {
          estado: "conocida",
          respaldo: respaldo(
            "ev-ef-c1",
            "h-ef-c1",
            "ref-c-cruce",
            "ref-a-ef",
            "ref-v-ef",
          ),
          contenido: {
            efectoId: "ef-1",
            clase: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
            fundamentoIncompatibilidadRef: "ref-incomp-c1",
          },
        },
      ];
      // Faltante delimitado en otra clase con objetivos que no tocan C1
      (paquete.ocupaciones.contenido.cobertura as any)["tiempo-operativo"] = {
        estado: "parcial",
        faltantes: [crearFaltanteAcotado(paquete, {
        faltanteId: "f-ajeno",
        clase: "tiempo-operativo",
        afectados: [
          {
            recursoId: "C9",
            uso: "cancha",
            fecha: { anio: 2026, mes: 11, dia: 18 },
            periodo: prep(extremo(11, 0), extremo(12, 0)),
          },
        ],
        objetivosAfectados: [{ tipo: "fuente", id: "fuente-ajena" }],
      })],
      };
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "impedido",
        motivo: "uso-incompatible",
      });
    });

    it("Scenario: Contradicción sobre impedimento", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const proc = paquete.baseSintetica.hechos[0].procedencia;
      paquete.baseSintetica.hechos.push(
        {
          hechoId: "h-ef-c1",
          procedencia: proc,
          ambito: paquete.baseSintetica.hechos[0].ambito,
          emisorId: "emisor-1",
          vigencia: { estado: "vigente", periodo: pDiaCompleto },
          datos: {
            clase: "efecto",
            efectoId: "ef-1",
            claseEfecto: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
          },
        },
        // Segundo hecho contradictorio que retira la vigencia
        {
          hechoId: "h-ef-c1",
          procedencia: proc,
          ambito: paquete.baseSintetica.hechos[0].ambito,
          emisorId: "emisor-1",
          vigencia: { estado: "retirado", periodo: pDiaCompleto },
          datos: {
            clase: "efecto",
            efectoId: "ef-1",
            claseEfecto: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
          },
        },
      );
      paquete.referencias.push(
        {
          ref: "ref-a-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "acreditacion",
          hechoId: "h-ef-c1",
          concesionId: "conc-ef",
        },
        {
          ref: "ref-v-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "vigencia",
          hechoId: "h-ef-c1",
        },
        {
          ref: "ref-incomp-c1",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "incompatibilidad",
          hechoId: "h-ef-c1",
          efectoId: "ef-1",
        },
      );
      (paquete.ocupaciones as any).contenido.efectos = [
        {
          estado: "conocida",
          respaldo: respaldo(
            "ev-ef-c1",
            "h-ef-c1",
            "ref-c-cruce",
            "ref-a-ef",
            "ref-v-ef",
          ),
          contenido: {
            efectoId: "ef-1",
            clase: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
            fundamentoIncompatibilidadRef: "ref-incomp-c1",
          },
        },
      ];
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });
    });

    it("Scenario: R2 A1 — Ocupación acreditada de la misma cancha", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const proc = paquete.baseSintetica.hechos[0].procedencia;
      const pCruce = prep(extremo(9, 30), extremo(10, 0));
      paquete.baseSintetica.hechos.push({
        hechoId: "h-ef-c1",
        procedencia: proc,
        ambito: paquete.baseSintetica.hechos[0].ambito,
        emisorId: "emisor-1",
        vigencia: { estado: "vigente", periodo: pDiaCompleto },
        datos: {
          clase: "efecto",
          efectoId: "ef-1",
          claseEfecto: "compromiso-confirmado",
          recursoAfectadoId: "C1",
          periodo: pCruce,
        },
      });
      paquete.referencias.push(
        {
          ref: "ref-a-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "acreditacion",
          hechoId: "h-ef-c1",
          concesionId: "conc-ef",
        },
        {
          ref: "ref-v-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "vigencia",
          hechoId: "h-ef-c1",
        },
        {
          ref: "ref-incomp-c1",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "incompatibilidad",
          hechoId: "h-ef-c1",
          efectoId: "ef-1",
        },
      );
      (paquete.ocupaciones as any).contenido.efectos = [
        {
          estado: "conocida",
          respaldo: respaldo(
            "ev-ef-c1",
            "h-ef-c1",
            "ref-c-cruce",
            "ref-a-ef",
            "ref-v-ef",
          ),
          contenido: {
            efectoId: "ef-1",
            clase: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pCruce,
            fundamentoIncompatibilidadRef: "ref-incomp-c1",
          },
        },
      ];
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "impedido",
        motivo: "uso-incompatible",
      });
    });

    it("Scenario: R2 A2 — Ocupación sin acreditación", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const proc = paquete.baseSintetica.hechos[0].procedencia;
      const pCruce = prep(extremo(9, 30), extremo(10, 0));
      paquete.baseSintetica.hechos.push({
        hechoId: "h-ef-c1",
        procedencia: proc,
        ambito: paquete.baseSintetica.hechos[0].ambito,
        emisorId: "emisor-1",
        vigencia: { estado: "vigente", periodo: pDiaCompleto },
        datos: {
          clase: "efecto",
          efectoId: "ef-1",
          claseEfecto: "compromiso-confirmado",
          recursoAfectadoId: "C1",
          periodo: pCruce,
        },
      });
      (paquete.ocupaciones as any).contenido.efectos = [
        {
          estado: "conocida",
          respaldo: respaldo(
            "ev-ef-c1",
            "h-ef-c1",
            "ref-c-cruce",
            "ref-a-inexistente",
            "ref-v-ef",
          ),
          contenido: {
            efectoId: "ef-1",
            clase: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pCruce,
            fundamentoIncompatibilidadRef: "ref-incomp-c1",
          },
        },
      ];
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["cobertura-de-ocupaciones-insuficiente"],
      });
    });

    it("Scenario: R2 B1 — Ocupación espacialmente independiente", () => {
      const { entrada, paquete } = prepararC2Independiente(["u2"]);
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("Scenario: R2 B2 — Independencia sin testigo", () => {
      const { entrada, paquete } = prepararC2Independiente(["u2"]);
      (paquete.espacial as any).contenido.relaciones[0].respaldo.hechoId =
        "h-inexistente";
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-espacial-insuficiente"],
      });
    });

    it("Scenario: R2 C1 — Faltante separado con evidencia", () => {
      const { entrada, paquete } = prepararC2Independiente(["u2"]);
      // Impedimento de C1
      const proc = paquete.baseSintetica.hechos[0].procedencia;
      paquete.baseSintetica.hechos.push({
        hechoId: "h-ef-c1",
        procedencia: proc,
        ambito: paquete.baseSintetica.hechos[0].ambito,
        emisorId: "emisor-1",
        vigencia: { estado: "vigente", periodo: pDiaCompleto },
        datos: {
          clase: "efecto",
          efectoId: "ef-1",
          claseEfecto: "compromiso-confirmado",
          recursoAfectadoId: "C1",
          periodo: pSeleccion,
        },
      });
      paquete.referencias.push(
        {
          ref: "ref-a-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "acreditacion",
          hechoId: "h-ef-c1",
          concesionId: "conc-ef",
        },
        {
          ref: "ref-v-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "vigencia",
          hechoId: "h-ef-c1",
        },
        {
          ref: "ref-incomp-c1",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "incompatibilidad",
          hechoId: "h-ef-c1",
          efectoId: "ef-1",
        },
      );
      (paquete.ocupaciones as any).contenido.efectos.push({
        estado: "conocida",
        respaldo: respaldo(
          "ev-ef-c1",
          "h-ef-c1",
          "ref-c-cruce",
          "ref-a-ef",
          "ref-v-ef",
        ),
        contenido: {
          efectoId: "ef-1",
          clase: "compromiso-confirmado",
          recursoAfectadoId: "C1",
          periodo: pSeleccion,
          fundamentoIncompatibilidadRef: "ref-incomp-c1",
        },
      });
      // Faltante en C2 con testigo espacial disjunto
      (paquete.ocupaciones.contenido.cobertura as any)["compromiso-externo"] = {
        estado: "parcial",
        faltantes: [crearFaltanteAcotado(paquete, {
        faltanteId: "f-c2",
        clase: "compromiso-externo",
        afectados: [
          {
            recursoId: "C2",
            uso: "cancha",
            fecha: { anio: 2026, mes: 11, dia: 18 },
            periodo: pDiaCompleto,
          },
        ],
        objetivosAfectados: [{ tipo: "hecho", id: "h-ef-c2" }],
      })],
      };
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "impedido",
        motivo: "uso-incompatible",
      });
    });

    it("Scenario: R2 C2 — Faltante de recurso sin independencia", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const proc = paquete.baseSintetica.hechos[0].procedencia;
      paquete.baseSintetica.hechos.push({
        hechoId: "h-ef-c1",
        procedencia: proc,
        ambito: paquete.baseSintetica.hechos[0].ambito,
        emisorId: "emisor-1",
        vigencia: { estado: "vigente", periodo: pDiaCompleto },
        datos: {
          clase: "efecto",
          efectoId: "ef-1",
          claseEfecto: "compromiso-confirmado",
          recursoAfectadoId: "C1",
          periodo: pSeleccion,
        },
      });
      paquete.referencias.push(
        {
          ref: "ref-a-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "acreditacion",
          hechoId: "h-ef-c1",
          concesionId: "conc-ef",
        },
        {
          ref: "ref-v-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "vigencia",
          hechoId: "h-ef-c1",
        },
        {
          ref: "ref-incomp-c1",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "incompatibilidad",
          hechoId: "h-ef-c1",
          efectoId: "ef-1",
        },
      );
      (paquete.ocupaciones as any).contenido.efectos = [
        {
          estado: "conocida",
          respaldo: respaldo(
            "ev-ef-c1",
            "h-ef-c1",
            "ref-c-cruce",
            "ref-a-ef",
            "ref-v-ef",
          ),
          contenido: {
            efectoId: "ef-1",
            clase: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
            fundamentoIncompatibilidadRef: "ref-incomp-c1",
          },
        },
      ];
      // Faltante en C1 mismo horario
      (paquete.ocupaciones.contenido.cobertura as any)["compromiso-externo"] = {
        estado: "parcial",
        faltantes: [crearFaltanteAcotado(paquete, {
        faltanteId: "f-c1",
        clase: "compromiso-externo",
        afectados: [
          {
            recursoId: "C1",
            uso: "cancha",
            fecha: { anio: 2026, mes: 11, dia: 18 },
            periodo: pSeleccion,
          },
        ],
        objetivosAfectados: [{ tipo: "seleccion" }],
      })],
      };
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["cobertura-de-ocupaciones-insuficiente"],
      });
    });

    it("Scenario: R2 D1 — Faltante demostrado ajeno", () => {
      // Mismo comportamiento probado en R2 C1
      const { entrada, paquete } = prepararC2Independiente(["u2"]);
      const versionAjena = { fuenteId: "fuente-ajena", revision: "r1" };
      paquete.baseSintetica.corte.versiones.push(versionAjena);
      paquete.coherencia.revisiones = [...paquete.coherencia.revisiones, versionAjena];
      const proc = paquete.baseSintetica.hechos[0].procedencia;
      paquete.baseSintetica.hechos.push({
        hechoId: "h-ef-c1",
        procedencia: proc,
        ambito: paquete.baseSintetica.hechos[0].ambito,
        emisorId: "emisor-1",
        vigencia: { estado: "vigente", periodo: pDiaCompleto },
        datos: {
          clase: "efecto",
          efectoId: "ef-1",
          claseEfecto: "compromiso-confirmado",
          recursoAfectadoId: "C1",
          periodo: pSeleccion,
        },
      });
      paquete.referencias.push(
        {
          ref: "ref-a-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "acreditacion",
          hechoId: "h-ef-c1",
          concesionId: "conc-ef",
        },
        {
          ref: "ref-v-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "vigencia",
          hechoId: "h-ef-c1",
        },
        {
          ref: "ref-incomp-c1",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "incompatibilidad",
          hechoId: "h-ef-c1",
          efectoId: "ef-1",
        },
      );
      (paquete.ocupaciones as any).contenido.efectos.push({
        estado: "conocida",
        respaldo: respaldo(
          "ev-ef-c1",
          "h-ef-c1",
          "ref-c-cruce",
          "ref-a-ef",
          "ref-v-ef",
        ),
        contenido: {
          efectoId: "ef-1",
          clase: "compromiso-confirmado",
          recursoAfectadoId: "C1",
          periodo: pSeleccion,
          fundamentoIncompatibilidadRef: "ref-incomp-c1",
        },
      });
      (paquete.ocupaciones.contenido.cobertura as any)["tiempo-operativo"] = {
        estado: "parcial",
        faltantes: [crearFaltanteAcotado(paquete, {
        faltanteId: "f-aj",
        clase: "tiempo-operativo",
        afectados: [
          {
            recursoId: "C2",
            uso: "cancha",
            fecha: { anio: 2026, mes: 11, dia: 18 },
            periodo: pDiaCompleto,
          },
        ],
        objetivosAfectados: [{ tipo: "fuente", id: "fuente-ajena" }],
      })],
      };
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "impedido",
        motivo: "uso-incompatible",
      });
    });

    it("Scenario: R2 D2 — Faltante que afecta el fundamento", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const proc = paquete.baseSintetica.hechos[0].procedencia;
      paquete.baseSintetica.hechos.push({
        hechoId: "h-ef-c1",
        procedencia: proc,
        ambito: paquete.baseSintetica.hechos[0].ambito,
        emisorId: "emisor-1",
        vigencia: { estado: "vigente", periodo: pDiaCompleto },
        datos: {
          clase: "efecto",
          efectoId: "ef-1",
          claseEfecto: "compromiso-confirmado",
          recursoAfectadoId: "C1",
          periodo: pSeleccion,
        },
      });
      paquete.referencias.push(
        {
          ref: "ref-a-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "acreditacion",
          hechoId: "h-ef-c1",
          concesionId: "conc-ef",
        },
        {
          ref: "ref-v-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "vigencia",
          hechoId: "h-ef-c1",
        },
        {
          ref: "ref-incomp-c1",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "incompatibilidad",
          hechoId: "h-ef-c1",
          efectoId: "ef-1",
        },
      );
      (paquete.ocupaciones as any).contenido.efectos = [
        {
          estado: "conocida",
          respaldo: respaldo(
            "ev-ef-c1",
            "h-ef-c1",
            "ref-c-cruce",
            "ref-a-ef",
            "ref-v-ef",
          ),
          contenido: {
            efectoId: "ef-1",
            clase: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
            fundamentoIncompatibilidadRef: "ref-incomp-c1",
          },
        },
      ];
      // Faltante cuyos objetivos afectan a la fuente o hecho del impedimento
      (paquete.ocupaciones.contenido.cobertura as any)["tiempo-operativo"] = {
        estado: "parcial",
        faltantes: [crearFaltanteAcotado(paquete, {
        faltanteId: "f-toca-fund",
        clase: "tiempo-operativo",
        afectados: [
          {
            recursoId: "C99",
            uso: "cancha",
            fecha: { anio: 2026, mes: 11, dia: 18 },
            periodo: pDiaCompleto,
          },
        ],
        objetivosAfectados: [{ tipo: "hecho", id: "h-ef-c1" }],
      })],
      };
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["cobertura-de-ocupaciones-insuficiente"],
      });
    });

    it("Scenario: R2 E1 — Vigencia acreditada", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const proc = paquete.baseSintetica.hechos[0].procedencia;
      paquete.baseSintetica.hechos.push({
        hechoId: "h-ef-c1",
        procedencia: proc,
        ambito: paquete.baseSintetica.hechos[0].ambito,
        emisorId: "emisor-1",
        vigencia: { estado: "vigente", periodo: pDiaCompleto },
        datos: {
          clase: "efecto",
          efectoId: "ef-1",
          claseEfecto: "compromiso-confirmado",
          recursoAfectadoId: "C1",
          periodo: pSeleccion,
        },
      });
      paquete.referencias.push(
        {
          ref: "ref-a-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "acreditacion",
          hechoId: "h-ef-c1",
          concesionId: "conc-ef",
        },
        {
          ref: "ref-v-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "vigencia",
          hechoId: "h-ef-c1",
        },
        {
          ref: "ref-incomp-c1",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "incompatibilidad",
          hechoId: "h-ef-c1",
          efectoId: "ef-1",
        },
      );
      (paquete.ocupaciones as any).contenido.efectos = [
        {
          estado: "conocida",
          respaldo: respaldo(
            "ev-ef-c1",
            "h-ef-c1",
            "ref-c-cruce",
            "ref-a-ef",
            "ref-v-ef",
          ),
          contenido: {
            efectoId: "ef-1",
            clase: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
            fundamentoIncompatibilidadRef: "ref-incomp-c1",
          },
        },
      ];
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "impedido",
        motivo: "uso-incompatible",
      });
    });

    it("Scenario: R2 E2 — Vigencia contradictoria", () => {
      // Probado en Contradicción sobre impedimento
      const { entrada, paquete } = crearPaqueteBase();
      const proc = paquete.baseSintetica.hechos[0].procedencia;
      paquete.baseSintetica.hechos.push(
        {
          hechoId: "h-ef-c1",
          procedencia: proc,
          ambito: paquete.baseSintetica.hechos[0].ambito,
          emisorId: "emisor-1",
          vigencia: { estado: "vigente", periodo: pDiaCompleto },
          datos: {
            clase: "efecto",
            efectoId: "ef-1",
            claseEfecto: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
          },
        },
        {
          hechoId: "h-ef-c1",
          procedencia: proc,
          ambito: paquete.baseSintetica.hechos[0].ambito,
          emisorId: "emisor-1",
          vigencia: { estado: "retirado", periodo: pDiaCompleto },
          datos: {
            clase: "efecto",
            efectoId: "ef-1",
            claseEfecto: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
          },
        },
      );
      (paquete.ocupaciones as any).contenido.efectos = [
        {
          estado: "conocida",
          respaldo: respaldo(
            "ev-ef-c1",
            "h-ef-c1",
            "ref-c-cruce",
            "ref-a-ef",
            "ref-v-ef",
          ),
          contenido: {
            efectoId: "ef-1",
            clase: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
            fundamentoIncompatibilidadRef: "ref-incomp-c1",
          },
        },
      ];
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });
    });

    it("Scenario: R2 F1 — Cobertura vacía contrastada", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("Scenario: R2 F2 — Cobertura completa sin demostración", () => {
      const { entrada, paquete } = crearPaqueteBase();
      // Universo omite miembro del inventario
      const uConf = paquete.baseSintetica.universos.find(
        (u: any) => u.universoId === "u-conf",
      )!;
      (uConf as any).miembros = ["omitido"];
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });
    });

    it("Scenario: R2 G1 — Restricción con concesión sintética", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const proc = paquete.baseSintetica.hechos[0].procedencia;
      paquete.baseSintetica.hechos.push({
        hechoId: "h-rest-1",
        procedencia: proc,
        ambito: paquete.baseSintetica.hechos[0].ambito,
        emisorId: "emisor-1",
        vigencia: { estado: "vigente", periodo: pDiaCompleto },
        datos: {
          clase: "efecto",
          efectoId: "ef-rest",
          claseEfecto: "restriccion-operativa",
          recursoAfectadoId: "C1",
          periodo: pSeleccion,
        },
      });
      paquete.referencias.push(
        {
          ref: "ref-a-rest-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "acreditacion",
          hechoId: "h-rest-1",
          concesionId: "conc-ef",
        },
        {
          ref: "ref-v-rest-ef",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "vigencia",
          hechoId: "h-rest-1",
        },
        {
          ref: "ref-incomp-rest",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "incompatibilidad",
          hechoId: "h-rest-1",
          efectoId: "ef-rest",
        },
      );
      (paquete.ocupaciones as any).contenido.efectos = [
        {
          estado: "conocida",
          respaldo: respaldo(
            "ev-rest",
            "h-rest-1",
            "ref-c-cruce",
            "ref-a-rest-ef",
            "ref-v-rest-ef",
          ),
          contenido: {
            efectoId: "ef-rest",
            clase: "restriccion-operativa",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
            fundamentoIncompatibilidadRef: "ref-incomp-rest",
          },
        },
      ];
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "impedido",
        motivo: "uso-incompatible",
      });
    });

    it("Scenario: R2 G2 — Restricción sin autoridad pertinente", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const proc = paquete.baseSintetica.hechos[0].procedencia;
      paquete.baseSintetica.hechos.push({
        hechoId: "h-rest-1",
        procedencia: proc,
        ambito: paquete.baseSintetica.hechos[0].ambito,
        emisorId: "emisor-1",
        vigencia: { estado: "vigente", periodo: pDiaCompleto },
        datos: {
          clase: "efecto",
          efectoId: "ef-rest",
          claseEfecto: "restriccion-operativa",
          recursoAfectadoId: "C1",
          periodo: pSeleccion,
        },
      });
      (paquete.ocupaciones as any).contenido.efectos = [
        {
          estado: "conocida",
          respaldo: respaldo(
            "ev-rest",
            "h-rest-1",
            "ref-c-cruce",
            "ref-a-inexistente",
            "ref-v-top",
          ),
          contenido: {
            efectoId: "ef-rest",
            clase: "restriccion-operativa",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
            fundamentoIncompatibilidadRef: "ref-incomp-rest",
          },
        },
      ];
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["cobertura-de-ocupaciones-insuficiente"],
      });
    });

    it("Scenario: R2 H1 — Consistencia sintética sin autenticidad real", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("Scenario: R2 H2 — Estructura frente a semántica", () => {
      const { entrada, paquete } = crearPaqueteBase();
      // Referencia colgante en Dominio -> no-determinable
      paquete.recurso.respaldo.acreditacionRef = "ref-colgante";
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["recurso-sin-acreditar"],
      });
    });

    it("Scenario: R2 I1 — Fuentes y ausencias en el corte", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("Scenario: R2 I2 — Fuente fuera de revisión", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const hecho = paquete.baseSintetica.hechos[0];
      hecho.procedencia = { ...hecho.procedencia, revision: "r2" };
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["vision-no-coherente"],
      });
    });

    it("Scenario: R2 J1 — Impedimento sin cruce", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const proc = paquete.baseSintetica.hechos[0].procedencia;
      const pSinCruce = prep(extremo(10, 30), extremo(11, 0)); // Adyacente por inicio a las 10:30
      paquete.baseSintetica.hechos.push({
        hechoId: "h-ef-adj",
        procedencia: proc,
        ambito: paquete.baseSintetica.hechos[0].ambito,
        emisorId: "emisor-1",
        vigencia: { estado: "vigente", periodo: pDiaCompleto },
        datos: {
          clase: "efecto",
          efectoId: "ef-adj",
          claseEfecto: "compromiso-confirmado",
          recursoAfectadoId: "C1",
          periodo: pSinCruce,
        },
      });
      paquete.referencias.push(
        {
          ref: "ref-a-ef-adj",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "acreditacion",
          hechoId: "h-ef-adj",
          concesionId: "conc-ef",
        },
        {
          ref: "ref-v-ef-adj",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "vigencia",
          hechoId: "h-ef-adj",
        },
        {
          ref: "ref-incomp-adj",
          ambito: paquete.baseSintetica.hechos[0].ambito,
          procedencia: proc,
          clase: "incompatibilidad",
          hechoId: "h-ef-adj",
          efectoId: "ef-adj",
        },
      );
      const uConf = paquete.baseSintetica.universos.find(
        (u: any) => u.universoId === "u-conf",
      )!;
      (uConf as any).miembros = ["h-ef-adj"];
      const hInvConf = paquete.baseSintetica.hechos.find(
        (h: any) => h.hechoId === "h-inv-conf",
      )!;
      (hInvConf.datos as any).miembros = ["h-ef-adj"];

      (paquete.ocupaciones as any).contenido.efectos = [
        {
          estado: "conocida",
          respaldo: respaldo(
            "ev-adj",
            "h-ef-adj",
            "ref-c-cruce",
            "ref-a-ef-adj",
            "ref-v-ef-adj",
          ),
          contenido: {
            efectoId: "ef-adj",
            clase: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pSinCruce,
            fundamentoIncompatibilidadRef: "ref-incomp-adj",
          },
        },
      ];
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("Scenario: R2 J2 — Cruce y periodo no acreditado", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const proc = paquete.baseSintetica.hechos[0].procedencia;
      paquete.baseSintetica.hechos.push({
        hechoId: "h-ef-no-acred",
        procedencia: proc,
        ambito: paquete.baseSintetica.hechos[0].ambito,
        emisorId: "emisor-1",
        vigencia: { estado: "vigente", periodo: pDiaCompleto },
        datos: {
          clase: "efecto",
          efectoId: "ef-no-acred",
          claseEfecto: "compromiso-confirmado",
          recursoAfectadoId: "C1",
          periodo: prepNoAcred(),
        },
      });
      (paquete.ocupaciones as any).contenido.efectos = [
        {
          estado: "conocida",
          respaldo: respaldo(
            "ev-no-acred",
            "h-ef-no-acred",
            "ref-c-cruce",
            "ref-a-conf",
            "ref-v-conf",
          ),
          contenido: {
            efectoId: "ef-no-acred",
            clase: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: prepNoAcred(),
            fundamentoIncompatibilidadRef: "ref-incomp-c1",
          },
        },
      ];
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["cobertura-de-ocupaciones-insuficiente"],
      });
    });

    it("Scenario: B3 A — Cobertura con respaldo explícito válido", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("Scenario: B3 B — Ausencia, referencia colgante y estructura inválida", () => {
      const { entrada, paquete } = crearPaqueteBase();
      // Respaldo de cobertura sin acreditacionRef resoluble
      const refFund = paquete.referencias.find(
        (r: any) => r.ref === "ref-fund-bloques",
      )!;
      (refFund as any).respaldoInventario.acreditacionRef = "ref-colgante";
      // Seleccionar bloque no existente para forzar prueba de ausencia
      (entrada as any).bloque.bloqueId = "B_INEXISTENTE";
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["configuracion-desconocida"],
      });
    });

    it("Scenario: B3 C — Respaldo dirigido a otro inventario", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const cobConf = (paquete.ocupaciones.contenido.cobertura as any)[
        "compromiso-confirmado"
      ];
      cobConf.respaldo.hechoId = "h-inv-bloques"; // HechoId incorrecto para cobertura de compromisos
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });
    });

    it("Scenario: B3 D — Concesión retirada o no aplicable", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const concInv = paquete.baseSintetica.concesiones.find(
        (c: any) => c.concesionId === "conc-inv",
      )!;
      (concInv as any).estado = "retirada";
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["cobertura-de-ocupaciones-insuficiente"],
      });
    });

    it("Scenario: B3 E — Revisión incompatible del respaldo", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const cobConf = (paquete.ocupaciones.contenido.cobertura as any)[
        "compromiso-confirmado"
      ];
      cobConf.respaldo.revision = "r2"; // r2 en respaldo pero r1 en corte
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["vision-no-coherente"],
      });
    });

    it("Scenario: B3 F — Respaldos y afirmaciones compatibles", () => {
      const { entrada, paquete } = crearPaqueteBase();
      // Agregar segunda referencia de cobertura compatible
      const proc = paquete.baseSintetica.hechos[0].procedencia;
      paquete.referencias.push({
        ref: "ref-fund-bloques-2",
        ambito: paquete.baseSintetica.hechos[0].ambito,
        procedencia: proc,
        clase: "cobertura",
        inventarioId: "h-inv-bloques",
        consulta: "bloques",
        elementosIds: ["B1"],
        respaldoInventario: respaldo(
          "ev-inv-bloques-2",
          "h-inv-bloques",
          "ref-c-proy",
          "ref-a-inv",
          "ref-v-inv",
        ),
      });
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("Scenario: B3 G — Evidencia pertinente incompatible", () => {
      const { entrada, paquete } = crearPaqueteBase();
      // Universo discrepa del inventario
      const uConf = paquete.baseSintetica.universos.find(
        (u: any) => u.universoId === "u-conf",
      )!;
      (uConf as any).miembros = ["elemento-extra"];
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });
    });

    it("Scenario: B3 H — Inventario vacío respaldado", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("Scenario: B3 I — Identidades duplicadas", () => {
      const { entrada, paquete } = crearPaqueteBase();
      // Hecho duplicado con el mismo hechoId
      paquete.baseSintetica.hechos.push({ ...paquete.baseSintetica.hechos[0] });
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });
    });

    describe("Integridad de miembros de inventario", () => {
      const contradictorio = {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      };
      const noConfigurado = { tipo: "impedido", motivo: "bloque-no-configurado" };

      function prepararAusencia(
        idsConfigurados: readonly string[],
        miembrosUniverso: readonly string[],
        miembrosInventario: readonly string[],
        elementosAfirmados = idsConfigurados,
      ) {
        const { entrada, paquete } = crearPaqueteBase();
        const bloques = idsConfigurados.map((bloqueId, i) => ({
          bloqueId,
          periodo: prep(extremo(9 + i, 0), extremo(10 + i, 0)),
        }));
        paquete.configuracion.contenido.bloques = bloques;
        paquete.baseSintetica.hechos.find(
          (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-cfg",
        ).datos.bloques = [...bloques];
        paquete.baseSintetica.universos.find(
          (u: UniversoSintetico<PeriodoPreparado>) => u.universoId === "u-bloques",
        ).miembros = miembrosUniverso;
        paquete.baseSintetica.hechos.find(
          (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-inv-bloques",
        ).datos.miembros = miembrosInventario;
        const afirmacion = paquete.referencias.find(
          (ref: ReferenciaResuelta<PeriodoPreparado>) => ref.ref === "ref-fund-bloques",
        );
        afirmacion.elementosIds = elementosAfirmados;

        const seleccionAusente = {
          ...entrada,
          bloque: { ...entrada.bloque, bloqueId: "B_AUSENTE" },
        };
        return { seleccionAusente, paquete, afirmacion };
      }

      it("Inventario A — universo único frente a inventario con miembro repetido", () => {
        const ids = ["B1", "B2"];
        const { seleccionAusente, paquete } = prepararAusencia(ids, ids, ["B1", "B1"]);
        assert.deepEqual(evaluarDisponibilidadCancha(seleccionAusente, paquete), contradictorio);
      });

      it("Inventario B — universo e inventario con el mismo duplicado", () => {
        const duplicados = ["B1", "B1"];
        const { seleccionAusente, paquete } = prepararAusencia(["B1", "B2"], duplicados, duplicados);
        assert.deepEqual(evaluarDisponibilidadCancha(seleccionAusente, paquete), contradictorio);
      });

      it("Inventario C — inventario de igual cardinalidad omite un ID y repite otro", () => {
        const ids = ["B1", "B2", "B3"];
        const { seleccionAusente, paquete } = prepararAusencia(ids, ids, ["B1", "B2", "B2"]);
        assert.deepEqual(evaluarDisponibilidadCancha(seleccionAusente, paquete), contradictorio);
      });

      it("Inventario D — orden diferente en miembros y afirmación congelados", () => {
        const ids = Object.freeze(["B1", "B2"]);
        const invertidos = Object.freeze(["B2", "B1"]);
        const { seleccionAusente, paquete } = prepararAusencia(ids, ids, invertidos, invertidos);
        assert.deepEqual(evaluarDisponibilidadCancha(seleccionAusente, paquete), noConfigurado);
        assert.deepEqual(ids, ["B1", "B2"]);
        assert.deepEqual(invertidos, ["B2", "B1"]);
      });

      it("Inventario E — vacío con cobertura y respaldo completos", () => {
        const { seleccionAusente, paquete } = prepararAusencia([], [], []);
        assert.deepEqual(evaluarDisponibilidadCancha(seleccionAusente, paquete), noConfigurado);
      });

      it("Inventario E — el vacío sin respaldo explícito no prueba ausencia", () => {
        const { seleccionAusente, paquete, afirmacion } = prepararAusencia([], [], []);
        delete afirmacion.respaldoInventario;
        assert.deepEqual(evaluarDisponibilidadCancha(seleccionAusente, paquete), {
          tipo: "no-determinable",
          motivos: ["configuracion-desconocida"],
        });
      });

      it("Inventario F — vacío frente a universo no vacío", () => {
        const { seleccionAusente, paquete } = prepararAusencia([], ["B1"], []);
        assert.deepEqual(evaluarDisponibilidadCancha(seleccionAusente, paquete), contradictorio);
      });

      it("Inventario G — miembros repetidos en el inventario de relaciones", () => {
        const { entrada, paquete } = prepararC2Independiente();
        paquete.baseSintetica.hechos.find(
          (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-inv-rel",
        ).datos.miembros = ["h-esp-c1", "h-esp-c2", "h-esp-c2"];
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradictorio);
      });

      it("Inventario G — miembros repetidos en la afirmación de relaciones", () => {
        const { entrada, paquete } = prepararC2Independiente();
        paquete.referencias.find(
          (ref: ReferenciaResuelta<PeriodoPreparado>) => ref.ref === "ref-del-rel",
        ).elementosIds = ["h-esp-c1", "h-esp-c2", "h-esp-c2"];
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradictorio);
      });

      it("Inventario H — cobertura de ocupaciones con miembros repetidos", () => {
        const { entrada, paquete } = crearPaqueteBase();
        const duplicados = ["h-ef-adj", "h-ef-adj"];
        paquete.baseSintetica.universos.find(
          (u: UniversoSintetico<PeriodoPreparado>) => u.universoId === "u-conf",
        ).miembros = duplicados;
        paquete.baseSintetica.hechos.find(
          (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-inv-conf",
        ).datos.miembros = duplicados;
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradictorio);
      });

      for (const elementos of [["B1", "B1"], ["B1", "B3"]]) {
        it(`Inventario — afirmación de bloques discordante (${elementos.join(", ")})`, () => {
          const ids = ["B1", "B2"];
          const { seleccionAusente, paquete } = prepararAusencia(ids, ids, ids, elementos);
          assert.deepEqual(evaluarDisponibilidadCancha(seleccionAusente, paquete), contradictorio);
        });
      }

      it("Inventario — selección desactualizada prevalece sobre el inventario contradictorio", () => {
        const ids = ["B1", "B2"];
        const { seleccionAusente, paquete } = prepararAusencia(ids, ids, ["B1", "B1"]);
        const seleccionDesactualizada = {
          ...seleccionAusente,
          bloque: { ...seleccionAusente.bloque, revisionSeleccionada: "r0" },
        };
        assert.deepEqual(evaluarDisponibilidadCancha(seleccionDesactualizada, paquete), {
          tipo: "no-determinable",
          motivos: ["seleccion-desactualizada"],
        });
      });
    });

    describe("B3.3 — Afirmaciones de cobertura pertinentes", () => {
      function prepararDosAfirmaciones() {
        const { entrada, paquete } = crearPaqueteBase();
        const seleccion = {
          ...entrada,
          bloque: { ...entrada.bloque, bloqueId: "B_AUSENTE" },
        };
        const principal = paquete.referencias.find(
          (ref: ReferenciaResuelta<PeriodoPreparado>) => ref.ref === "ref-fund-bloques",
        );
        const adicional = {
          ...principal,
          ref: "ref-fund-bloques-adicional",
          respaldoInventario: {
            ...principal.respaldoInventario,
            evidenciaId: "ev-inv-bloques-adicional",
          },
        };
        paquete.referencias.push(adicional);
        return { seleccion, paquete, principal, adicional };
      }

      const ausencia = { tipo: "impedido", motivo: "bloque-no-configurado" };
      const contradiccion = { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };

      it("Conflicto de cobertura A — otra afirmación del mismo inventario discrepa", () => {
        const { seleccion, paquete, adicional } = prepararDosAfirmaciones();
        adicional.elementosIds = ["B_OTRO"];
        assert.deepEqual(evaluarDisponibilidadCancha(seleccion, paquete), contradiccion);
      });

      it("Conflicto de cobertura B — dos respaldos compatibles acreditan la ausencia", () => {
        const { seleccion, paquete } = prepararDosAfirmaciones();
        assert.deepEqual(evaluarDisponibilidadCancha(seleccion, paquete), ausencia);
      });


      it("Aceptación B3.3: el respaldo idéntico puede repetirse en afirmaciones de ref distinto", () => {
        const { seleccion, paquete, principal, adicional } = prepararDosAfirmaciones();
        adicional.respaldoInventario = { ...principal.respaldoInventario };
        assert.deepEqual(evaluarDisponibilidadCancha(seleccion, paquete), ausencia);
      });

      for (const invertir of [false, true]) {
        it(`Aceptación B3.3: colisión de evidenciaId en orden ${invertir ? "inverso" : "directo"}`, () => {
          const { seleccion, paquete, principal, adicional } = prepararDosAfirmaciones();
          const criterio = paquete.referencias.find((ref: { ref: string }) =>
            ref.ref === principal.respaldoInventario.criterioRef
          );
          const criterioRef = "ref-c-proy-alternativo";
          paquete.referencias.push({ ...criterio, ref: criterioRef });
          adicional.respaldoInventario = { ...principal.respaldoInventario, criterioRef };
          if (invertir) paquete.referencias.reverse();
          assert.deepEqual(evaluarDisponibilidadCancha(seleccion, paquete), contradiccion);
        });
      }

      it("Aceptación B3.3: un respaldo tipado directo pertinente participa en la colisión", () => {
        const { entrada, paquete } = crearPaqueteBase();
        const principal = paquete.ocupaciones.contenido.cobertura["compromiso-confirmado"].respaldo;
        const criterio = paquete.referencias.find((ref: { ref: string }) =>
          ref.ref === principal.criterioRef
        );
        const criterioRef = "ref-c-proy-directo";
        paquete.referencias.push({ ...criterio, ref: criterioRef });
        paquete.ocupaciones.respaldo = { ...principal, criterioRef };
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
      });

      it("Aceptación B3.3: un respaldo ajeno al inventario no entra en la comparación", () => {
        const { seleccion, paquete, principal, adicional } = prepararDosAfirmaciones();
        const otraCobertura = paquete.referencias.find((ref: { ref: string }) =>
          ref.ref === "ref-del-rel"
        );
        Object.assign(adicional, otraCobertura, {
          ref: "ref-cobertura-ajena",
          respaldoInventario: {
            ...otraCobertura.respaldoInventario,
            evidenciaId: principal.respaldoInventario.evidenciaId,
          },
        });
        assert.deepEqual(evaluarDisponibilidadCancha(seleccion, paquete), ausencia);
      });

      it("Conflicto de cobertura C — otro inventario fuera del tramo no afecta la ausencia", () => {
        const { seleccion, paquete, adicional } = prepararDosAfirmaciones();
        adicional.inventarioId = "h-inv-bloques-otro";
        adicional.respaldoInventario.hechoId = adicional.inventarioId;
        adicional.ambito = {
          ...adicional.ambito,
          periodo: prep(extremo(13, 0), extremo(14, 0)),
        };
        adicional.elementosIds = ["B_OTRO"];
        assert.deepEqual(evaluarDisponibilidadCancha(seleccion, paquete), ausencia);
      });

      it("Conflicto de cobertura D — el orden de afirmaciones y miembros es independiente", () => {
        const { seleccion, paquete, principal, adicional } = prepararDosAfirmaciones();
        const bloques = [
          ...paquete.configuracion.contenido.bloques,
          { bloqueId: "B2", periodo: prep(extremo(10, 30), extremo(11, 30)) },
        ];
        paquete.configuracion.contenido.bloques = bloques;
        paquete.baseSintetica.hechos.find(
          (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-cfg",
        ).datos.bloques = [...bloques];
        paquete.baseSintetica.hechos.find(
          (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-inv-bloques",
        ).datos.miembros = ["B1", "B2"];
        paquete.baseSintetica.universos.find(
          (u: UniversoSintetico<PeriodoPreparado>) => u.universoId === "u-bloques",
        ).miembros = ["B1", "B2"];
        principal.elementosIds = ["B1", "B2"];
        adicional.elementosIds = ["B2", "B1"];
        assert.deepEqual(evaluarDisponibilidadCancha(seleccion, paquete), ausencia);
        assert.deepEqual(evaluarDisponibilidadCancha(seleccion, {
          ...paquete,
          referencias: [...paquete.referencias].reverse(),
        }), ausencia);
      });

      it("Conflicto de cobertura E — respaldo adicional apunta a otro inventario", () => {
        const { seleccion, paquete, adicional } = prepararDosAfirmaciones();
        adicional.respaldoInventario.hechoId = "h-inv-rel";
        assert.deepEqual(evaluarDisponibilidadCancha(seleccion, paquete), contradiccion);
      });

      it("Conflicto de cobertura E — revisión adicional incompatible con el corte", () => {
        const { seleccion, paquete, adicional } = prepararDosAfirmaciones();
        adicional.respaldoInventario.revision = "r2";
        assert.deepEqual(evaluarDisponibilidadCancha(seleccion, paquete), {
          tipo: "no-determinable",
          motivos: ["vision-no-coherente"],
        });
      });

      it("Conflicto de cobertura — una afirmación adicional sin respaldo no acredita ausencia", () => {
        const { seleccion, paquete, adicional } = prepararDosAfirmaciones();
        delete adicional.respaldoInventario;
        assert.deepEqual(evaluarDisponibilidadCancha(seleccion, paquete), {
          tipo: "no-determinable",
          motivos: ["configuracion-desconocida"],
        });
      });

      it("Conflicto de cobertura — respaldo alternativo válido no sustituye al seleccionado", () => {
        const { seleccion, paquete, principal } = prepararDosAfirmaciones();
        delete principal.respaldoInventario;
        assert.deepEqual(evaluarDisponibilidadCancha(seleccion, paquete), {
          tipo: "no-determinable",
          motivos: ["configuracion-desconocida"],
        });
      });

      it("Conflicto de cobertura — ámbito discordante que afirma el mismo inventario", () => {
        const { seleccion, paquete, adicional } = prepararDosAfirmaciones();
        adicional.ambito = {
          ...adicional.ambito,
          periodo: prep(extremo(13, 0), extremo(14, 0)),
        };
        assert.deepEqual(evaluarDisponibilidadCancha(seleccion, paquete), contradiccion);
      });

      it("Conflicto de cobertura — una segunda afirmación invalida el inventario de relaciones", () => {
        const { entrada, paquete } = prepararC2Independiente();
        const principal = paquete.referencias.find(
          (ref: ReferenciaResuelta<PeriodoPreparado>) => ref.ref === "ref-del-rel",
        );
        paquete.referencias.push({
          ...principal,
          ref: "ref-del-rel-adicional",
          elementosIds: ["C3"],
          respaldoInventario: {
            ...principal.respaldoInventario,
            evidenciaId: "ev-inv-rel-adicional",
          },
        });
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
      });
    });

    it("Scenario: B3 J — Faltante sobre el respaldo de la ausencia", () => {
      const { entrada, paquete } = crearPaqueteBase();
      (entrada as any).bloque.bloqueId = "B_INEXISTENTE";
      // Faltante en configuración que afecta el hecho de inventario usado para probar ausencia
      (paquete.configuracion.contenido.cobertura as any) = {
        estado: "parcial",
        faltantes: [
          {
            faltanteId: "f-cfg",
            clase: "configuracion",
            delimitacion: {
              estado: "acotada",
              limite: {
                faltanteId: "f-cfg",
                clase: "configuracion",
                afectados: [
                  {
                    recursoId: "C1",
                    uso: "cancha",
                    fecha: { anio: 2026, mes: 11, dia: 18 },
                    periodo: pDiaCompleto,
                  },
                ],
                objetivosAfectados: [{ tipo: "hecho", id: "h-inv-bloques" }],
              },
              respaldo: respaldo(
                "ev-f",
                "h-cfg",
                "ref-c-igualdad",
                "ref-a-cfg",
                "ref-v-cfg",
              ),
            },
          },
        ],
      };
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["configuracion-desconocida"],
      });
    });
  });

  describe("D4 — Visión lógica coherente", () => {
    it("Scenario: Conjunto coherente", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("Scenario: Cambio durante lectura", () => {
      const { entrada, paquete } = crearPaqueteBase();
      paquete.coherencia = {
        estado: "no-acreditada",
        causa: "cambio-detectado",
      };
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["vision-no-coherente"],
      });
    });

    it("Scenario: Ausencia sin revisión", () => {
      const { entrada, paquete } = crearPaqueteBase();
      paquete.coherencia = {
        estado: "no-acreditada",
        causa: "cobertura-de-revisiones-insuficiente",
      };
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["vision-no-coherente"],
      });
    });
  });

  describe("D5 — Conclusiones y precedencia", () => {
    it("Scenario: Compatibilidad completa", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("Scenario: Entrada inválida y puerto fallido", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const entradaInv = {
        ...entrada,
        periodoSeleccionado: {
          inicio: extremo(10, 0),
          fin: extremo(9, 0),
          referencia: refLima,
        },
      };
      const res = evaluarDisponibilidadCancha(entradaInv, paquete);
      assert.equal(res.tipo, "entrada-invalida");
    });

    it("Scenario: Recurso no acreditado", () => {
      const { entrada, paquete } = crearPaqueteBase();
      paquete.recurso = {
        estado: "desconocida",
        causa: "sin-acreditacion",
      };
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["recurso-sin-acreditar"],
      });
    });

    it("Scenario: Privacidad y pureza", () => {
      const { entrada, paquete } = crearPaqueteBase();

      function deepFreeze(obj: any): any {
        if (obj === null || typeof obj !== "object") return obj;
        Object.freeze(obj);
        for (const key of Object.keys(obj)) {
          deepFreeze(obj[key]);
        }
        return obj;
      }

      deepFreeze(entrada);
      deepFreeze(paquete);

      const res1 = evaluarDisponibilidadCancha(entrada, paquete);
      const res2 = evaluarDisponibilidadCancha(entrada, paquete);

      assert.deepEqual(res1, res2);
      assert.deepEqual(res1, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
      assert.equal((res1 as any).referencias, undefined);
      assert.equal((res1 as any).respaldo, undefined);
      assert.equal((res1 as any).emisorId, undefined);
      assert.equal((res1 as any).hechos, undefined);
      assert.equal((res1 as any).concesiones, undefined);
    });
  });

  describe("D6 — Configuración explícita por recurso y fecha", () => {
    describe("Concordancia de configuración con el hecho acreditado", () => {
      function prepararConfiguracion() {
        const { entrada, paquete } = crearPaqueteBase();
        const hecho = paquete.baseSintetica.hechos.find(
          (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-cfg",
        );
        return { entrada, paquete, hecho, contenido: paquete.configuracion.contenido };
      }

      const contradiccion = {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      };
      const desconocida = {
        tipo: "no-determinable",
        motivos: ["configuracion-desconocida"],
      };
      const bloque2 = { bloqueId: "B2", periodo: prep(extremo(10, 30), extremo(11, 30)) };

      it("Concordancia: la configuración coherente conserva la compatibilidad", () => {
        const { entrada, paquete } = prepararConfiguracion();
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), {
          tipo: "compatible-segun-evidencia",
          recursoId: "C1",
          bloqueId: "B1",
        });
      });

      it("Concordancia negativa: bloque seleccionado está solo en el contenido", () => {
        const { entrada, paquete, hecho } = prepararConfiguracion();
        hecho.datos.bloques = [bloque2];
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
      });

      it("Concordancia negativa: bloque seleccionado está solo en el hecho", () => {
        const { entrada, paquete, contenido } = prepararConfiguracion();
        contenido.bloques = [bloque2];
        contenido.cobertura = {
          estado: "parcial",
          faltantes: [{
            faltanteId: "f-configuracion",
            clase: "configuracion",
            delimitacion: { estado: "desconocida" },
          }],
        };
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
      });

      for (const [extremoDistinto, periodo] of [
        ["inicio", prep(extremo(9, 15), extremo(10, 30))],
        ["fin", prep(extremo(9, 0), extremo(10, 45))],
      ] as const) {
        it(`Concordancia negativa: mismo bloqueId con ${extremoDistinto} distinto`, () => {
          const { entrada, paquete, hecho } = prepararConfiguracion();
          hecho.datos.bloques = [{ bloqueId: "B1", periodo }];
          assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
        });
      }

      it("Concordancia negativa: misma revisión con distinta cantidad de bloques", () => {
        const { entrada, paquete, contenido } = prepararConfiguracion();
        contenido.bloques.push(bloque2);
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
      });

      it("Concordancia negativa: recurso del contenido ajeno al seleccionado", () => {
        const { entrada, paquete, contenido } = prepararConfiguracion();
        contenido.recursoId = "C2";
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
      });

      it("Concordancia negativa: fecha del contenido distinta de la acreditada", () => {
        const { entrada, paquete, contenido } = prepararConfiguracion();
        contenido.fecha = { anio: 2026, mes: 11, dia: 19 };
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
      });

      it("Concordancia negativa: ámbito del hecho no contiene la selección", () => {
        const { entrada, paquete, hecho } = prepararConfiguracion();
        hecho.ambito = { ...hecho.ambito, periodo: bloque2.periodo };
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
      });

      it("Concordancia negativa: revisiones distintas entre contenido y hecho", () => {
        const { entrada, paquete, contenido } = prepararConfiguracion();
        contenido.revisionConfiguracion = "r2";
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
      });

      for (const origen of ["contenido", "hecho"] as const) {
        it(`Concordancia negativa: bloqueId idéntico repetido en el ${origen}`, () => {
          const { entrada, paquete, contenido, hecho } = prepararConfiguracion();
          const bloques = origen === "contenido" ? contenido.bloques : hecho.datos.bloques;
          bloques.push({ ...bloques[0] });
          assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
        });

        it(`Concordancia negativa: periodo no acreditado en el ${origen}`, () => {
          const { entrada, paquete, contenido, hecho } = prepararConfiguracion();
          const bloques = origen === "contenido" ? contenido.bloques : hecho.datos.bloques;
          bloques[0] = { bloqueId: "B1", periodo: prepNoAcred() };
          assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), desconocida);
        });
      }

      it("Concordancia: el orden de los bloques congelados no altera el resultado", () => {
        const { entrada, paquete, contenido, hecho } = prepararConfiguracion();
        const bloque1 = { bloqueId: "B1", periodo: pSeleccion };
        contenido.bloques = [bloque1, bloque2];
        hecho.datos.bloques = [
          { bloqueId: "B2", periodo: prep(extremo(10, 30), extremo(11, 30)) },
          { bloqueId: "B1", periodo: prep(extremo(9, 0), extremo(10, 30)) },
        ];

        const esperado = {
          tipo: "compatible-segun-evidencia",
          recursoId: "C1",
          bloqueId: "B1",
        };
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);

        function congelar(objeto: unknown): void {
          if (objeto === null || typeof objeto !== "object" || Object.isFrozen(objeto)) {
            return;
          }
          for (const valor of Object.values(objeto)) congelar(valor);
          Object.freeze(objeto);
        }
        congelar(entrada);
        congelar(paquete);

        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
        assert.deepEqual(contenido.bloques.map((b: { bloqueId: string }) => b.bloqueId), ["B1", "B2"]);
        assert.deepEqual(hecho.datos.bloques.map((b: { bloqueId: string }) => b.bloqueId), ["B2", "B1"]);
      });
    });

    it("Scenario: Duraciones variables", () => {
      const { entrada, paquete } = crearPaqueteBase();
      const bloques = [
        { bloqueId: "B1", inicio: extremo(9, 0), fin: extremo(10, 0) },
        { bloqueId: "B2", inicio: extremo(10, 0), fin: extremo(11, 30) },
      ];
      const prepararBloques = () => bloques.map(({ bloqueId, inicio, fin }) => ({
        bloqueId,
        periodo: prep(inicio, fin),
      }));
      paquete.configuracion.contenido.bloques = prepararBloques();
      const hecho = paquete.baseSintetica.hechos.find(
        (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-cfg",
      );
      hecho.datos.bloques = prepararBloques();

      for (const { bloqueId, inicio, fin } of bloques) {
        const resultado = evaluarDisponibilidadCancha({
          ...entrada,
          bloque: { ...entrada.bloque, bloqueId },
          periodoSeleccionado: { inicio, fin, referencia: refLima },
        }, paquete);
        assert.deepEqual(resultado, {
          tipo: "compatible-segun-evidencia",
          recursoId: "C1",
          bloqueId,
        });
      }
    });

    it("Scenario: Bloque ausente con cobertura completa", () => {
      const { entrada, paquete } = crearPaqueteBase();
      (entrada as any).bloque.bloqueId = "B_AUSENTE";
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "impedido",
        motivo: "bloque-no-configurado",
      });
    });

    it("Scenario: Bloque ausente con cobertura parcial", () => {
      const { entrada, paquete } = crearPaqueteBase();
      (entrada as any).bloque.bloqueId = "B_AUSENTE";
      (paquete.configuracion as any).contenido.cobertura = {
        estado: "parcial",
        faltantes: [{ delimitacion: { estado: "desconocida" } }],
      };
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["configuracion-desconocida"],
      });
    });

    it("Scenario: Horario comercial insuficiente", () => {
      const { entrada, paquete } = crearPaqueteBase();
      paquete.configuracion = {
        estado: "desconocida",
        causa: "no-inicializada",
      };
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["configuracion-desconocida"],
      });
    });

    it("Scenario: Identificador repetido", () => {
      const { entrada, paquete } = crearPaqueteBase();
      (paquete.configuracion as any).contenido.bloques = [
        { bloqueId: "B1", periodo: pSeleccion },
        { bloqueId: "B1", periodo: pSeleccion }, // BloqueId idéntico repetido
      ];
      const res = evaluarDisponibilidadCancha(entrada, paquete);
      assert.deepEqual(res, {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });
    });
  });

  describe("Remediación de Hallazgos H1–H4", () => {
    describe("H1 — Evidencia espacial desconocida o contradictoria", () => {
      it("Scenario: H1.1 — Evidencia espacial desconocida con cero efectos produce evidencia-espacial-insuficiente", () => {
        const { entrada, paquete } = crearPaqueteBase();
        paquete.espacial = {
          estado: "desconocida",
          causa: "no-suministrada",
        };
        const res = evaluarDisponibilidadCancha(entrada, paquete);
        assert.deepEqual(res, {
          tipo: "no-determinable",
          motivos: ["evidencia-espacial-insuficiente"],
        });
      });

      it("Scenario: H1.2 — Evidencia espacial contradictoria con cero efectos produce evidencia-contradictoria", () => {
        const { entrada, paquete } = crearPaqueteBase();
        paquete.espacial = {
          estado: "contradictoria",
          causas: ["ambiguedad-topologica"],
        };
        const res = evaluarDisponibilidadCancha(entrada, paquete);
        assert.deepEqual(res, {
          tipo: "no-determinable",
          motivos: ["evidencia-contradictoria"],
        });
      });
    });

    describe("H2 — Pertinencia de faltantes B2 e independencia espacial", () => {
      it("Scenario: H2.1 — Faltante en otro recurso C2 sin independencia espacial acreditada afecta el fundamento", () => {
        const { entrada, paquete } = crearPaqueteBase();
        // Faltante en C2 sin que C2 tenga independencia espacial acreditada
        (paquete.ocupaciones.contenido.cobertura as any)["compromiso-externo"] = {
          estado: "parcial",
          faltantes: [
            {
              faltanteId: "f-c2",
              clase: "compromiso-externo",
              delimitacion: {
                estado: "acotada",
                limite: {
                  faltanteId: "f-c2",
                  clase: "compromiso-externo",
                  afectados: [
                    {
                      recursoId: "C2",
                      uso: "cancha",
                      fecha: { anio: 2026, mes: 11, dia: 18 },
                      periodo: pSeleccion,
                    },
                  ],
                  objetivosAfectados: [{ tipo: "seleccion" }],
                },
                respaldo: respaldo(
                  "ev-fc2",
                  "h-cfg",
                  "ref-c-igualdad",
                  "ref-a-cfg",
                  "ref-v-cfg",
                ),
              },
            },
          ],
        };
        const res = evaluarDisponibilidadCancha(entrada, paquete);
        assert.deepEqual(res, {
          tipo: "no-determinable",
          motivos: ["cobertura-de-ocupaciones-insuficiente"],
        });
      });

      it("Scenario: H2.2 — Faltante en otro recurso C2 con independencia espacial acreditada no afecta el fundamento de C1", () => {
        const { entrada, paquete } = prepararC2Independiente(["u2"]);
        const proc = paquete.baseSintetica.hechos[0].procedencia;
        paquete.baseSintetica.hechos.push({
          hechoId: "h-ef-c1",
          procedencia: proc,
          ambito: paquete.baseSintetica.hechos[0].ambito,
          emisorId: "emisor-1",
          vigencia: { estado: "vigente", periodo: pDiaCompleto },
          datos: {
            clase: "efecto",
            efectoId: "ef-1",
            claseEfecto: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
          },
        });
        paquete.referencias.push(
          {
            ref: "ref-a-ef",
            ambito: paquete.baseSintetica.hechos[0].ambito,
            procedencia: proc,
            clase: "acreditacion",
            hechoId: "h-ef-c1",
            concesionId: "conc-ef",
          },
          {
            ref: "ref-v-ef",
            ambito: paquete.baseSintetica.hechos[0].ambito,
            procedencia: proc,
            clase: "vigencia",
            hechoId: "h-ef-c1",
          },
          {
            ref: "ref-incomp-c1",
            ambito: paquete.baseSintetica.hechos[0].ambito,
            procedencia: proc,
            clase: "incompatibilidad",
            hechoId: "h-ef-c1",
            efectoId: "ef-1",
          },
        );
        (paquete.ocupaciones as any).contenido.efectos.push({
          estado: "conocida",
          respaldo: respaldo(
            "ev-ef-c1",
            "h-ef-c1",
            "ref-c-cruce",
            "ref-a-ef",
            "ref-v-ef",
          ),
          contenido: {
            efectoId: "ef-1",
            clase: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
            fundamentoIncompatibilidadRef: "ref-incomp-c1",
          },
        });
        // Faltante en C2 con independencia acreditada
        (paquete.ocupaciones.contenido.cobertura as any)["tiempo-operativo"] = {
          estado: "parcial",
          faltantes: [crearFaltanteAcotado(paquete, {
          faltanteId: "f-c2-indep",
          clase: "tiempo-operativo",
          afectados: [
            {
              recursoId: "C2",
              uso: "cancha",
              fecha: { anio: 2026, mes: 11, dia: 18 },
              periodo: pDiaCompleto,
            },
          ],
          objetivosAfectados: [{ tipo: "hecho", id: "h-ef-c2" }],
        })],
        };
        const res = evaluarDisponibilidadCancha(entrada, paquete);
        assert.deepEqual(res, {
          tipo: "impedido",
          motivo: "uso-incompatible",
        });
      });
    });

    describe("H3 — Independencia del orden (Pruebas metamórficas)", () => {
      it("Scenario: H3.1 — Permutación entre efecto concluyente e inválido mantiene resultado impedido", () => {
        const { entrada, paquete } = crearPaqueteBase();
        const proc = paquete.baseSintetica.hechos[0].procedencia;

        // Efecto concluyente (reserva confirmada cruzando selección)
        paquete.baseSintetica.hechos.push({
          hechoId: "h-ef-concluyente",
          procedencia: proc,
          ambito: paquete.baseSintetica.hechos[0].ambito,
          emisorId: "emisor-1",
          vigencia: { estado: "vigente", periodo: pDiaCompleto },
          datos: {
            clase: "efecto",
            efectoId: "ef-concluyente",
            claseEfecto: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
          },
        });
        paquete.referencias.push(
          {
            ref: "ref-a-ef-conc",
            ambito: paquete.baseSintetica.hechos[0].ambito,
            procedencia: proc,
            clase: "acreditacion",
            hechoId: "h-ef-concluyente",
            concesionId: "conc-ef",
          },
          {
            ref: "ref-v-ef-conc",
            ambito: paquete.baseSintetica.hechos[0].ambito,
            procedencia: proc,
            clase: "vigencia",
            hechoId: "h-ef-concluyente",
          },
          {
            ref: "ref-incomp-conc",
            ambito: paquete.baseSintetica.hechos[0].ambito,
            procedencia: proc,
            clase: "incompatibilidad",
            hechoId: "h-ef-concluyente",
            efectoId: "ef-concluyente",
          },
        );

        const efectoConcluyente = {
          estado: "conocida" as const,
          respaldo: respaldo(
            "ev-ef-conc",
            "h-ef-concluyente",
            "ref-c-cruce",
            "ref-a-ef-conc",
            "ref-v-ef-conc",
          ),
          contenido: {
            efectoId: "ef-concluyente",
            clase: "compromiso-confirmado" as const,
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
            fundamentoIncompatibilidadRef: "ref-incomp-conc",
          },
        };

        // Efecto inválido (periodo no acreditado)
        paquete.baseSintetica.hechos.push({
          hechoId: "h-ef-invalido",
          procedencia: proc,
          ambito: paquete.baseSintetica.hechos[0].ambito,
          emisorId: "emisor-1",
          vigencia: { estado: "vigente", periodo: pDiaCompleto },
          datos: {
            clase: "efecto",
            efectoId: "ef-invalido",
            claseEfecto: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: prepNoAcred(),
          },
        });
        const efectoInvalido = {
          estado: "conocida" as const,
          respaldo: respaldo(
            "ev-ef-inv",
            "h-ef-invalido",
            "ref-c-cruce",
            "ref-a-ef-conc",
            "ref-v-ef-conc",
          ),
          contenido: {
            efectoId: "ef-invalido",
            clase: "compromiso-confirmado" as const,
            recursoAfectadoId: "C1",
            periodo: prepNoAcred(),
            fundamentoIncompatibilidadRef: "ref-incomp-conc",
          },
        };

        // Orden 1: [concluyente, inválido]
        (paquete.ocupaciones as any).contenido.efectos = [
          efectoConcluyente,
          efectoInvalido,
        ];
        const resOrden1 = evaluarDisponibilidadCancha(entrada, paquete);

        // Orden 2: [inválido, concluyente]
        (paquete.ocupaciones as any).contenido.efectos = [
          efectoInvalido,
          efectoConcluyente,
        ];
        const resOrden2 = evaluarDisponibilidadCancha(entrada, paquete);

        assert.deepEqual(resOrden1, {
          tipo: "impedido",
          motivo: "uso-incompatible",
        });
        assert.deepEqual(resOrden2, {
          tipo: "impedido",
          motivo: "uso-incompatible",
        });
      });

      it("Scenario: H3.2 — Permutación de dos impedimentos concluyentes mantiene resultado impedido", () => {
        const { entrada, paquete } = crearPaqueteBase();
        const proc = paquete.baseSintetica.hechos[0].procedencia;

        paquete.baseSintetica.hechos.push(
          {
            hechoId: "h-ef-reserva",
            procedencia: proc,
            ambito: paquete.baseSintetica.hechos[0].ambito,
            emisorId: "emisor-1",
            vigencia: { estado: "vigente", periodo: pDiaCompleto },
            datos: {
              clase: "efecto",
              efectoId: "ef-reserva",
              claseEfecto: "compromiso-confirmado",
              recursoAfectadoId: "C1",
              periodo: pSeleccion,
            },
          },
          {
            hechoId: "h-ef-mantenimiento",
            procedencia: proc,
            ambito: paquete.baseSintetica.hechos[0].ambito,
            emisorId: "emisor-1",
            vigencia: { estado: "vigente", periodo: pDiaCompleto },
            datos: {
              clase: "efecto",
              efectoId: "ef-mantenimiento",
              claseEfecto: "restriccion-operativa",
              recursoAfectadoId: "C1",
              periodo: pSeleccion,
            },
          },
        );

        paquete.referencias.push(
          {
            ref: "ref-a-ef-res",
            ambito: paquete.baseSintetica.hechos[0].ambito,
            procedencia: proc,
            clase: "acreditacion",
            hechoId: "h-ef-reserva",
            concesionId: "conc-ef",
          },
          {
            ref: "ref-v-ef-res",
            ambito: paquete.baseSintetica.hechos[0].ambito,
            procedencia: proc,
            clase: "vigencia",
            hechoId: "h-ef-reserva",
          },
          {
            ref: "ref-incomp-res",
            ambito: paquete.baseSintetica.hechos[0].ambito,
            procedencia: proc,
            clase: "incompatibilidad",
            hechoId: "h-ef-reserva",
            efectoId: "ef-reserva",
          },
          {
            ref: "ref-a-ef-mant",
            ambito: paquete.baseSintetica.hechos[0].ambito,
            procedencia: proc,
            clase: "acreditacion",
            hechoId: "h-ef-mantenimiento",
            concesionId: "conc-ef",
          },
          {
            ref: "ref-v-ef-mant",
            ambito: paquete.baseSintetica.hechos[0].ambito,
            procedencia: proc,
            clase: "vigencia",
            hechoId: "h-ef-mantenimiento",
          },
          {
            ref: "ref-incomp-mant",
            ambito: paquete.baseSintetica.hechos[0].ambito,
            procedencia: proc,
            clase: "incompatibilidad",
            hechoId: "h-ef-mantenimiento",
            efectoId: "ef-mantenimiento",
          },
        );

        const efRes = {
          estado: "conocida" as const,
          respaldo: respaldo(
            "ev-ef-res",
            "h-ef-reserva",
            "ref-c-cruce",
            "ref-a-ef-res",
            "ref-v-ef-res",
          ),
          contenido: {
            efectoId: "ef-reserva",
            clase: "compromiso-confirmado" as const,
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
            fundamentoIncompatibilidadRef: "ref-incomp-res",
          },
        };

        const efMant = {
          estado: "conocida" as const,
          respaldo: respaldo(
            "ev-ef-mant",
            "h-ef-mantenimiento",
            "ref-c-cruce",
            "ref-a-ef-mant",
            "ref-v-ef-mant",
          ),
          contenido: {
            efectoId: "ef-mantenimiento",
            clase: "restriccion-operativa" as const,
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
            fundamentoIncompatibilidadRef: "ref-incomp-mant",
          },
        };

        (paquete.ocupaciones as any).contenido.efectos = [efRes, efMant];
        const resA = evaluarDisponibilidadCancha(entrada, paquete);

        (paquete.ocupaciones as any).contenido.efectos = [efMant, efRes];
        const resB = evaluarDisponibilidadCancha(entrada, paquete);

        assert.deepEqual(resA, { tipo: "impedido", motivo: "uso-incompatible" });
        assert.deepEqual(resB, { tipo: "impedido", motivo: "uso-incompatible" });
      });
    });

    describe("H4 — Identidades duplicadas rechazadas sin sobrescritura", () => {
      it("Scenario: H4.1 — Duplicado en corte.versiones produce evidencia-contradictoria", () => {
        const { entrada, paquete } = crearPaqueteBase();
        (paquete.baseSintetica.corte as any).versiones = [
          { fuenteId: "fuente-1", revision: "r1" },
          { fuenteId: "fuente-1", revision: "r1" },
        ];
        const res = evaluarDisponibilidadCancha(entrada, paquete);
        assert.deepEqual(res, {
          tipo: "no-determinable",
          motivos: ["evidencia-contradictoria"],
        });
      });

      it("Scenario: H4.2 — Duplicado en coherencia.revisiones produce evidencia-contradictoria", () => {
        const { entrada, paquete } = crearPaqueteBase();
        paquete.coherencia.revisiones = [
          { fuenteId: "fuente-1", revision: "r1" },
          { fuenteId: "fuente-1", revision: "r1" },
        ];
        const res = evaluarDisponibilidadCancha(entrada, paquete);
        assert.deepEqual(res, {
          tipo: "no-determinable",
          motivos: ["evidencia-contradictoria"],
        });
      });

      it("Scenario: H4.3 — Duplicado en concesiones produce evidencia-contradictoria", () => {
        const { entrada, paquete } = crearPaqueteBase();
        paquete.baseSintetica.concesiones.push({
          ...paquete.baseSintetica.concesiones[0],
        });
        const res = evaluarDisponibilidadCancha(entrada, paquete);
        assert.deepEqual(res, {
          tipo: "no-determinable",
          motivos: ["evidencia-contradictoria"],
        });
      });

      it("Scenario: H4.4 — Duplicado en universos produce evidencia-contradictoria", () => {
        const { entrada, paquete } = crearPaqueteBase();
        paquete.baseSintetica.universos.push({
          ...paquete.baseSintetica.universos[0],
        });
        const res = evaluarDisponibilidadCancha(entrada, paquete);
        assert.deepEqual(res, {
          tipo: "no-determinable",
          motivos: ["evidencia-contradictoria"],
        });
      });

      it("Scenario: H4.5 — Duplicado en relaciones espaciales produce evidencia-contradictoria", () => {
        const { entrada, paquete } = prepararC2Independiente(["u2"]);
        (paquete.espacial as any).contenido.relaciones.push({
          ...(paquete.espacial as any).contenido.relaciones[0],
        });
        const res = evaluarDisponibilidadCancha(entrada, paquete);
        assert.deepEqual(res, {
          tipo: "no-determinable",
          motivos: ["evidencia-contradictoria"],
        });
      });

      it("Scenario: H4.6 — Duplicado en ocupaciones.efectos produce evidencia-contradictoria", () => {
        const { entrada, paquete } = crearPaqueteBase();
        const proc = paquete.baseSintetica.hechos[0].procedencia;
        paquete.baseSintetica.hechos.push({
          hechoId: "h-ef-c1",
          procedencia: proc,
          ambito: paquete.baseSintetica.hechos[0].ambito,
          emisorId: "emisor-1",
          vigencia: { estado: "vigente", periodo: pDiaCompleto },
          datos: {
            clase: "efecto",
            efectoId: "ef-1",
            claseEfecto: "compromiso-confirmado",
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
          },
        });
        paquete.referencias.push(
          {
            ref: "ref-a-ef",
            ambito: paquete.baseSintetica.hechos[0].ambito,
            procedencia: proc,
            clase: "acreditacion",
            hechoId: "h-ef-c1",
            concesionId: "conc-ef",
          },
          {
            ref: "ref-v-ef",
            ambito: paquete.baseSintetica.hechos[0].ambito,
            procedencia: proc,
            clase: "vigencia",
            hechoId: "h-ef-c1",
          },
          {
            ref: "ref-incomp-c1",
            ambito: paquete.baseSintetica.hechos[0].ambito,
            procedencia: proc,
            clase: "incompatibilidad",
            hechoId: "h-ef-c1",
            efectoId: "ef-1",
          },
        );
        const ef = {
          estado: "conocida" as const,
          respaldo: respaldo(
            "ev-ef-c1",
            "h-ef-c1",
            "ref-c-cruce",
            "ref-a-ef",
            "ref-v-ef",
          ),
          contenido: {
            efectoId: "ef-1",
            clase: "compromiso-confirmado" as const,
            recursoAfectadoId: "C1",
            periodo: pSeleccion,
            fundamentoIncompatibilidadRef: "ref-incomp-c1",
          },
        };
        (paquete.ocupaciones as any).contenido.efectos = [ef, { ...ef }];
        const res = evaluarDisponibilidadCancha(entrada, paquete);
        assert.deepEqual(res, {
          tipo: "no-determinable",
          motivos: ["evidencia-contradictoria"],
        });
      });
    });
  });
});

describe("REM04 — Reproducción H3.1–H3.4 Dominio", () => {
  const contradiccion = { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };
  const vision = { tipo: "no-determinable", motivos: ["vision-no-coherente"] };
  const compatible = { tipo: "compatible-segun-evidencia", recursoId: "C1", bloqueId: "B1" };
  const ausente = { tipo: "impedido", motivo: "bloque-no-configurado" };
  const ocupado = { tipo: "impedido", motivo: "uso-incompatible" };
  const excluida = { tipo: "fuera-de-alcance", motivo: "modalidad-no-incluida" };
  type Paquete = ReturnType<typeof crearPaqueteBase>["paquete"];

  function inventario(paquete: Paquete, id: string, miembros: readonly string[]) {
    const hechos: HechoSintetico<PeriodoPreparado>[] = paquete.baseSintetica.hechos;
    const hecho = hechos.find(h => h.hechoId === id);
    assert.ok(hecho && hecho.datos.clase === "inventario");
    const universoId = hecho.datos.universoRef;
    const universos: UniversoSintetico<PeriodoPreparado>[] = paquete.baseSintetica.universos;
    const universo = universos.find(u => u.universoId === universoId);
    assert.ok(universo);
    Object.assign(universo, { miembros: [...miembros] });
    Object.assign(hecho.datos, { miembros: [...miembros] });
    for (const ref of paquete.referencias) {
      if (ref.clase === "cobertura" && ref.inventarioId === id) ref.elementosIds = [...miembros];
    }
  }

  // La ausencia acreditada del bloque aísla identidad y corte de la ruta de compatibilidad.
  function seleccionAusente() {
    const { entrada, paquete } = crearPaqueteBase();
    inventario(paquete, "h-inv-rel", ["h-esp-c1"]);
    return { entrada: { ...entrada, bloque: { ...entrada.bloque, bloqueId: "sin-bloque" } }, paquete };
  }

  for (const [caso, cambio, modalidadHecho, esperado] of [
    ["identidad concordante", {}, "cancha", ausente],
    ["recursoId exterior", { recursoId: "C2" }, "cancha", contradiccion],
    ["establecimientoId exterior", { establecimientoId: "E2" }, "cancha", contradiccion],
    ["modalidad exterior", { modalidad: "karaoke" }, "cancha", contradiccion],
    ["karaoke concordante", { modalidad: "karaoke" }, "karaoke", excluida],
    ["solo hecho karaoke", {}, "karaoke", contradiccion],
  ] as const) {
    it("H3.1 " + caso, () => {
      const { entrada, paquete } = seleccionAusente();
      const hecho = paquete.baseSintetica.hechos.find((h: { hechoId: string }) => h.hechoId === "h-id");
      Object.assign(paquete.recurso.contenido, cambio);
      hecho.datos.modalidad = modalidadHecho;
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
    });
  }

  for (const [caso, lado, esperado] of [
    ["igualdad", "ambos", ausente], ["solo corte", "corte", vision],
    ["solo manifiesto", "manifiesto", vision],
  ] as const) {
    it("H3.2 " + caso, () => {
      const { entrada, paquete } = seleccionAusente();
      const version = { fuenteId: "fuente-2", revision: "r2" };
      if (lado !== "manifiesto") paquete.baseSintetica.corte.versiones.push(version);
      if (lado !== "corte") paquete.coherencia.revisiones.unshift({ ...version });
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
    });
  }

  for (const lado of ["corte", "manifiesto"] as const) {
    it("H3.2 duplicado en " + lado, () => {
      const { entrada, paquete } = seleccionAusente();
      const versiones = lado === "corte" ? paquete.baseSintetica.corte.versiones : paquete.coherencia.revisiones;
      versiones.push({ ...versiones[0] });
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccion);
    });
  }

  for (const id of ["ref-mec", "ref-coh"]) {
    for (const campo of ["revision", "fuenteId", "visionId"]) {
      it("H3.2 " + id + " " + campo, () => {
        const { entrada, paquete } = seleccionAusente();
        const ref = paquete.referencias.find((r: { ref: string }) => r.ref === id);
        ref.procedencia = { ...ref.procedencia, [campo]: "fuera-del-corte" };
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), vision);
      });
    }
  }

  for (const [caso, recurso, segundo] of [
    ["concesión C1", "C1", false], ["concesión C2", "C2", false],
    ["C2 y candidato independiente C1", "C2", true],
  ] as const) {
    it("H3.3 " + caso, () => {
      const { entrada, paquete } = crearPaqueteBase();
      agregarEfectoSeleccionado(paquete);
      const concesion = paquete.baseSintetica.concesiones.find((c: { concesionId: string }) => c.concesionId === "conc-ef");
      const miembros = ["h-ef-remediacion"];
      if (segundo) {
        agregarEfectoSeleccionado(paquete, "segundo");
        paquete.baseSintetica.concesiones.push({ ...concesion, concesionId: "conc-segunda" });
        const referencia = paquete.referencias.find((r: { ref: string }) => r.ref === "ref-a-segundo");
        referencia.concesionId = "conc-segunda";
        miembros.push("h-ef-segundo");
      }
      inventario(paquete, "h-inv-rel", ["h-esp-c1"]);
      inventario(paquete, "h-inv-conf", miembros);
      concesion.ambito = { ...concesion.ambito, recursoId: recurso };
      const esperado = recurso === "C1" || segundo ? ocupado :
        { tipo: "no-determinable", motivos: ["cobertura-de-ocupaciones-insuficiente"] };
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
    });
  }

  for (const [caso, miembros, esperado] of [
    ["dos hechos", ["h-esp-c1", "h-esp-c2"], compatible],
    ["orden inverso", ["h-esp-c2", "h-esp-c1"], compatible],
    ["solo C2", ["C2"], contradiccion],
    ["omite seleccionado", ["h-esp-c2"], contradiccion],
    ["omite relacionado", ["h-esp-c1"], contradiccion],
    ["mezcla", ["h-esp-c1", "C2"], contradiccion],
  ] as const) {
    it("H3.4 espacial " + caso, () => {
      const { entrada, paquete } = prepararC2Independiente();
      // Conservar ambas asignaciones y su alcance, independizar la prueba del inventario de efectos.
      inventario(paquete, "h-inv-conf", []);
      paquete.ocupaciones.contenido.efectos = [];
      paquete.baseSintetica.hechos = paquete.baseSintetica.hechos.filter((h: { hechoId: string }) => h.hechoId !== "h-ef-c2");
      paquete.referencias = paquete.referencias.filter((r: { ref: string }) =>
        !["ref-a-ef-c2", "ref-v-ef-c2", "ref-incomp-c2"].includes(r.ref));
      inventario(paquete, "h-inv-rel", miembros);
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
    });
  }

  for (const [caso, relaciones, efectos, esperado] of [
    ["C2 declarado por hecho", ["h-esp-c1", "h-esp-c2"], ["h-ef-c2"], compatible],
    ["C2 omitido con inventario espacial histórico", ["C2"], [], contradiccion],
  ] as const) {
    it("H3.4 efecto " + caso, () => {
      const { entrada, paquete } = prepararC2Independiente();
      const { ambito, procedencia } = paquete.baseSintetica.hechos.at(-1);
      const concesion = paquete.baseSintetica.concesiones.find((c: { concesionId: string }) => c.concesionId === "conc-ef");
      paquete.baseSintetica.concesiones.push({ ...concesion, concesionId: "conc-ef-c2", ambito });
      const acreditacion = paquete.referencias.find((r: { ref: string }) => r.ref === "ref-a-ef-c2");
      acreditacion.concesionId = "conc-ef-c2";
      paquete.referencias.push({ ref: "cruce-c2", clase: "criterio", regla: "cruce-mismo-uso", ambito, procedencia });
      paquete.ocupaciones.contenido.efectos[0].respaldo.criterioRef = "cruce-c2";
      inventario(paquete, "h-inv-rel", relaciones);
      inventario(paquete, "h-inv-conf", efectos);
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
    });
  }

  // Cruzar ambos inventarios permite detectar el enmascaramiento de la consulta de efectos por B4.
  for (const espacial of ["normativo", "vacío"] as const) {
    for (const [caso, miembros] of [
      ["hecho", ["h-ef-disjunto"]], ["efecto", ["ef-disjunto"]],
      ["omitido", []], ["adicional", ["h-ef-disjunto", "extra"]],
      ["clase ajena", ["h-esp-c1"]],
    ] as const) {
      it("H3.4 efecto " + caso + " / espacial " + espacial, () => {
        const { entrada, paquete } = crearPaqueteBase();
        agregarEfectoSeleccionado(paquete, "disjunto");
        const periodo = prep(extremo(11, 0), extremo(12, 0));
        paquete.baseSintetica.hechos.at(-1).datos.periodo = periodo;
        paquete.ocupaciones.contenido.efectos[0].contenido.periodo = periodo;
        inventario(paquete, "h-inv-conf", miembros);
        inventario(paquete, "h-inv-rel", espacial === "normativo" ? ["h-esp-c1"] : []);
        const esperado = espacial === "normativo" && caso === "hecho" ? compatible : contradiccion;
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
      });
    }
  }
});

describe("REM04 — Concordancia de aplicabilidad B1.5/D3", () => {
  const compatible = { tipo: "compatible-segun-evidencia", recursoId: "C1", bloqueId: "B1" };
  const contradictorio = { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };

  function seleccionar(paquete: ReturnType<typeof crearPaqueteBase>["paquete"], clase: ClaseEfecto) {
    const cobertura = paquete.ocupaciones.contenido.cobertura[clase];
    const inventario = paquete.baseSintetica.hechos.find(
      (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === cobertura.respaldo.hechoId,
    ).datos;
    const universo = paquete.baseSintetica.universos.find(
      (u: UniversoSintetico<PeriodoPreparado>) => u.universoId === inventario.universoRef,
    );
    return { cobertura, inventario, universo };
  }

  for (const clase of [
    "compromiso-confirmado", "compromiso-externo", "restriccion-operativa",
    "efecto-de-recurso-relacionado", "tiempo-operativo",
  ] as const) {
    it("solo la cobertura declara no-aplicable: " + clase, () => {
      const { entrada, paquete } = crearPaqueteBase();
      paquete.ocupaciones.contenido.cobertura[clase].estado = "no-aplicable";
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradictorio);
    });
  }

  for (const [estado, aplicabilidad, enumeracion, esperado] of [
    ["completa", "aplica", "enumerado", compatible],
    ["completa", "aplica", "no-aplicable", contradictorio],
    ["completa", "no-aplica", "enumerado", contradictorio],
    ["completa", "no-aplica", "no-aplicable", contradictorio],
    ["no-aplicable", "no-aplica", "no-aplicable", compatible],
    ["no-aplicable", "no-aplica", "enumerado", contradictorio],
    ["no-aplicable", "aplica", "no-aplicable", contradictorio],
  ] as const) {
    it([estado, aplicabilidad, enumeracion, "vacío"].join(" / "), () => {
      const { entrada, paquete } = crearPaqueteBase();
      const { cobertura, inventario, universo } = seleccionar(paquete, "compromiso-confirmado");
      cobertura.estado = estado;
      universo.aplicabilidad = aplicabilidad;
      inventario.estado = enumeracion;
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
    });
  }

  for (const noAplicable of [false, true]) {
    it("proyección no vacía " + (noAplicable ? "no aplicable" : "enumerada"), () => {
      const { entrada, paquete } = crearPaqueteBase();
      agregarEfectoSeleccionado(paquete, "disjunto");
      const periodo = prep(extremo(11, 0), extremo(12, 0));
      paquete.baseSintetica.hechos.at(-1).datos.periodo = periodo;
      paquete.ocupaciones.contenido.efectos[0].contenido.periodo = periodo;
      const { cobertura, inventario, universo } = seleccionar(paquete, "compromiso-confirmado");
      universo.miembros = ["h-ef-disjunto"];
      inventario.miembros = ["h-ef-disjunto"];
      if (noAplicable) {
        cobertura.estado = "no-aplicable";
        universo.aplicabilidad = "no-aplica";
        inventario.estado = "no-aplicable";
      }
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), noAplicable ? contradictorio : compatible);
    });
  }

  for (const inverso of [false, true]) {
    it("no aplicabilidad acreditada con dos afirmaciones en orden " + (inverso ? "inverso" : "directo"), () => {
      const { entrada, paquete } = crearPaqueteBase();
      const { cobertura, inventario, universo } = seleccionar(paquete, "compromiso-confirmado");
      cobertura.estado = "no-aplicable";
      inventario.estado = "no-aplicable";
      universo.aplicabilidad = "no-aplica";
      const hecho = paquete.baseSintetica.hechos.find(
        (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === cobertura.respaldo.hechoId,
      );
      const afirmaciones = ["cobertura-A", "cobertura-B"].map(ref => ({
        ref, clase: "cobertura", procedencia: hecho.procedencia, ambito: hecho.ambito,
        inventarioId: hecho.hechoId, consulta: inventario.consulta, elementosIds: [],
        respaldoInventario: cobertura.respaldo,
      }));
      paquete.referencias.push(...(inverso ? afirmaciones.reverse() : afirmaciones));
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), compatible);
    });
  }
});

describe("REM05 — Reproducción H4.1–H4.3 Dominio", () => {
  const compatible = { tipo: "compatible-segun-evidencia", recursoId: "C1", bloqueId: "B1" };
  const excluida = { tipo: "fuera-de-alcance", motivo: "modalidad-no-incluida" };
  const contradiccion = { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };
  const sinIdentidad = { tipo: "no-determinable", motivos: ["recurso-sin-acreditar"] };
  const sinConfiguracion = { tipo: "no-determinable", motivos: ["configuracion-desconocida"] };
  const ocupado = { tipo: "impedido", motivo: "uso-incompatible" };

  for (const [caso, modalidad, id, recurso, esperado] of [
    ["karaoke C1", "karaoke", "conc-id", "C1", excluida],
    ["cancha C1", "cancha", "conc-id", "C1", compatible],
    ["karaoke con concesión C2", "karaoke", "conc-id", "C2", sinIdentidad],
    ["cancha con concesión C2", "cancha", "conc-id", "C2", sinIdentidad],
    ["configuración C2", "cancha", "conc-cfg", "C2", sinConfiguracion],
  ] as const) {
    it("H4.1 " + caso, () => {
      const { entrada, paquete } = crearPaqueteBase();
      const identidad = paquete.baseSintetica.hechos.find((h: { hechoId: string }) => h.hechoId === "h-id");
      identidad.datos.modalidad = modalidad;
      paquete.recurso.contenido.modalidad = modalidad;
      const concesion = paquete.baseSintetica.concesiones.find((c: { concesionId: string }) => c.concesionId === id);
      // El ámbito original se comparte con otros testigos del fixture.
      concesion.ambito = { ...concesion.ambito, recursoId: recurso };
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
    });
  }

  it("H4.1 observación de uso fuera del contrato puro", (t) => {
    const { entrada, paquete } = crearPaqueteBase();
    const identidad = paquete.baseSintetica.hechos.find((h: { hechoId: string }) => h.hechoId === "h-id");
    identidad.datos.modalidad = "karaoke";
    paquete.recurso.contenido.modalidad = "karaoke";
    const concesion = paquete.baseSintetica.concesiones.find((c: { concesionId: string }) => c.concesionId === "conc-id");
    concesion.ambito = { ...concesion.ambito, uso: "otro" };
    // Ambito.uso solo admite cancha. D5 asigna el rechazo a Aplicación (H4.4).
    t.diagnostic(JSON.stringify(evaluarDisponibilidadCancha(entrada, paquete)));
  });

  for (const [caso, bloque, efecto, faltantes, esperado] of [
    ["completa", "B1", false, [], compatible],
    ["presente, desconocido", "B1", false, ["desconocido"], null],
    ["presente, acotado separado", "B1", false, ["separado"], null],
    ["ausente, desconocido", "ausente", false, ["desconocido"], sinConfiguracion],
    ["efecto íntegro", "B1", true, [], ocupado],
    ["efecto y límite sobre el hecho", "B1", true, ["pertinente"], null],
    ["efecto y límite ajeno", "B1", true, ["separado"], ocupado],
    ["dos límites en orden directo", "B1", true, ["separado", "pertinente"], null],
    ["dos límites en orden inverso", "B1", true, ["pertinente", "separado"], null],
  ] as const) {
    it("H4.2 " + caso, (t) => {
      const { entrada, paquete } = crearPaqueteBase();
      if (efecto) {
        agregarEfectoSeleccionado(paquete);
        const miembros = ["h-ef-remediacion"];
        paquete.baseSintetica.universos.find((u: { universoId: string }) => u.universoId === "u-conf").miembros = miembros;
        paquete.baseSintetica.hechos.find((h: { hechoId: string }) => h.hechoId === "h-inv-conf").datos.miembros = miembros;
      }
      if (faltantes.length) {
        paquete.configuracion.contenido.cobertura = {
          estado: "parcial",
          faltantes: faltantes.map(faltanteId => {
            const clase = "configuracion" as const;
            if (faltanteId === "desconocido") return { faltanteId, clase, delimitacion: { estado: "desconocida" } };
            return crearFaltanteAcotado(paquete, {
              faltanteId, clase,
              afectados: [{ recursoId: "C1", uso: "cancha", fecha: entrada.fecha, periodo: prep(extremo(15, 0), extremo(16, 0)) }],
              objetivosAfectados: faltanteId === "pertinente" ? [{ tipo: "hecho", id: "h-ef-remediacion" }] : [],
            });
          }),
        };
      }
      const seleccion = { ...entrada, bloque: { ...entrada.bloque, bloqueId: bloque } };
      const resultado = evaluarDisponibilidadCancha(seleccion, paquete);
      t.diagnostic(JSON.stringify(resultado));
      if (esperado) assert.deepEqual(resultado, esperado);
      // B2 impone la categoría; D5 permite acumular motivos pertinentes.
      else assert.equal(resultado.tipo, "no-determinable");
    });
  }

  for (const [caso, esperado] of [
    ["único", compatible], ["ID duplicado", contradiccion],
    ["misma clave y miembros iguales", null], ["misma clave y miembros incompatibles", contradiccion],
    ["otro ámbito", compatible], ["otra consulta en el otro ámbito", compatible],
  ] as const) {
    it("H4.3 " + caso, (t) => {
      // El universo original enumera un hecho real del fixture. El segundo
      // puede omitirlo sin introducir una referencia a un hecho inexistente.
      const { entrada, paquete } = prepararC2Independiente();
      const original = paquete.baseSintetica.universos.find((u: { universoId: string }) => u.universoId === "u-conf");
      assert.deepEqual(original.miembros, ["h-ef-c2"]);
      if (caso !== "único") {
        const segundo = structuredClone(original);
        if (caso !== "ID duplicado") segundo.universoId = "u-adicional";
        if (caso === "misma clave y miembros incompatibles") segundo.miembros = [];
        if (caso === "otro ámbito" || caso === "otra consulta en el otro ámbito") {
          segundo.ambito.recursoId = "C2";
          segundo.miembros = [];
        }
        if (caso === "otra consulta en el otro ámbito") segundo.consulta = "compromiso-externo";
        paquete.baseSintetica.universos.push(segundo);
      }
      const resultado = evaluarDisponibilidadCancha(entrada, paquete);
      t.diagnostic(JSON.stringify(resultado));
      if (esperado) assert.deepEqual(resultado, esperado);
      else assert.equal(resultado.tipo, "no-determinable"); // B1.5 exige un único universo pertinente.
    });
  }
});

describe("REM05 complementaria — orden de universos", () => {
  for (const coinciden of [true, false]) {
    it("misma clave en ambos órdenes, miembros " + (coinciden ? "iguales" : "distintos"), () => {
      const { entrada, paquete } = prepararC2Independiente();
      const universos: UniversoSintetico<PeriodoPreparado>[] = paquete.baseSintetica.universos;
      const original = universos.find(u => u.universoId === "u-conf");
      assert.ok(original);
      const segundo = { ...original, universoId: "u-alternativo", miembros: coinciden ? original.miembros : [] };
      const esperado = { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };
      for (const orden of [[segundo, ...universos], [...universos, segundo]]) {
        const baseSintetica = { ...paquete.baseSintetica, universos: orden };
        assert.deepEqual(evaluarDisponibilidadCancha(entrada, { ...paquete, baseSintetica }), esperado);
      }
    });
  }
});

describe("REM05 B1.2 — cobertura temporal del hecho de identidad", () => {
  function prepararKaraoke() {
    const { entrada, paquete } = crearPaqueteBase();
    const identidad = paquete.baseSintetica.hechos.find((h: { hechoId: string }) => h.hechoId === "h-id");
    assert.ok(identidad && identidad.datos.clase === "identidad");
    identidad.datos.modalidad = "karaoke";
    paquete.recurso.contenido.modalidad = "karaoke";
    return { entrada, paquete, identidad };
  }

  it("identidad karaoke con período acreditado", () => {
    const { entrada, paquete } = prepararKaraoke();
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), {
      tipo: "fuera-de-alcance", motivo: "modalidad-no-incluida",
    });
  });

  it("identidad karaoke con hecho fuera del período seleccionado", () => {
    const { entrada, paquete, identidad } = prepararKaraoke();
    const control = structuredClone({ entrada, paquete });
    const ambitoInicial = identidad.ambito;
    const periodoTardio = prep(extremo(15, 0), extremo(16, 0));
    identidad.ambito = { ...ambitoInicial, periodo: periodoTardio };

    // Reponer solo ese campo en una copia debe recuperar el control completo.
    assert.notStrictEqual(identidad.ambito, ambitoInicial);
    const copia = structuredClone({ entrada, paquete });
    const hechoCopiado = copia.paquete.baseSintetica.hechos.find((h: { hechoId: string }) => h.hechoId === "h-id");
    hechoCopiado.ambito.periodo = structuredClone(ambitoInicial.periodo);
    assert.deepEqual(copia, control);

    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), {
      tipo: "no-determinable", motivos: ["recurso-sin-acreditar"],
    });
  });
});

describe("REM06 — Reproducción en Dominio", () => {
  const compatible = { tipo: "compatible-segun-evidencia", recursoId: "C1", bloqueId: "B1" };

  function prepararIdentidadKaraoke() {
    const { entrada, paquete } = structuredClone(crearPaqueteBase());
    const hechos: readonly HechoSintetico<PeriodoPreparado>[] = paquete.baseSintetica.hechos;
    const identidad = hechos.find(hecho => hecho.hechoId === "h-id");
    assert.ok(identidad?.datos.clase === "identidad");
    Object.assign(identidad.datos, { modalidad: "karaoke" });
    Object.assign(paquete.recurso.contenido, { modalidad: "karaoke" });
    return { entrada, paquete, identidad };
  }

  it("H5.1/H5.2 control: identidad concordante y acreditada de karaoke", () => {
    const { entrada, paquete } = prepararIdentidadKaraoke();
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), {
      tipo: "fuera-de-alcance", motivo: "modalidad-no-incluida",
    });
  });

  it("H5.1: el ámbito C2 del hecho y la concesión no acredita la identidad C1", t => {
    const { entrada, paquete, identidad } = prepararIdentidadKaraoke();
    const concesiones: readonly ConcesionSintetica<PeriodoPreparado>[] = paquete.baseSintetica.concesiones;
    const concesion = concesiones.find(candidata => candidata.concesionId === "conc-id");
    assert.ok(concesion);
    // B1.2–B1.3: ambos declaran C2 sin modificar los ámbitos de las referencias.
    Object.assign(identidad, { ambito: { ...identidad.ambito, recursoId: "C2" } });
    Object.assign(concesion, { ambito: { ...concesion.ambito, recursoId: "C2" } });

    const resultado = evaluarDisponibilidadCancha(entrada, paquete);
    t.diagnostic(JSON.stringify(resultado));
    assert.equal(resultado.tipo, "no-determinable");
  });

  it("H5.2: la acreditación de identidad fuera del corte impide decidir modalidad", t => {
    const { entrada, paquete } = prepararIdentidadKaraoke();
    const referencias: readonly ReferenciaResuelta<PeriodoPreparado>[] = paquete.referencias;
    const acreditacion = referencias.find(referencia => referencia.ref === paquete.recurso.respaldo.acreditacionRef);
    assert.ok(acreditacion?.clase === "acreditacion");
    // B1.4/B1.8 y D4: el corte de la fuente permanece en r1.
    Object.assign(acreditacion, { procedencia: { ...acreditacion.procedencia, revision: "r2" } });

    const resultado = evaluarDisponibilidadCancha(entrada, paquete);
    t.diagnostic(JSON.stringify(resultado));
    assert.deepEqual(resultado, { tipo: "no-determinable", motivos: ["vision-no-coherente"] });
  });

  it("H5.3 control: ámbito espacial C1 con asignaciones C1–C2 acreditadas", () => {
    const { entrada, paquete } = structuredClone(prepararC2Independiente());
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), compatible);
  });

  it("H5.3: el ámbito exterior C2 contradice la asignación seleccionada C1", t => {
    const { entrada, paquete } = structuredClone(prepararC2Independiente());
    const espacial = paquete.espacial.contenido;
    // D2 y diseño §4: el ámbito declarado debe corresponder a la selección.
    espacial.ambito = { ...espacial.ambito, recursoId: "C2" };

    const resultado = evaluarDisponibilidadCancha(entrada, paquete);
    t.diagnostic(JSON.stringify(resultado));
    assert.equal(resultado.tipo, "no-determinable");
  });

  it("H5.4 control: respaldo exterior e inventarios de ocupaciones acreditados", () => {
    const { entrada, paquete } = structuredClone(crearPaqueteBase());
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), compatible);
  });

  it("H5.4: los inventarios de clase no acreditan un respaldo exterior colgante", t => {
    const { entrada, paquete } = structuredClone(crearPaqueteBase());
    // D3 y B1.1: el respaldo exterior debe resolver su propio hecho de inventario.
    paquete.ocupaciones.respaldo = { ...paquete.ocupaciones.respaldo, hechoId: "h-inexistente" };

    const resultado = evaluarDisponibilidadCancha(entrada, paquete);
    t.diagnostic(JSON.stringify(resultado));
    assert.equal(resultado.tipo, "no-determinable");
  });

  it("H5.4 precedencia: el respaldo exterior colgante no invalida un impedimento concluyente", () => {
    const { entrada, paquete } = structuredClone(prepararFaltanteAcreditado());
    const esperado = { tipo: "impedido", motivo: "uso-incompatible" };
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);

    paquete.ocupaciones.respaldo = { ...paquete.ocupaciones.respaldo, hechoId: "h-inexistente" };
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
  });

  it("H5.4 precedencia: la contradicción de un efecto prevalece sobre el respaldo exterior colgante", () => {
    const { entrada, paquete } = structuredClone(prepararFaltanteAcreditado());
    paquete.ocupaciones.contenido.efectos.push({
      estado: "contradictoria", referencias: ["ref-i-remediacion"],
    });
    const esperado = { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);

    paquete.ocupaciones.respaldo = { ...paquete.ocupaciones.respaldo, hechoId: "h-inexistente" };
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
  });
});

describe("REM07 — Reproducción en Dominio", () => {
  const compatible = { tipo: "compatible-segun-evidencia", recursoId: "C1", bloqueId: "B1" };
  const excluida = { tipo: "fuera-de-alcance", motivo: "modalidad-no-incluida" };
  const contradiccion = { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };
  const impedido = { tipo: "impedido", motivo: "uso-incompatible" };

  function prepararIdentidadConAcreditacion() {
    const { entrada, paquete } = structuredClone(crearPaqueteBase());
    const hechos: readonly HechoSintetico<PeriodoPreparado>[] = paquete.baseSintetica.hechos;
    const hecho = hechos.find(candidato => candidato.hechoId === "h-id");
    assert.ok(hecho?.datos.clase === "identidad");
    Object.assign(hecho.datos, { modalidad: "karaoke" });
    Object.assign(paquete.recurso.contenido, { modalidad: "karaoke" });
    const referencias: readonly ReferenciaResuelta<PeriodoPreparado>[] = paquete.referencias;
    const acreditacion = referencias.find(referencia => referencia.ref === paquete.recurso.respaldo.acreditacionRef);
    assert.ok(acreditacion?.clase === "acreditacion");
    assert.equal(acreditacion.ambito.recursoId, entrada.recursoId);
    return { entrada, paquete, acreditacion };
  }

  it("H6.1 control: la referencia en ámbito C1 acredita la identidad de karaoke", () => {
    const { entrada, paquete } = prepararIdentidadConAcreditacion();
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), excluida);
  });

  it("H6.1: la referencia de acreditación en ámbito C2 no acredita la identidad C1", t => {
    const { entrada, paquete, acreditacion } = prepararIdentidadConAcreditacion();
    // B1.2–B1.3 y D5: un ámbito discordante en el respaldo impide decidir modalidad.
    Object.assign(acreditacion, { ambito: { ...acreditacion.ambito, recursoId: "C2" } });
    const resultado = evaluarDisponibilidadCancha(entrada, paquete);
    t.diagnostic(JSON.stringify(resultado));
    assert.deepEqual(resultado, contradiccion);
  });

  function prepararUniversoDeRelaciones() {
    const { entrada, paquete } = structuredClone(prepararC2Independiente());
    const universos: readonly UniversoSintetico<PeriodoPreparado>[] = paquete.baseSintetica.universos;
    const universo = universos.find(candidato => candidato.consulta === "relaciones");
    assert.ok(universo);
    assert.equal(universo.aplicabilidad, "aplica");
    assert.ok(universo.miembros.length > 0);
    const hechos: readonly HechoSintetico<PeriodoPreparado>[] = paquete.baseSintetica.hechos;
    const inventario = hechos.find(hecho =>
      hecho.datos.clase === "inventario" && hecho.datos.universoRef === universo.universoId,
    );
    assert.ok(inventario?.datos.clase === "inventario");
    assert.equal(inventario.datos.estado, "enumerado");
    assert.deepEqual(inventario.datos.miembros, universo.miembros);
    return { entrada, paquete, universo };
  }

  it("H6.2 control: universo aplicable con inventario y proyección de relaciones concordantes", () => {
    const { entrada, paquete } = prepararUniversoDeRelaciones();
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), compatible);
  });

  it("H6.2: un universo no aplicable con inventario enumerado y miembros impide la compatibilidad", t => {
    const { entrada, paquete, universo } = prepararUniversoDeRelaciones();
    // B1.5 y B4.4: la aplicabilidad del universo debe concordar con el inventario.
    Object.assign(universo, { aplicabilidad: "no-aplica" });
    const resultado = evaluarDisponibilidadCancha(entrada, paquete);
    t.diagnostic(JSON.stringify(resultado));
    assert.deepEqual(resultado, contradiccion);
  });

  function prepararEfectoConCoberturaCompleta() {
    const { entrada, paquete } = structuredClone(prepararFaltanteAcreditado());
    const cobertura = crearPaqueteBase().paquete.ocupaciones.contenido.cobertura["tiempo-operativo"];
    assert.equal(cobertura.estado, "completa");
    paquete.ocupaciones.contenido.cobertura["tiempo-operativo"] = structuredClone(cobertura);
    return { entrada, paquete };
  }

  it("H6.3 control: el efecto C1 con evidencia espacial y cobertura completas es concluyente", () => {
    const { entrada, paquete } = prepararEfectoConCoberturaCompleta();
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), impedido);
  });

  it("H6.3: la evidencia espacial desconocida no permite demostrar la ajenidad del faltante", t => {
    const { entrada, paquete } = prepararEfectoConCoberturaCompleta();
    // B2.1–B2.4: sin ámbito u objetivos acreditados no se puede excluir que
    // el faltante afecte la selección o el fundamento del efecto C1.
    // D5, pasos 11–12: la cobertura espacial insuficiente impide concluir.
    paquete.espacial = { estado: "desconocida", causa: "ausente" };
    const resultado = evaluarDisponibilidadCancha(entrada, paquete);
    t.diagnostic(JSON.stringify(resultado));
    assert.deepEqual(resultado, {
      tipo: "no-determinable", motivos: ["evidencia-espacial-insuficiente"],
    });
  });

  it("H6.3 control de precedencia: un faltante C2 acreditado como ajeno conserva el impedimento C1", () => {
    const { entrada, paquete } = structuredClone(prepararFaltanteAcreditado());
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), impedido);
  });

  it("H6.3 control temporal: el faltante ajeno por horario conserva el impedimento sin prueba de independencia", () => {
    const { entrada, paquete } = structuredClone(crearPaqueteBase());
    agregarEfectoSeleccionado(paquete);
    const faltante = crearFaltanteAcotado(paquete, {
      faltanteId: "f-rem07-separado",
      clase: "tiempo-operativo",
      afectados: [{
        recursoId: "C1",
        uso: "cancha",
        fecha: entrada.fecha,
        periodo: prep(extremo(15, 0), extremo(16, 0)),
      }],
      objetivosAfectados: [],
    });
    paquete.ocupaciones.contenido.cobertura["tiempo-operativo"] = {
      estado: "parcial", faltantes: [faltante],
    };
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), impedido);
  });

  it("H6.3 correctivo: alcance ausente con evidencia espacial conocida", () => {
    const { entrada, paquete } = prepararEfectoConCoberturaCompleta();
    const alcanceIndex = paquete.referencias.findIndex(
      (ref: ReferenciaResuelta<PeriodoPreparado>) => ref.ref === "ref-alcance-c1-c2",
    );
    assert.ok(alcanceIndex >= 0);
    assert.equal(paquete.espacial.estado, "conocida");
    paquete.referencias.splice(alcanceIndex, 1);

    verificarAmbosOrdenes({ entrada, paquete }, insuficienciaEspacial);
  });

  const insuficienciaEspacial = {
    tipo: "no-determinable", motivos: ["evidencia-espacial-insuficiente"],
  };

  function verificarAmbosOrdenes(
    { entrada, paquete }: ReturnType<typeof prepararEfectoConCoberturaCompleta>,
    esperado: unknown,
  ) {
    const efectos = paquete.ocupaciones.contenido.efectos;
    assert.equal(efectos.length, 2);
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado, "orden original");
    efectos.reverse();
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado, "orden inverso");
  }

  it("H6.3 correctivo: independencia acreditada conserva el impedimento", () => {
    verificarAmbosOrdenes(prepararEfectoConCoberturaCompleta(), impedido);
  });

  it("H6.3 correctivo: cruce con evidencia espacial desconocida", () => {
    const fixture = prepararEfectoConCoberturaCompleta();
    fixture.paquete.espacial = { estado: "desconocida", causa: "ausente" };
    verificarAmbosOrdenes(fixture, insuficienciaEspacial);
  });

  it("H6.3 correctivo: un cruce con unidades compartidas queda fuera del alcance", () => {
    const fixture = prepararC2Independiente(["u1", "u2"]);
    agregarEfectoSeleccionado(fixture.paquete);
    verificarAmbosOrdenes(fixture, {
      tipo: "no-determinable", motivos: ["dependencia-fuera-del-alcance"],
    });
  });

  it("H6.3 correctivo: efecto C2 separado en el tiempo con evidencia espacial desconocida", () => {
    const fixture = prepararEfectoConCoberturaCompleta();
    const { paquete } = fixture;
    const efectoC2 = paquete.ocupaciones.contenido.efectos.find(
      (efecto: { contenido: { efectoId: string } }) => efecto.contenido.efectoId === "ef-c2",
    );
    const hechos: readonly HechoSintetico<PeriodoPreparado>[] = paquete.baseSintetica.hechos;
    const hechoC2 = hechos.find(hecho => hecho.hechoId === "h-ef-c2");
    assert.ok(efectoC2 && hechoC2?.datos.clase === "efecto");
    const periodoSeparado = prep(extremo(15, 0), extremo(16, 0));
    Object.assign(hechoC2.datos, { periodo: periodoSeparado });
    efectoC2.contenido.periodo = periodoSeparado;
    paquete.espacial = { estado: "desconocida", causa: "ausente" };
    verificarAmbosOrdenes(fixture, impedido);
  });

  it("H6.3 correctivo: faltante C2 acreditado como ajeno conserva el impedimento", () => {
    verificarAmbosOrdenes(prepararFaltanteAcreditado(), impedido);
  });

  it("H6.3 correctivo: la contradicción pertinente prevalece sobre el impedimento", () => {
    const fixture = prepararEfectoConCoberturaCompleta();
    const referencias: readonly ReferenciaResuelta<PeriodoPreparado>[] = fixture.paquete.referencias;
    const alcance = referencias.find(ref => ref.ref === "ref-alcance-c1-c2");
    assert.ok(alcance?.clase === "alcance");
    Object.assign(alcance, { hechosEspaciales: ["h-esp-c1", "h-esp-c1"] });
    verificarAmbosOrdenes(fixture, contradiccion);
  });

  it("H6.3 correctivo: evidencia espacial desconocida sin efecto de otro recurso", () => {
    const { entrada, paquete } = crearPaqueteBase();
    agregarEfectoSeleccionado(paquete);
    paquete.espacial = { estado: "desconocida", causa: "ausente" };
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), impedido);
  });
});

describe("REM08 H7.1 — Precedencia de evidencia de ocupación", () => {
  const impedido = { tipo: "impedido", motivo: "uso-incompatible" };
  const insuficiente = {
    tipo: "no-determinable", motivos: ["cobertura-de-ocupaciones-insuficiente"],
  };
  const desconocido = { estado: "desconocida", causa: "ausente" } as const;

  function conEfectoC1() {
    const fixture = crearPaqueteBase();
    const { paquete } = fixture;
    agregarEfectoSeleccionado(paquete, "rem08");

    // B3/D3: reflejar el efecto C1 en el inventario y su universo, sin alterar el corte.
    const universo = paquete.baseSintetica.universos.find(
      (u: UniversoSintetico<PeriodoPreparado>) => u.universoId === "u-conf",
    );
    const inventario = paquete.baseSintetica.hechos.find(
      (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-inv-conf",
    );
    assert.ok(universo && inventario?.datos.clase === "inventario");
    Object.assign(universo, { miembros: ["h-ef-rem08"] });
    Object.assign(inventario.datos, { miembros: ["h-ef-rem08"] });
    return fixture;
  }

  function evaluarAmbosOrdenes({ entrada, paquete }: ReturnType<typeof conEfectoC1>) {
    const efectos = paquete.ocupaciones.contenido.efectos;
    assert.ok(efectos.length > 1);
    const directo = evaluarDisponibilidadCancha(entrada, paquete);
    efectos.reverse();
    const inverso = evaluarDisponibilidadCancha(entrada, paquete);
    assert.deepEqual(inverso, directo, "resultado completo en ambos órdenes de efectos");
    return { directo, inverso };
  }

  it("Grupo A — D5 paso 11: el efecto acreditado C1 basta por sí solo", () => {
    const { entrada, paquete } = conEfectoC1();
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), impedido);
  });

  it("Grupo A — B2/D3: un efecto desconocido sin candidato produce insuficiencia", () => {
    const { entrada, paquete } = crearPaqueteBase();
    paquete.ocupaciones.contenido.efectos.push(desconocido);
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), insuficiente);
  });

  it("Grupo B — B2/D5: un efecto desconocido pertinente impide concluir sobre C1", t => {
    const fixture = conEfectoC1();
    // Única variación: añadir un efecto sin ámbito acreditado. B2 lo considera pertinente.
    fixture.paquete.ocupaciones.contenido.efectos.push(desconocido);
    const { directo, inverso } = evaluarAmbosOrdenes(fixture);
    t.diagnostic(JSON.stringify({ esperado: insuficiente, directo, inverso }));
    assert.deepEqual(directo, insuficiente);
  });

  it("Grupo A — B2/D5: un faltante acotado y separado en el tiempo conserva el impedimento", () => {
    const { entrada, paquete } = conEfectoC1();
    // Cambia solo la cobertura de tiempo operativo, con testigo del ámbito y los objetivos.
    const faltante = crearFaltanteAcotado(paquete, {
      faltanteId: "f-rem08-separado",
      clase: "tiempo-operativo",
      afectados: [{
        recursoId: "C1",
        uso: "cancha",
        fecha: entrada.fecha,
        periodo: prep(extremo(15, 0), extremo(16, 0)),
      }],
      objetivosAfectados: [],
    });
    paquete.ocupaciones.contenido.cobertura["tiempo-operativo"] = {
      estado: "parcial", faltantes: [faltante],
    };
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), impedido);
  });

  it("Grupo A — D5 paso 10: la contradicción sobre el fundamento C1 prevalece", () => {
    const fixture = conEfectoC1();
    // La referencia existente identifica el fundamento del candidato, no un conflicto ajeno.
    fixture.paquete.ocupaciones.contenido.efectos.push(
      desconocido,
      { estado: "contradictoria", referencias: ["ref-i-rem08"] },
    );
    assert.deepEqual(evaluarAmbosOrdenes(fixture).directo, {
      tipo: "no-determinable", motivos: ["evidencia-contradictoria"],
    });
  });
});

describe("REM09 — B4 unidades repetidas en Dominio", () => {
  const compatible = { tipo: "compatible-segun-evidencia", recursoId: "C1", bloqueId: "B1" };
  const contradictoria = { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };
  const dependenciaCompartida = { tipo: "no-determinable", motivos: ["dependencia-fuera-del-alcance"] };

  function congelar(valor: unknown): void {
    if (valor === null || typeof valor !== "object" || Object.isFrozen(valor)) return;
    Object.freeze(valor);
    for (const clave of Reflect.ownKeys(valor)) congelar(Reflect.get(valor, clave));
  }

  for (const [caso, unidadesC1, unidadesC2, esperado] of [
    ["control válido con unidades disjuntas", ["u1"], ["u2"], compatible],
    ["duplicado dentro de C1", ["u1", "u1"], ["u2"], contradictoria],
    ["duplicado dentro de C2", ["u1"], ["u2", "u2"], contradictoria],
    ["duplicados dentro de ambas asignaciones", ["u1", "u1"], ["u2", "u2"], contradictoria],
    ["control con una unidad compartida entre C1 y C2", ["u1"], ["u1"], dependenciaCompartida],
  ] as const) {
    it(caso, t => {
      function evaluarSinMutar(invertir: boolean) {
        const { entrada, paquete } = prepararC2Independiente([...unidadesC2]);
        const seleccionado = paquete.baseSintetica.hechos.find(
          (hecho: HechoSintetico<PeriodoPreparado>) => hecho.hechoId === "h-esp-c1",
        );
        assert.ok(seleccionado?.datos.clase === "espacio");
        Object.assign(seleccionado.datos, { unidadesUso: [...unidadesC1] });

        const alcance = paquete.referencias.find(
          (referencia: { ref: string }) => referencia.ref === "ref-alcance-c1-c2",
        );
        assert.ok(alcance?.clase === "alcance");
        if (invertir) alcance.hechosEspaciales.reverse();

        congelar(entrada);
        congelar(paquete);
        return evaluarDisponibilidadCancha(entrada, paquete);
      }

      const directo = evaluarSinMutar(false);
      const inverso = evaluarSinMutar(true);

      t.diagnostic(JSON.stringify({ esperado, directo, inverso }));
      assert.deepEqual(inverso, directo, "resultado completo en ambos órdenes de la pareja");
      assert.deepEqual(directo, esperado);
    });
  }
});

it("REM09 — D5: la contradicción B4 prevalece sobre un impedimento acreditado", () => {
  const { entrada, paquete } = prepararC2Independiente();
  agregarEfectoSeleccionado(paquete, "rem09");
  const universo = paquete.baseSintetica.universos.find(
    (u: UniversoSintetico<PeriodoPreparado>) => u.universoId === "u-conf",
  );
  const inventario = paquete.baseSintetica.hechos.find(
    (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-inv-conf",
  );
  assert.ok(universo && inventario?.datos.clase === "inventario");
  Object.assign(universo, { miembros: [...universo.miembros, "h-ef-rem09"] });
  Object.assign(inventario.datos, { miembros: [...inventario.datos.miembros, "h-ef-rem09"] });
  assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), {
    tipo: "impedido", motivo: "uso-incompatible",
  });

  const asignacion = paquete.baseSintetica.hechos.find(
    (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-esp-c2",
  );
  assert.ok(asignacion?.datos.clase === "espacio");
  Object.assign(asignacion.datos, { unidadesUso: ["u2", "u2"] });

  const esperado = { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };
  assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
  paquete.ocupaciones.contenido.efectos.reverse();
  assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), esperado);
});

describe("REM10 — D2 inventario de relaciones vacío en Dominio", () => {
  const compatible = { tipo: "compatible-segun-evidencia", recursoId: "C1", bloqueId: "B1" };
  const contradiccion = { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };

  function congelar(valor: unknown): void {
    if (valor === null || typeof valor !== "object" || Object.isFrozen(valor)) return;
    Object.freeze(valor);
    for (const clave of Reflect.ownKeys(valor)) congelar(Reflect.get(valor, clave));
  }

  for (const [variante, unidades, esperado] of [
    ["control con una unidad", ["u1"], compatible],
    ["duplicado simple", ["u1", "u1"], contradiccion],
    ["duplicado no adyacente", ["u1", "u2", "u1"], contradiccion],
    ["control con varias unidades únicas", ["u1", "u2"], compatible],
  ] as const) {
    it(variante, t => {
      const { entrada, paquete } = crearPaqueteBase();
      assert.equal(paquete.espacial.estado, "conocida");
      assert.equal(paquete.espacial.contenido.coberturaRelaciones.estado, "completa");
      assert.deepEqual(paquete.espacial.contenido.relaciones, []);
      const seleccionado = paquete.baseSintetica.hechos.find(
        (hecho: HechoSintetico<PeriodoPreparado>) => hecho.hechoId === "h-esp-c1",
      );
      assert.ok(seleccionado?.datos.clase === "espacio");
      Object.assign(seleccionado.datos, { unidadesUso: [...unidades] });

      congelar(entrada);
      congelar(paquete);
      const observado = evaluarDisponibilidadCancha(entrada, paquete);
      t.diagnostic(JSON.stringify({ esperado, observado }));
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), observado);
      assert.deepEqual(observado, esperado);
    });
  }
});

const bloqueNoConfiguradoRem11 = { tipo: "impedido", motivo: "bloque-no-configurado" };
const ausenciaNoConcluyenteRem11 = {
  tipo: "no-determinable", motivos: ["configuracion-desconocida"],
};

export const casosBloqueAusenteRem11 = [
  ["A — control sin efectos desconocidos", 0, bloqueNoConfiguradoRem11],
  ["B — un efecto desconocido sin ámbito", 1, ausenciaNoConcluyenteRem11],
  ["C — dos efectos desconocidos sin ámbito", 2, ausenciaNoConcluyenteRem11],
  ["D — efecto acreditado temporalmente ajeno", "ajeno", bloqueNoConfiguradoRem11],
] as const;

export function prepararBloqueAusenteRem11(
  efectos: (typeof casosBloqueAusenteRem11)[number][1],
) {
  const { entrada, paquete } = crearPaqueteBase();
  Object.assign(entrada.bloque, { bloqueId: "B_AUSENTE" });

  if (efectos === "ajeno") {
    agregarEfectoSeleccionado(paquete, "rem11-ajeno");
    const periodo = prep(extremo(10, 30), extremo(11, 0));
    const efecto = paquete.ocupaciones.contenido.efectos[0];
    const hecho = paquete.baseSintetica.hechos.find(
      (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-ef-rem11-ajeno",
    );
    const universo = paquete.baseSintetica.universos.find(
      (u: UniversoSintetico<PeriodoPreparado>) => u.universoId === "u-conf",
    );
    const inventario = paquete.baseSintetica.hechos.find(
      (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-inv-conf",
    );
    assert.ok(efecto?.estado === "conocida" && hecho?.datos.clase === "efecto");
    assert.ok(universo && inventario?.datos.clase === "inventario");
    Object.assign(efecto.contenido, { periodo });
    Object.assign(hecho.datos, { periodo });
    Object.assign(universo, { miembros: [hecho.hechoId] });
    Object.assign(inventario.datos, { miembros: [hecho.hechoId] });
  } else {
    for (let i = 0; i < efectos; i++) {
      paquete.ocupaciones.contenido.efectos.push({ estado: "desconocida", causa: "ausente" });
    }
  }

  return { entrada, paquete };
}

describe("REM11 — B2 bloque ausente en Dominio", () => {
  function congelar(valor: unknown): void {
    if (valor === null || typeof valor !== "object" || Object.isFrozen(valor)) return;
    Object.freeze(valor);
    for (const clave of Reflect.ownKeys(valor)) congelar(Reflect.get(valor, clave));
  }

  for (const [variante, efectos, esperado] of casosBloqueAusenteRem11) {
    it(variante, t => {
      const { entrada, paquete } = prepararBloqueAusenteRem11(efectos);
      assert.equal(paquete.configuracion.contenido.cobertura.estado, "completa");
      congelar(entrada);
      congelar(paquete);

      if (efectos === "ajeno") {
        const entradaConBloque = { ...entrada, bloque: { ...entrada.bloque, bloqueId: "B1" } };
        congelar(entradaConBloque);
        assert.deepEqual(evaluarDisponibilidadCancha(entradaConBloque, paquete), {
          tipo: "compatible-segun-evidencia", recursoId: "C1", bloqueId: "B1",
        });
      }

      const observado = evaluarDisponibilidadCancha(entrada, paquete);
      t.diagnostic(JSON.stringify({ esperado, observado }));
      assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), observado);
      assert.deepEqual(observado, esperado);
    });
  }
});

const contradiccionEnFundamentoRem12 = { tipo: "no-determinable", motivos: ["evidencia-contradictoria"] };

export const casosBloqueAusenteRem12 = [
  ["A — ausencia acreditada", null, "sin-desconocido", bloqueNoConfiguradoRem11],
  ["B — contradicción de cobertura", "ref-fund-bloques", "sin-desconocido", contradiccionEnFundamentoRem12],
  ["B — contradicción de acreditación", "ref-a-inv", "sin-desconocido", contradiccionEnFundamentoRem12],
  ["C — cobertura antes del desconocido", "ref-fund-bloques", "después", contradiccionEnFundamentoRem12],
  ["C — acreditación antes del desconocido", "ref-a-inv", "después", contradiccionEnFundamentoRem12],
  ["D — desconocido antes de cobertura", "ref-fund-bloques", "antes", contradiccionEnFundamentoRem12],
  ["D — desconocido antes de acreditación", "ref-a-inv", "antes", contradiccionEnFundamentoRem12],
  ["E — solo desconocido sin ámbito", null, "después", ausenciaNoConcluyenteRem11],
] as const;

export function prepararBloqueAusenteRem12(
  referencia: (typeof casosBloqueAusenteRem12)[number][1],
  desconocido: (typeof casosBloqueAusenteRem12)[number][2],
) {
  const { entrada, paquete } = prepararBloqueAusenteRem11(desconocido === "sin-desconocido" ? 0 : 1);
  const cobertura = paquete.configuracion.contenido.cobertura;
  assert.ok(cobertura.estado === "completa");
  const afirmacion = paquete.referencias.find(
    (ref: ReferenciaResuelta<PeriodoPreparado>) => ref.ref === cobertura.fundamentoRef,
  );
  assert.ok(afirmacion?.clase === "cobertura" && afirmacion.respaldoInventario);
  assert.equal(afirmacion.consulta, "bloques");
  assert.deepEqual(afirmacion.elementosIds, ["B1"]);
  assert.equal(entrada.bloque.bloqueId, "B_AUSENTE");
  const { acreditacionRef } = afirmacion.respaldoInventario;
  const acreditacion = paquete.referencias.find(
    (ref: ReferenciaResuelta<PeriodoPreparado>) => ref.ref === acreditacionRef,
  );
  assert.ok(acreditacion?.clase === "acreditacion");
  assert.equal(acreditacion.hechoId, afirmacion.inventarioId);

  if (referencia !== null) {
    // B2/B3.4: la referencia de cobertura y la acreditación de su inventario pertenecen a F(i).
    assert.ok(referencia === afirmacion.ref || referencia === acreditacion.ref);
    const efecto = { estado: "contradictoria", referencias: [referencia] } as const;
    const efectos = paquete.ocupaciones.contenido.efectos;
    if (desconocido === "antes") efectos.push(efecto);
    else efectos.unshift(efecto);
  }
  return { entrada, paquete };
}

describe("REM12 — B2/B3.4 bloque ausente en Dominio", () => {
  function congelar(valor: unknown): void {
    if (valor === null || typeof valor !== "object" || Object.isFrozen(valor)) return;
    Object.freeze(valor);
    for (const clave of Reflect.ownKeys(valor)) congelar(Reflect.get(valor, clave));
  }

  for (const [variante, referencia, desconocido, esperado] of casosBloqueAusenteRem12) {
    it(variante, t => {
      const { entrada, paquete } = prepararBloqueAusenteRem12(referencia, desconocido);
      const antes = JSON.stringify({ entrada, paquete });
      congelar(entrada);
      congelar(paquete);

      const observado = evaluarDisponibilidadCancha(entrada, paquete);
      const repetido = evaluarDisponibilidadCancha(entrada, paquete);

      t.diagnostic(JSON.stringify({ referencia, esperado, observado, repetido }));
      assert.deepEqual(repetido, observado);
      assert.equal(JSON.stringify({ entrada, paquete }), antes);
      assert.deepEqual(observado, esperado);
    });
  }
});

describe("REM12 — control adicional de ajenidad acreditada en Dominio", () => {
  function prepararContradiccionC2(independiente: boolean) {
    const base = independiente ? prepararC2Independiente() : crearPaqueteBase();
    const { entrada, paquete } = base;
    Object.assign(entrada.bloque, { bloqueId: "B_AUSENTE" });
    const procExt = {
      naturaleza: "sintetica" as const,
      conjuntoId: "conj-1",
      visionId: "vis-1",
      fuenteId: "fuente-ajena-rem12",
      revision: "r1",
    };
    const periodoC2 = prep(extremo(9, 0), extremo(10, 30));
    const ambitoC2 = {
      recursoId: "C2",
      uso: "cancha" as const,
      fecha: { anio: 2026, mes: 11, dia: 18 },
      periodo: periodoC2,
    };
    paquete.baseSintetica.corte.versiones.push({ fuenteId: "fuente-ajena-rem12", revision: "r1" });
    if (paquete.coherencia.estado === "acreditada") {
      paquete.coherencia.revisiones.push({ fuenteId: "fuente-ajena-rem12", revision: "r1" });
    }
    paquete.baseSintetica.hechos.push({
      hechoId: "h-ef-c2-ajeno",
      procedencia: procExt,
      ambito: ambitoC2,
      emisorId: "emisor-ext",
      vigencia: { estado: "vigente", periodo: periodoC2 },
      datos: {
        clase: "efecto",
        efectoId: "ef-c2-ajeno",
        claseEfecto: "compromiso-externo",
        recursoAfectadoId: "C2",
        periodo: periodoC2,
      },
    });
    paquete.referencias.push({
      ref: "ref-incomp-c2-ajeno",
      clase: "incompatibilidad",
      hechoId: "h-ef-c2-ajeno",
      efectoId: "ef-c2-ajeno",
      ambito: ambitoC2,
      procedencia: procExt,
    });
    paquete.ocupaciones.contenido.efectos.push({
      estado: "contradictoria",
      referencias: ["ref-incomp-c2-ajeno"],
    });
    return { entrada, paquete };
  }

  it("excluye contradicción con ajenidad espacial y fuente independiente acreditadas", () => {
    const { entrada, paquete } = prepararContradiccionC2(true);
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), bloqueNoConfiguradoRem11);
  });

  it("mantiene contradicción pertinente cuando otro recurso no acredita independencia espacial", () => {
    const { entrada, paquete } = prepararContradiccionC2(false);
    assert.deepEqual(evaluarDisponibilidadCancha(entrada, paquete), contradiccionEnFundamentoRem12);
  });
});

describe("BLQ-2 — Validación puntual de corte y contradicciones de ocupaciones en Etapas 8 y 10", () => {
  function congelarProfundo(valor: unknown): void {
    if (valor === null || typeof valor !== "object" || Object.isFrozen(valor)) return;
    Object.freeze(valor);
    for (const clave of Reflect.ownKeys(valor)) {
      congelarProfundo(Reflect.get(valor, clave));
    }
  }

  function verificarEvaluacionPura(
    entrada: EntradaEvaluacionCancha,
    paquete: PaqueteEvidencias<PeriodoPreparado>,
    esperado: ReturnType<typeof evaluarDisponibilidadCancha>,
  ): void {
    const antes = JSON.stringify({ entrada, paquete });
    congelarProfundo(entrada);
    congelarProfundo(paquete);

    const observado = evaluarDisponibilidadCancha(entrada, paquete);
    const repetido = evaluarDisponibilidadCancha(entrada, paquete);

    assert.deepEqual(repetido, observado);
    assert.equal(JSON.stringify({ entrada, paquete }), antes);
    assert.deepEqual(observado, esperado);
  }

  const infoPorClase: Record<
    ClaseEfecto,
    { hechoId: string; universoId: string; acreditacionRef: string; vigenciaRef: string }
  > = {
    "compromiso-confirmado": {
      hechoId: "h-inv-conf",
      universoId: "u-conf",
      acreditacionRef: "ref-a-conf",
      vigenciaRef: "ref-v-conf",
    },
    "compromiso-externo": {
      hechoId: "h-inv-ext",
      universoId: "u-ext",
      acreditacionRef: "ref-a-ext",
      vigenciaRef: "ref-v-ext",
    },
    "restriccion-operativa": {
      hechoId: "h-inv-rest",
      universoId: "u-rest",
      acreditacionRef: "ref-a-rest",
      vigenciaRef: "ref-v-rest",
    },
    "efecto-de-recurso-relacionado": {
      hechoId: "h-inv-reloc",
      universoId: "u-reloc",
      acreditacionRef: "ref-a-reloc",
      vigenciaRef: "ref-v-reloc",
    },
    "tiempo-operativo": {
      hechoId: "h-inv-top",
      universoId: "u-top",
      acreditacionRef: "ref-a-top",
      vigenciaRef: "ref-v-top",
    },
  };

  function aislarConcesionDeCobertura(
    paquete: ReturnType<typeof crearPaqueteBase>["paquete"],
    clase: ClaseEfecto,
    opciones: {
      revision?: string;
      estado?: "habilitada" | "retirada";
      clases?: readonly ("inventario" | "efecto")[];
    } = {},
  ): string {
    const info = infoPorClase[clase];
    const ambito = paquete.baseSintetica.hechos[0].ambito;
    const concesionId = `conc-dedicada-${clase}`;
    paquete.baseSintetica.concesiones.push({
      concesionId,
      emisorId: "emisor-1",
      fuenteId: "fuente-1",
      revision: opciones.revision ?? "r1",
      clases: [...(opciones.clases ?? ["inventario"])],
      ambito,
      estado: opciones.estado ?? "habilitada",
    });
    const refAcred = paquete.referencias.find(
      (r: ReferenciaResuelta<PeriodoPreparado>) => r.ref === info.acreditacionRef,
    );
    assert.ok(refAcred?.clase === "acreditacion");
    refAcred.concesionId = concesionId;
    return concesionId;
  }

  function configurarCoberturaNoAplicable(
    paquete: ReturnType<typeof crearPaqueteBase>["paquete"],
    clase: ClaseEfecto,
  ): void {
    const info = infoPorClase[clase];
    const hechoInv = paquete.baseSintetica.hechos.find(
      (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === info.hechoId,
    );
    const universo = paquete.baseSintetica.universos.find(
      (u: UniversoSintetico<PeriodoPreparado>) => u.universoId === info.universoId,
    );
    assert.ok(hechoInv?.datos.clase === "inventario" && universo);
    hechoInv.datos.estado = "no-aplicable";
    hechoInv.datos.miembros = [];
    universo.aplicabilidad = "no-aplica";
    universo.miembros = [];
    const respActual = paquete.ocupaciones.contenido.cobertura[clase].respaldo;
    paquete.ocupaciones.contenido.cobertura[clase] = {
      estado: "no-aplicable",
      respaldo: { ...respActual },
    };
  }

  function aislarRespaldoExteriorOcupaciones(
    paquete: ReturnType<typeof crearPaqueteBase>["paquete"],
    opciones: {
      revisionRespaldo?: string;
      revisionConcesion?: string;
      hechoId?: string;
    } = {},
  ): void {
    const ambito = paquete.baseSintetica.hechos[0].ambito;
    const procBase = paquete.baseSintetica.hechos[0].procedencia;
    const hechoId = opciones.hechoId ?? "h-inv-conf";
    const concesionId = "conc-ocu-exterior";
    paquete.baseSintetica.concesiones.push({
      concesionId,
      emisorId: "emisor-1",
      fuenteId: "fuente-1",
      revision: opciones.revisionConcesion ?? "r1",
      clases: ["inventario"],
      ambito,
      estado: "habilitada",
    });
    paquete.referencias.push(
      {
        ref: "ref-a-ocu-ext",
        ambito,
        procedencia: procBase,
        clase: "acreditacion",
        hechoId,
        concesionId,
      },
      {
        ref: "ref-v-ocu-ext",
        ambito,
        procedencia: procBase,
        clase: "vigencia",
        hechoId,
      },
    );
    paquete.ocupaciones.respaldo = respaldo(
      "ev-ocu-exterior",
      hechoId,
      "ref-c-proy",
      "ref-a-ocu-ext",
      "ref-v-ocu-ext",
      opciones.revisionRespaldo ?? "r1",
    );
  }

  function agregarEfectoPersonalizado(
    paquete: ReturnType<typeof crearPaqueteBase>["paquete"],
    opciones: {
      sufijo: string;
      recursoAfectadoId?: string;
      periodo?: PeriodoPreparado;
      revisionEfecto?: string;
      revisionConcesion?: string;
      vigenciaEstado?: "vigente" | "retirado";
      efectoIdExplicito?: string;
    },
  ): void {
    const recursoAfectadoId = opciones.recursoAfectadoId ?? "C1";
    const periodo = opciones.periodo ?? pSeleccion;
    const revisionEfecto = opciones.revisionEfecto ?? "r1";
    const revisionConcesion = opciones.revisionConcesion ?? revisionEfecto;
    const procEfecto = {
      naturaleza: "sintetica" as const,
      conjuntoId: "conj-1",
      visionId: "vis-1",
      fuenteId: "fuente-1",
      revision: revisionEfecto,
    };
    const ambito = {
      recursoId: recursoAfectadoId,
      uso: "cancha" as const,
      fecha: { anio: 2026, mes: 11, dia: 18 },
      periodo: pDiaCompleto,
    };
    const hechoId = `h-ef-${opciones.sufijo}`;
    const efectoId = opciones.efectoIdExplicito ?? `ef-${opciones.sufijo}`;
    const concesionId = `conc-ef-${opciones.sufijo}`;

    paquete.baseSintetica.concesiones.push({
      concesionId,
      emisorId: "emisor-1",
      fuenteId: "fuente-1",
      revision: revisionConcesion,
      clases: ["efecto"],
      ambito,
      estado: "habilitada",
    });
    paquete.baseSintetica.hechos.push({
      hechoId,
      procedencia: procEfecto,
      ambito,
      emisorId: "emisor-1",
      vigencia: { estado: opciones.vigenciaEstado ?? "vigente", periodo: pDiaCompleto },
      datos: {
        clase: "efecto",
        efectoId,
        claseEfecto: "compromiso-confirmado",
        recursoAfectadoId,
        periodo,
      },
    });
    paquete.referencias.push(
      {
        ref: `ref-c-${opciones.sufijo}`,
        ambito,
        procedencia: procEfecto,
        clase: "criterio",
        regla: "cruce-mismo-uso",
      },
      {
        ref: `ref-a-${opciones.sufijo}`,
        ambito,
        procedencia: procEfecto,
        clase: "acreditacion",
        hechoId,
        concesionId,
      },
      {
        ref: `ref-v-${opciones.sufijo}`,
        ambito,
        procedencia: procEfecto,
        clase: "vigencia",
        hechoId,
      },
      {
        ref: `ref-i-${opciones.sufijo}`,
        ambito,
        procedencia: procEfecto,
        clase: "incompatibilidad",
        hechoId,
        efectoId,
      },
    );
    paquete.ocupaciones.contenido.efectos.push({
      estado: "conocida",
      respaldo: respaldo(
        `ev-ef-${opciones.sufijo}`,
        hechoId,
        `ref-c-${opciones.sufijo}`,
        `ref-a-${opciones.sufijo}`,
        `ref-v-${opciones.sufijo}`,
        revisionEfecto,
      ),
      contenido: {
        efectoId,
        clase: "compromiso-confirmado",
        recursoAfectadoId,
        periodo,
        fundamentoIncompatibilidadRef: `ref-i-${opciones.sufijo}`,
      },
    });
  }

  describe("Caso 1 — Selección desactualizada (Etapa 6) prevalece sobre corte incoherente en ocupaciones", () => {
    it("conserva seleccion-desactualizada frente a desfase r2 en contenedor, cobertura o efecto", () => {
      for (const mutarDesfase of [
        (paquete: any) => aislarRespaldoExteriorOcupaciones(paquete, { revisionRespaldo: "r2" }),
        (paquete: any) => {
          paquete.ocupaciones.contenido.cobertura["compromiso-confirmado"].respaldo.revision = "r2";
        },
        (paquete: any) => {
          paquete.ocupaciones.contenido.cobertura["tiempo-operativo"].respaldo.revision = "r2";
        },
        (paquete: any) => agregarEfectoPersonalizado(paquete, { sufijo: "c1-r2", revisionEfecto: "r2" }),
        (paquete: any) => {
          aislarRespaldoExteriorOcupaciones(paquete, { revisionRespaldo: "r2" });
          paquete.ocupaciones.contenido.cobertura["tiempo-operativo"].respaldo.revision = "r2";
          agregarEfectoPersonalizado(paquete, { sufijo: "c1-all", revisionEfecto: "r2" });
        },
      ]) {
        const { entrada, paquete } = crearPaqueteBase();
        const entradaDesactualizada: EntradaEvaluacionCancha = {
          ...entrada,
          bloque: { bloqueId: "B1", revisionSeleccionada: "r0" },
        };
        mutarDesfase(paquete);

        verificarEvaluacionPura(entradaDesactualizada, paquete, {
          tipo: "no-determinable",
          motivos: ["seleccion-desactualizada"],
        });
      }
    });
  });

  describe("Caso 2 — Extremos distintos del bloque existente (Etapa 9) prevalecen sobre corte incoherente en ocupaciones", () => {
    it("conserva seleccion-no-corresponde-al-bloque frente a desfase r2 en contenedor, cobertura o efecto", () => {
      for (const mutarDesfase of [
        (paquete: any) => aislarRespaldoExteriorOcupaciones(paquete, { revisionRespaldo: "r2" }),
        (paquete: any) => {
          paquete.ocupaciones.contenido.cobertura["compromiso-confirmado"].respaldo.revision = "r2";
        },
        (paquete: any) => agregarEfectoPersonalizado(paquete, { sufijo: "c2-r2", revisionEfecto: "r2" }),
      ]) {
        const { entrada, paquete } = crearPaqueteBase();
        const periodoBloqueCorto = prep(extremo(9, 0), extremo(10, 0));
        paquete.configuracion.contenido.bloques = [{ bloqueId: "B1", periodo: periodoBloqueCorto }];
        const hechoCfg = paquete.baseSintetica.hechos.find(
          (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-cfg",
        );
        hechoCfg.datos.bloques = [{ bloqueId: "B1", periodo: periodoBloqueCorto }];
        mutarDesfase(paquete);

        verificarEvaluacionPura(entrada, paquete, {
          tipo: "entrada-invalida",
          causas: ["seleccion-no-corresponde-al-bloque"],
        });
      }
    });
  });

  describe("Caso 3 — Configuración ausente o contradictoria (Etapas 5 y 7) prevalece sobre corte incoherente en ocupaciones", () => {
    it("(a) conserva configuracion-desconocida cuando configuracion está ausente o sin acreditación", () => {
      for (const mutarConfiguracion of [
        (paquete: any) => {
          paquete.configuracion = { estado: "desconocida", causa: "no-inicializada" };
        },
        (paquete: any) => {
          paquete.configuracion.respaldo.acreditacionRef = "ref-a-cfg-inexistente";
        },
      ]) {
        const { entrada, paquete } = crearPaqueteBase();
        aislarRespaldoExteriorOcupaciones(paquete, { revisionRespaldo: "r2" });
        paquete.ocupaciones.contenido.cobertura["tiempo-operativo"].respaldo.revision = "r2";
        mutarConfiguracion(paquete);

        verificarEvaluacionPura(entrada, paquete, {
          tipo: "no-determinable",
          motivos: ["configuracion-desconocida"],
        });
      }
    });

    it("(b) conserva evidencia-contradictoria en Etapa 5 (configuracion contradictoria) y Etapa 7 (bloqueId repetido)", () => {
      for (const mutarConfiguracion of [
        (paquete: any) => {
          paquete.configuracion = { estado: "contradictoria", referencias: ["ref-a-cfg"] };
        },
        (paquete: any) => {
          const dup = [
            { bloqueId: "B1", periodo: pSeleccion },
            { bloqueId: "B1", periodo: prep(extremo(11, 0), extremo(12, 0)) },
          ];
          paquete.configuracion.contenido.bloques = dup;
          const hechoCfg = paquete.baseSintetica.hechos.find(
            (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-cfg",
          );
          hechoCfg.datos.bloques = dup;
        },
      ]) {
        const { entrada, paquete } = crearPaqueteBase();
        aislarRespaldoExteriorOcupaciones(paquete, { revisionRespaldo: "r2" });
        paquete.ocupaciones.contenido.cobertura["compromiso-confirmado"].respaldo.revision = "r2";
        mutarConfiguracion(paquete);

        verificarEvaluacionPura(entrada, paquete, {
          tipo: "no-determinable",
          motivos: ["evidencia-contradictoria"],
        });
      }
    });
  });

  describe("Caso 4 — Efecto contradictorio, retirado o duplicado prevalece en ambos órdenes sobre desfase de cobertura", () => {
    it("prioriza evidencia-contradictoria sobre vision-no-coherente independientemente del orden de efectos y clases", () => {
      for (const invertirOrden of [false, true]) {
        for (const varianteContradiccion of ["estado-contradictoria", "vigencia-retirado", "efecto-duplicado"] as const) {
          const { entrada, paquete } = crearPaqueteBase();
          paquete.espacial = { estado: "desconocida", causa: "no-inicializada" };
          aislarRespaldoExteriorOcupaciones(paquete, { revisionRespaldo: "r2" });
          paquete.ocupaciones.contenido.cobertura["tiempo-operativo"].respaldo.revision = "r2";

          agregarEfectoPersonalizado(paquete, { sufijo: "fuera-corte", revisionEfecto: "r2" });
          agregarEfectoPersonalizado(paquete, { sufijo: "valido-c1", revisionEfecto: "r1" });

          if (varianteContradiccion === "estado-contradictoria") {
            paquete.ocupaciones.contenido.efectos.push({
              estado: "contradictoria",
              referencias: ["ref-a-conf"],
            });
          } else if (varianteContradiccion === "vigencia-retirado") {
            agregarEfectoPersonalizado(paquete, {
              sufijo: "retirado",
              vigenciaEstado: "retirado",
            });
          } else {
            agregarEfectoPersonalizado(paquete, {
              sufijo: "dup-1",
              efectoIdExplicito: "ef-repetido-blq2",
            });
            agregarEfectoPersonalizado(paquete, {
              sufijo: "dup-2",
              efectoIdExplicito: "ef-repetido-blq2",
            });
          }

          if (invertirOrden) {
            paquete.ocupaciones.contenido.efectos.reverse();
          }

          verificarEvaluacionPura(entrada, paquete, {
            tipo: "no-determinable",
            motivos: ["evidencia-contradictoria"],
          });
        }
      }
    });
  });

  describe("Caso 5 — Bloque ausente con evidencias de ocupación fuera de corte se detiene en Etapa 8 con vision-no-coherente", () => {
    it("(a) detecta revisión r2 en respaldo, hecho, universo o concesión de cobertura completa o no-aplicable", () => {
      for (const estadoCob of ["completa", "no-aplicable"] as const) {
        for (const clase of ["compromiso-confirmado", "tiempo-operativo"] as const) {
          for (const componenteFueraDeCorte of ["respaldo", "hecho", "universo", "concesion"] as const) {
            const { entrada, paquete } = crearPaqueteBase();
            const entradaAusente: EntradaEvaluacionCancha = {
              ...entrada,
              bloque: { bloqueId: "B_AUSENTE", revisionSeleccionada: "r1" },
            };
            paquete.espacial = { estado: "desconocida", causa: "no-inicializada" };
            if (estadoCob === "no-aplicable") {
              configurarCoberturaNoAplicable(paquete, clase);
            }

            const info = infoPorClase[clase];
            if (componenteFueraDeCorte === "respaldo") {
              paquete.ocupaciones.contenido.cobertura[clase].respaldo.revision = "r2";
            } else if (componenteFueraDeCorte === "hecho") {
              const hechoInv = paquete.baseSintetica.hechos.find(
                (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === info.hechoId,
              );
              hechoInv.procedencia = { ...hechoInv.procedencia, revision: "r2" };
            } else if (componenteFueraDeCorte === "universo") {
              const univ = paquete.baseSintetica.universos.find(
                (u: UniversoSintetico<PeriodoPreparado>) => u.universoId === info.universoId,
              );
              univ.procedencia = { ...univ.procedencia, revision: "r2" };
            } else {
              aislarConcesionDeCobertura(paquete, clase, { revision: "r2" });
            }

            verificarEvaluacionPura(entradaAusente, paquete, {
              tipo: "no-determinable",
              motivos: ["vision-no-coherente"],
            });
          }
        }
      }
    });

    it("(b) detecta revisión r2 en el respaldo exterior de ocupaciones o en su concesión (incluso con hechoId ausente)", () => {
      for (const variante of [
        { revisionRespaldo: "r2", revisionConcesion: "r1", hechoId: "h-inv-conf" },
        { revisionRespaldo: "r1", revisionConcesion: "r2", hechoId: "h-inv-conf" },
        { revisionRespaldo: "r2", revisionConcesion: "r1", hechoId: "h-inexistente" },
        { revisionRespaldo: "r1", revisionConcesion: "r2", hechoId: "h-inexistente" },
      ]) {
        const { entrada, paquete } = crearPaqueteBase();
        const entradaAusente: EntradaEvaluacionCancha = {
          ...entrada,
          bloque: { bloqueId: "B_AUSENTE", revisionSeleccionada: "r1" },
        };
        paquete.espacial = { estado: "desconocida", causa: "no-inicializada" };
        aislarRespaldoExteriorOcupaciones(paquete, variante);

        verificarEvaluacionPura(entradaAusente, paquete, {
          tipo: "no-determinable",
          motivos: ["vision-no-coherente"],
        });
      }
    });

    it("(c) detecta revisión r2 en un efecto conocida o en su concesión (con o sin cruce temporal)", () => {
      for (const periodo of [pSeleccion, prep(extremo(14, 0), extremo(15, 0))]) {
        for (const variante of [
          { revisionEfecto: "r2", revisionConcesion: "r2" },
          { revisionEfecto: "r1", revisionConcesion: "r2" },
        ]) {
          const { entrada, paquete } = crearPaqueteBase();
          const entradaAusente: EntradaEvaluacionCancha = {
            ...entrada,
            bloque: { bloqueId: "B_AUSENTE", revisionSeleccionada: "r1" },
          };
          paquete.espacial = { estado: "desconocida", causa: "no-inicializada" };
          agregarEfectoPersonalizado(paquete, {
            sufijo: "c5-ef",
            periodo,
            revisionEfecto: variante.revisionEfecto,
            revisionConcesion: variante.revisionConcesion,
          });

          verificarEvaluacionPura(entradaAusente, paquete, {
            tipo: "no-determinable",
            motivos: ["vision-no-coherente"],
          });
        }
      }
    });

    it("respeta precedencia interna en Etapa 8: evidencia-contradictoria > vision-no-coherente > configuracion-desconocida", () => {
      // Contradicción de cobertura prevalece sobre desfase r2 en Etapa 8
      {
        const { entrada, paquete } = crearPaqueteBase();
        const entradaAusente: EntradaEvaluacionCancha = {
          ...entrada,
          bloque: { bloqueId: "B_AUSENTE", revisionSeleccionada: "r1" },
        };
        paquete.ocupaciones.contenido.cobertura["compromiso-confirmado"].respaldo.revision = "r2";
        const univTop = paquete.baseSintetica.universos.find(
          (u: UniversoSintetico<PeriodoPreparado>) => u.universoId === "u-top",
        );
        univTop.miembros = ["h-contradictorio"];

        verificarEvaluacionPura(entradaAusente, paquete, {
          tipo: "no-determinable",
          motivos: ["evidencia-contradictoria"],
        });
      }

      // Desfase r2 prevalece sobre cobertura desconocida (configuracion-desconocida) en Etapa 8
      {
        const { entrada, paquete } = crearPaqueteBase();
        const entradaAusente: EntradaEvaluacionCancha = {
          ...entrada,
          bloque: { bloqueId: "B_AUSENTE", revisionSeleccionada: "r1" },
        };
        paquete.ocupaciones.contenido.cobertura["compromiso-confirmado"] = {
          estado: "desconocida",
          causa: "no-acreditada",
        };
        paquete.ocupaciones.contenido.cobertura["tiempo-operativo"].respaldo.revision = "r2";

        verificarEvaluacionPura(entradaAusente, paquete, {
          tipo: "no-determinable",
          motivos: ["vision-no-coherente"],
        });
      }
    });
  });

  describe("Caso 6 — Efecto coincidente válido en C1 junto a cobertura o contenedor fuera de corte devuelve vision-no-coherente", () => {
    it("impide uso-incompatible en Etapa 11 cuando otra cobertura completa/no-aplicable o el respaldo exterior está en r2", () => {
      for (const espacialDesconocida of [false, true]) {
        for (const mutarDesfase of [
          (paquete: any) => {
            paquete.ocupaciones.contenido.cobertura["tiempo-operativo"].respaldo.revision = "r2";
          },
          (paquete: any) => {
            configurarCoberturaNoAplicable(paquete, "restriccion-operativa");
            aislarConcesionDeCobertura(paquete, "restriccion-operativa", { revision: "r2" });
          },
          (paquete: any) => {
            const univExt = paquete.baseSintetica.universos.find(
              (u: UniversoSintetico<PeriodoPreparado>) => u.universoId === "u-ext",
            );
            univExt.procedencia = { ...univExt.procedencia, revision: "r2" };
          },
          (paquete: any) => aislarRespaldoExteriorOcupaciones(paquete, { revisionRespaldo: "r2" }),
          (paquete: any) => aislarRespaldoExteriorOcupaciones(paquete, { revisionConcesion: "r2" }),
        ]) {
          const { entrada, paquete } = crearPaqueteBase();
          if (espacialDesconocida) {
            paquete.espacial = { estado: "desconocida", causa: "no-inicializada" };
          }
          agregarEfectoSeleccionado(paquete, "c6-valido");
          mutarDesfase(paquete);

          verificarEvaluacionPura(entrada, paquete, {
            tipo: "no-determinable",
            motivos: ["vision-no-coherente"],
          });
        }
      }
    });
  });

  describe("Caso 7 — Efecto coincidente en otra cancha C2 sin evidencia espacial junto a desfase de cobertura o contenedor", () => {
    it("devuelve vision-no-coherente en Etapa 10 antes de clasificar evidencia-espacial-insuficiente en Etapa 12", () => {
      for (const mutarDesfase of [
        (paquete: any) => {
          paquete.ocupaciones.contenido.cobertura["tiempo-operativo"].respaldo.revision = "r2";
        },
        (paquete: any) => {
          configurarCoberturaNoAplicable(paquete, "compromiso-externo");
          paquete.ocupaciones.contenido.cobertura["compromiso-externo"].respaldo.revision = "r2";
        },
        (paquete: any) => aislarRespaldoExteriorOcupaciones(paquete, { revisionRespaldo: "r2" }),
      ]) {
        const { entrada, paquete } = crearPaqueteBase();
        paquete.espacial = { estado: "desconocida", causa: "no-inicializada" };
        agregarEfectoPersonalizado(paquete, {
          sufijo: "c7-c2",
          recursoAfectadoId: "C2",
          periodo: pSeleccion,
          revisionEfecto: "r1",
        });
        mutarDesfase(paquete);

        verificarEvaluacionPura(entrada, paquete, {
          tipo: "no-determinable",
          motivos: ["vision-no-coherente"],
        });
      }
    });
  });

  describe("Caso 8 — Cobertura contradictoria prevalece sobre desfase del contenedor en primera y última ClaseEfecto", () => {
    it("prioriza evidencia-contradictoria sobre vision-no-coherente en las seis clases de contradicción intrínseca", () => {
      for (const clase of ["compromiso-confirmado", "tiempo-operativo"] as const) {
        const info = infoPorClase[clase];
        for (const varianteContradiccion of [
          "discordancia-miembros",
          "miembros-duplicados",
          "discordancia-aplicabilidad",
          "ambito-corto",
          "vigencia-retirada",
          "colision-evidencia",
        ] as const) {
          const { entrada, paquete } = crearPaqueteBase();
          paquete.espacial = { estado: "desconocida", causa: "no-inicializada" };
          // El inventario exterior ya existe y pertenece a una clase distinta de las dos bajo prueba.
          aislarRespaldoExteriorOcupaciones(paquete, {
            hechoId: "h-inv-ext",
            revisionRespaldo: "r2",
          });
          verificarEvaluacionPura(structuredClone(entrada), structuredClone(paquete), {
            tipo: "no-determinable",
            motivos: ["vision-no-coherente"],
          });

          const hechoInv = paquete.baseSintetica.hechos.find(
            (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === info.hechoId,
          );
          const universo = paquete.baseSintetica.universos.find(
            (u: UniversoSintetico<PeriodoPreparado>) => u.universoId === info.universoId,
          );
          assert.ok(hechoInv?.datos.clase === "inventario" && universo);

          if (varianteContradiccion === "discordancia-miembros") {
            universo.miembros = ["h-ef-fantasma"];
            hechoInv.datos.miembros = [];
          } else if (varianteContradiccion === "miembros-duplicados") {
            universo.miembros = ["h-dup", "h-dup"];
            hechoInv.datos.miembros = ["h-dup", "h-dup"];
          } else if (varianteContradiccion === "discordancia-aplicabilidad") {
            universo.aplicabilidad = "no-aplica";
            hechoInv.datos.estado = "no-aplicable";
            // La cobertura permanece declarada "completa" -> contradicción contra inventario no-aplicable
          } else if (varianteContradiccion === "ambito-corto") {
            const corto = prep(extremo(9, 0), extremo(10, 0));
            hechoInv.ambito = { ...hechoInv.ambito, periodo: corto };
            universo.ambito = { ...universo.ambito, periodo: corto };
          } else if (varianteContradiccion === "vigencia-retirada") {
            hechoInv.vigencia = { estado: "retirado", periodo: pDiaCompleto };
          } else {
            // Colisión de evidenciaId con distinto respaldo apuntando al mismo inventario
            paquete.referencias.push({
              ref: `ref-colision-${clase}`,
              ambito: hechoInv.ambito,
              procedencia: hechoInv.procedencia,
              clase: "cobertura",
              inventarioId: info.hechoId,
              consulta: clase,
              elementosIds: [],
              respaldoInventario: respaldo(
                paquete.ocupaciones.contenido.cobertura[clase].respaldo.evidenciaId,
                info.hechoId,
                "ref-c-igualdad",
                info.acreditacionRef,
                info.vigenciaRef,
              ),
            });
          }

          verificarEvaluacionPura(entrada, paquete, {
            tipo: "no-determinable",
            motivos: ["evidencia-contradictoria"],
          });
        }
      }
    });
  });

  describe("Remediación R2 — Anomalías resolubles aunque falte parte del respaldo", () => {
    for (const bloqueAusente of [true, false]) {
      const seleccion = bloqueAusente ? "bloque ausente" : "bloque existente con otro efecto válido";
      for (const componente of ["concesion", "referencia", "ninguno"] as const) {
        it(`efecto con criterio ausente y desfase en ${componente}: ${seleccion}`, () => {
          const { entrada, paquete } = crearPaqueteBase();
          const entradaEvaluada = bloqueAusente
            ? { ...entrada, bloque: { ...entrada.bloque, bloqueId: "B_AUSENTE" } }
            : entrada;
          if (!bloqueAusente) agregarEfectoSeleccionado(paquete, "r2-ef-valido");
          agregarEfectoPersonalizado(paquete, {
            sufijo: "r2-ef-incompleto",
            revisionConcesion: componente === "concesion" ? "r2" : "r1",
          });
          const efecto = paquete.ocupaciones.contenido.efectos.at(-1);
          assert.ok(efecto?.estado === "conocida");
          efecto.respaldo.criterioRef = "ref-criterio-efecto-ausente";
          if (componente === "referencia") {
            const fundamento = paquete.referencias.find(
              (r: ReferenciaResuelta<PeriodoPreparado>) => r.ref === efecto.contenido.fundamentoIncompatibilidadRef,
            );
            assert.ok(fundamento?.clase === "incompatibilidad");
            fundamento.procedencia = { ...fundamento.procedencia, revision: "r2" };
          }

          verificarEvaluacionPura(entradaEvaluada, paquete, componente === "ninguno"
            ? { tipo: "impedido", motivo: bloqueAusente ? "bloque-no-configurado" : "uso-incompatible" }
            : { tipo: "no-determinable", motivos: ["vision-no-coherente"] });
        });
      }

      for (const componente of ["concesion", "referencia"] as const) {
        it(`afirmación con criterio ausente y ${componente} fuera de corte: ${seleccion}`, () => {
          const { entrada, paquete } = crearPaqueteBase();
          const entradaEvaluada = bloqueAusente
            ? { ...entrada, bloque: { ...entrada.bloque, bloqueId: "B_AUSENTE" } }
            : entrada;
          if (!bloqueAusente) agregarEfectoSeleccionado(paquete, "r2-af-valido");
          agregarAfirmacionDeTiempoOperativo(paquete, componente);

          verificarEvaluacionPura(entradaEvaluada, paquete, {
            tipo: "no-determinable",
            motivos: ["vision-no-coherente"],
          });
        });
      }
    }

    function agregarAfirmacionDeTiempoOperativo(
      paquete: ReturnType<typeof crearPaqueteBase>["paquete"],
      variante: "valida" | "ausente" | "concesion" | "referencia" | "contradictoria",
    ) {
      const clase = "tiempo-operativo";
      const respaldoPrincipal = paquete.ocupaciones.contenido.cobertura[clase].respaldo;
      const hecho = paquete.baseSintetica.hechos.find(
        (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === respaldoPrincipal.hechoId,
      );
      const acreditacion = paquete.referencias.find(
        (r: ReferenciaResuelta<PeriodoPreparado>) => r.ref === respaldoPrincipal.acreditacionRef,
      );
      assert.ok(hecho?.datos.clase === "inventario" && acreditacion?.clase === "acreditacion");
      const concesion = paquete.baseSintetica.concesiones.find(
        (c: ConcesionSintetica<PeriodoPreparado>) => c.concesionId === acreditacion.concesionId,
      );
      assert.ok(concesion);

      const concesionId = "conc-afirmacion-r2";
      if (variante !== "ausente") {
        paquete.baseSintetica.concesiones.push({
          ...concesion,
          concesionId,
          revision: variante === "concesion" || variante === "contradictoria" ? "r2" : "r1",
        });
      }
      const refAcreditacion = "ref-acreditacion-afirmacion-r2";
      const afirmacion: Extract<ReferenciaResuelta<PeriodoPreparado>, { clase: "cobertura" }> = {
        ref: "ref-cobertura-r2",
        clase: "cobertura",
        inventarioId: hecho.hechoId,
        consulta: clase,
        ambito: variante === "contradictoria" ? { ...hecho.ambito, recursoId: "C2" } : hecho.ambito,
        procedencia: variante === "contradictoria" ? { ...hecho.procedencia, revision: "r2" } : hecho.procedencia,
        elementosIds: [...hecho.datos.miembros],
        respaldoInventario: {
          ...respaldoPrincipal,
          evidenciaId: "ev-afirmacion-r2",
          criterioRef: variante === "valida" ? respaldoPrincipal.criterioRef : "ref-criterio-afirmacion-ausente",
          acreditacionRef: refAcreditacion,
        },
      };
      paquete.referencias.push({
        ...acreditacion,
        ref: refAcreditacion,
        concesionId,
        procedencia: variante === "referencia"
          ? { ...acreditacion.procedencia, revision: "r2" }
          : acreditacion.procedencia,
      }, afirmacion);
    }

    it("una afirmación válida conserva la compatibilidad", () => {
      const { entrada, paquete } = crearPaqueteBase();
      agregarAfirmacionDeTiempoOperativo(paquete, "valida");
      verificarEvaluacionPura(entrada, paquete, {
        tipo: "compatible-segun-evidencia",
        recursoId: "C1",
        bloqueId: "B1",
      });
    });

    it("una afirmación sin criterio ni concesión resoluble sigue siendo insuficiente", () => {
      const { entrada, paquete } = crearPaqueteBase();
      agregarAfirmacionDeTiempoOperativo(paquete, "ausente");
      verificarEvaluacionPura(entrada, paquete, {
        tipo: "no-determinable",
        motivos: ["cobertura-de-ocupaciones-insuficiente"],
      });
    });

    it("una afirmación con ámbito contradictorio y fuera de corte conserva la contradicción", () => {
      const { entrada, paquete } = crearPaqueteBase();
      agregarAfirmacionDeTiempoOperativo(paquete, "contradictoria");
      verificarEvaluacionPura(entrada, paquete, {
        tipo: "no-determinable",
        motivos: ["evidencia-contradictoria"],
      });
    });

    for (const variante of ["solo-corte", "solo-ambito", "corte-y-ambito"] as const) {
      it(`clasifica independientemente las anomalías del universo: ${variante}`, () => {
        const { entrada, paquete } = crearPaqueteBase();
        const universo = paquete.baseSintetica.universos.find(
          (u: UniversoSintetico<PeriodoPreparado>) => u.universoId === "u-top",
        );
        assert.ok(universo);
        if (variante !== "solo-ambito") {
          universo.procedencia = { ...universo.procedencia, revision: "r2" };
        }
        if (variante !== "solo-corte") {
          universo.ambito = { ...universo.ambito, recursoId: "C2" };
        }
        verificarEvaluacionPura(entrada, paquete, {
          tipo: "no-determinable",
          motivos: [variante === "solo-corte" ? "vision-no-coherente" : "evidencia-contradictoria"],
        });
      });
    }
  });

  describe("Caso 9 — Concesión insuficiente o retirada junto a desfase de corte en coberturas", () => {
    it("(a) en una misma cobertura completa, prioriza vision-no-coherente aunque la concesión esté retirada o sin capacidad", () => {
      for (const conEfectoCoincidente of [false, true]) {
        for (const anomaliaConcesion of [
          { estado: "retirada" as const, clases: ["inventario"] as const },
          { estado: "habilitada" as const, clases: ["efecto"] as const },
        ]) {
          for (const origenDesfase of ["concesion-r2", "respaldo-r2", "vigencia-ref-r2"] as const) {
            const { entrada, paquete } = crearPaqueteBase();
            paquete.espacial = { estado: "desconocida", causa: "no-inicializada" };
            if (conEfectoCoincidente) {
              agregarEfectoSeleccionado(paquete, "c9a");
            }

            aislarConcesionDeCobertura(paquete, "tiempo-operativo", {
              revision: origenDesfase === "concesion-r2" ? "r2" : "r1",
              estado: anomaliaConcesion.estado,
              clases: anomaliaConcesion.clases,
            });
            if (origenDesfase === "respaldo-r2") {
              paquete.ocupaciones.contenido.cobertura["tiempo-operativo"].respaldo.revision = "r2";
            } else if (origenDesfase === "vigencia-ref-r2") {
              const refVig = paquete.referencias.find(
                (r: ReferenciaResuelta<PeriodoPreparado>) => r.ref === "ref-v-top",
              );
              refVig.procedencia = { ...refVig.procedencia, revision: "r2" };
            }

            verificarEvaluacionPura(entrada, paquete, {
              tipo: "no-determinable",
              motivos: ["vision-no-coherente"],
            });
          }
        }
      }
    });

    it("(b) entre dos coberturas distintas en cualquier orden, prioriza vision-no-coherente sobre concesión sin autoridad o cobertura desconocida", () => {
      const paresDeClases: readonly [ClaseEfecto, ClaseEfecto][] = [
        ["compromiso-confirmado", "tiempo-operativo"],
        ["tiempo-operativo", "compromiso-confirmado"],
      ];
      for (const conEfectoCoincidente of [false, true]) {
        for (const [claseFueraDeCorte, claseInsuficiente] of paresDeClases) {
          for (const tipoInsuficiencia of ["concesion-retirada", "concesion-sin-inventario", "cobertura-desconocida"] as const) {
            const { entrada, paquete } = crearPaqueteBase();
            paquete.espacial = { estado: "desconocida", causa: "no-inicializada" };
            if (conEfectoCoincidente) {
              agregarEfectoSeleccionado(paquete, "c9b");
            }

            // Aislar el contenedor cuando compromiso-confirmado se vuelve desconocida
            aislarRespaldoExteriorOcupaciones(paquete, { hechoId: "h-inv-ext", revisionRespaldo: "r1" });

            paquete.ocupaciones.contenido.cobertura[claseFueraDeCorte].respaldo.revision = "r2";
            if (tipoInsuficiencia === "concesion-retirada") {
              aislarConcesionDeCobertura(paquete, claseInsuficiente, { estado: "retirada" });
            } else if (tipoInsuficiencia === "concesion-sin-inventario") {
              aislarConcesionDeCobertura(paquete, claseInsuficiente, { clases: ["efecto"] });
            } else {
              paquete.ocupaciones.contenido.cobertura[claseInsuficiente] = {
                estado: "desconocida",
                causa: "no-acreditada",
              };
            }

            verificarEvaluacionPura(entrada, paquete, {
              tipo: "no-determinable",
              motivos: ["vision-no-coherente"],
            });
          }
        }
      }
    });
  });

  describe("Caso 10 y controles transversales — Comportamiento coherente en corte r1 e invariantes de regresión", () => {
    it("(10a) sin efectos y con espacial desconocida devuelve evidencia-espacial-insuficiente en Etapa 12", () => {
      const { entrada, paquete } = crearPaqueteBase();
      paquete.espacial = { estado: "desconocida", causa: "no-inicializada" };

      verificarEvaluacionPura(entrada, paquete, {
        tipo: "no-determinable",
        motivos: ["evidencia-espacial-insuficiente"],
      });
    });

    it("(10b) con efecto válido en C1 devuelve uso-incompatible incluso con inventario de clase vacío (R2 A1) o hecho exterior ausente (H5.4)", () => {
      // Inventario de clase vacío sin enumerar el efecto proyectado (no adelanta igualdad exhaustiva a Etapa 10)
      {
        const { entrada, paquete } = crearPaqueteBase();
        paquete.espacial = { estado: "desconocida", causa: "no-inicializada" };
        agregarEfectoSeleccionado(paquete, "c10b-r2a1");

        verificarEvaluacionPura(entrada, paquete, {
          tipo: "impedido",
          motivo: "uso-incompatible",
        });
      }

      // Respaldo exterior apuntando a hechoId inexistente en corte r1 (H5.4): no se vuelve contradicción en Etapa 10
      {
        const { entrada, paquete } = crearPaqueteBase();
        paquete.espacial = { estado: "desconocida", causa: "no-inicializada" };
        paquete.ocupaciones.respaldo = {
          ...paquete.ocupaciones.respaldo,
          hechoId: "h-inexistente-blq2",
        };
        agregarEfectoSeleccionado(paquete, "c10b-h54");

        verificarEvaluacionPura(entrada, paquete, {
          tipo: "impedido",
          motivo: "uso-incompatible",
        });
      }

      // En bloque ausente tampoco se adelanta la proyección exhaustiva del efecto ajeno al inventario de clase
      {
        const { entrada, paquete } = crearPaqueteBase();
        const entradaAusente: EntradaEvaluacionCancha = {
          ...entrada,
          bloque: { bloqueId: "B_AUSENTE", revisionSeleccionada: "r1" },
        };
        agregarEfectoPersonalizado(paquete, {
          sufijo: "c10b-ajeno",
          periodo: prep(extremo(15, 0), extremo(16, 0)),
        });

        verificarEvaluacionPura(entradaAusente, paquete, {
          tipo: "impedido",
          motivo: "bloque-no-configurado",
        });
      }
    });

    it("(10c) con evidencia espacial válida y coberturas coherentes devuelve compatible-segun-evidencia, y en Etapa 12 sí exige proyección exhaustiva", () => {
      {
        const { entrada, paquete } = crearPaqueteBase();
        configurarCoberturaNoAplicable(paquete, "tiempo-operativo");

        verificarEvaluacionPura(entrada, paquete, {
          tipo: "compatible-segun-evidencia",
          recursoId: "C1",
          bloqueId: "B1",
        });
      }

      // Si hay un efecto no solapado omitido en el inventario de su clase, Etapa 12 mantiene evidencia-contradictoria
      {
        const { entrada, paquete } = crearPaqueteBase();
        agregarEfectoPersonalizado(paquete, {
          sufijo: "c10c-omitido",
          periodo: prep(extremo(15, 0), extremo(16, 0)),
        });

        verificarEvaluacionPura(entrada, paquete, {
          tipo: "no-determinable",
          motivos: ["evidencia-contradictoria"],
        });
      }
    });

    it("invariante transversal verificarRespaldo: concesión retirada en corte sigue siendo insuficiente en identidad, configuración y espacial, y fuera de corte es vision-no-coherente", () => {
      // Identidad (Etapa 3)
      {
        const { entrada, paquete } = crearPaqueteBase();
        const concId = paquete.baseSintetica.concesiones.find(
          (c: ConcesionSintetica<PeriodoPreparado>) => c.concesionId === "conc-id",
        );
        concId.estado = "retirada";
        verificarEvaluacionPura(entrada, paquete, {
          tipo: "no-determinable",
          motivos: ["recurso-sin-acreditar"],
        });
      }
      {
        const { entrada, paquete } = crearPaqueteBase();
        const concId = paquete.baseSintetica.concesiones.find(
          (c: ConcesionSintetica<PeriodoPreparado>) => c.concesionId === "conc-id",
        );
        concId.estado = "retirada";
        concId.revision = "r2";
        verificarEvaluacionPura(entrada, paquete, {
          tipo: "no-determinable",
          motivos: ["vision-no-coherente"],
        });
      }

      // Configuración (Etapa 5)
      {
        const { entrada, paquete } = crearPaqueteBase();
        const concCfg = paquete.baseSintetica.concesiones.find(
          (c: ConcesionSintetica<PeriodoPreparado>) => c.concesionId === "conc-cfg",
        );
        concCfg.estado = "retirada";
        verificarEvaluacionPura(entrada, paquete, {
          tipo: "no-determinable",
          motivos: ["configuracion-desconocida"],
        });
      }
      {
        const { entrada, paquete } = crearPaqueteBase();
        const concCfg = paquete.baseSintetica.concesiones.find(
          (c: ConcesionSintetica<PeriodoPreparado>) => c.concesionId === "conc-cfg",
        );
        concCfg.estado = "retirada";
        concCfg.revision = "r2";
        verificarEvaluacionPura(entrada, paquete, {
          tipo: "no-determinable",
          motivos: ["vision-no-coherente"],
        });
      }

      // Espacial (Etapa 12)
      {
        const { entrada, paquete } = crearPaqueteBase();
        const concEsp = paquete.baseSintetica.concesiones.find(
          (c: ConcesionSintetica<PeriodoPreparado>) => c.concesionId === "conc-esp",
        );
        concEsp.estado = "retirada";
        verificarEvaluacionPura(entrada, paquete, {
          tipo: "no-determinable",
          motivos: ["evidencia-espacial-insuficiente"],
        });
      }
      {
        const { entrada, paquete } = crearPaqueteBase();
        const concEsp = paquete.baseSintetica.concesiones.find(
          (c: ConcesionSintetica<PeriodoPreparado>) => c.concesionId === "conc-esp",
        );
        concEsp.estado = "retirada";
        concEsp.revision = "r2";
        verificarEvaluacionPura(entrada, paquete, {
          tipo: "no-determinable",
          motivos: ["vision-no-coherente"],
        });
      }
    });
  });

  describe("BLQ-2 R3 Etapa 8.2 y 8.3 — Guarda previa de insuficiencia del inventario de bloques", () => {
    function aislarConcesionInventarioBloques(
      paquete: ReturnType<typeof crearPaqueteBase>["paquete"],
      estado: "habilitada" | "retirada",
    ): ConcesionSintetica<PeriodoPreparado> {
      const concBase = paquete.baseSintetica.concesiones.find(
        (c: ConcesionSintetica<PeriodoPreparado>) => c.concesionId === "conc-inv",
      );
      assert.ok(concBase);
      const concesionBloques: ConcesionSintetica<PeriodoPreparado> = {
        ...concBase,
        concesionId: "conc-inv-bloques-r3",
        revision: "r1",
        estado,
      };
      paquete.baseSintetica.concesiones.push(concesionBloques);
      const refAInv = paquete.referencias.find(
        (r: ReferenciaResuelta<PeriodoPreparado>) => r.ref === "ref-a-inv",
      );
      assert.ok(refAInv?.clase === "acreditacion");
      refAInv.concesionId = concesionBloques.concesionId;
      return concesionBloques;
    }

    // Correspondencia normativa Spec R3 (D5 — Conclusiones y precedencia):
    // Scenario: BLQ-2 R3 Etapa 8.2 — Inventario insuficiente y ocupación fuera de corte
    // - WHEN se alcanza la Etapa 8 por bloque ausente, el inventario de bloques solo presenta
    //   insuficiencia de respaldo y una evidencia pertinente de ocupación está fuera de corte
    // - THEN la guarda previa devuelve no-determinable con motivos: ["configuracion-desconocida"]
    //   antes del diagnóstico de ocupaciones
    it("Scenario: BLQ-2 R3 Etapa 8.2 — Inventario insuficiente y ocupación fuera de corte", () => {
      for (const mutarOcupacionFueraDeCorte of [
        (paquete: any) => {
          paquete.ocupaciones.contenido.cobertura["tiempo-operativo"].respaldo.revision = "r2";
        },
        (paquete: any) => {
          aislarRespaldoExteriorOcupaciones(paquete, {
            hechoId: "h-inv-ext",
            revisionRespaldo: "r2",
          });
        },
        (paquete: any) => {
          agregarEfectoPersonalizado(paquete, {
            sufijo: "r3-82-ef-r2",
            revisionEfecto: "r2",
          });
        },
      ]) {
        const { entrada, paquete } = crearPaqueteBase();
        const entradaAusente: EntradaEvaluacionCancha = {
          ...entrada,
          bloque: { bloqueId: "B_AUSENTE", revisionSeleccionada: "r1" },
        };
        paquete.espacial = { estado: "desconocida", causa: "no-inicializada" };
        const concesionBloques = aislarConcesionInventarioBloques(paquete, "habilitada");
        mutarOcupacionFueraDeCorte(paquete);

        // Control previo: con concesión habilitada en corte r1, el desfase r2 de ocupaciones produce vision-no-coherente
        verificarEvaluacionPura(structuredClone(entradaAusente), structuredClone(paquete), {
          tipo: "no-determinable",
          motivos: ["vision-no-coherente"],
        });

        // Escenario 8.2: al retirar la concesión del inventario de bloques dentro del corte r1, la guarda previa prevalece
        (concesionBloques as { estado: "habilitada" | "retirada" }).estado = "retirada";
        verificarEvaluacionPura(entradaAusente, paquete, {
          tipo: "no-determinable",
          motivos: ["configuracion-desconocida"],
        });
      }
    });

    // Correspondencia normativa Spec R3 (D5 — Conclusiones y precedencia):
    // Scenario: BLQ-2 R3 Etapa 8.3 — Inventario insuficiente y ocupación contradictoria
    // - WHEN se alcanza la Etapa 8 por bloque ausente, el inventario de bloques solo presenta
    //   insuficiencia de respaldo y las ocupaciones presentan una contradicción pertinente
    // - THEN la guarda previa devuelve no-determinable con motivos: ["configuracion-desconocida"]
    //   antes del diagnóstico de ocupaciones
    it("Scenario: BLQ-2 R3 Etapa 8.3 — Inventario insuficiente y ocupación contradictoria", () => {
      for (const mutarOcupacionContradictoria of [
        (paquete: any) => {
          const univTop = paquete.baseSintetica.universos.find(
            (u: UniversoSintetico<PeriodoPreparado>) => u.universoId === "u-top",
          );
          assert.ok(univTop);
          univTop.miembros = ["h-ef-fantasma-r3"];
        },
        (paquete: any) => {
          const univConf = paquete.baseSintetica.universos.find(
            (u: UniversoSintetico<PeriodoPreparado>) => u.universoId === "u-conf",
          );
          const hechoConf = paquete.baseSintetica.hechos.find(
            (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-inv-conf",
          );
          assert.ok(univConf && hechoConf?.datos.clase === "inventario");
          univConf.miembros = ["h-dup-r3", "h-dup-r3"];
          hechoConf.datos.miembros = ["h-dup-r3", "h-dup-r3"];
        },
        (paquete: any) => {
          const hechoTop = paquete.baseSintetica.hechos.find(
            (h: HechoSintetico<PeriodoPreparado>) => h.hechoId === "h-inv-top",
          );
          assert.ok(hechoTop);
          hechoTop.vigencia = { estado: "retirado", periodo: pDiaCompleto };
        },
      ]) {
        const { entrada, paquete } = crearPaqueteBase();
        const entradaAusente: EntradaEvaluacionCancha = {
          ...entrada,
          bloque: { bloqueId: "B_AUSENTE", revisionSeleccionada: "r1" },
        };
        paquete.espacial = { estado: "desconocida", causa: "no-inicializada" };
        const concesionBloques = aislarConcesionInventarioBloques(paquete, "habilitada");
        mutarOcupacionContradictoria(paquete);

        // Control previo: con concesión habilitada en corte r1, la contradicción pertenece a ocupaciones
        verificarEvaluacionPura(structuredClone(entradaAusente), structuredClone(paquete), {
          tipo: "no-determinable",
          motivos: ["evidencia-contradictoria"],
        });

        // Escenario 8.3: al retirar la concesión del inventario de bloques dentro del corte r1, la guarda previa prevalece
        (concesionBloques as { estado: "habilitada" | "retirada" }).estado = "retirada";
        verificarEvaluacionPura(entradaAusente, paquete, {
          tipo: "no-determinable",
          motivos: ["configuracion-desconocida"],
        });
      }
    });
  });
});
