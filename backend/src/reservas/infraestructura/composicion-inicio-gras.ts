import { createHash, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { AccesoUsuarios } from "../../usuarios/aplicacion/acceso-usuarios.js";
import { consultarPrincipalPorHuella } from "../../usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../../usuarios/infraestructura/secretos-acceso.js";
import {
  GestionPoliticaComercialGras,
} from "../../establecimientos/aplicacion/politica-comercial-gras.js";
import { RepositorioPoliticaComercialGrasSql } from "../../establecimientos/infraestructura/repositorio-politica-comercial-gras-sql.js";
import { crearHttpPoliticaComercialGras } from "../../establecimientos/presentacion/http-politica-comercial-gras.js";
import { GestionConfiguracionComercialGras } from "../../recursos/aplicacion/configuracion-comercial-gras.js";
import { RepositorioConfiguracionComercialGrasSql } from "../../recursos/infraestructura/repositorio-configuracion-comercial-gras-sql.js";
import { crearHttpConfiguracionComercialGras } from "../../recursos/presentacion/http-configuracion-comercial-gras.js";
import {
  CondicionesGrasCF02,
  ConsultaPublicaCondicionesGras,
  type AmbitoObs01,
  type BloqueMallaCF01,
  type CorteMalla,
  type LecturaMallaCF01,
} from "../../disponibilidad/aplicacion/condiciones-gras-cf02.js";
import { crearHttpCondicionesGras } from "../../disponibilidad/presentacion/http-condiciones-gras.js";
import { generarBloques } from "../../disponibilidad/dominio/horarios-https.js";
import { huellaJson } from "../../disponibilidad/infraestructura/identidad-base-disponibilidad.js";
import { AutoridadPilotoM04 } from "../../disponibilidad/infraestructura/autoridad-piloto-m04.js";
import type { PoliticaPiloto } from "../../disponibilidad/infraestructura/politica-operativa-piloto.js";
import { RepositorioHorariosM04 } from "../../disponibilidad/infraestructura/repositorio-horarios-m04.js";
import { RepositorioOcupacionCf01 } from "../../disponibilidad/infraestructura/repositorio-ocupacion-cf01.js";
import { CoordinadorInicioGrasSql } from "../../piloto/infraestructura/coordinador-inicio-gras.js";
import { crearObligacionInicioM08 } from "../../pagos/aplicacion/obligacion-inicio-gras.js";
import { RepositorioObligacionInicioSql } from "../../pagos/infraestructura/repositorio-obligacion-inicio-sql.js";
import { CANON_GRAS_V2 } from "../aplicacion/canon-gras-v2.js";
import {
  crearConsultarOperacionGras,
  crearLecturaRetencionesM05,
  crearLectorProvisionalM05,
} from "../aplicacion/consultar-operacion-gras.js";
import { crearIniciarOperacionGras } from "../aplicacion/iniciar-operacion-gras.js";
import type {
  Actor,
  Corte,
  FuenteAcreditacionCoberturaM05,
  FuenteCondicionesCF02,
  LecturaTitularM02,
  OperacionesM05,
  RevalidacionAutorizacionM01,
} from "../aplicacion/puertos-inicio-gras.js";
import { crearRepositorioInicioGrasSql } from "./repositorio-inicio-gras-sql.js";
import { crearHttpOperacionesGras } from "../presentacion/http-operaciones-gras.js";

function limaAHoraUtcMs(fecha: string, horaStr: string): number {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const hora = Number(horaStr.slice(0, 2));
  return Date.UTC(anio, mes - 1, dia, hora + 5, 0, 0);
}

function sha256Texto(texto: string): string {
  return createHash("sha256").update(texto, "utf8").digest("hex");
}

export type EvaluadorObs01Aislado = (
  db: DatabaseSync,
  consulta: Readonly<{ establecimientoId: string; desdeMs: number; hastaMs: number; ahoraMs: number }>,
) =>
  | Readonly<{
      estado: "acreditado";
      revision: string;
      huella: string;
      modo: "cubierto" | "excluido";
      desdeMs: number;
      hastaMs: number;
    }>
  | Readonly<{ estado: "no_acreditado" | "revocado" | "vencido" }>;

/**
 * Evaluador OBS01 por defecto para el perfil aislado: exige una acreditación vigente y no revocada
 * en `disponibilidad_acreditaciones` con exclusión explícita de reservas confirmadas comerciales,
 * sin asumir cobertura por ausencia de filas.
 */
export const evaluadorObs01PorDefecto: EvaluadorObs01Aislado = (db, consulta) => {
  const vigente = db
    .prepare(
      "SELECT acreditacion_id FROM disponibilidad_acreditaciones_vigentes WHERE establecimiento_id = ?",
    )
    .get(consulta.establecimientoId) as { acreditacion_id?: string } | undefined;
  if (!vigente?.acreditacion_id) return { estado: "no_acreditado" };

  const evento = db
    .prepare(
      "SELECT estado FROM disponibilidad_acreditaciones_eventos WHERE acreditacion_id = ?",
    )
    .get(vigente.acreditacion_id) as { estado?: string } | undefined;
  if (evento?.estado === "revocada" || evento?.estado === "invalidada") {
    return { estado: "revocado" };
  }

  const fila = db
    .prepare("SELECT registro, huella FROM disponibilidad_acreditaciones WHERE id = ?")
    .get(vigente.acreditacion_id) as { registro?: string; huella?: string } | undefined;
  if (!fila?.registro || !fila?.huella) return { estado: "no_acreditado" };
  const registro = JSON.parse(fila.registro) as {
    id?: string;
    emitidaEn?: number;
    manifiesto?: {
      venceEn?: number;
      fuentesExternas?: readonly { id: string; estado: string }[];
    };
  };
  if (huellaJson(registro) !== fila.huella) return { estado: "revocado" };
  const venceEn = registro.manifiesto?.venceEn;
  if (typeof venceEn !== "number" || consulta.ahoraMs >= venceEn) {
    return { estado: "vencido" };
  }
  const fuentes = registro.manifiesto?.fuentesExternas ?? [];
  const tieneConfirmadas = fuentes.find((f) => f.id === "reservas-confirmadas-comerciales");
  if (!tieneConfirmadas || tieneConfirmadas.estado !== "excluida") {
    return { estado: "no_acreditado" };
  }
  return {
    estado: "acreditado",
    revision: vigente.acreditacion_id,
    huella: fila.huella,
    modo: "excluido",
    desdeMs: Math.min(consulta.desdeMs, registro.emitidaEn ?? consulta.desdeMs),
    hastaMs: venceEn,
  };
};

export type DependenciasComposicionInicioGras = Readonly<{
  db: DatabaseSync;
  acceso: AccesoUsuarios;
  secretos: SecretosUsuarios;
  origen: string;
  reloj?: () => number;
  autoridadM04?: AutoridadPilotoM04;
  evaluarObs01?: EvaluadorObs01Aislado;
  generadorIds?: Readonly<{
    nuevoProcesoId: () => string;
    nuevaRetencionId: () => string;
    nuevoReceptorId: () => string;
    nuevaObligacionId: () => string;
    nuevaOperacionId: () => string;
  }>;
}>;

export function crearEvaluadorObs01Real(autoridad: AutoridadPilotoM04): EvaluadorObs01Aislado {
  return (_db, consulta) => {
    const res = autoridad.evaluarComercialGras(consulta.establecimientoId, consulta.ahoraMs);
    if (res.estado !== "acreditado") return res;
    return {
      estado: "acreditado",
      revision: res.id,
      huella: res.huella,
      modo: "excluido",
      desdeMs: Math.min(consulta.desdeMs, res.emitidaEn),
      hastaMs: res.venceEn,
    };
  };
}

export function componerInicioComercialGras(deps: DependenciasComposicionInicioGras) {
  const reloj = deps.reloj ?? Date.now;
  const evaluarObs01 =
    deps.evaluarObs01 ??
    (deps.autoridadM04 ? crearEvaluadorObs01Real(deps.autoridadM04) : evaluadorObs01PorDefecto);
  const coordinador = new CoordinadorInicioGrasSql(deps.db, reloj);
  const resolverDb = (scope: object, requiereEscritura: boolean) =>
    coordinador.resolverDb(scope, requiereEscritura);

  // BLQ-A4-01: vínculo privado por petición entre Actor y huella SHA-256 de la cookie
  const huellasPorActor = new WeakMap<Actor, string>();

  const revalidacionM01: RevalidacionAutorizacionM01 = {
    revalidar(scope: Corte, ahoraMs: number, actor: Actor) {
      const huella = huellasPorActor.get(actor);
      if (!huella) {
        return { ok: false, error: "SESION_REQUERIDA" };
      }
      const dbCorte = resolverDb(scope, false);
      const principal = consultarPrincipalPorHuella(dbCorte, huella, ahoraMs);
      if (!principal || principal.usuarioId !== actor.id) {
        return { ok: false, error: "SESION_REQUERIDA" };
      }
      if (!principal.roles.includes("cliente")) {
        return { ok: false, error: "ROL_NO_PERMITIDO" };
      }
      return { ok: true, valor: actor };
    },
  };

  const repoM02 = new RepositorioPoliticaComercialGrasSql(deps.db, coordinador);
  const repoM03 = new RepositorioConfiguracionComercialGrasSql(deps.db, coordinador);
  const gestionM02 = new GestionPoliticaComercialGras(deps.acceso, coordinador, repoM02, reloj);
  const gestionM03 = new GestionConfiguracionComercialGras(deps.acceso, coordinador, repoM03, repoM02, reloj);

  const mallaCF01: LecturaMallaCF01 = {
    bloques(corte, consulta): CorteMalla {
      const dbCorte = resolverDb(corte as unknown as object, false);
      const horarios = new RepositorioHorariosM04(dbCorte);
      if (!horarios.procedenciaRecurso(consulta.establecimientoId, consulta.recursoId)) {
        return { estado: "no_acreditada" };
      }
      const historia = horarios.historia(consulta.establecimientoId);
      if (!historia.length) return { estado: "no_acreditada" };
      const fechas = new Set(consulta.claves.map((c) => c.split(".")[2]));
      const porClave = new Map<string, BloqueMallaCF01>();
      const revisionesUsadas = new Map<string, number>();

      for (const fecha of fechas) {
        const jornada = generarBloques(historia, fecha, consulta.recursoId);
        if (jornada.estadoConfiguracion !== "generada") return { estado: "no_acreditada" };
        const revNum = jornada.revisionesHorario.length;
        for (const b of jornada.bloques) {
          const inicioMs = limaAHoraUtcMs(b.inicio.fecha, b.inicio.hora);
          const finMs = limaAHoraUtcMs(b.fin.fecha, b.fin.hora);
          porClave.set(b.bloqueId, {
            clave: b.bloqueId,
            inicioMs,
            finMs,
            revisionMalla: revNum,
          });
        }
        for (const r of jornada.revisionesHorario) {
          revisionesUsadas.set(r.revisionHorario, revNum);
        }
      }

      const bloquesResueltos: BloqueMallaCF01[] = [];
      for (const clave of consulta.claves) {
        const encontrado = porClave.get(clave);
        if (!encontrado) return { estado: "no_acreditada" };
        bloquesResueltos.push(encontrado);
      }

      const ordenados = [...bloquesResueltos].sort((a, b) => a.inicioMs - b.inicioMs);
      const revMalla = sha256Texto(JSON.stringify([...revisionesUsadas.keys()].sort()));
      const huellaComp = sha256Texto(
        JSON.stringify({
          establecimientoId: consulta.establecimientoId,
          recursoId: consulta.recursoId,
          malla: revMalla,
          bloques: ordenados.map((b) => b.clave),
        }),
      );

      return {
        estado: "acreditada",
        malla: revMalla,
        huellaComposicion: huellaComp,
        bloques: bloquesResueltos,
        evidencia: [
          {
            productor: "m04",
            revision: revMalla.slice(0, 16),
            huella: huellaComp,
            estado: "cubierto",
            desdeMs: ordenados[0].inicioMs,
            hastaMs: ordenados[ordenados.length - 1].finMs,
          },
        ],
      };
    },
    ocupaciones(corte, consulta) {
      const dbCorte = resolverDb(corte as unknown as object, false);
      const repoCf01 = new RepositorioOcupacionCf01(dbCorte);
      const impedimento = repoCf01.interfiere(
        consulta.establecimientoId,
        consulta.unidades,
        consulta.inicioMs,
        consulta.finMs,
      );
      const revFila = dbCorte
        .prepare("SELECT MAX(revision) AS rev FROM cf01_espacio WHERE establecimiento_id = ?")
        .get(consulta.establecimientoId) as { rev?: number } | undefined;
      const rev = String(revFila?.rev ?? 0);
      return {
        impedimento,
        evidencia: [
          {
            productor: "cf01",
            revision: `cf01-${rev}`,
            huella: sha256Texto(
              JSON.stringify([consulta.establecimientoId, consulta.unidades, consulta.inicioMs, consulta.finMs]),
            ),
            estado: "cubierto",
            desdeMs: consulta.inicioMs,
            hastaMs: consulta.finMs,
          },
        ],
      };
    },
  };

  const obs01: AmbitoObs01 = {
    evaluar(corte, consulta) {
      const dbCorte = resolverDb(corte as unknown as object, false);
      const res = evaluarObs01(dbCorte, consulta);
      if (res.estado !== "acreditado") return res;
      return {
        estado: "acreditado",
        evidencia: [
          {
            productor: "obs01",
            revision: res.revision,
            huella: res.huella,
            estado: res.modo,
            desdeMs: res.desdeMs,
            hastaMs: res.hastaMs,
          },
        ],
      };
    },
  };

  const repoM05 = crearRepositorioInicioGrasSql(resolverDb as never);
  const fuenteAcreditacionM05: FuenteAcreditacionCoberturaM05 = {
    evaluarCobertura(scope, consulta) {
      const dbCorte = resolverDb(scope, false);
      const res = evaluarObs01(dbCorte, {
        establecimientoId: consulta.establecimientoId,
        desdeMs: consulta.inicioMs,
        hastaMs: consulta.finMs,
        ahoraMs: consulta.ahoraMs,
      });
      if (res.estado !== "acreditado") return [];
      return [
        {
          productor: "m05",
          revision: res.revision,
          huella: res.huella,
          estado: res.modo,
          desdeMs: res.desdeMs,
          hastaMs: res.hastaMs,
        },
      ];
    },
  };
  const lecturaRetencionesM05 = crearLecturaRetencionesM05(repoM05, fuenteAcreditacionM05);

  const cf02 = new CondicionesGrasCF02({
    verificador: coordinador,
    m02: repoM02,
    m03: repoM03,
    malla: mallaCF01,
    retenciones: lecturaRetencionesM05 as never,
    obs01,
    canon: CANON_GRAS_V2,
    reloj,
    productoresRequeridos: ["cf01", "m04", "m05", "obs01"],
  });

  const lecturaTitularM02: LecturaTitularM02 = {
    titular(corte, establecimientoId) {
      return repoM02.titular(corte as unknown as Parameters<typeof repoM02.titular>[0], establecimientoId);
    },
  };

  const repoM08 = new RepositorioObligacionInicioSql(resolverDb as never);
  const lectorProvisionalM05 = crearLectorProvisionalM05(repoM05);
  const ids = deps.generadorIds ?? {
    nuevoProcesoId: randomUUID,
    nuevaRetencionId: randomUUID,
    nuevoReceptorId: randomUUID,
    nuevaObligacionId: randomUUID,
    nuevaOperacionId: randomUUID,
  };

  const obligacionM08 = crearObligacionInicioM08({
    repo: repoM08,
    lectorProvisional: lectorProvisionalM05 as never,
    lecturaTitular: lecturaTitularM02 as never,
    canon: CANON_GRAS_V2,
    generadorIds: {
      nuevoReceptorId: ids.nuevoReceptorId,
      nuevaObligacionId: ids.nuevaObligacionId,
      nuevaOperacionId: ids.nuevaOperacionId,
    },
    ahora: reloj,
  });

  const operacionesM05: OperacionesM05 = {
    ...crearIniciarOperacionGras({
      ambito: coordinador as never,
      repo: repoM05,
      cf02: cf02 as unknown as FuenteCondicionesCF02,
      m02: lecturaTitularM02 as never,
      m08: obligacionM08 as never,
      canon: CANON_GRAS_V2,
      generadorIds: {
        nuevoProcesoId: ids.nuevoProcesoId,
        nuevaRetencionId: ids.nuevaRetencionId,
      },
      autorizacion: revalidacionM01,
    }),
    ...crearConsultarOperacionGras({
      ambito: coordinador as never,
      repo: repoM05,
      autorizacion: revalidacionM01,
    }),
  };

  const autenticarSesionCliente = async (token: string): Promise<Actor | null> => {
    const huella = deps.secretos.huellaToken(token);
    if (!huella) return null;
    const res = deps.acceso.resolverPrincipal(token);
    if (res.estado !== "autenticado") return null;
    const rol = res.principal.roles.includes("cliente")
      ? "cliente"
      : res.principal.roles.includes("propietario")
        ? "propietario"
        : "administrador";
    const actor: Actor = Object.freeze({ id: res.principal.usuarioId, rol });
    huellasPorActor.set(actor, huella);
    return actor;
  };

  return {
    coordinador,
    cf02,
    operacionesM05,
    atenderPoliticaComercial: crearHttpPoliticaComercialGras(gestionM02, deps.origen),
    atenderConfiguracionComercial: crearHttpConfiguracionComercialGras(gestionM03, deps.origen),
    atenderCondicionesGras: crearHttpCondicionesGras(
      new ConsultaPublicaCondicionesGras(cf02, coordinador),
    ),
    atenderOperacionesGras: crearHttpOperacionesGras(operacionesM05, autenticarSesionCliente),
  };
}
