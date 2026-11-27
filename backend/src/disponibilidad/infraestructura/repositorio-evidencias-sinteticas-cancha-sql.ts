import type { DatabaseSync, SQLOutputValue } from "node:sqlite";
import {
  consultarBloquesConfiguradosCancha,
  type EntradaConsultaBloquesCancha,
  type LecturaBloquesCancha,
  type PuertoLecturaBloquesCancha,
  type ResultadoConsultaBloquesCancha,
} from "../aplicacion/consultar-bloques-configurados-cancha.js";
import type {
  FalloTecnico,
  PuertoEvidenciasDisponibilidadCancha,
} from "../aplicacion/puerto-evidencias-disponibilidad-cancha.js";
import type {
  Ambito,
  ClaseHecho,
  CoherenciaEvidencia,
  ConcesionSintetica,
  ConfiguracionCancha,
  EntradaEvaluacionCancha,
  Evidencia,
  HechoSintetico,
  NoVacia,
  PaqueteEvidencias,
  ProcedenciaSintetica,
  ReferenciaResuelta,
  Respaldo,
  UniversoSintetico,
} from "../dominio/contrato-evaluacion-cancha.js";
import {
  esFechaCivilValida,
  evaluarPeriodo,
  type EntradaPeriodo,
  type ExtremoCompleto,
  type FechaCivil,
  type HoraCivil,
} from "../dominio/periodo-temporal.js";
import { REFERENCIA_FUNCIONAL } from "../dominio/referencia-temporal.js";

export const DDL_ACREDITACION_SINTETICA_CANCHA_DEMO = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS demo_cortes_sinteticos_cancha (
  corte_id TEXT PRIMARY KEY NOT NULL CHECK (typeof(corte_id) = 'text' AND length(trim(corte_id)) > 0),
  conjunto_id TEXT NOT NULL CHECK (typeof(conjunto_id) = 'text' AND length(trim(conjunto_id)) > 0),
  vision_id TEXT NOT NULL CHECK (typeof(vision_id) = 'text' AND length(trim(vision_id)) > 0),
  fuente_control_id TEXT NOT NULL CHECK (typeof(fuente_control_id) = 'text' AND length(trim(fuente_control_id)) > 0),
  revision_control TEXT NOT NULL CHECK (typeof(revision_control) = 'text' AND length(trim(revision_control)) > 0),
  activo INTEGER NOT NULL CHECK (typeof(activo) = 'integer' AND activo IN (0, 1))
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_demo_corte_sintetico_unico_activo
  ON demo_cortes_sinteticos_cancha(activo) WHERE activo = 1;

CREATE TABLE IF NOT EXISTS demo_versiones_corte_sintetico_cancha (
  corte_id TEXT NOT NULL CHECK (typeof(corte_id) = 'text' AND length(trim(corte_id)) > 0),
  fuente_id TEXT NOT NULL CHECK (typeof(fuente_id) = 'text' AND length(trim(fuente_id)) > 0),
  revision TEXT NOT NULL CHECK (typeof(revision) = 'text' AND length(trim(revision)) > 0),
  PRIMARY KEY (corte_id, fuente_id),
  FOREIGN KEY (corte_id) REFERENCES demo_cortes_sinteticos_cancha(corte_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS demo_concesiones_sinteticas_cancha (
  concesion_id TEXT PRIMARY KEY NOT NULL CHECK (typeof(concesion_id) = 'text' AND length(trim(concesion_id)) > 0),
  emisor_id TEXT NOT NULL CHECK (typeof(emisor_id) = 'text' AND length(trim(emisor_id)) > 0),
  fuente_id TEXT NOT NULL CHECK (typeof(fuente_id) = 'text' AND length(trim(fuente_id)) > 0),
  revision TEXT NOT NULL CHECK (typeof(revision) = 'text' AND length(trim(revision)) > 0),
  recurso_id TEXT NOT NULL CHECK (typeof(recurso_id) = 'text' AND length(trim(recurso_id)) > 0),
  habilita_identidad INTEGER NOT NULL CHECK (typeof(habilita_identidad) = 'integer' AND habilita_identidad IN (0, 1)),
  habilita_configuracion INTEGER NOT NULL CHECK (typeof(habilita_configuracion) = 'integer' AND habilita_configuracion IN (0, 1)),
  habilita_inventario_bloques INTEGER NOT NULL CHECK (typeof(habilita_inventario_bloques) = 'integer' AND habilita_inventario_bloques IN (0, 1)),
  ambito_fecha_inicio TEXT NOT NULL CHECK (ambito_fecha_inicio GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ambito_inicio_minuto INTEGER NOT NULL CHECK (typeof(ambito_inicio_minuto) = 'integer' AND ambito_inicio_minuto BETWEEN 0 AND 1439),
  ambito_fecha_fin TEXT NOT NULL CHECK (ambito_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ambito_fin_minuto INTEGER NOT NULL CHECK (typeof(ambito_fin_minuto) = 'integer' AND ambito_fin_minuto BETWEEN 0 AND 1439),
  estado TEXT NOT NULL CHECK (typeof(estado) = 'text' AND estado IN ('habilitada', 'retirada')),
  CHECK (habilita_identidad = 1 OR habilita_configuracion = 1 OR habilita_inventario_bloques = 1),
  CHECK (ambito_fecha_fin > ambito_fecha_inicio OR (ambito_fecha_fin = ambito_fecha_inicio AND ambito_fin_minuto > ambito_inicio_minuto)),
  FOREIGN KEY (recurso_id) REFERENCES demo_recursos_establecimiento(recurso_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS demo_testigos_identidad_sinteticos (
  recurso_id TEXT PRIMARY KEY NOT NULL CHECK (typeof(recurso_id) = 'text' AND length(trim(recurso_id)) > 0),
  hecho_id TEXT NOT NULL UNIQUE CHECK (typeof(hecho_id) = 'text' AND length(trim(hecho_id)) > 0),
  fuente_id TEXT NOT NULL CHECK (typeof(fuente_id) = 'text' AND length(trim(fuente_id)) > 0),
  revision TEXT NOT NULL CHECK (typeof(revision) = 'text' AND length(trim(revision)) > 0),
  emisor_id TEXT NOT NULL CHECK (typeof(emisor_id) = 'text' AND length(trim(emisor_id)) > 0),
  concesion_id TEXT NOT NULL CHECK (typeof(concesion_id) = 'text' AND length(trim(concesion_id)) > 0),
  vigencia_estado TEXT NOT NULL CHECK (typeof(vigencia_estado) = 'text' AND vigencia_estado IN ('vigente', 'retirado')),
  vigencia_fecha_inicio TEXT NOT NULL CHECK (vigencia_fecha_inicio GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  vigencia_inicio_minuto INTEGER NOT NULL CHECK (typeof(vigencia_inicio_minuto) = 'integer' AND vigencia_inicio_minuto BETWEEN 0 AND 1439),
  vigencia_fecha_fin TEXT NOT NULL CHECK (vigencia_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  vigencia_fin_minuto INTEGER NOT NULL CHECK (typeof(vigencia_fin_minuto) = 'integer' AND vigencia_fin_minuto BETWEEN 0 AND 1439),
  CHECK (vigencia_fecha_fin > vigencia_fecha_inicio OR (vigencia_fecha_fin = vigencia_fecha_inicio AND vigencia_fin_minuto > vigencia_inicio_minuto)),
  FOREIGN KEY (recurso_id) REFERENCES demo_recursos_establecimiento(recurso_id) ON DELETE RESTRICT,
  FOREIGN KEY (concesion_id) REFERENCES demo_concesiones_sinteticas_cancha(concesion_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS demo_testigos_configuracion_sinteticos (
  recurso_id TEXT NOT NULL CHECK (typeof(recurso_id) = 'text' AND length(trim(recurso_id)) > 0),
  fecha_inicio TEXT NOT NULL CHECK (fecha_inicio GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  revision TEXT NOT NULL CHECK (typeof(revision) = 'text' AND length(trim(revision)) > 0),
  hecho_id TEXT NOT NULL UNIQUE CHECK (typeof(hecho_id) = 'text' AND length(trim(hecho_id)) > 0),
  fuente_id TEXT NOT NULL CHECK (typeof(fuente_id) = 'text' AND length(trim(fuente_id)) > 0),
  emisor_id TEXT NOT NULL CHECK (typeof(emisor_id) = 'text' AND length(trim(emisor_id)) > 0),
  concesion_id TEXT NOT NULL CHECK (typeof(concesion_id) = 'text' AND length(trim(concesion_id)) > 0),
  cobertura_bloques TEXT NOT NULL CHECK (typeof(cobertura_bloques) = 'text' AND cobertura_bloques IN ('completa', 'parcial')),
  inventario_id TEXT UNIQUE CHECK (inventario_id IS NULL OR (typeof(inventario_id) = 'text' AND length(trim(inventario_id)) > 0)),
  universo_id TEXT UNIQUE CHECK (universo_id IS NULL OR (typeof(universo_id) = 'text' AND length(trim(universo_id)) > 0)),
  ambito_fecha_fin TEXT NOT NULL CHECK (ambito_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ambito_fin_minuto INTEGER NOT NULL CHECK (typeof(ambito_fin_minuto) = 'integer' AND ambito_fin_minuto BETWEEN 0 AND 1439),
  vigencia_estado TEXT NOT NULL CHECK (typeof(vigencia_estado) = 'text' AND vigencia_estado IN ('vigente', 'retirado')),
  vigencia_fecha_inicio TEXT NOT NULL CHECK (vigencia_fecha_inicio GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  vigencia_inicio_minuto INTEGER NOT NULL CHECK (typeof(vigencia_inicio_minuto) = 'integer' AND vigencia_inicio_minuto BETWEEN 0 AND 1439),
  vigencia_fecha_fin TEXT NOT NULL CHECK (vigencia_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  vigencia_fin_minuto INTEGER NOT NULL CHECK (typeof(vigencia_fin_minuto) = 'integer' AND vigencia_fin_minuto BETWEEN 0 AND 1439),
  CHECK (
    (cobertura_bloques = 'completa' AND inventario_id IS NOT NULL AND universo_id IS NOT NULL AND inventario_id <> hecho_id) OR
    (cobertura_bloques = 'parcial' AND inventario_id IS NULL AND universo_id IS NULL)
  ),
  CHECK (ambito_fecha_fin > fecha_inicio OR (ambito_fecha_fin = fecha_inicio AND ambito_fin_minuto > 0)),
  CHECK (vigencia_fecha_fin > vigencia_fecha_inicio OR (vigencia_fecha_fin = vigencia_fecha_inicio AND vigencia_fin_minuto > vigencia_inicio_minuto)),
  PRIMARY KEY (recurso_id, fecha_inicio, revision),
  FOREIGN KEY (recurso_id, fecha_inicio, revision)
    REFERENCES demo_configuraciones_cancha(recurso_id, fecha_inicio, revision) ON DELETE RESTRICT,
  FOREIGN KEY (concesion_id) REFERENCES demo_concesiones_sinteticas_cancha(concesion_id) ON DELETE RESTRICT
);
`;

export type OpcionesRepositorioEvidenciasSinteticas = Readonly<{
  puertoBloquesExterno?: PuertoLecturaBloquesCancha;
  alFijarInstantanea?: () => void;
}>;

const CONTRATO_INVALIDO: FalloTecnico = {
  tipo: "fallo-tecnico",
  causa: "contrato-de-evidencia-invalido",
};

const LECTURA_FALLIDA: FalloTecnico = {
  tipo: "fallo-tecnico",
  causa: "lectura-fallida",
};

const SELECT_CORTE_ACTIVO = `
SELECT corte_id, conjunto_id, vision_id, fuente_control_id, revision_control
FROM demo_cortes_sinteticos_cancha
WHERE activo = 1
ORDER BY corte_id COLLATE BINARY ASC
`;

const SELECT_VERSIONES_CORTE = `
SELECT fuente_id, revision
FROM demo_versiones_corte_sintetico_cancha
WHERE corte_id = ?
ORDER BY fuente_id COLLATE BINARY ASC
`;

const SELECT_RECURSO_Y_BLOQUES = `
SELECT r.recurso_id, r.establecimiento_id, r.modalidad, c.fecha_inicio, c.revision,
       b.rowid IS NOT NULL AS tiene_detalle, b.bloque_id, b.inicio_minuto, b.fecha_fin, b.fin_minuto
FROM demo_recursos_establecimiento AS r
LEFT JOIN demo_configuraciones_cancha AS c
  ON c.recurso_id = r.recurso_id AND c.fecha_inicio = ?
LEFT JOIN demo_bloques_configurados_cancha AS b
  ON b.recurso_id = c.recurso_id AND b.fecha_inicio = c.fecha_inicio AND b.revision = c.revision
WHERE r.recurso_id = ?
ORDER BY c.revision COLLATE BINARY, b.inicio_minuto, b.bloque_id COLLATE BINARY
`;

const SELECT_TESTIGO_IDENTIDAD = `
SELECT recurso_id, hecho_id, fuente_id, revision, emisor_id, concesion_id,
       vigencia_estado, vigencia_fecha_inicio, vigencia_inicio_minuto, vigencia_fecha_fin, vigencia_fin_minuto
FROM demo_testigos_identidad_sinteticos
WHERE recurso_id = ?
`;

const SELECT_TESTIGO_CONFIGURACION = `
SELECT recurso_id, fecha_inicio, revision, hecho_id, fuente_id, emisor_id, concesion_id,
       cobertura_bloques, inventario_id, universo_id, ambito_fecha_fin, ambito_fin_minuto,
       vigencia_estado, vigencia_fecha_inicio, vigencia_inicio_minuto, vigencia_fecha_fin, vigencia_fin_minuto
FROM demo_testigos_configuracion_sinteticos
WHERE recurso_id = ? AND fecha_inicio = ? AND revision = ?
`;

const SELECT_CONCESION = `
SELECT concesion_id, emisor_id, fuente_id, revision, recurso_id,
       habilita_identidad, habilita_configuracion, habilita_inventario_bloques,
       ambito_fecha_inicio, ambito_inicio_minuto, ambito_fecha_fin, ambito_fin_minuto, estado
FROM demo_concesiones_sinteticas_cancha
WHERE concesion_id = ?
`;

type ModalidadDominio = "cancha" | "karaoke" | "salon" | "recreo";

type InstantaneaCapturada = Readonly<{
  dataVersion: bigint;
  totalChanges: bigint;
  cortesActivos: readonly Record<string, SQLOutputValue>[];
  versionesCorte: readonly Record<string, SQLOutputValue>[];
  filasRecursoBloques: readonly Record<string, SQLOutputValue>[];
  testigoIdentidad: Record<string, SQLOutputValue> | undefined;
  testigoConfiguracion: Record<string, SQLOutputValue> | undefined;
  concesionesPorId: ReadonlyMap<string, Record<string, SQLOutputValue> | undefined>;
}>;

type ResultadoLecturaExterna = Readonly<{
  revisionesObservadas: readonly string[];
  resultado: ResultadoConsultaBloquesCancha;
}>;

function esRegistro(valor: unknown): valor is Record<string, unknown> {
  return typeof valor === "object" && valor !== null && !Array.isArray(valor);
}

function esTextoNoVacio(valor: SQLOutputValue): valor is string {
  return typeof valor === "string" && valor.trim().length > 0;
}

function codificarFecha({ anio, mes, dia }: FechaCivil): string {
  return [
    String(anio).padStart(4, "0"),
    String(mes).padStart(2, "0"),
    String(dia).padStart(2, "0"),
  ].join("-");
}

function decodificarFechaValidada(valor: SQLOutputValue): FechaCivil | undefined {
  if (typeof valor !== "string" || valor.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return undefined;
  }
  const [anio, mes, dia] = valor.split("-").map(Number);
  const fecha = { anio, mes, dia };
  return esFechaCivilValida(fecha) ? fecha : undefined;
}

function decodificarFechaCruda(valor: SQLOutputValue): FechaCivil | undefined {
  if (typeof valor !== "string" || valor.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return undefined;
  }
  const [anio, mes, dia] = valor.split("-").map(Number);
  return { anio, mes, dia };
}

function decodificarHora(valor: SQLOutputValue): HoraCivil | undefined {
  if (typeof valor !== "bigint" || valor < 0n || valor > 1439n) {
    return undefined;
  }
  const minutos = Number(valor);
  return { hora: Math.floor(minutos / 60), minuto: minutos % 60 };
}

function construirPeriodoValidado(
  fechaInicioRaw: SQLOutputValue,
  minutoInicioRaw: SQLOutputValue,
  fechaFinRaw: SQLOutputValue,
  minutoFinRaw: SQLOutputValue,
): { inicioFecha: FechaCivil; periodo: EntradaPeriodo } | undefined {
  const fechaInicio = decodificarFechaValidada(fechaInicioRaw);
  const horaInicio = decodificarHora(minutoInicioRaw);
  const fechaFin = decodificarFechaValidada(fechaFinRaw);
  const horaFin = decodificarHora(minutoFinRaw);
  if (!fechaInicio || !horaInicio || !fechaFin || !horaFin) {
    return undefined;
  }
  const periodo: EntradaPeriodo = {
    inicio: { fecha: fechaInicio, hora: horaInicio },
    fin: { fecha: fechaFin, hora: horaFin },
    referencia: { estado: "acreditada", zona: REFERENCIA_FUNCIONAL },
  };
  if (evaluarPeriodo(periodo).estado !== "valido") {
    return undefined;
  }
  return { inicioFecha: fechaInicio, periodo };
}

function mapearModalidadExplicita(literal: string): ModalidadDominio | undefined {
  switch (literal) {
    case "gras_sintetico":
      return "cancha";
    case "karaoke_box":
    case "karaoke":
      return "karaoke";
    case "salon":
      return "salon";
    case "recreo":
      return "recreo";
    default:
      return undefined;
  }
}

function construirLecturaBloquesDesdeFilas(
  filas: readonly Record<string, SQLOutputValue>[],
): { lectura: LecturaBloquesCancha; revisionesObservadas: readonly string[] } {
  if (filas.length === 0) {
    return { lectura: { tipo: "recurso-inexistente" }, revisionesObservadas: [] };
  }

  const { recurso_id: recursoId, modalidad, establecimiento_id: establecimientoId } = filas[0];
  if (
    !esTextoNoVacio(recursoId) ||
    !esTextoNoVacio(establecimientoId) ||
    !esTextoNoVacio(modalidad)
  ) {
    return {
      lectura: { tipo: "fallo-tecnico", causa: "datos-invalidos" },
      revisionesObservadas: [],
    };
  }

  if (modalidad !== "gras_sintetico") {
    return {
      lectura: { tipo: "recurso-leido", recursoId, modalidad: "otra", revisiones: [] },
      revisionesObservadas: [],
    };
  }

  const cabeceras = new Map<string, FechaCivil>();
  for (const fila of filas) {
    if (fila.revision === null && fila.fecha_inicio === null) {
      continue;
    }
    const fecha = decodificarFechaCruda(fila.fecha_inicio);
    if (!esTextoNoVacio(fila.revision) || fecha === undefined) {
      return {
        lectura: { tipo: "fallo-tecnico", causa: "datos-invalidos" },
        revisionesObservadas: [],
      };
    }
    cabeceras.set(fila.revision, fecha);
  }

  const revisionesObservadas = Array.from(cabeceras.keys());
  const revisiones = Array.from(cabeceras, ([revision, fecha]) => ({
    revision,
    fecha,
    bloques:
      cabeceras.size === 1
        ? filas
            .filter((fila) => fila.tiene_detalle === 1n)
            .map((fila) => ({
              bloqueId: fila.bloque_id,
              inicio: { fecha, hora: decodificarHora(fila.inicio_minuto) },
              fin: {
                fecha: decodificarFechaCruda(fila.fecha_fin),
                hora: decodificarHora(fila.fin_minuto),
              },
            }))
        : undefined,
  }));

  return {
    lectura: { tipo: "recurso-leido", recursoId, modalidad: "cancha", revisiones },
    revisionesObservadas,
  };
}

function leerContadoresConexion(db: DatabaseSync): { dataVersion: bigint; totalChanges: bigint } {
  const stmtDv = db.prepare("PRAGMA data_version");
  stmtDv.setReadBigInts(true);
  const filaDv = stmtDv.get() as Record<string, SQLOutputValue> | undefined;
  const stmtTc = db.prepare("SELECT total_changes() AS total_changes");
  stmtTc.setReadBigInts(true);
  const filaTc = stmtTc.get() as Record<string, SQLOutputValue> | undefined;
  const dataVersion = filaDv?.["data_version"];
  const totalChanges = filaTc?.["total_changes"];
  if (typeof dataVersion !== "bigint" || typeof totalChanges !== "bigint") {
    throw new Error("Contadores de conexión SQLite inválidos");
  }
  return { dataVersion, totalChanges };
}

export class RepositorioEvidenciasSinteticasCanchaSql
  implements PuertoEvidenciasDisponibilidadCancha
{
  private readonly puertoExterno?: PuertoLecturaBloquesCancha;
  private readonly alFijarInstantanea?: () => void;

  constructor(
    private readonly db: DatabaseSync,
    opciones?: OpcionesRepositorioEvidenciasSinteticas,
  ) {
    this.puertoExterno = opciones?.puertoBloquesExterno;
    this.alFijarInstantanea = opciones?.alFijarInstantanea;
  }

  async obtener(
    entrada: EntradaEvaluacionCancha,
  ): Promise<
    | Readonly<{ tipo: "obtenida"; paquete: PaqueteEvidencias<EntradaPeriodo> }>
    | FalloTecnico
  > {
    if (this.puertoExterno) {
      return this.obtenerConPuertoExterno(entrada, this.puertoExterno);
    }
    return this.obtenerEnInstantaneaTransaccional(entrada);
  }

  private async obtenerEnInstantaneaTransaccional(
    entrada: EntradaEvaluacionCancha,
  ): Promise<
    | Readonly<{ tipo: "obtenida"; paquete: PaqueteEvidencias<EntradaPeriodo> }>
    | FalloTecnico
  > {
    let instantanea: InstantaneaCapturada;
    try {
      instantanea = this.capturarInstantanea(entrada);
    } catch {
      return LECTURA_FALLIDA;
    }

    const { lectura, revisionesObservadas } = construirLecturaBloquesDesdeFilas(
      instantanea.filasRecursoBloques,
    );
    const resultadoBloques = await consultarBloquesConfiguradosCancha(
      { recursoId: entrada.recursoId, fecha: entrada.fecha },
      { async leer() { return lectura; } },
    );

    if (resultadoBloques.tipo === "entrada-invalida") {
      return CONTRATO_INVALIDO;
    }
    if (resultadoBloques.tipo === "fallo-tecnico") {
      return resultadoBloques.causa === "lectura-fallida"
        ? LECTURA_FALLIDA
        : CONTRATO_INVALIDO;
    }

    return this.ensamblarPaqueteAcreditadoODegradado(
      entrada,
      instantanea,
      resultadoBloques,
      revisionesObservadas,
    );
  }

  private async obtenerConPuertoExterno(
    entrada: EntradaEvaluacionCancha,
    puertoExterno: PuertoLecturaBloquesCancha,
  ): Promise<
    | Readonly<{ tipo: "obtenida"; paquete: PaqueteEvidencias<EntradaPeriodo> }>
    | FalloTecnico
  > {
    let contadoresAntes: { dataVersion: bigint; totalChanges: bigint };
    try {
      contadoresAntes = leerContadoresConexion(this.db);
    } catch {
      return LECTURA_FALLIDA;
    }
    const { dataVersion: dvAntes, totalChanges: tcAntes } = contadoresAntes;

    const externa = await this.ejecutarLecturaBloques({
      recursoId: entrada.recursoId,
      fecha: entrada.fecha,
    }, puertoExterno);

    if (externa.resultado.tipo === "entrada-invalida") {
      return CONTRATO_INVALIDO;
    }
    if (externa.resultado.tipo === "fallo-tecnico") {
      return externa.resultado.causa === "lectura-fallida"
        ? LECTURA_FALLIDA
        : CONTRATO_INVALIDO;
    }

    let instantanea: InstantaneaCapturada;
    try {
      instantanea = this.capturarInstantanea(entrada);
    } catch {
      return LECTURA_FALLIDA;
    }

    const internaConstruida = construirLecturaBloquesDesdeFilas(
      instantanea.filasRecursoBloques,
    );
    const interna = await consultarBloquesConfiguradosCancha(
      { recursoId: entrada.recursoId, fecha: entrada.fecha },
      { async leer() { return internaConstruida.lectura; } },
    );
    if (interna.tipo === "entrada-invalida") {
      return CONTRATO_INVALIDO;
    }
    if (interna.tipo === "fallo-tecnico") {
      return interna.causa === "lectura-fallida" ? LECTURA_FALLIDA : CONTRATO_INVALIDO;
    }

    const huboCambioContador =
      instantanea.dataVersion !== dvAntes || instantanea.totalChanges !== tcAntes;
    const coincidenResultados = resultadosBloquesIguales(
      externa.resultado,
      externa.revisionesObservadas,
      interna,
      internaConstruida.revisionesObservadas,
    );

    const causaNoAcreditada: Extract<CoherenciaEvidencia, { estado: "no-acreditada" }>["causa"] =
      huboCambioContador
        ? "cambio-detectado"
        : !coincidenResultados
          ? "revisiones-incompatibles"
          : "cobertura-de-revisiones-insuficiente";

    return {
      tipo: "obtenida",
      paquete: construirPaqueteDegradado(
        externa.resultado,
        externa.revisionesObservadas,
        causaNoAcreditada,
      ),
    };
  }

  private async ejecutarLecturaBloques(
    consulta: EntradaConsultaBloquesCancha,
    puerto: PuertoLecturaBloquesCancha,
  ): Promise<ResultadoLecturaExterna> {
    let revisionesObservadas: readonly string[] = [];
    const puertoObservado: PuertoLecturaBloquesCancha = {
      leer: async (c) => {
        const lectura = await puerto.leer(c);
        if (
          esRegistro(lectura) &&
          lectura.tipo === "recurso-leido" &&
          Array.isArray(lectura.revisiones)
        ) {
          revisionesObservadas = lectura.revisiones
            .map((item) =>
              esRegistro(item) && typeof item.revision === "string"
                ? item.revision
                : undefined,
            )
            .filter((rev): rev is string => rev !== undefined);
        }
        return lectura;
      },
    };
    const resultado = await consultarBloquesConfiguradosCancha(consulta, puertoObservado);
    return { revisionesObservadas, resultado };
  }

  private capturarInstantanea(entrada: EntradaEvaluacionCancha): InstantaneaCapturada {
    this.db.exec("BEGIN DEFERRED");
    let huboErrorLectura = false;
    try {
      const fechaIso = codificarFecha(entrada.fecha);

      // Primera sentencia de lectura dentro de BEGIN DEFERRED: fija la instantánea en SQLite.
      const stmtCorte = this.db.prepare(SELECT_CORTE_ACTIVO);
      stmtCorte.setReadBigInts(true);
      const cortesActivos = stmtCorte.all() as Record<string, SQLOutputValue>[];

      if (this.alFijarInstantanea) {
        this.alFijarInstantanea();
      }

      const { dataVersion, totalChanges } = leerContadoresConexion(this.db);

      let versionesCorte: Record<string, SQLOutputValue>[] = [];
      if (cortesActivos.length === 1 && typeof cortesActivos[0].corte_id === "string") {
        const stmtVer = this.db.prepare(SELECT_VERSIONES_CORTE);
        stmtVer.setReadBigInts(true);
        versionesCorte = stmtVer.all(cortesActivos[0].corte_id) as Record<
          string,
          SQLOutputValue
        >[];
      }

      const stmtRec = this.db.prepare(SELECT_RECURSO_Y_BLOQUES);
      stmtRec.setReadBigInts(true);
      const filasRecursoBloques = stmtRec.all(
        fechaIso,
        entrada.recursoId,
      ) as Record<string, SQLOutputValue>[];

      const stmtTestId = this.db.prepare(SELECT_TESTIGO_IDENTIDAD);
      stmtTestId.setReadBigInts(true);
      const testigoIdentidad = stmtTestId.get(entrada.recursoId) as
        | Record<string, SQLOutputValue>
        | undefined;

      const revisionesUnicas = new Set<string>();
      for (const f of filasRecursoBloques) {
        if (typeof f.revision === "string" && f.revision.trim().length > 0) {
          revisionesUnicas.add(f.revision);
        }
      }

      let testigoConfiguracion: Record<string, SQLOutputValue> | undefined;
      if (revisionesUnicas.size === 1) {
        const [unicaRevision] = revisionesUnicas;
        const stmtTestCfg = this.db.prepare(SELECT_TESTIGO_CONFIGURACION);
        stmtTestCfg.setReadBigInts(true);
        testigoConfiguracion = stmtTestCfg.get(
          entrada.recursoId,
          fechaIso,
          unicaRevision,
        ) as Record<string, SQLOutputValue> | undefined;
      }

      const concesionIds = new Set<string>();
      if (testigoIdentidad && typeof testigoIdentidad.concesion_id === "string") {
        concesionIds.add(testigoIdentidad.concesion_id);
      }
      if (testigoConfiguracion && typeof testigoConfiguracion.concesion_id === "string") {
        concesionIds.add(testigoConfiguracion.concesion_id);
      }

      const concesionesPorId = new Map<
        string,
        Record<string, SQLOutputValue> | undefined
      >();
      if (concesionIds.size > 0) {
        const stmtConc = this.db.prepare(SELECT_CONCESION);
        stmtConc.setReadBigInts(true);
        for (const id of concesionIds) {
          concesionesPorId.set(
            id,
            stmtConc.get(id) as Record<string, SQLOutputValue> | undefined,
          );
        }
      }

      return {
        dataVersion,
        totalChanges,
        cortesActivos,
        versionesCorte,
        filasRecursoBloques,
        testigoIdentidad,
        testigoConfiguracion,
        concesionesPorId,
      };
    } catch (err) {
      huboErrorLectura = true;
      throw err;
    } finally {
      if (huboErrorLectura) {
        try {
          this.db.exec("ROLLBACK");
        } catch {
          // Conservar la excepción primaria de lectura cuando el cierre secundario falla.
        }
      } else {
        // Tras lecturas sin error, ROLLBACK debe completarse con éxito; si falla,
        // propaga excepción e impide devolver evidencia acreditada o no acreditada.
        this.db.exec("ROLLBACK");
      }
    }
  }

  private ensamblarPaqueteAcreditadoODegradado(
    entrada: EntradaEvaluacionCancha,
    instantanea: InstantaneaCapturada,
    resultadoBloques: Exclude<
      ResultadoConsultaBloquesCancha,
      { tipo: "entrada-invalida" } | { tipo: "fallo-tecnico" }
    >,
    revisionesObservadas: readonly string[],
  ):
    | Readonly<{ tipo: "obtenida"; paquete: PaqueteEvidencias<EntradaPeriodo> }>
    | FalloTecnico {
    if (instantanea.cortesActivos.length > 1) {
      return CONTRATO_INVALIDO;
    }

    // Sin corte sintético activo: degradar sin fabricar acreditaciones.
    if (instantanea.cortesActivos.length === 0) {
      return {
        tipo: "obtenida",
        paquete: construirPaqueteDegradado(
          resultadoBloques,
          revisionesObservadas,
          "cobertura-de-revisiones-insuficiente",
        ),
      };
    }

    const filaCorte = instantanea.cortesActivos[0];
    const corteId = filaCorte.corte_id;
    const conjuntoId = filaCorte.conjunto_id;
    const visionId = filaCorte.vision_id;
    const fuenteControlId = filaCorte.fuente_control_id;
    const revisionControl = filaCorte.revision_control;
    if (
      !esTextoNoVacio(corteId) ||
      !esTextoNoVacio(conjuntoId) ||
      !esTextoNoVacio(visionId) ||
      !esTextoNoVacio(fuenteControlId) ||
      !esTextoNoVacio(revisionControl)
    ) {
      return CONTRATO_INVALIDO;
    }

    const versionesLista: { fuenteId: string; revision: string }[] = [];
    const versionesMapa = new Map<string, string>();
    for (const v of instantanea.versionesCorte) {
      if (!esTextoNoVacio(v.fuente_id) || !esTextoNoVacio(v.revision)) {
        return CONTRATO_INVALIDO;
      }
      if (versionesMapa.has(v.fuente_id)) {
        return CONTRATO_INVALIDO;
      }
      versionesMapa.set(v.fuente_id, v.revision);
      versionesLista.push({ fuenteId: v.fuente_id, revision: v.revision });
    }

    const revisionControlEnManifiesto = versionesMapa.get(fuenteControlId);
    if (revisionControlEnManifiesto === undefined) {
      return {
        tipo: "obtenida",
        paquete: construirPaqueteDegradado(
          resultadoBloques,
          revisionesObservadas,
          "cobertura-de-revisiones-insuficiente",
        ),
      };
    }
    if (revisionControlEnManifiesto !== revisionControl) {
      return {
        tipo: "obtenida",
        paquete: construirPaqueteDegradado(
          resultadoBloques,
          revisionesObservadas,
          "revisiones-incompatibles",
        ),
      };
    }

    const [primeraVersion, ...restoVersiones] = versionesLista;
    const versionesNoVacias: NoVacia<{ fuenteId: string; revision: string }> = [
      primeraVersion,
      ...restoVersiones,
    ];

    const ambitoSeleccion: Ambito<EntradaPeriodo> = {
      recursoId: entrada.recursoId,
      uso: "cancha",
      fecha: entrada.fecha,
      periodo: entrada.periodoSeleccionado,
    };

    const procedenciaControl: ProcedenciaSintetica = {
      naturaleza: "sintetica",
      conjuntoId,
      visionId,
      fuenteId: fuenteControlId,
      revision: revisionControl,
    };

    const mecanismoRefId = `ref:corte:mecanismo:${corteId}`;
    const coherenciaRefId = `ref:corte:coherencia:${corteId}`;

    const referencias: ReferenciaResuelta<EntradaPeriodo>[] = [
      {
        ref: mecanismoRefId,
        ambito: ambitoSeleccion,
        procedencia: procedenciaControl,
        clase: "mecanismo",
        corteId,
      },
      {
        ref: coherenciaRefId,
        ambito: ambitoSeleccion,
        procedencia: procedenciaControl,
        clase: "coherencia",
        corteId,
      },
    ];

    const hechos: HechoSintetico<EntradaPeriodo>[] = [];
    const universos: UniversoSintetico<EntradaPeriodo>[] = [];
    const concesionesEmitidas = new Map<string, ConcesionSintetica<EntradaPeriodo>>();
    const idsHechos = new Set<string>();
    const idsReferencias = new Set<string>([mecanismoRefId, coherenciaRefId]);
    const idsEvidencias = new Set<string>();

    const registrarConcesion = (
      concesionId: string,
    ):
      | { ok: true; concesion: ConcesionSintetica<EntradaPeriodo>; raw: Record<string, SQLOutputValue> }
      | { ok: false } => {
      const fila = instantanea.concesionesPorId.get(concesionId);
      if (!fila) {
        return { ok: false };
      }
      const existente = concesionesEmitidas.get(concesionId);
      if (existente) {
        return { ok: true, concesion: existente, raw: fila };
      }
      if (
        !esTextoNoVacio(fila.concesion_id) ||
        !esTextoNoVacio(fila.emisor_id) ||
        !esTextoNoVacio(fila.fuente_id) ||
        !esTextoNoVacio(fila.revision) ||
        !esTextoNoVacio(fila.recurso_id) ||
        (fila.estado !== "habilitada" && fila.estado !== "retirada")
      ) {
        return { ok: false };
      }
      const clases: ClaseHecho[] = [];
      if (fila.habilita_identidad === 1n) clases.push("identidad");
      else if (fila.habilita_identidad !== 0n) return { ok: false };
      if (fila.habilita_configuracion === 1n) clases.push("configuracion");
      else if (fila.habilita_configuracion !== 0n) return { ok: false };
      if (fila.habilita_inventario_bloques === 1n) clases.push("inventario");
      else if (fila.habilita_inventario_bloques !== 0n) return { ok: false };
      if (clases.length === 0) {
        return { ok: false };
      }
      const ambitoConstruido = construirPeriodoValidado(
        fila.ambito_fecha_inicio,
        fila.ambito_inicio_minuto,
        fila.ambito_fecha_fin,
        fila.ambito_fin_minuto,
      );
      if (!ambitoConstruido) {
        return { ok: false };
      }
      const [c0, ...cResto] = clases;
      const concesion: ConcesionSintetica<EntradaPeriodo> = {
        concesionId: fila.concesion_id,
        emisorId: fila.emisor_id,
        fuenteId: fila.fuente_id,
        revision: fila.revision,
        clases: [c0, ...cResto],
        ambito: {
          recursoId: fila.recurso_id,
          uso: "cancha",
          fecha: ambitoConstruido.inicioFecha,
          periodo: ambitoConstruido.periodo,
        },
        estado: fila.estado,
      };
      concesionesEmitidas.set(concesionId, concesion);
      return { ok: true, concesion, raw: fila };
    };

    const registrarReferenciasRespaldo = (
      prefijo: string,
      hechoId: string,
      concesionId: string,
      regla: "igualdad-con-testigo" | "proyeccion-exhaustiva",
      ambito: Ambito<EntradaPeriodo>,
      procedencia: ProcedenciaSintetica,
      fuenteId: string,
      revision: string,
    ): Respaldo | undefined => {
      const evidenciaId = `ev:${prefijo}:${hechoId}`;
      const criterioRef = `ref:${prefijo}:${hechoId}:criterio`;
      const acreditacionRef = `ref:${prefijo}:${hechoId}:acreditacion`;
      const vigenciaRef = `ref:${prefijo}:${hechoId}:vigencia`;
      if (
        idsEvidencias.has(evidenciaId) ||
        idsReferencias.has(criterioRef) ||
        idsReferencias.has(acreditacionRef) ||
        idsReferencias.has(vigenciaRef)
      ) {
        return undefined;
      }
      idsEvidencias.add(evidenciaId);
      idsReferencias.add(criterioRef);
      idsReferencias.add(acreditacionRef);
      idsReferencias.add(vigenciaRef);
      referencias.push(
        {
          ref: criterioRef,
          ambito,
          procedencia,
          clase: "criterio",
          regla,
        },
        {
          ref: acreditacionRef,
          ambito,
          procedencia,
          clase: "acreditacion",
          hechoId,
          concesionId,
        },
        {
          ref: vigenciaRef,
          ambito,
          procedencia,
          clase: "vigencia",
          hechoId,
        },
      );
      return {
        evidenciaId,
        fuenteId,
        revision,
        hechoId,
        criterioRef,
        acreditacionRef,
        vigenciaRef,
      };
    };

    // 1. Identidad del recurso
    let evidenciaRecurso: PaqueteEvidencias<EntradaPeriodo>["recurso"];
    if (resultadoBloques.tipo === "recurso-inexistente") {
      if (instantanea.testigoIdentidad !== undefined) {
        return CONTRATO_INVALIDO;
      }
      evidenciaRecurso = { estado: "desconocida", causa: "ausente" };
    } else {
      const filaRec = instantanea.filasRecursoBloques[0];
      const recursoIdDb = filaRec?.recurso_id;
      const establecimientoIdDb = filaRec?.establecimiento_id;
      const modalidadDb = filaRec?.modalidad;
      if (
        !esTextoNoVacio(recursoIdDb) ||
        recursoIdDb !== entrada.recursoId ||
        !esTextoNoVacio(establecimientoIdDb) ||
        !esTextoNoVacio(modalidadDb)
      ) {
        return CONTRATO_INVALIDO;
      }

      if (!instantanea.testigoIdentidad) {
        evidenciaRecurso = { estado: "desconocida", causa: "sin-acreditacion" };
      } else {
        const tId = instantanea.testigoIdentidad;
        const modalidadMapeada = mapearModalidadExplicita(modalidadDb);
        if (
          !modalidadMapeada ||
          !esTextoNoVacio(tId.recurso_id) ||
          tId.recurso_id !== recursoIdDb ||
          !esTextoNoVacio(tId.hecho_id) ||
          !esTextoNoVacio(tId.fuente_id) ||
          !esTextoNoVacio(tId.revision) ||
          !esTextoNoVacio(tId.emisor_id) ||
          !esTextoNoVacio(tId.concesion_id) ||
          (tId.vigencia_estado !== "vigente" && tId.vigencia_estado !== "retirado") ||
          idsHechos.has(tId.hecho_id)
        ) {
          return CONTRATO_INVALIDO;
        }
        const vigenciaId = construirPeriodoValidado(
          tId.vigencia_fecha_inicio,
          tId.vigencia_inicio_minuto,
          tId.vigencia_fecha_fin,
          tId.vigencia_fin_minuto,
        );
        if (!vigenciaId) {
          return CONTRATO_INVALIDO;
        }
        const regConc = registrarConcesion(tId.concesion_id);
        if (!regConc.ok) {
          return CONTRATO_INVALIDO;
        }

        idsHechos.add(tId.hecho_id);
        const procedenciaId: ProcedenciaSintetica = {
          naturaleza: "sintetica",
          conjuntoId,
          visionId,
          fuenteId: tId.fuente_id,
          revision: tId.revision,
        };
        const ambitoId: Ambito<EntradaPeriodo> = {
          recursoId: recursoIdDb,
          uso: "cancha",
          fecha: vigenciaId.inicioFecha,
          periodo: vigenciaId.periodo,
        };
        const respaldoId = registrarReferenciasRespaldo(
          "identidad",
          tId.hecho_id,
          tId.concesion_id,
          "igualdad-con-testigo",
          ambitoId,
          procedenciaId,
          tId.fuente_id,
          tId.revision,
        );
        if (!respaldoId) {
          return CONTRATO_INVALIDO;
        }

        const contenidoIdentidad = {
          recursoId: recursoIdDb,
          establecimientoId: establecimientoIdDb,
          modalidad: modalidadMapeada,
        } as const;

        hechos.push({
          hechoId: tId.hecho_id,
          procedencia: procedenciaId,
          ambito: ambitoId,
          emisorId: tId.emisor_id,
          vigencia: {
            estado: tId.vigencia_estado,
            periodo: vigenciaId.periodo,
          },
          datos: {
            clase: "identidad",
            ...contenidoIdentidad,
          },
        });

        evidenciaRecurso = {
          estado: "conocida",
          respaldo: respaldoId,
          contenido: contenidoIdentidad,
        };
      }
    }

    // 2. Configuración de bloques
    let evidenciaConfiguracion: Evidencia<ConfiguracionCancha<EntradaPeriodo>>;
    switch (resultadoBloques.tipo) {
      case "recurso-inexistente":
      case "configuracion-ausente":
        if (instantanea.testigoConfiguracion !== undefined) {
          return CONTRATO_INVALIDO;
        }
        evidenciaConfiguracion = { estado: "desconocida", causa: "ausente" };
        break;
      case "modalidad-fuera-de-alcance":
        evidenciaConfiguracion = { estado: "desconocida", causa: "no-inicializada" };
        break;
      case "multiples-revisiones": {
        if (revisionesObservadas.length < 2) {
          return CONTRATO_INVALIDO;
        }
        const [r0, ...rResto] = revisionesObservadas;
        evidenciaConfiguracion = {
          estado: "contradictoria",
          referencias: [r0, ...rResto],
        };
        break;
      }
      case "configuracion-registrada": {
        const tCfg = instantanea.testigoConfiguracion;
        if (!tCfg) {
          evidenciaConfiguracion = { estado: "desconocida", causa: "sin-acreditacion" };
          break;
        }
        if (
          !esTextoNoVacio(tCfg.recurso_id) ||
          tCfg.recurso_id !== entrada.recursoId ||
          !esTextoNoVacio(tCfg.revision) ||
          tCfg.revision !== resultadoBloques.revision ||
          !esTextoNoVacio(tCfg.hecho_id) ||
          !esTextoNoVacio(tCfg.fuente_id) ||
          !esTextoNoVacio(tCfg.emisor_id) ||
          !esTextoNoVacio(tCfg.concesion_id) ||
          (tCfg.cobertura_bloques !== "completa" && tCfg.cobertura_bloques !== "parcial") ||
          (tCfg.vigencia_estado !== "vigente" && tCfg.vigencia_estado !== "retirado") ||
          idsHechos.has(tCfg.hecho_id)
        ) {
          return CONTRATO_INVALIDO;
        }

        const fechaCfg = decodificarFechaValidada(tCfg.fecha_inicio);
        if (
          !fechaCfg ||
          fechaCfg.anio !== entrada.fecha.anio ||
          fechaCfg.mes !== entrada.fecha.mes ||
          fechaCfg.dia !== entrada.fecha.dia
        ) {
          return CONTRATO_INVALIDO;
        }

        const ambitoCfgPeriodo = construirPeriodoValidado(
          tCfg.fecha_inicio,
          0n,
          tCfg.ambito_fecha_fin,
          tCfg.ambito_fin_minuto,
        );
        const vigenciaCfgPeriodo = construirPeriodoValidado(
          tCfg.vigencia_fecha_inicio,
          tCfg.vigencia_inicio_minuto,
          tCfg.vigencia_fecha_fin,
          tCfg.vigencia_fin_minuto,
        );
        if (!ambitoCfgPeriodo || !vigenciaCfgPeriodo) {
          return CONTRATO_INVALIDO;
        }

        const regConcCfg = registrarConcesion(tCfg.concesion_id);
        if (!regConcCfg.ok) {
          return CONTRATO_INVALIDO;
        }

        if (tCfg.cobertura_bloques === "completa") {
          if (
            !esTextoNoVacio(tCfg.inventario_id) ||
            !esTextoNoVacio(tCfg.universo_id) ||
            tCfg.inventario_id === tCfg.hecho_id ||
            idsHechos.has(tCfg.inventario_id)
          ) {
            return CONTRATO_INVALIDO;
          }
          // Semántica estricta de cobertura completa: exige autorización explícita
          // de inventario en la misma concesión; sin ella degrada a sin-acreditacion.
          if (regConcCfg.raw.habilita_inventario_bloques !== 1n) {
            evidenciaConfiguracion = {
              estado: "desconocida",
              causa: "sin-acreditacion",
            };
            break;
          }
        } else if (tCfg.inventario_id !== null || tCfg.universo_id !== null) {
          return CONTRATO_INVALIDO;
        }

        idsHechos.add(tCfg.hecho_id);
        const procedenciaCfg: ProcedenciaSintetica = {
          naturaleza: "sintetica",
          conjuntoId,
          visionId,
          fuenteId: tCfg.fuente_id,
          revision: resultadoBloques.revision,
        };
        const ambitoCfg: Ambito<EntradaPeriodo> = {
          recursoId: entrada.recursoId,
          uso: "cancha",
          fecha: entrada.fecha,
          periodo: ambitoCfgPeriodo.periodo,
        };
        const respaldoCfg = registrarReferenciasRespaldo(
          "configuracion",
          tCfg.hecho_id,
          tCfg.concesion_id,
          "igualdad-con-testigo",
          ambitoCfg,
          procedenciaCfg,
          tCfg.fuente_id,
          resultadoBloques.revision,
        );
        if (!respaldoCfg) {
          return CONTRATO_INVALIDO;
        }

        const bloquesEntrada = resultadoBloques.bloques.map((b) => ({
          bloqueId: b.bloqueId,
          periodo: {
            inicio: b.inicio,
            fin: b.fin,
            referencia: { estado: "acreditada", zona: b.referencia },
          } satisfies EntradaPeriodo,
        }));

        hechos.push({
          hechoId: tCfg.hecho_id,
          procedencia: procedenciaCfg,
          ambito: ambitoCfg,
          emisorId: tCfg.emisor_id,
          vigencia: {
            estado: tCfg.vigencia_estado,
            periodo: vigenciaCfgPeriodo.periodo,
          },
          datos: {
            clase: "configuracion",
            revisionConfiguracion: resultadoBloques.revision,
            bloques: bloquesEntrada,
          },
        });

        let coberturaConfig: ConfiguracionCancha<EntradaPeriodo>["cobertura"];
        if (tCfg.cobertura_bloques === "completa") {
          const inventarioId = tCfg.inventario_id as string;
          const universoId = tCfg.universo_id as string;
          idsHechos.add(inventarioId);

          const elementosIds = bloquesEntrada.map((b) => b.bloqueId);
          universos.push({
            universoId,
            procedencia: procedenciaCfg,
            ambito: ambitoCfg,
            consulta: "bloques",
            aplicabilidad: "aplica",
            miembros: elementosIds,
          });

          hechos.push({
            hechoId: inventarioId,
            procedencia: procedenciaCfg,
            ambito: ambitoCfg,
            emisorId: tCfg.emisor_id,
            vigencia: {
              estado: tCfg.vigencia_estado,
              periodo: vigenciaCfgPeriodo.periodo,
            },
            datos: {
              clase: "inventario",
              consulta: "bloques",
              estado: "enumerado",
              miembros: elementosIds,
              universoRef: universoId,
            },
          });

          const respaldoInv = registrarReferenciasRespaldo(
            "inventario",
            inventarioId,
            tCfg.concesion_id,
            "proyeccion-exhaustiva",
            ambitoCfg,
            procedenciaCfg,
            tCfg.fuente_id,
            resultadoBloques.revision,
          );
          const fundamentoRef = `ref:cobertura:bloques:${inventarioId}`;
          if (!respaldoInv || idsReferencias.has(fundamentoRef)) {
            return CONTRATO_INVALIDO;
          }
          idsReferencias.add(fundamentoRef);

          referencias.push({
            ref: fundamentoRef,
            ambito: ambitoCfg,
            procedencia: procedenciaCfg,
            clase: "cobertura",
            inventarioId,
            consulta: "bloques",
            elementosIds,
            respaldoInventario: respaldoInv,
          });

          coberturaConfig = {
            estado: "completa",
            fundamentoRef,
          };
        } else {
          coberturaConfig = {
            estado: "parcial",
            faltantes: [
              {
                faltanteId: `faltante:configuracion:${tCfg.hecho_id}`,
                clase: "configuracion",
                delimitacion: { estado: "desconocida" },
              },
            ],
          };
        }

        evidenciaConfiguracion = {
          estado: "conocida",
          respaldo: respaldoCfg,
          contenido: {
            recursoId: entrada.recursoId,
            fecha: entrada.fecha,
            revisionConfiguracion: resultadoBloques.revision,
            cobertura: coberturaConfig,
            bloques: bloquesEntrada,
          },
        };
        break;
      }
    }

    return {
      tipo: "obtenida",
      paquete: {
        naturaleza: "sintetica",
        baseSintetica: {
          conjuntoId,
          corte: {
            corteId,
            visionId,
            versiones: versionesNoVacias,
          },
          concesiones: Array.from(concesionesEmitidas.values()),
          universos,
          hechos,
        },
        referencias,
        recurso: evidenciaRecurso,
        configuracion: evidenciaConfiguracion,
        espacial: { estado: "desconocida", causa: "no-inicializada" },
        ocupaciones: { estado: "desconocida", causa: "no-inicializada" },
        coherencia: {
          estado: "acreditada",
          visionId,
          mecanismoRef: mecanismoRefId,
          revisiones: versionesNoVacias,
          respaldoRef: coherenciaRefId,
        },
      },
    };
  }
}

function mismoExtremo(a: ExtremoCompleto, b: ExtremoCompleto): boolean {
  return (
    a.fecha.anio === b.fecha.anio &&
    a.fecha.mes === b.fecha.mes &&
    a.fecha.dia === b.fecha.dia &&
    a.hora.hora === b.hora.hora &&
    a.hora.minuto === b.hora.minuto
  );
}

function resultadosBloquesIguales(
  a: Exclude<ResultadoConsultaBloquesCancha, { tipo: "entrada-invalida" } | { tipo: "fallo-tecnico" }>,
  revA: readonly string[],
  b: Exclude<ResultadoConsultaBloquesCancha, { tipo: "entrada-invalida" } | { tipo: "fallo-tecnico" }>,
  revB: readonly string[],
): boolean {
  if (a.tipo !== b.tipo) return false;
  if (a.tipo === "multiples-revisiones") {
    if (revA.length !== revB.length) return false;
    const setB = new Set(revB);
    return revA.every((r) => setB.has(r));
  }
  if (a.tipo === "configuracion-registrada" && b.tipo === "configuracion-registrada") {
    if (a.revision !== b.revision || a.bloques.length !== b.bloques.length) {
      return false;
    }
    for (let i = 0; i < a.bloques.length; i++) {
      const ba = a.bloques[i];
      const bb = b.bloques[i];
      if (
        ba.bloqueId !== bb.bloqueId ||
        !mismoExtremo(ba.inicio, bb.inicio) ||
        !mismoExtremo(ba.fin, bb.fin)
      ) {
        return false;
      }
    }
  }
  return true;
}

function construirPaqueteDegradado(
  resultado: Exclude<
    ResultadoConsultaBloquesCancha,
    { tipo: "entrada-invalida" } | { tipo: "fallo-tecnico" }
  >,
  revisionesObservadas: readonly string[],
  causaCoherencia: Extract<CoherenciaEvidencia, { estado: "no-acreditada" }>["causa"],
): PaqueteEvidencias<EntradaPeriodo> {
  const recurso: PaqueteEvidencias<EntradaPeriodo>["recurso"] =
    resultado.tipo === "recurso-inexistente"
      ? { estado: "desconocida", causa: "ausente" }
      : { estado: "desconocida", causa: "sin-acreditacion" };

  let configuracion: Evidencia<ConfiguracionCancha<EntradaPeriodo>>;
  switch (resultado.tipo) {
    case "recurso-inexistente":
    case "configuracion-ausente":
      configuracion = { estado: "desconocida", causa: "ausente" };
      break;
    case "modalidad-fuera-de-alcance":
      configuracion = { estado: "desconocida", causa: "no-inicializada" };
      break;
    case "configuracion-registrada":
      configuracion = { estado: "desconocida", causa: "sin-acreditacion" };
      break;
    case "multiples-revisiones": {
      const [r0 = "rev-multiple-1", r1 = "rev-multiple-2", ...resto] = revisionesObservadas;
      configuracion = {
        estado: "contradictoria",
        referencias: [r0, r1, ...resto],
      };
      break;
    }
  }

  return {
    naturaleza: "sintetica",
    baseSintetica: {
      conjuntoId: "sqlite-demo-no-acreditado",
      corte: {
        corteId: "corte-no-acreditado",
        visionId: "vision-no-acreditada",
        versiones: [
          {
            fuenteId: "sqlite-demo-bloques-cancha",
            revision: "sin-acreditacion",
          },
        ],
      },
      concesiones: [],
      universos: [],
      hechos: [],
    },
    referencias: [],
    recurso,
    configuracion,
    espacial: { estado: "desconocida", causa: "no-inicializada" },
    ocupaciones: { estado: "desconocida", causa: "no-inicializada" },
    coherencia: {
      estado: "no-acreditada",
      causa: causaCoherencia,
    },
  };
}
