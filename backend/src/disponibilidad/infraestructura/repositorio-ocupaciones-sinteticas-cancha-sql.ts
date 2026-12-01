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
  ClaseEfecto,
  ClaseHecho,
  CoberturaClase,
  CoherenciaEvidencia,
  ConcesionSintetica,
  ConfiguracionCancha,
  EntradaEvaluacionCancha,
  Evidencia,
  EvidenciaOcupaciones,
  HechoSintetico,
  NoVacia,
  PaqueteEvidencias,
  ProcedenciaSintetica,
  ReferenciaResuelta,
  Respaldo,
  UniversoSintetico,
} from "../dominio/contrato-evaluacion-cancha.js";
import {
  compararExtremos,
  esFechaCivilValida,
  evaluarPeriodo,
  type EntradaPeriodo,
  type ExtremoCompleto,
  type FechaCivil,
  type HoraCivil,
  type PeriodoValidado,
} from "../dominio/periodo-temporal.js";
import { REFERENCIA_FUNCIONAL } from "../dominio/referencia-temporal.js";
import { FILTRO_REVISION_VIGENTE_PILOTO } from "./repositorio-bloques-configurados-cancha-sql.js";

export const DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS demo_concesiones_ocupacion_sinteticas_cancha (
  concesion_id TEXT PRIMARY KEY NOT NULL CHECK (typeof(concesion_id) = 'text' AND length(trim(concesion_id)) > 0),
  emisor_id TEXT NOT NULL CHECK (typeof(emisor_id) = 'text' AND length(trim(emisor_id)) > 0),
  fuente_id TEXT NOT NULL CHECK (typeof(fuente_id) = 'text' AND length(trim(fuente_id)) > 0),
  revision TEXT NOT NULL CHECK (typeof(revision) = 'text' AND length(trim(revision)) > 0),
  recurso_id TEXT NOT NULL CHECK (typeof(recurso_id) = 'text' AND length(trim(recurso_id)) > 0),
  habilita_efecto INTEGER NOT NULL CHECK (typeof(habilita_efecto) = 'integer' AND habilita_efecto IN (0, 1)),
  habilita_inventario_ocupaciones INTEGER NOT NULL CHECK (typeof(habilita_inventario_ocupaciones) = 'integer' AND habilita_inventario_ocupaciones IN (0, 1)),
  ambito_fecha_inicio TEXT NOT NULL CHECK (ambito_fecha_inicio GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ambito_inicio_minuto INTEGER NOT NULL CHECK (typeof(ambito_inicio_minuto) = 'integer' AND ambito_inicio_minuto BETWEEN 0 AND 1439),
  ambito_fecha_fin TEXT NOT NULL CHECK (ambito_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ambito_fin_minuto INTEGER NOT NULL CHECK (typeof(ambito_fin_minuto) = 'integer' AND ambito_fin_minuto BETWEEN 0 AND 1439),
  estado TEXT NOT NULL CHECK (typeof(estado) = 'text' AND estado IN ('habilitada', 'retirada')),
  CHECK (habilita_efecto = 1 OR habilita_inventario_ocupaciones = 1),
  CHECK (ambito_fecha_fin > ambito_fecha_inicio OR (ambito_fecha_fin = ambito_fecha_inicio AND ambito_fin_minuto > ambito_inicio_minuto)),
  FOREIGN KEY (recurso_id) REFERENCES demo_recursos_establecimiento(recurso_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS demo_contenedor_ocupaciones_sinteticas_cancha (
  contenedor_id TEXT PRIMARY KEY NOT NULL CHECK (typeof(contenedor_id) = 'text' AND length(trim(contenedor_id)) > 0),
  recurso_id TEXT NOT NULL CHECK (typeof(recurso_id) = 'text' AND length(trim(recurso_id)) > 0),
  fecha_consulta TEXT NOT NULL CHECK (fecha_consulta GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  estado_contenedor TEXT NOT NULL CHECK (typeof(estado_contenedor) = 'text' AND estado_contenedor IN ('conocida', 'desconocida', 'contradictoria')),
  clase_respaldo_exterior TEXT CHECK (clase_respaldo_exterior IS NULL OR clase_respaldo_exterior IN ('compromiso-confirmado', 'compromiso-externo', 'restriccion-operativa', 'efecto-de-recurso-relacionado', 'tiempo-operativo')),
  inventario_respaldo_id TEXT CHECK (inventario_respaldo_id IS NULL OR (typeof(inventario_respaldo_id) = 'text' AND length(trim(inventario_respaldo_id)) > 0)),
  fuente_id TEXT CHECK (fuente_id IS NULL OR (typeof(fuente_id) = 'text' AND length(trim(fuente_id)) > 0)),
  revision TEXT CHECK (revision IS NULL OR (typeof(revision) = 'text' AND length(trim(revision)) > 0)),
  concesion_id TEXT CHECK (concesion_id IS NULL OR (typeof(concesion_id) = 'text' AND length(trim(concesion_id)) > 0)),
  ambito_inicio_minuto INTEGER CHECK (ambito_inicio_minuto IS NULL OR (typeof(ambito_inicio_minuto) = 'integer' AND ambito_inicio_minuto BETWEEN 0 AND 1439)),
  ambito_fecha_fin TEXT CHECK (ambito_fecha_fin IS NULL OR ambito_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ambito_fin_minuto INTEGER CHECK (ambito_fin_minuto IS NULL OR (typeof(ambito_fin_minuto) = 'integer' AND ambito_fin_minuto BETWEEN 0 AND 1439)),
  causa_desconocida TEXT CHECK (causa_desconocida IS NULL OR causa_desconocida IN ('ausente', 'no-inicializada', 'sin-acreditacion', 'vigencia-no-acreditada')),
  referencias_conflicto_json TEXT CHECK (referencias_conflicto_json IS NULL OR (typeof(referencias_conflicto_json) = 'text' AND json_valid(referencias_conflicto_json))),
  CHECK (
    (estado_contenedor = 'conocida' AND clase_respaldo_exterior IS NOT NULL AND inventario_respaldo_id IS NOT NULL AND fuente_id IS NOT NULL AND revision IS NOT NULL AND concesion_id IS NOT NULL AND ambito_inicio_minuto IS NOT NULL AND ambito_fecha_fin IS NOT NULL AND ambito_fin_minuto IS NOT NULL AND causa_desconocida IS NULL AND referencias_conflicto_json IS NULL AND (ambito_fecha_fin > fecha_consulta OR (ambito_fecha_fin = fecha_consulta AND ambito_fin_minuto > ambito_inicio_minuto))) OR
    (estado_contenedor = 'desconocida' AND causa_desconocida IS NOT NULL AND clase_respaldo_exterior IS NULL AND inventario_respaldo_id IS NULL AND fuente_id IS NULL AND revision IS NULL AND concesion_id IS NULL AND ambito_inicio_minuto IS NULL AND ambito_fecha_fin IS NULL AND ambito_fin_minuto IS NULL AND referencias_conflicto_json IS NULL) OR
    (estado_contenedor = 'contradictoria' AND referencias_conflicto_json IS NOT NULL AND clase_respaldo_exterior IS NULL AND inventario_respaldo_id IS NULL AND fuente_id IS NULL AND revision IS NULL AND concesion_id IS NULL AND ambito_inicio_minuto IS NULL AND ambito_fecha_fin IS NULL AND ambito_fin_minuto IS NULL AND causa_desconocida IS NULL)
  ),
  FOREIGN KEY (recurso_id) REFERENCES demo_recursos_establecimiento(recurso_id) ON DELETE RESTRICT,
  FOREIGN KEY (concesion_id) REFERENCES demo_concesiones_ocupacion_sinteticas_cancha(concesion_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS demo_coberturas_ocupacion_sinteticas_cancha (
  cobertura_id TEXT PRIMARY KEY NOT NULL CHECK (typeof(cobertura_id) = 'text' AND length(trim(cobertura_id)) > 0),
  recurso_id TEXT NOT NULL CHECK (typeof(recurso_id) = 'text' AND length(trim(recurso_id)) > 0),
  fecha_consulta TEXT NOT NULL CHECK (fecha_consulta GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  clase_efecto TEXT NOT NULL CHECK (clase_efecto IN ('compromiso-confirmado', 'compromiso-externo', 'restriccion-operativa', 'efecto-de-recurso-relacionado', 'tiempo-operativo')),
  estado_cobertura TEXT NOT NULL CHECK (estado_cobertura IN ('completa', 'no-aplicable', 'parcial', 'desconocida', 'no-inicializada')),
  inventario_id TEXT UNIQUE CHECK (inventario_id IS NULL OR (typeof(inventario_id) = 'text' AND length(trim(inventario_id)) > 0)),
  estado_inventario TEXT CHECK (estado_inventario IS NULL OR estado_inventario IN ('enumerado', 'no-aplicable')),
  universo_id TEXT UNIQUE CHECK (universo_id IS NULL OR (typeof(universo_id) = 'text' AND length(trim(universo_id)) > 0)),
  aplicabilidad_universo TEXT CHECK (aplicabilidad_universo IS NULL OR aplicabilidad_universo IN ('aplica', 'no-aplica')),
  miembros_universo_json TEXT CHECK (miembros_universo_json IS NULL OR (typeof(miembros_universo_json) = 'text' AND json_valid(miembros_universo_json))),
  miembros_inventario_json TEXT CHECK (miembros_inventario_json IS NULL OR (typeof(miembros_inventario_json) = 'text' AND json_valid(miembros_inventario_json))),
  fuente_id TEXT CHECK (fuente_id IS NULL OR (typeof(fuente_id) = 'text' AND length(trim(fuente_id)) > 0)),
  revision TEXT CHECK (revision IS NULL OR (typeof(revision) = 'text' AND length(trim(revision)) > 0)),
  emisor_id TEXT CHECK (emisor_id IS NULL OR (typeof(emisor_id) = 'text' AND length(trim(emisor_id)) > 0)),
  concesion_id TEXT CHECK (concesion_id IS NULL OR (typeof(concesion_id) = 'text' AND length(trim(concesion_id)) > 0)),
  ambito_inicio_minuto INTEGER CHECK (ambito_inicio_minuto IS NULL OR (typeof(ambito_inicio_minuto) = 'integer' AND ambito_inicio_minuto BETWEEN 0 AND 1439)),
  ambito_fecha_fin TEXT CHECK (ambito_fecha_fin IS NULL OR ambito_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ambito_fin_minuto INTEGER CHECK (ambito_fin_minuto IS NULL OR (typeof(ambito_fin_minuto) = 'integer' AND ambito_fin_minuto BETWEEN 0 AND 1439)),
  vigencia_estado TEXT CHECK (vigencia_estado IS NULL OR vigencia_estado IN ('vigente', 'retirado')),
  vigencia_fecha_inicio TEXT CHECK (vigencia_fecha_inicio IS NULL OR vigencia_fecha_inicio GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  vigencia_inicio_minuto INTEGER CHECK (vigencia_inicio_minuto IS NULL OR (typeof(vigencia_inicio_minuto) = 'integer' AND vigencia_inicio_minuto BETWEEN 0 AND 1439)),
  vigencia_fecha_fin TEXT CHECK (vigencia_fecha_fin IS NULL OR vigencia_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  vigencia_fin_minuto INTEGER CHECK (vigencia_fin_minuto IS NULL OR (typeof(vigencia_fin_minuto) = 'integer' AND vigencia_fin_minuto BETWEEN 0 AND 1439)),
  faltante_id TEXT UNIQUE CHECK (faltante_id IS NULL OR (typeof(faltante_id) = 'text' AND length(trim(faltante_id)) > 0)),
  CHECK (
    (estado_cobertura IN ('completa', 'no-aplicable') AND inventario_id IS NOT NULL AND estado_inventario IS NOT NULL AND universo_id IS NOT NULL AND aplicabilidad_universo IS NOT NULL AND inventario_id <> universo_id AND miembros_universo_json IS NOT NULL AND miembros_inventario_json IS NOT NULL AND fuente_id IS NOT NULL AND revision IS NOT NULL AND emisor_id IS NOT NULL AND concesion_id IS NOT NULL AND ambito_inicio_minuto IS NOT NULL AND ambito_fecha_fin IS NOT NULL AND ambito_fin_minuto IS NOT NULL AND vigencia_estado IS NOT NULL AND vigencia_fecha_inicio IS NOT NULL AND vigencia_inicio_minuto IS NOT NULL AND vigencia_fecha_fin IS NOT NULL AND vigencia_fin_minuto IS NOT NULL AND faltante_id IS NULL AND (ambito_fecha_fin > fecha_consulta OR (ambito_fecha_fin = fecha_consulta AND ambito_fin_minuto > ambito_inicio_minuto)) AND (vigencia_fecha_fin > vigencia_fecha_inicio OR (vigencia_fecha_fin = vigencia_fecha_inicio AND vigencia_fin_minuto > vigencia_inicio_minuto))) OR
    (estado_cobertura = 'parcial' AND faltante_id IS NOT NULL AND inventario_id IS NULL AND universo_id IS NULL AND concesion_id IS NULL) OR
    (estado_cobertura IN ('desconocida', 'no-inicializada') AND faltante_id IS NULL AND inventario_id IS NULL AND universo_id IS NULL AND concesion_id IS NULL)
  ),
  FOREIGN KEY (recurso_id) REFERENCES demo_recursos_establecimiento(recurso_id) ON DELETE RESTRICT,
  FOREIGN KEY (concesion_id) REFERENCES demo_concesiones_ocupacion_sinteticas_cancha(concesion_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS demo_efectos_ocupacion_sinteticas_cancha (
  registro_efecto_id TEXT PRIMARY KEY NOT NULL CHECK (typeof(registro_efecto_id) = 'text' AND length(trim(registro_efecto_id)) > 0),
  recurso_consultado_id TEXT NOT NULL CHECK (typeof(recurso_consultado_id) = 'text' AND length(trim(recurso_consultado_id)) > 0),
  fecha_consulta TEXT NOT NULL CHECK (fecha_consulta GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  estado_evidencia TEXT NOT NULL CHECK (estado_evidencia IN ('conocida', 'desconocida', 'contradictoria')),
  efecto_id TEXT CHECK (efecto_id IS NULL OR (typeof(efecto_id) = 'text' AND length(trim(efecto_id)) > 0)),
  clase_efecto TEXT CHECK (clase_efecto IS NULL OR clase_efecto IN ('compromiso-confirmado', 'compromiso-externo', 'restriccion-operativa', 'efecto-de-recurso-relacionado', 'tiempo-operativo')),
  recurso_afectado_id TEXT CHECK (recurso_afectado_id IS NULL OR (typeof(recurso_afectado_id) = 'text' AND length(trim(recurso_afectado_id)) > 0)),
  inicio_fecha TEXT CHECK (inicio_fecha IS NULL OR inicio_fecha GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  inicio_minuto INTEGER CHECK (inicio_minuto IS NULL OR (typeof(inicio_minuto) = 'integer' AND inicio_minuto BETWEEN 0 AND 1439)),
  fin_fecha TEXT CHECK (fin_fecha IS NULL OR fin_fecha GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  fin_minuto INTEGER CHECK (fin_minuto IS NULL OR (typeof(fin_minuto) = 'integer' AND fin_minuto BETWEEN 0 AND 1439)),
  hecho_id TEXT UNIQUE CHECK (hecho_id IS NULL OR (typeof(hecho_id) = 'text' AND length(trim(hecho_id)) > 0)),
  fuente_id TEXT CHECK (fuente_id IS NULL OR (typeof(fuente_id) = 'text' AND length(trim(fuente_id)) > 0)),
  revision TEXT CHECK (revision IS NULL OR (typeof(revision) = 'text' AND length(trim(revision)) > 0)),
  emisor_id TEXT CHECK (emisor_id IS NULL OR (typeof(emisor_id) = 'text' AND length(trim(emisor_id)) > 0)),
  concesion_id TEXT CHECK (concesion_id IS NULL OR (typeof(concesion_id) = 'text' AND length(trim(concesion_id)) > 0)),
  ambito_fecha_inicio TEXT CHECK (ambito_fecha_inicio IS NULL OR ambito_fecha_inicio GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ambito_inicio_minuto INTEGER CHECK (ambito_inicio_minuto IS NULL OR (typeof(ambito_inicio_minuto) = 'integer' AND ambito_inicio_minuto BETWEEN 0 AND 1439)),
  ambito_fecha_fin TEXT CHECK (ambito_fecha_fin IS NULL OR ambito_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ambito_fin_minuto INTEGER CHECK (ambito_fin_minuto IS NULL OR (typeof(ambito_fin_minuto) = 'integer' AND ambito_fin_minuto BETWEEN 0 AND 1439)),
  vigencia_estado TEXT CHECK (vigencia_estado IS NULL OR vigencia_estado IN ('vigente', 'retirado')),
  vigencia_fecha_inicio TEXT CHECK (vigencia_fecha_inicio IS NULL OR vigencia_fecha_inicio GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  vigencia_inicio_minuto INTEGER CHECK (vigencia_inicio_minuto IS NULL OR (typeof(vigencia_inicio_minuto) = 'integer' AND vigencia_inicio_minuto BETWEEN 0 AND 1439)),
  vigencia_fecha_fin TEXT CHECK (vigencia_fecha_fin IS NULL OR vigencia_fecha_fin GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  vigencia_fin_minuto INTEGER CHECK (vigencia_fin_minuto IS NULL OR (typeof(vigencia_fin_minuto) = 'integer' AND vigencia_fin_minuto BETWEEN 0 AND 1439)),
  causa_desconocida TEXT CHECK (causa_desconocida IS NULL OR causa_desconocida IN ('ausente', 'no-inicializada', 'sin-acreditacion', 'vigencia-no-acreditada')),
  referencias_conflicto_json TEXT CHECK (referencias_conflicto_json IS NULL OR (typeof(referencias_conflicto_json) = 'text' AND json_valid(referencias_conflicto_json))),
  CHECK (
    (estado_evidencia = 'conocida' AND efecto_id IS NOT NULL AND clase_efecto IS NOT NULL AND recurso_afectado_id IS NOT NULL AND inicio_fecha IS NOT NULL AND inicio_minuto IS NOT NULL AND fin_fecha IS NOT NULL AND fin_minuto IS NOT NULL AND hecho_id IS NOT NULL AND fuente_id IS NOT NULL AND revision IS NOT NULL AND emisor_id IS NOT NULL AND concesion_id IS NOT NULL AND ambito_fecha_inicio IS NOT NULL AND ambito_inicio_minuto IS NOT NULL AND ambito_fecha_fin IS NOT NULL AND ambito_fin_minuto IS NOT NULL AND vigencia_estado IS NOT NULL AND vigencia_fecha_inicio IS NOT NULL AND vigencia_inicio_minuto IS NOT NULL AND vigencia_fecha_fin IS NOT NULL AND vigencia_fin_minuto IS NOT NULL AND causa_desconocida IS NULL AND referencias_conflicto_json IS NULL AND (fin_fecha > inicio_fecha OR (fin_fecha = inicio_fecha AND fin_minuto > inicio_minuto)) AND (ambito_fecha_fin > ambito_fecha_inicio OR (ambito_fecha_fin = ambito_fecha_inicio AND ambito_fin_minuto > ambito_inicio_minuto)) AND (vigencia_fecha_fin > vigencia_fecha_inicio OR (vigencia_fecha_fin = vigencia_fecha_inicio AND vigencia_fin_minuto > vigencia_inicio_minuto))) OR
    (estado_evidencia = 'desconocida' AND causa_desconocida IS NOT NULL AND efecto_id IS NULL AND hecho_id IS NULL AND concesion_id IS NULL AND referencias_conflicto_json IS NULL) OR
    (estado_evidencia = 'contradictoria' AND referencias_conflicto_json IS NOT NULL AND efecto_id IS NULL AND hecho_id IS NULL AND concesion_id IS NULL AND causa_desconocida IS NULL)
  ),
  FOREIGN KEY (recurso_consultado_id) REFERENCES demo_recursos_establecimiento(recurso_id) ON DELETE RESTRICT,
  FOREIGN KEY (recurso_afectado_id) REFERENCES demo_recursos_establecimiento(recurso_id) ON DELETE RESTRICT,
  FOREIGN KEY (concesion_id) REFERENCES demo_concesiones_ocupacion_sinteticas_cancha(concesion_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS idx_demo_contenedor_ocupaciones_recurso_fecha
  ON demo_contenedor_ocupaciones_sinteticas_cancha(recurso_id, fecha_consulta);
CREATE INDEX IF NOT EXISTS idx_demo_coberturas_ocupacion_recurso_fecha_clase
  ON demo_coberturas_ocupacion_sinteticas_cancha(recurso_id, fecha_consulta, clase_efecto);
CREATE INDEX IF NOT EXISTS idx_demo_efectos_ocupacion_consulta
  ON demo_efectos_ocupacion_sinteticas_cancha(recurso_consultado_id, fecha_consulta);
`;

export type OpcionesRepositorioOcupacionesSinteticas = Readonly<{
  seleccionPiloto?: boolean;
  puertoBloquesExterno?: PuertoLecturaBloquesCancha;
  alFijarInstantanea?: () => void;
  antesDeRollback?: () => void;
}>;

const CONTRATO_INVALIDO: FalloTecnico = {
  tipo: "fallo-tecnico",
  causa: "contrato-de-evidencia-invalido",
};

const LECTURA_FALLIDA: FalloTecnico = {
  tipo: "fallo-tecnico",
  causa: "lectura-fallida",
};

const CLASES_EFECTO_ORDENADAS: readonly ClaseEfecto[] = [
  "compromiso-confirmado",
  "compromiso-externo",
  "restriccion-operativa",
  "efecto-de-recurso-relacionado",
  "tiempo-operativo",
];

type CausaDesconocida =
  | "ausente"
  | "no-inicializada"
  | "sin-acreditacion"
  | "vigencia-no-acreditada";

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

const selectRecursoYBloques = (piloto: boolean) => `
SELECT r.recurso_id, r.establecimiento_id, r.modalidad, c.fecha_inicio, c.revision,
       b.rowid IS NOT NULL AS tiene_detalle, b.bloque_id, b.inicio_minuto, b.fecha_fin, b.fin_minuto
FROM demo_recursos_establecimiento AS r
LEFT JOIN demo_configuraciones_cancha AS c
  ON c.recurso_id = r.recurso_id AND c.fecha_inicio = ? ${piloto ? FILTRO_REVISION_VIGENTE_PILOTO : ""}
LEFT JOIN demo_bloques_configurados_cancha AS b
  ON b.recurso_id = c.recurso_id AND b.fecha_inicio = c.fecha_inicio AND b.revision = c.revision
WHERE r.recurso_id = ?
ORDER BY c.revision COLLATE BINARY, b.inicio_minuto, b.bloque_id COLLATE BINARY
`;

const SELECT_TODOS_RECURSOS_IDS = `
SELECT recurso_id
FROM demo_recursos_establecimiento
ORDER BY recurso_id COLLATE BINARY ASC
`;

const SELECT_TODOS_TESTIGOS_IDENTIDAD = `
SELECT recurso_id, hecho_id, fuente_id, revision, emisor_id, concesion_id,
       vigencia_estado, vigencia_fecha_inicio, vigencia_inicio_minuto, vigencia_fecha_fin, vigencia_fin_minuto
FROM demo_testigos_identidad_sinteticos
ORDER BY recurso_id COLLATE BINARY ASC
`;

const SELECT_TODOS_TESTIGOS_CONFIGURACION = `
SELECT recurso_id, fecha_inicio, revision, hecho_id, fuente_id, emisor_id, concesion_id,
       cobertura_bloques, inventario_id, universo_id, ambito_fecha_fin, ambito_fin_minuto,
       vigencia_estado, vigencia_fecha_inicio, vigencia_inicio_minuto, vigencia_fecha_fin, vigencia_fin_minuto
FROM demo_testigos_configuracion_sinteticos
ORDER BY recurso_id COLLATE BINARY ASC, fecha_inicio COLLATE BINARY ASC, revision COLLATE BINARY ASC
`;

const SELECT_TODAS_CONCESIONES_BASE = `
SELECT concesion_id, emisor_id, fuente_id, revision, recurso_id,
       habilita_identidad, habilita_configuracion, habilita_inventario_bloques,
       ambito_fecha_inicio, ambito_inicio_minuto, ambito_fecha_fin, ambito_fin_minuto, estado
FROM demo_concesiones_sinteticas_cancha
ORDER BY concesion_id COLLATE BINARY ASC
`;

const SELECT_TODAS_CONCESIONES_OCUPACION = `
SELECT concesion_id, emisor_id, fuente_id, revision, recurso_id,
       habilita_efecto, habilita_inventario_ocupaciones,
       ambito_fecha_inicio, ambito_inicio_minuto, ambito_fecha_fin, ambito_fin_minuto, estado
FROM demo_concesiones_ocupacion_sinteticas_cancha
ORDER BY concesion_id COLLATE BINARY ASC
`;

const SELECT_TODAS_COBERTURAS_IDS = `
SELECT cobertura_id, recurso_id, concesion_id, inventario_id, universo_id, faltante_id
FROM demo_coberturas_ocupacion_sinteticas_cancha
ORDER BY cobertura_id COLLATE BINARY ASC
`;

const SELECT_TODOS_EFECTOS_IDS = `
SELECT registro_efecto_id, recurso_consultado_id, recurso_afectado_id, concesion_id, hecho_id
FROM demo_efectos_ocupacion_sinteticas_cancha
ORDER BY registro_efecto_id COLLATE BINARY ASC
`;

const SELECT_TODOS_CONTENEDORES_IDS = `
SELECT contenedor_id, recurso_id, concesion_id
FROM demo_contenedor_ocupaciones_sinteticas_cancha
ORDER BY contenedor_id COLLATE BINARY ASC
`;

const SELECT_CONTENEDORES_CONSULTA = `
SELECT contenedor_id, recurso_id, fecha_consulta, estado_contenedor,
       clase_respaldo_exterior, inventario_respaldo_id, fuente_id, revision, concesion_id,
       ambito_inicio_minuto, ambito_fecha_fin, ambito_fin_minuto,
       causa_desconocida, referencias_conflicto_json
FROM demo_contenedor_ocupaciones_sinteticas_cancha
WHERE recurso_id = ? AND fecha_consulta = ?
ORDER BY contenedor_id COLLATE BINARY ASC
`;

const SELECT_COBERTURAS_CONSULTA = `
SELECT cobertura_id, recurso_id, fecha_consulta, clase_efecto, estado_cobertura,
       inventario_id, estado_inventario, universo_id, aplicabilidad_universo,
       miembros_universo_json, miembros_inventario_json,
       fuente_id, revision, emisor_id, concesion_id,
       ambito_inicio_minuto, ambito_fecha_fin, ambito_fin_minuto,
       vigencia_estado, vigencia_fecha_inicio, vigencia_inicio_minuto, vigencia_fecha_fin, vigencia_fin_minuto,
       faltante_id
FROM demo_coberturas_ocupacion_sinteticas_cancha
WHERE recurso_id = ? AND fecha_consulta = ?
ORDER BY clase_efecto COLLATE BINARY ASC, cobertura_id COLLATE BINARY ASC
`;

const SELECT_EFECTOS_CONSULTA = `
SELECT registro_efecto_id, recurso_consultado_id, fecha_consulta, estado_evidencia,
       efecto_id, clase_efecto, recurso_afectado_id,
       inicio_fecha, inicio_minuto, fin_fecha, fin_minuto,
       hecho_id, fuente_id, revision, emisor_id, concesion_id,
       ambito_fecha_inicio, ambito_inicio_minuto, ambito_fecha_fin, ambito_fin_minuto,
       vigencia_estado, vigencia_fecha_inicio, vigencia_inicio_minuto, vigencia_fecha_fin, vigencia_fin_minuto,
       causa_desconocida, referencias_conflicto_json
FROM demo_efectos_ocupacion_sinteticas_cancha
WHERE recurso_consultado_id = ? AND fecha_consulta = ?
ORDER BY registro_efecto_id COLLATE BINARY ASC
`;

type ModalidadDominio = "cancha" | "karaoke" | "salon" | "recreo";

type PeriodoConstruido = Readonly<{
  inicioFecha: FechaCivil;
  periodo: EntradaPeriodo;
  periodoValido: PeriodoValidado;
}>;

type ConcesionOcupacionValidada = Readonly<{
  concesion: ConcesionSintetica<EntradaPeriodo>;
  recursoId: string;
  habilitaEfecto: boolean;
  habilitaInventarioOcupaciones: boolean;
  ambitoValido: PeriodoValidado;
}>;

type ContenedorValidado =
  | Readonly<{
      estado: "conocida";
      contenedorId: string;
      claseRespaldoExterior: ClaseEfecto;
      inventarioRespaldoId: string;
      fuenteId: string;
      revision: string;
      concesionId: string;
      ambito: PeriodoConstruido;
    }>
  | Readonly<{
      estado: "desconocida";
      contenedorId: string;
      causaDesconocida: CausaDesconocida;
    }>
  | Readonly<{
      estado: "contradictoria";
      contenedorId: string;
      referenciasConflicto: NoVacia<string>;
    }>;

type CoberturaValidada =
  | Readonly<{
      estado: "completa" | "no-aplicable";
      coberturaId: string;
      claseEfecto: ClaseEfecto;
      inventarioId: string;
      estadoInventario: "enumerado" | "no-aplicable";
      universoId: string;
      aplicabilidadUniverso: "aplica" | "no-aplica";
      miembrosUniverso: readonly string[];
      miembrosInventario: readonly string[];
      fuenteId: string;
      revision: string;
      emisorId: string;
      concesionId: string;
      ambito: PeriodoConstruido;
      vigenciaEstado: "vigente" | "retirado";
      vigencia: PeriodoConstruido;
    }>
  | Readonly<{
      estado: "parcial";
      coberturaId: string;
      claseEfecto: ClaseEfecto;
      faltanteId: string;
    }>
  | Readonly<{
      estado: "desconocida" | "no-inicializada";
      coberturaId: string;
      claseEfecto: ClaseEfecto;
    }>;

type EfectoValidado =
  | Readonly<{
      estado: "conocida";
      registroEfectoId: string;
      efectoId: string;
      claseEfecto: ClaseEfecto;
      recursoAfectadoId: string;
      periodoEfecto: PeriodoConstruido;
      hechoId: string;
      fuenteId: string;
      revision: string;
      emisorId: string;
      concesionId: string;
      ambito: PeriodoConstruido;
      vigenciaEstado: "vigente" | "retirado";
      vigencia: PeriodoConstruido;
    }>
  | Readonly<{
      estado: "desconocida";
      registroEfectoId: string;
      causaDesconocida: CausaDesconocida;
    }>
  | Readonly<{
      estado: "contradictoria";
      registroEfectoId: string;
      referenciasConflicto: NoVacia<string>;
    }>;

type InstantaneaCapturada = Readonly<{
  dataVersion: bigint;
  totalChanges: bigint;
  cortesActivos: readonly Record<string, SQLOutputValue>[];
  versionesCorte: readonly Record<string, SQLOutputValue>[];
  filasRecursoBloques: readonly Record<string, SQLOutputValue>[];
  todosRecursosIds: readonly Record<string, SQLOutputValue>[];
  todosTestigosIdentidad: readonly Record<string, SQLOutputValue>[];
  todosTestigosConfiguracion: readonly Record<string, SQLOutputValue>[];
  todasConcesionesBase: readonly Record<string, SQLOutputValue>[];
  todasConcesionesOcupacion: readonly Record<string, SQLOutputValue>[];
  todasCoberturasIds: readonly Record<string, SQLOutputValue>[];
  todosEfectosIds: readonly Record<string, SQLOutputValue>[];
  todosContenedoresIds: readonly Record<string, SQLOutputValue>[];
  filasContenedor: readonly Record<string, SQLOutputValue>[];
  filasCobertura: readonly Record<string, SQLOutputValue>[];
  filasEfecto: readonly Record<string, SQLOutputValue>[];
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

function esClaseEfectoValida(valor: SQLOutputValue): valor is ClaseEfecto {
  return (
    valor === "compromiso-confirmado" ||
    valor === "compromiso-externo" ||
    valor === "restriccion-operativa" ||
    valor === "efecto-de-recurso-relacionado" ||
    valor === "tiempo-operativo"
  );
}

function esCausaDesconocidaValida(valor: SQLOutputValue): valor is CausaDesconocida {
  return (
    valor === "ausente" ||
    valor === "no-inicializada" ||
    valor === "sin-acreditacion" ||
    valor === "vigencia-no-acreditada"
  );
}

function codificarFecha({ anio, mes, dia }: FechaCivil): string {
  return [
    String(anio).padStart(4, "0"),
    String(mes).padStart(2, "0"),
    String(dia).padStart(2, "0"),
  ].join("-");
}

function fechaIgual(a: FechaCivil, b: FechaCivil): boolean {
  return a.anio === b.anio && a.mes === b.mes && a.dia === b.dia;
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

function conjuntosIguales(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  const setA = new Set(a);
  return (
    setA.size === a.length &&
    new Set(b).size === b.length &&
    b.every((elem) => setA.has(elem))
  );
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
): PeriodoConstruido | undefined {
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
  const evaluado = evaluarPeriodo(periodo);
  if (evaluado.estado !== "valido") {
    return undefined;
  }
  return {
    inicioFecha: fechaInicio,
    periodo,
    periodoValido: evaluado.periodo,
  };
}

function parsearArregloStringsJson(raw: SQLOutputValue): string[] | undefined {
  if (typeof raw !== "string") {
    return undefined;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (!Array.isArray(parsed)) {
    return undefined;
  }
  const resultado: string[] = [];
  for (const item of parsed) {
    if (typeof item !== "string" || item.trim().length === 0) {
      return undefined;
    }
    resultado.push(item);
  }
  return resultado;
}

function parsearArregloNoVacioJson(raw: SQLOutputValue): NoVacia<string> | undefined {
  const lista = parsearArregloStringsJson(raw);
  if (!lista || lista.length === 0) {
    return undefined;
  }
  return [lista[0], ...lista.slice(1)];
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

function prepararAll(
  db: DatabaseSync,
  sql: string,
  ...params: (string | number | bigint | null)[]
): Record<string, SQLOutputValue>[] {
  const stmt = db.prepare(sql);
  stmt.setReadBigInts(true);
  return stmt.all(...params) as Record<string, SQLOutputValue>[];
}

export class RepositorioOcupacionesSinteticasCanchaSql
  implements PuertoEvidenciasDisponibilidadCancha
{
  private readonly puertoExterno?: PuertoLecturaBloquesCancha;
  private readonly alFijarInstantanea?: () => void;
  private readonly antesDeRollback?: () => void;
  private readonly seleccionPiloto: boolean;

  constructor(
    private readonly db: DatabaseSync,
    opciones?: OpcionesRepositorioOcupacionesSinteticas,
  ) {
    this.puertoExterno = opciones?.puertoBloquesExterno;
    this.alFijarInstantanea = opciones?.alFijarInstantanea;
    this.antesDeRollback = opciones?.antesDeRollback;
    this.seleccionPiloto = opciones?.seleccionPiloto ?? false;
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

    if (!esFechaCivilValida(entrada.fecha)) {
      return CONTRATO_INVALIDO;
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

    const externa = await this.ejecutarLecturaBloques(
      { recursoId: entrada.recursoId, fecha: entrada.fecha },
      puertoExterno,
    );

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

    const validacionGlobal = validarInstantaneaEstructuralmente(entrada, instantanea);
    if (!validacionGlobal.ok) {
      return CONTRATO_INVALIDO;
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
      const instantanea = this.leerFilasInstantanea(entrada);
      this.antesDeRollback?.();
      return instantanea;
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
        // propaga excepción e impide devolver evidencia acreditada o degradada.
        this.db.exec("ROLLBACK");
      }
    }
  }

  /**
   * Captura síncrona en la transacción de solo lectura de la consulta pública.
   * El evaluador recibe exclusivamente las filas materializadas de ese día.
   */
  capturarDiaEnTransaccion(consulta: EntradaConsultaBloquesCancha) {
    if (!this.db.isTransaction) throw new Error("No hay instantánea de lectura");
    const antes = leerContadoresConexion(this.db);
    const instantanea = this.leerFilasInstantanea(consulta);
    const despues = leerContadoresConexion(this.db);
    if (antes.dataVersion !== despues.dataVersion || antes.totalChanges !== despues.totalChanges) {
      throw new Error("La instantánea de lectura cambió durante la consulta");
    }
    return async () => {
      const { lectura, revisionesObservadas } = construirLecturaBloquesDesdeFilas(instantanea.filasRecursoBloques);
      const configuracion = await consultarBloquesConfiguradosCancha(consulta, { async leer() { return lectura; } });
      const evidencias: PuertoEvidenciasDisponibilidadCancha = {
        obtener: async (entrada) => {
          if (entrada.recursoId !== consulta.recursoId || !fechaIgual(entrada.fecha, consulta.fecha) ||
              configuracion.tipo === "entrada-invalida" || configuracion.tipo === "fallo-tecnico") {
            return CONTRATO_INVALIDO;
          }
          return this.ensamblarPaqueteAcreditadoODegradado(entrada, instantanea, configuracion, revisionesObservadas);
        },
      };
      return { configuracion, evidencias };
    };
  }

  private leerFilasInstantanea(entrada: EntradaConsultaBloquesCancha): InstantaneaCapturada {
    const fechaIso = codificarFecha(entrada.fecha);

    // Primera sentencia de lectura dentro de BEGIN DEFERRED: fija la instantánea en SQLite.
    const cortesActivos = prepararAll(this.db, SELECT_CORTE_ACTIVO);

    if (this.alFijarInstantanea) {
      this.alFijarInstantanea();
    }

    const { dataVersion, totalChanges } = leerContadoresConexion(this.db);

    let versionesCorte: Record<string, SQLOutputValue>[] = [];
    if (cortesActivos.length === 1 && typeof cortesActivos[0].corte_id === "string") {
      versionesCorte = prepararAll(this.db, SELECT_VERSIONES_CORTE, cortesActivos[0].corte_id);
    }

    const filasRecursoBloques = prepararAll(
      this.db,
      selectRecursoYBloques(this.seleccionPiloto),
      fechaIso,
      entrada.recursoId,
    );
    const todosRecursosIds = prepararAll(this.db, SELECT_TODOS_RECURSOS_IDS);
    const todosTestigosIdentidad = prepararAll(this.db, SELECT_TODOS_TESTIGOS_IDENTIDAD);
    const todosTestigosConfiguracion = prepararAll(this.db, SELECT_TODOS_TESTIGOS_CONFIGURACION);
    const todasConcesionesBase = prepararAll(this.db, SELECT_TODAS_CONCESIONES_BASE);
    const todasConcesionesOcupacion = prepararAll(this.db, SELECT_TODAS_CONCESIONES_OCUPACION);
    const todasCoberturasIds = prepararAll(this.db, SELECT_TODAS_COBERTURAS_IDS);
    const todosEfectosIds = prepararAll(this.db, SELECT_TODOS_EFECTOS_IDS);
    const todosContenedoresIds = prepararAll(this.db, SELECT_TODOS_CONTENEDORES_IDS);

    const filasContenedor = prepararAll(
      this.db,
      SELECT_CONTENEDORES_CONSULTA,
      entrada.recursoId,
      fechaIso,
    );
    const filasCobertura = prepararAll(
      this.db,
      SELECT_COBERTURAS_CONSULTA,
      entrada.recursoId,
      fechaIso,
    );
    const filasEfecto = prepararAll(
      this.db,
      SELECT_EFECTOS_CONSULTA,
      entrada.recursoId,
      fechaIso,
    );

    return {
      dataVersion,
      totalChanges,
      cortesActivos,
      versionesCorte,
      filasRecursoBloques,
      todosRecursosIds,
      todosTestigosIdentidad,
      todosTestigosConfiguracion,
      todasConcesionesBase,
      todasConcesionesOcupacion,
      todasCoberturasIds,
      todosEfectosIds,
      todosContenedoresIds,
      filasContenedor,
      filasCobertura,
      filasEfecto,
    };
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
    // Guarda estructural global (incluye PRAGMA foreign_keys = OFF, colisiones cruzadas,
    // JSON Nivel 1 y fechas gregorianas) antes de evaluación semántica o degradación.
    const validacionGlobal = validarInstantaneaEstructuralmente(entrada, instantanea);
    if (!validacionGlobal.ok) {
      return CONTRATO_INVALIDO;
    }

    const {
      concesionesBasePorId,
      concesionesOcupacionValidadas,
      testigoIdentidad,
      testigoConfiguracion,
      contenedoresValidados,
      coberturasValidadas,
      efectosValidados,
    } = validacionGlobal;

    if (instantanea.cortesActivos.length > 1) {
      return CONTRATO_INVALIDO;
    }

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

    const esVersionEnCorte = (fuenteId: string, revision: string): boolean =>
      versionesMapa.get(fuenteId) === revision;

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

    const evalPeriodoSeleccionado = evaluarPeriodo(entrada.periodoSeleccionado);
    const periodoSeleccionadoValido =
      evalPeriodoSeleccionado.estado === "valido"
        ? evalPeriodoSeleccionado.periodo
        : undefined;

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
    const idsHechosEmitidos = new Set<string>();
    const idsUniversosEmitidos = new Set<string>();
    const idsReferencias = new Set<string>([mecanismoRefId, coherenciaRefId]);
    const idsEvidencias = new Set<string>();
    const referenciasConflictoObservadas: string[] = [];

    const registrarConcesionBase = (
      concesionId: string,
    ):
      | { ok: true; concesion: ConcesionSintetica<EntradaPeriodo>; raw: Record<string, SQLOutputValue> }
      | { ok: false } => {
      const fila = concesionesBasePorId.get(concesionId);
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

    const registrarConcesionOcupacionEmitida = (
      concesionId: string,
    ): ConcesionOcupacionValidada | undefined => {
      const validada = concesionesOcupacionValidadas.get(concesionId);
      if (!validada) {
        return undefined;
      }
      if (!concesionesEmitidas.has(concesionId)) {
        concesionesEmitidas.set(concesionId, validada.concesion);
      }
      return validada;
    };

    const registrarReferenciasRespaldo = (
      prefijo: string,
      claveUnica: string,
      hechoId: string,
      concesionId: string,
      regla: "igualdad-con-testigo" | "proyeccion-exhaustiva" | "cruce-mismo-uso",
      ambito: Ambito<EntradaPeriodo>,
      procedencia: ProcedenciaSintetica,
      fuenteId: string,
      revision: string,
    ): Respaldo | undefined => {
      const evidenciaId = `ev:${prefijo}:${claveUnica}`;
      const criterioRef = `ref:${prefijo}:${claveUnica}:criterio`;
      const acreditacionRef = `ref:${prefijo}:${claveUnica}:acreditacion`;
      const vigenciaRef = `ref:${prefijo}:${claveUnica}:vigencia`;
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
      if (testigoIdentidad !== undefined) {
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

      if (!testigoIdentidad) {
        evidenciaRecurso = { estado: "desconocida", causa: "sin-acreditacion" };
      } else {
        const tId = testigoIdentidad;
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
          idsHechosEmitidos.has(tId.hecho_id)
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
        const regConc = registrarConcesionBase(tId.concesion_id);
        if (!regConc.ok) {
          return CONTRATO_INVALIDO;
        }

        idsHechosEmitidos.add(tId.hecho_id);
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
    let inventarioBloquesIdEnSnapshot: string | undefined;
    let evidenciaConfiguracion: Evidencia<ConfiguracionCancha<EntradaPeriodo>>;
    switch (resultadoBloques.tipo) {
      case "recurso-inexistente":
      case "configuracion-ausente":
        if (testigoConfiguracion !== undefined) {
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
        const tCfg = testigoConfiguracion;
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
          idsHechosEmitidos.has(tCfg.hecho_id)
        ) {
          return CONTRATO_INVALIDO;
        }

        const fechaCfg = decodificarFechaValidada(tCfg.fecha_inicio);
        if (!fechaCfg || !fechaIgual(fechaCfg, entrada.fecha)) {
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

        const regConcCfg = registrarConcesionBase(tCfg.concesion_id);
        if (!regConcCfg.ok) {
          return CONTRATO_INVALIDO;
        }

        if (tCfg.cobertura_bloques === "completa") {
          if (
            !esTextoNoVacio(tCfg.inventario_id) ||
            !esTextoNoVacio(tCfg.universo_id) ||
            tCfg.inventario_id === tCfg.hecho_id ||
            idsHechosEmitidos.has(tCfg.inventario_id) ||
            idsUniversosEmitidos.has(tCfg.universo_id)
          ) {
            return CONTRATO_INVALIDO;
          }
          inventarioBloquesIdEnSnapshot = tCfg.inventario_id;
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

        idsHechosEmitidos.add(tCfg.hecho_id);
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
          idsHechosEmitidos.add(inventarioId);
          idsUniversosEmitidos.add(universoId);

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

    // 3. Efectos de ocupación observados (sin filtrar por inicio_fecha = fecha_consulta)
    const hechosEfectosConocidosPorClase: Record<ClaseEfecto, string[]> = {
      "compromiso-confirmado": [],
      "compromiso-externo": [],
      "restriccion-operativa": [],
      "efecto-de-recurso-relacionado": [],
      "tiempo-operativo": [],
    };

    const efectosReconstruidos: EvidenciaOcupaciones<EntradaPeriodo>["efectos"][number][] = [];
    const efectosIdsVistos = new Set<string>();
    let hayAnomaliaEnEfectosOCoberturas = false;

    for (const ef of efectosValidados) {
      if (ef.estado === "desconocida") {
        efectosReconstruidos.push({
          estado: "desconocida",
          causa: ef.causaDesconocida,
        });
        continue;
      }
      if (ef.estado === "contradictoria") {
        referenciasConflictoObservadas.push(...ef.referenciasConflicto);
        hayAnomaliaEnEfectosOCoberturas = true;
        efectosReconstruidos.push({
          estado: "contradictoria",
          referencias: ef.referenciasConflicto,
        });
        continue;
      }

      // Efecto 'conocida': se reconstruye siempre fielmente con su hecho, concesión y respaldo
      // sin degradarlo artificialmente a 'desconocida' en Infraestructura (design.md §3.4 #3).
      if (idsHechosEmitidos.has(ef.hechoId)) {
        return CONTRATO_INVALIDO;
      }
      idsHechosEmitidos.add(ef.hechoId);

      const concEf = registrarConcesionOcupacionEmitida(ef.concesionId);
      if (!concEf) {
        return CONTRATO_INVALIDO;
      }

      if (efectosIdsVistos.has(ef.efectoId)) {
        hayAnomaliaEnEfectosOCoberturas = true;
      }
      efectosIdsVistos.add(ef.efectoId);

      if (
        ef.vigenciaEstado === "retirado" ||
        !esVersionEnCorte(ef.fuenteId, ef.revision) ||
        !esVersionEnCorte(concEf.concesion.fuenteId, concEf.concesion.revision)
      ) {
        hayAnomaliaEnEfectosOCoberturas = true;
      }

      const procedenciaEf: ProcedenciaSintetica = {
        naturaleza: "sintetica",
        conjuntoId,
        visionId,
        fuenteId: ef.fuenteId,
        revision: ef.revision,
      };
      const ambitoEf: Ambito<EntradaPeriodo> = {
        recursoId: ef.recursoAfectadoId,
        uso: "cancha",
        fecha: ef.ambito.inicioFecha,
        periodo: ef.ambito.periodo,
      };

      const respaldoEf = registrarReferenciasRespaldo(
        "ocupaciones:efecto",
        ef.registroEfectoId,
        ef.hechoId,
        ef.concesionId,
        "cruce-mismo-uso",
        ambitoEf,
        procedenciaEf,
        ef.fuenteId,
        ef.revision,
      );
      const fundIncompRef = `ref:ocupaciones:incompatibilidad:${ef.registroEfectoId}`;
      if (!respaldoEf || idsReferencias.has(fundIncompRef)) {
        return CONTRATO_INVALIDO;
      }
      idsReferencias.add(fundIncompRef);

      referencias.push({
        ref: fundIncompRef,
        ambito: ambitoEf,
        procedencia: procedenciaEf,
        clase: "incompatibilidad",
        hechoId: ef.hechoId,
        efectoId: ef.efectoId,
      });

      hechos.push({
        hechoId: ef.hechoId,
        procedencia: procedenciaEf,
        ambito: ambitoEf,
        emisorId: ef.emisorId,
        vigencia: {
          estado: ef.vigenciaEstado,
          periodo: ef.vigencia.periodo,
        },
        datos: {
          clase: "efecto",
          efectoId: ef.efectoId,
          claseEfecto: ef.claseEfecto,
          recursoAfectadoId: ef.recursoAfectadoId,
          periodo: ef.periodoEfecto.periodo,
        },
      });

      hechosEfectosConocidosPorClase[ef.claseEfecto].push(ef.hechoId);

      efectosReconstruidos.push({
        estado: "conocida",
        respaldo: respaldoEf,
        contenido: {
          efectoId: ef.efectoId,
          clase: ef.claseEfecto,
          recursoAfectadoId: ef.recursoAfectadoId,
          periodo: ef.periodoEfecto.periodo,
          fundamentoIncompatibilidadRef: fundIncompRef,
        },
      });
    }

    // 4. Cinco coberturas de ocupación con guardas deterministas P1 (DH-G7-F13-03)
    const coberturasPorClase = new Map<ClaseEfecto, CoberturaValidada[]>();
    for (const clase of CLASES_EFECTO_ORDENADAS) {
      coberturasPorClase.set(clase, []);
    }
    for (const cob of coberturasValidadas) {
      coberturasPorClase.get(cob.claseEfecto)!.push(cob);
    }

    const conflictosCoberturasDuplicadas: string[] = [];
    const metadatosInventariosOcupacion = new Map<
      string,
      Readonly<{
        clase: ClaseEfecto;
        fuenteId: string;
        revision: string;
        emisorId: string;
        ambitoValido: PeriodoValidado;
        vigenciaEstado: "vigente" | "retirado";
        vigenciaValida: PeriodoValidado;
        acreditada: boolean;
      }>
    >();

    const coberturaReconstruida: Partial<Record<ClaseEfecto, CoberturaClase<EntradaPeriodo>>> = {};

    for (const clase of CLASES_EFECTO_ORDENADAS) {
      const grupo = coberturasPorClase.get(clase)!;
      if (grupo.length === 0) {
        coberturaReconstruida[clase] = { estado: "no-inicializada" };
        continue;
      }
      if (grupo.length > 1) {
        hayAnomaliaEnEfectosOCoberturas = true;
        for (const item of grupo) {
          conflictosCoberturasDuplicadas.push(
            `conflicto:cobertura-duplicada:${clase}:${item.coberturaId}`,
          );
        }
        coberturaReconstruida[clase] = { estado: "desconocida" };
        continue;
      }

      const cob = grupo[0];
      if (cob.estado === "parcial") {
        coberturaReconstruida[clase] = {
          estado: "parcial",
          faltantes: [
            {
              faltanteId: cob.faltanteId,
              clase,
              delimitacion: { estado: "desconocida" },
            },
          ],
        };
        continue;
      }
      if (cob.estado !== "completa" && cob.estado !== "no-aplicable") {
        coberturaReconstruida[clase] = { estado: cob.estado };
        continue;
      }

      const concCob = concesionesOcupacionValidadas.get(cob.concesionId);
      if (!concCob) {
        return CONTRATO_INVALIDO;
      }

      const hechosEsperadosClase = hechosEfectosConocidosPorClase[clase];
      const esNoAplicable = cob.estado === "no-aplicable";

      // Guarda 3: contradicciones intrínsecas y de proyección SQLite
      const tieneContradiccion =
        new Set(cob.miembrosUniverso).size !== cob.miembrosUniverso.length ||
        new Set(cob.miembrosInventario).size !== cob.miembrosInventario.length ||
        !conjuntosIguales(cob.miembrosUniverso, cob.miembrosInventario) ||
        !conjuntosIguales(cob.miembrosInventario, hechosEsperadosClase) ||
        esNoAplicable !== (cob.estadoInventario === "no-aplicable") ||
        (cob.estadoInventario === "no-aplicable") !== (cob.aplicabilidadUniverso === "no-aplica") ||
        (esNoAplicable && (cob.miembrosUniverso.length > 0 || cob.miembrosInventario.length > 0)) ||
        cob.vigenciaEstado === "retirado" ||
        (periodoSeleccionadoValido !== undefined &&
          !contienePeriodo(cob.ambito.periodoValido, periodoSeleccionadoValido));

      // Guarda 4: pertenencia al corte activo (BLQ-2 R3)
      const fueraDeCorte =
        !esVersionEnCorte(cob.fuenteId, cob.revision) ||
        !esVersionEnCorte(concCob.concesion.fuenteId, concCob.concesion.revision);

      if (tieneContradiccion || fueraDeCorte) {
        hayAnomaliaEnEfectosOCoberturas = true;
      } else {
        // Guardas 5 y 6 (solo cuando está en corte y libre de contradicciones):
        // autoridad/concordancia de concesión y vigencia suficiente.
        const concesionAutorizada =
          concCob.concesion.estado === "habilitada" &&
          concCob.habilitaInventarioOcupaciones &&
          concCob.recursoId === entrada.recursoId &&
          concCob.concesion.emisorId === cob.emisorId &&
          concCob.concesion.fuenteId === cob.fuenteId &&
          concCob.concesion.revision === cob.revision &&
          contienePeriodo(concCob.ambitoValido, cob.ambito.periodoValido);

        const vigenciaSuficiente =
          periodoSeleccionadoValido !== undefined &&
          contienePeriodo(cob.vigencia.periodoValido, cob.ambito.periodoValido) &&
          contienePeriodo(cob.vigencia.periodoValido, periodoSeleccionadoValido);

        if (!concesionAutorizada || !vigenciaSuficiente) {
          metadatosInventariosOcupacion.set(cob.inventarioId, {
            clase,
            fuenteId: cob.fuenteId,
            revision: cob.revision,
            emisorId: cob.emisorId,
            ambitoValido: cob.ambito.periodoValido,
            vigenciaEstado: cob.vigenciaEstado,
            vigenciaValida: cob.vigencia.periodoValido,
            acreditada: false,
          });
          coberturaReconstruida[clase] = { estado: "desconocida" };
          continue;
        }
      }

      if (
        idsHechosEmitidos.has(cob.inventarioId) ||
        idsUniversosEmitidos.has(cob.universoId)
      ) {
        return CONTRATO_INVALIDO;
      }
      idsHechosEmitidos.add(cob.inventarioId);
      idsUniversosEmitidos.add(cob.universoId);
      registrarConcesionOcupacionEmitida(cob.concesionId);

      const procedenciaCob: ProcedenciaSintetica = {
        naturaleza: "sintetica",
        conjuntoId,
        visionId,
        fuenteId: cob.fuenteId,
        revision: cob.revision,
      };
      const ambitoCob: Ambito<EntradaPeriodo> = {
        recursoId: entrada.recursoId,
        uso: "cancha",
        fecha: entrada.fecha,
        periodo: cob.ambito.periodo,
      };

      universos.push({
        universoId: cob.universoId,
        procedencia: procedenciaCob,
        ambito: ambitoCob,
        consulta: clase,
        aplicabilidad: cob.aplicabilidadUniverso,
        miembros: cob.miembrosUniverso,
      });

      hechos.push({
        hechoId: cob.inventarioId,
        procedencia: procedenciaCob,
        ambito: ambitoCob,
        emisorId: cob.emisorId,
        vigencia: {
          estado: cob.vigenciaEstado,
          periodo: cob.vigencia.periodo,
        },
        datos: {
          clase: "inventario",
          consulta: clase,
          estado: cob.estadoInventario,
          miembros: cob.miembrosInventario,
          universoRef: cob.universoId,
        },
      });

      const respaldoCob = registrarReferenciasRespaldo(
        "ocupaciones:cobertura",
        cob.coberturaId,
        cob.inventarioId,
        cob.concesionId,
        "proyeccion-exhaustiva",
        ambitoCob,
        procedenciaCob,
        cob.fuenteId,
        cob.revision,
      );
      const refCobertura = `ref:ocupaciones:cobertura:${cob.coberturaId}`;
      if (!respaldoCob || idsReferencias.has(refCobertura)) {
        return CONTRATO_INVALIDO;
      }
      idsReferencias.add(refCobertura);

      referencias.push({
        ref: refCobertura,
        ambito: ambitoCob,
        procedencia: procedenciaCob,
        clase: "cobertura",
        inventarioId: cob.inventarioId,
        consulta: clase,
        elementosIds: hechosEsperadosClase,
        respaldoInventario: respaldoCob,
      });

      metadatosInventariosOcupacion.set(cob.inventarioId, {
        clase,
        fuenteId: cob.fuenteId,
        revision: cob.revision,
        emisorId: cob.emisorId,
        ambitoValido: cob.ambito.periodoValido,
        vigenciaEstado: cob.vigenciaEstado,
        vigenciaValida: cob.vigencia.periodoValido,
        acreditada: !tieneContradiccion && !fueraDeCorte,
      });

      coberturaReconstruida[clase] = {
        estado: cob.estado,
        respaldo: respaldoCob,
      };
    }

    const coberturaCompletaRecord = coberturaReconstruida as Record<
      ClaseEfecto,
      CoberturaClase<EntradaPeriodo>
    >;

    // 5. Contenedor exterior de ocupaciones
    for (const cont of contenedoresValidados) {
      if (cont.estado === "contradictoria") {
        referenciasConflictoObservadas.push(...cont.referenciasConflicto);
      }
    }

    let evidenciaOcupaciones: Evidencia<EvidenciaOcupaciones<EntradaPeriodo>>;

    if (conflictosCoberturasDuplicadas.length > 0) {
      const [c0, ...cResto] = conflictosCoberturasDuplicadas;
      evidenciaOcupaciones = {
        estado: "contradictoria",
        referencias: [c0, ...cResto],
      };
    } else if (contenedoresValidados.length > 1) {
      const refsDuplicados = contenedoresValidados.map(
        (c) => `conflicto:contenedor-duplicado:${c.contenedorId}`,
      );
      evidenciaOcupaciones = {
        estado: "contradictoria",
        referencias: [refsDuplicados[0], ...refsDuplicados.slice(1)],
      };
    } else if (contenedoresValidados.length === 0) {
      evidenciaOcupaciones = { estado: "desconocida", causa: "no-inicializada" };
    } else {
      const cont = contenedoresValidados[0];
      if (cont.estado === "desconocida") {
        evidenciaOcupaciones = {
          estado: "desconocida",
          causa: cont.causaDesconocida,
        };
      } else if (cont.estado === "contradictoria") {
        evidenciaOcupaciones = {
          estado: "contradictoria",
          referencias: cont.referenciasConflicto,
        };
      } else {
        const concCont = concesionesOcupacionValidadas.get(cont.concesionId);
        if (!concCont) {
          return CONTRATO_INVALIDO;
        }

        const metaInv = metadatosInventariosOcupacion.get(cont.inventarioRespaldoId);
        const apuntaABloques =
          inventarioBloquesIdEnSnapshot !== undefined &&
          cont.inventarioRespaldoId === inventarioBloquesIdEnSnapshot;

        const discordanciaClaseExterior =
          apuntaABloques ||
          (metaInv !== undefined && metaInv.clase !== cont.claseRespaldoExterior);

        const contenedorEnCorte = esVersionEnCorte(cont.fuenteId, cont.revision);
        const concesionContEnCorte = esVersionEnCorte(
          concCont.concesion.fuenteId,
          concCont.concesion.revision,
        );
        const fueraDeCorteContenedor = !contenedorEnCorte || !concesionContEnCorte;

        const discordanciaRevisionEnCorte =
          metaInv !== undefined &&
          contenedorEnCorte &&
          esVersionEnCorte(metaInv.fuenteId, metaInv.revision) &&
          (cont.fuenteId !== metaInv.fuenteId || cont.revision !== metaInv.revision);

        if (discordanciaClaseExterior || discordanciaRevisionEnCorte) {
          evidenciaOcupaciones = {
            estado: "contradictoria",
            referencias: [`conflicto:contenedor-respaldo-exterior:${cont.contenedorId}`],
          };
        } else {
          let degradarContenedorCausa: "sin-acreditacion" | "vigencia-no-acreditada" | undefined;

          if (!fueraDeCorteContenedor && !hayAnomaliaEnEfectosOCoberturas) {
            if (!metaInv || !metaInv.acreditada) {
              degradarContenedorCausa = "sin-acreditacion";
            } else {
              const autoridadExteriorValida =
                concCont.concesion.estado === "habilitada" &&
                concCont.habilitaInventarioOcupaciones &&
                concCont.recursoId === entrada.recursoId &&
                concCont.concesion.emisorId === metaInv.emisorId &&
                concCont.concesion.fuenteId === cont.fuenteId &&
                concCont.concesion.revision === cont.revision &&
                contienePeriodo(concCont.ambitoValido, metaInv.ambitoValido) &&
                (periodoSeleccionadoValido === undefined ||
                  contienePeriodo(concCont.ambitoValido, periodoSeleccionadoValido));

              if (!autoridadExteriorValida) {
                degradarContenedorCausa = "sin-acreditacion";
              } else {
                const vigenciaYAmbitoSuficientes =
                  periodoSeleccionadoValido !== undefined &&
                  contienePeriodo(cont.ambito.periodoValido, periodoSeleccionadoValido) &&
                  contienePeriodo(cont.ambito.periodoValido, metaInv.ambitoValido) &&
                  metaInv.vigenciaEstado === "vigente" &&
                  contienePeriodo(metaInv.vigenciaValida, metaInv.ambitoValido) &&
                  contienePeriodo(metaInv.vigenciaValida, periodoSeleccionadoValido);

                if (!vigenciaYAmbitoSuficientes) {
                  degradarContenedorCausa = "vigencia-no-acreditada";
                }
              }
            }
          }

          if (degradarContenedorCausa !== undefined) {
            evidenciaOcupaciones = {
              estado: "desconocida",
              causa: degradarContenedorCausa,
            };
          } else {
            registrarConcesionOcupacionEmitida(cont.concesionId);
            const procedenciaCont: ProcedenciaSintetica = {
              naturaleza: "sintetica",
              conjuntoId,
              visionId,
              fuenteId: cont.fuenteId,
              revision: cont.revision,
            };
            const ambitoCont: Ambito<EntradaPeriodo> = {
              recursoId: entrada.recursoId,
              uso: "cancha",
              fecha: entrada.fecha,
              periodo: cont.ambito.periodo,
            };

            const respaldoCont = registrarReferenciasRespaldo(
              "ocupaciones:contenedor",
              cont.contenedorId,
              cont.inventarioRespaldoId,
              cont.concesionId,
              "proyeccion-exhaustiva",
              ambitoCont,
              procedenciaCont,
              cont.fuenteId,
              cont.revision,
            );
            if (!respaldoCont) {
              return CONTRATO_INVALIDO;
            }

            evidenciaOcupaciones = {
              estado: "conocida",
              respaldo: respaldoCont,
              contenido: {
                ambito: ambitoCont,
                cobertura: coberturaCompletaRecord,
                efectos: efectosReconstruidos,
              },
            };
          }
        }
      }
    }

    // Verificar no colisión de referencias_conflicto_json con IDs emitidos y prefijos reservados ev:* / ref:*
    for (const refConf of referenciasConflictoObservadas) {
      if (
        refConf.startsWith("ev:") ||
        refConf.startsWith("ref:") ||
        idsReferencias.has(refConf) ||
        idsEvidencias.has(refConf)
      ) {
        return CONTRATO_INVALIDO;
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
        ocupaciones: evidenciaOcupaciones,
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

function validarInstantaneaEstructuralmente(
  entrada: EntradaEvaluacionCancha,
  instantanea: InstantaneaCapturada,
):
  | {
      ok: true;
      concesionesBasePorId: ReadonlyMap<string, Record<string, SQLOutputValue>>;
      concesionesOcupacionValidadas: ReadonlyMap<string, ConcesionOcupacionValidada>;
      testigoIdentidad: Record<string, SQLOutputValue> | undefined;
      testigoConfiguracion: Record<string, SQLOutputValue> | undefined;
      contenedoresValidados: readonly ContenedorValidado[];
      coberturasValidadas: readonly CoberturaValidada[];
      efectosValidados: readonly EfectoValidado[];
    }
  | { ok: false } {
  const recursosExistentes = new Set<string>();
  for (const r of instantanea.todosRecursosIds) {
    if (!esTextoNoVacio(r.recurso_id)) {
      return { ok: false };
    }
    recursosExistentes.add(r.recurso_id);
  }

  // 1. Concesiones base vs concesiones de ocupación (disjunción global e integridad FK)
  const concesionesBasePorId = new Map<string, Record<string, SQLOutputValue>>();
  for (const fila of instantanea.todasConcesionesBase) {
    if (
      !esTextoNoVacio(fila.concesion_id) ||
      !esTextoNoVacio(fila.recurso_id) ||
      !recursosExistentes.has(fila.recurso_id) ||
      concesionesBasePorId.has(fila.concesion_id)
    ) {
      return { ok: false };
    }
    concesionesBasePorId.set(fila.concesion_id, fila);
  }

  const concesionesOcupacionValidadas = new Map<string, ConcesionOcupacionValidada>();
  for (const fila of instantanea.todasConcesionesOcupacion) {
    if (
      !esTextoNoVacio(fila.concesion_id) ||
      !esTextoNoVacio(fila.emisor_id) ||
      !esTextoNoVacio(fila.fuente_id) ||
      !esTextoNoVacio(fila.revision) ||
      !esTextoNoVacio(fila.recurso_id) ||
      !recursosExistentes.has(fila.recurso_id) ||
      (fila.estado !== "habilitada" && fila.estado !== "retirada") ||
      concesionesBasePorId.has(fila.concesion_id) ||
      concesionesOcupacionValidadas.has(fila.concesion_id)
    ) {
      return { ok: false };
    }
    const clases: ClaseHecho[] = [];
    if (fila.habilita_efecto === 1n) clases.push("efecto");
    else if (fila.habilita_efecto !== 0n) return { ok: false };
    if (fila.habilita_inventario_ocupaciones === 1n) clases.push("inventario");
    else if (fila.habilita_inventario_ocupaciones !== 0n) return { ok: false };
    if (clases.length === 0) {
      return { ok: false };
    }
    const ambito = construirPeriodoValidado(
      fila.ambito_fecha_inicio,
      fila.ambito_inicio_minuto,
      fila.ambito_fecha_fin,
      fila.ambito_fin_minuto,
    );
    if (!ambito) {
      return { ok: false };
    }
    const [c0, ...cResto] = clases;
    concesionesOcupacionValidadas.set(fila.concesion_id, {
      concesion: {
        concesionId: fila.concesion_id,
        emisorId: fila.emisor_id,
        fuenteId: fila.fuente_id,
        revision: fila.revision,
        clases: [c0, ...cResto],
        ambito: {
          recursoId: fila.recurso_id,
          uso: "cancha",
          fecha: ambito.inicioFecha,
          periodo: ambito.periodo,
        },
        estado: fila.estado,
      },
      recursoId: fila.recurso_id,
      habilitaEfecto: fila.habilita_efecto === 1n,
      habilitaInventarioOcupaciones: fila.habilita_inventario_ocupaciones === 1n,
      ambitoValido: ambito.periodoValido,
    });
  }

  // 2. Conjuntos globales disjuntos de hechos, universos y faltantes + FKs globales
  const idsHechosGlobal = new Set<string>();
  const idsUniversosGlobal = new Set<string>();
  const idsFaltantesGlobal = new Set<string>();

  const registrarHechoGlobal = (id: SQLOutputValue): boolean => {
    if (!esTextoNoVacio(id) || idsHechosGlobal.has(id) || idsUniversosGlobal.has(id)) {
      return false;
    }
    idsHechosGlobal.add(id);
    return true;
  };

  const registrarUniversoGlobal = (id: SQLOutputValue): boolean => {
    if (!esTextoNoVacio(id) || idsUniversosGlobal.has(id) || idsHechosGlobal.has(id)) {
      return false;
    }
    idsUniversosGlobal.add(id);
    return true;
  };

  const registrarFaltanteGlobal = (id: SQLOutputValue): boolean => {
    if (!esTextoNoVacio(id) || idsFaltantesGlobal.has(id)) {
      return false;
    }
    idsFaltantesGlobal.add(id);
    return true;
  };

  let testigoIdentidad: Record<string, SQLOutputValue> | undefined;
  for (const tId of instantanea.todosTestigosIdentidad) {
    if (
      !esTextoNoVacio(tId.recurso_id) ||
      !recursosExistentes.has(tId.recurso_id) ||
      !esTextoNoVacio(tId.concesion_id) ||
      !concesionesBasePorId.has(tId.concesion_id) ||
      !registrarHechoGlobal(tId.hecho_id)
    ) {
      return { ok: false };
    }
    if (tId.recurso_id === entrada.recursoId) {
      testigoIdentidad = tId;
    }
  }

  const revisionesUnicasRecurso = new Set<string>();
  for (const f of instantanea.filasRecursoBloques) {
    if (typeof f.revision === "string" && f.revision.trim().length > 0) {
      revisionesUnicasRecurso.add(f.revision);
    }
  }
  const fechaIso = codificarFecha(entrada.fecha);
  let testigoConfiguracion: Record<string, SQLOutputValue> | undefined;

  for (const tCfg of instantanea.todosTestigosConfiguracion) {
    if (
      !esTextoNoVacio(tCfg.recurso_id) ||
      !recursosExistentes.has(tCfg.recurso_id) ||
      !esTextoNoVacio(tCfg.concesion_id) ||
      !concesionesBasePorId.has(tCfg.concesion_id) ||
      !registrarHechoGlobal(tCfg.hecho_id)
    ) {
      return { ok: false };
    }
    if (tCfg.inventario_id !== null && !registrarHechoGlobal(tCfg.inventario_id)) {
      return { ok: false };
    }
    if (tCfg.universo_id !== null && !registrarUniversoGlobal(tCfg.universo_id)) {
      return { ok: false };
    }
    if (
      tCfg.cobertura_bloques === "parcial" &&
      !registrarFaltanteGlobal(`faltante:configuracion:${tCfg.hecho_id}`)
    ) {
      return { ok: false };
    }
    if (
      revisionesUnicasRecurso.size === 1 &&
      tCfg.recurso_id === entrada.recursoId &&
      tCfg.fecha_inicio === fechaIso &&
      typeof tCfg.revision === "string" &&
      revisionesUnicasRecurso.has(tCfg.revision)
    ) {
      testigoConfiguracion = tCfg;
    }
  }

  for (const cRow of instantanea.todosContenedoresIds) {
    if (
      !esTextoNoVacio(cRow.contenedor_id) ||
      !esTextoNoVacio(cRow.recurso_id) ||
      !recursosExistentes.has(cRow.recurso_id) ||
      (cRow.concesion_id !== null &&
        (!esTextoNoVacio(cRow.concesion_id) ||
          !concesionesOcupacionValidadas.has(cRow.concesion_id)))
    ) {
      return { ok: false };
    }
  }

  for (const cobRow of instantanea.todasCoberturasIds) {
    if (
      !esTextoNoVacio(cobRow.cobertura_id) ||
      !esTextoNoVacio(cobRow.recurso_id) ||
      !recursosExistentes.has(cobRow.recurso_id) ||
      (cobRow.concesion_id !== null &&
        (!esTextoNoVacio(cobRow.concesion_id) ||
          !concesionesOcupacionValidadas.has(cobRow.concesion_id)))
    ) {
      return { ok: false };
    }
    if (cobRow.inventario_id !== null && !registrarHechoGlobal(cobRow.inventario_id)) {
      return { ok: false };
    }
    if (cobRow.universo_id !== null && !registrarUniversoGlobal(cobRow.universo_id)) {
      return { ok: false };
    }
    if (cobRow.faltante_id !== null && !registrarFaltanteGlobal(cobRow.faltante_id)) {
      return { ok: false };
    }
  }

  for (const efRow of instantanea.todosEfectosIds) {
    if (
      !esTextoNoVacio(efRow.registro_efecto_id) ||
      !esTextoNoVacio(efRow.recurso_consultado_id) ||
      !recursosExistentes.has(efRow.recurso_consultado_id) ||
      (efRow.recurso_afectado_id !== null &&
        (!esTextoNoVacio(efRow.recurso_afectado_id) ||
          !recursosExistentes.has(efRow.recurso_afectado_id))) ||
      (efRow.concesion_id !== null &&
        (!esTextoNoVacio(efRow.concesion_id) ||
          !concesionesOcupacionValidadas.has(efRow.concesion_id)))
    ) {
      return { ok: false };
    }
    if (efRow.hecho_id !== null && !registrarHechoGlobal(efRow.hecho_id)) {
      return { ok: false };
    }
  }

  // 3. Validación estructural detallada de filas de consulta (recursoId, fecha)
  const contenedoresValidados: ContenedorValidado[] = [];
  for (const f of instantanea.filasContenedor) {
    const fechaFila = decodificarFechaValidada(f.fecha_consulta);
    if (
      !esTextoNoVacio(f.contenedor_id) ||
      f.recurso_id !== entrada.recursoId ||
      !fechaFila ||
      !fechaIgual(fechaFila, entrada.fecha)
    ) {
      return { ok: false };
    }
    if (f.estado_contenedor === "conocida") {
      if (
        !esClaseEfectoValida(f.clase_respaldo_exterior) ||
        !esTextoNoVacio(f.inventario_respaldo_id) ||
        !esTextoNoVacio(f.fuente_id) ||
        !esTextoNoVacio(f.revision) ||
        !esTextoNoVacio(f.concesion_id) ||
        !concesionesOcupacionValidadas.has(f.concesion_id) ||
        f.causa_desconocida !== null ||
        f.referencias_conflicto_json !== null
      ) {
        return { ok: false };
      }
      const ambito = construirPeriodoValidado(
        f.fecha_consulta,
        f.ambito_inicio_minuto,
        f.ambito_fecha_fin,
        f.ambito_fin_minuto,
      );
      if (!ambito) {
        return { ok: false };
      }
      contenedoresValidados.push({
        estado: "conocida",
        contenedorId: f.contenedor_id,
        claseRespaldoExterior: f.clase_respaldo_exterior,
        inventarioRespaldoId: f.inventario_respaldo_id,
        fuenteId: f.fuente_id,
        revision: f.revision,
        concesionId: f.concesion_id,
        ambito,
      });
    } else if (f.estado_contenedor === "desconocida") {
      if (
        !esCausaDesconocidaValida(f.causa_desconocida) ||
        f.clase_respaldo_exterior !== null ||
        f.inventario_respaldo_id !== null ||
        f.fuente_id !== null ||
        f.revision !== null ||
        f.concesion_id !== null ||
        f.ambito_inicio_minuto !== null ||
        f.ambito_fecha_fin !== null ||
        f.ambito_fin_minuto !== null ||
        f.referencias_conflicto_json !== null
      ) {
        return { ok: false };
      }
      contenedoresValidados.push({
        estado: "desconocida",
        contenedorId: f.contenedor_id,
        causaDesconocida: f.causa_desconocida,
      });
    } else if (f.estado_contenedor === "contradictoria") {
      const refs = parsearArregloNoVacioJson(f.referencias_conflicto_json);
      if (
        !refs ||
        f.clase_respaldo_exterior !== null ||
        f.inventario_respaldo_id !== null ||
        f.fuente_id !== null ||
        f.revision !== null ||
        f.concesion_id !== null ||
        f.ambito_inicio_minuto !== null ||
        f.ambito_fecha_fin !== null ||
        f.ambito_fin_minuto !== null ||
        f.causa_desconocida !== null
      ) {
        return { ok: false };
      }
      contenedoresValidados.push({
        estado: "contradictoria",
        contenedorId: f.contenedor_id,
        referenciasConflicto: refs,
      });
    } else {
      return { ok: false };
    }
  }

  const coberturasValidadas: CoberturaValidada[] = [];
  for (const f of instantanea.filasCobertura) {
    const fechaFila = decodificarFechaValidada(f.fecha_consulta);
    if (
      !esTextoNoVacio(f.cobertura_id) ||
      f.recurso_id !== entrada.recursoId ||
      !fechaFila ||
      !fechaIgual(fechaFila, entrada.fecha) ||
      !esClaseEfectoValida(f.clase_efecto)
    ) {
      return { ok: false };
    }
    if (f.estado_cobertura === "completa" || f.estado_cobertura === "no-aplicable") {
      const miembrosUniv = parsearArregloStringsJson(f.miembros_universo_json);
      const miembrosInv = parsearArregloStringsJson(f.miembros_inventario_json);
      const ambito = construirPeriodoValidado(
        f.fecha_consulta,
        f.ambito_inicio_minuto,
        f.ambito_fecha_fin,
        f.ambito_fin_minuto,
      );
      const vigencia = construirPeriodoValidado(
        f.vigencia_fecha_inicio,
        f.vigencia_inicio_minuto,
        f.vigencia_fecha_fin,
        f.vigencia_fin_minuto,
      );
      if (
        !esTextoNoVacio(f.inventario_id) ||
        (f.estado_inventario !== "enumerado" && f.estado_inventario !== "no-aplicable") ||
        !esTextoNoVacio(f.universo_id) ||
        (f.aplicabilidad_universo !== "aplica" && f.aplicabilidad_universo !== "no-aplica") ||
        f.inventario_id === f.universo_id ||
        !miembrosUniv ||
        !miembrosInv ||
        !esTextoNoVacio(f.fuente_id) ||
        !esTextoNoVacio(f.revision) ||
        !esTextoNoVacio(f.emisor_id) ||
        !esTextoNoVacio(f.concesion_id) ||
        !concesionesOcupacionValidadas.has(f.concesion_id) ||
        !ambito ||
        (f.vigencia_estado !== "vigente" && f.vigencia_estado !== "retirado") ||
        !vigencia ||
        f.faltante_id !== null
      ) {
        return { ok: false };
      }
      coberturasValidadas.push({
        estado: f.estado_cobertura,
        coberturaId: f.cobertura_id,
        claseEfecto: f.clase_efecto,
        inventarioId: f.inventario_id,
        estadoInventario: f.estado_inventario,
        universoId: f.universo_id,
        aplicabilidadUniverso: f.aplicabilidad_universo,
        miembrosUniverso: miembrosUniv,
        miembrosInventario: miembrosInv,
        fuenteId: f.fuente_id,
        revision: f.revision,
        emisorId: f.emisor_id,
        concesionId: f.concesion_id,
        ambito,
        vigenciaEstado: f.vigencia_estado,
        vigencia,
      });
    } else if (f.estado_cobertura === "parcial") {
      if (
        !esTextoNoVacio(f.faltante_id) ||
        f.inventario_id !== null ||
        f.universo_id !== null ||
        f.concesion_id !== null
      ) {
        return { ok: false };
      }
      coberturasValidadas.push({
        estado: "parcial",
        coberturaId: f.cobertura_id,
        claseEfecto: f.clase_efecto,
        faltanteId: f.faltante_id,
      });
    } else if (
      f.estado_cobertura === "desconocida" ||
      f.estado_cobertura === "no-inicializada"
    ) {
      if (
        f.faltante_id !== null ||
        f.inventario_id !== null ||
        f.universo_id !== null ||
        f.concesion_id !== null
      ) {
        return { ok: false };
      }
      coberturasValidadas.push({
        estado: f.estado_cobertura,
        coberturaId: f.cobertura_id,
        claseEfecto: f.clase_efecto,
      });
    } else {
      return { ok: false };
    }
  }

  const efectosValidados: EfectoValidado[] = [];
  for (const f of instantanea.filasEfecto) {
    const fechaFila = decodificarFechaValidada(f.fecha_consulta);
    if (
      !esTextoNoVacio(f.registro_efecto_id) ||
      f.recurso_consultado_id !== entrada.recursoId ||
      !fechaFila ||
      !fechaIgual(fechaFila, entrada.fecha)
    ) {
      return { ok: false };
    }
    if (f.estado_evidencia === "conocida") {
      const periodoEfecto = construirPeriodoValidado(
        f.inicio_fecha,
        f.inicio_minuto,
        f.fin_fecha,
        f.fin_minuto,
      );
      const ambito = construirPeriodoValidado(
        f.ambito_fecha_inicio,
        f.ambito_inicio_minuto,
        f.ambito_fecha_fin,
        f.ambito_fin_minuto,
      );
      const vigencia = construirPeriodoValidado(
        f.vigencia_fecha_inicio,
        f.vigencia_inicio_minuto,
        f.vigencia_fecha_fin,
        f.vigencia_fin_minuto,
      );
      if (
        !esTextoNoVacio(f.efecto_id) ||
        !esClaseEfectoValida(f.clase_efecto) ||
        !esTextoNoVacio(f.recurso_afectado_id) ||
        !recursosExistentes.has(f.recurso_afectado_id) ||
        !periodoEfecto ||
        !esTextoNoVacio(f.hecho_id) ||
        !esTextoNoVacio(f.fuente_id) ||
        !esTextoNoVacio(f.revision) ||
        !esTextoNoVacio(f.emisor_id) ||
        !esTextoNoVacio(f.concesion_id) ||
        !concesionesOcupacionValidadas.has(f.concesion_id) ||
        !ambito ||
        (f.vigencia_estado !== "vigente" && f.vigencia_estado !== "retirado") ||
        !vigencia ||
        f.causa_desconocida !== null ||
        f.referencias_conflicto_json !== null
      ) {
        return { ok: false };
      }
      efectosValidados.push({
        estado: "conocida",
        registroEfectoId: f.registro_efecto_id,
        efectoId: f.efecto_id,
        claseEfecto: f.clase_efecto,
        recursoAfectadoId: f.recurso_afectado_id,
        periodoEfecto,
        hechoId: f.hecho_id,
        fuenteId: f.fuente_id,
        revision: f.revision,
        emisorId: f.emisor_id,
        concesionId: f.concesion_id,
        ambito,
        vigenciaEstado: f.vigencia_estado,
        vigencia,
      });
    } else if (f.estado_evidencia === "desconocida") {
      if (
        !esCausaDesconocidaValida(f.causa_desconocida) ||
        f.efecto_id !== null ||
        f.hecho_id !== null ||
        f.concesion_id !== null ||
        f.referencias_conflicto_json !== null
      ) {
        return { ok: false };
      }
      efectosValidados.push({
        estado: "desconocida",
        registroEfectoId: f.registro_efecto_id,
        causaDesconocida: f.causa_desconocida,
      });
    } else if (f.estado_evidencia === "contradictoria") {
      const refs = parsearArregloNoVacioJson(f.referencias_conflicto_json);
      if (
        !refs ||
        f.efecto_id !== null ||
        f.hecho_id !== null ||
        f.concesion_id !== null ||
        f.causa_desconocida !== null
      ) {
        return { ok: false };
      }
      efectosValidados.push({
        estado: "contradictoria",
        registroEfectoId: f.registro_efecto_id,
        referenciasConflicto: refs,
      });
    } else {
      return { ok: false };
    }
  }

  return {
    ok: true,
    concesionesBasePorId,
    concesionesOcupacionValidadas,
    testigoIdentidad,
    testigoConfiguracion,
    contenedoresValidados,
    coberturasValidadas,
    efectosValidados,
  };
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
