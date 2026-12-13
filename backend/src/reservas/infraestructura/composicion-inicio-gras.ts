import { createHash, randomBytes, randomUUID } from "node:crypto";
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
import { ConsultarHorariosTarifasGras } from "../../disponibilidad/aplicacion/consultar-horarios-tarifas-gras.js";
import { crearHttpHorariosTarifasGras } from "../../disponibilidad/presentacion/http-horarios-tarifas-gras.js";
import { generarBloques, vigente, desplazar } from "../../disponibilidad/dominio/horarios-https.js";
import { huellaJson } from "../../disponibilidad/infraestructura/identidad-base-disponibilidad.js";
import { AutoridadPilotoM04 } from "../../disponibilidad/infraestructura/autoridad-piloto-m04.js";
import type { PoliticaPiloto } from "../../disponibilidad/infraestructura/politica-operativa-piloto.js";
import { RepositorioHorariosM04 } from "../../disponibilidad/infraestructura/repositorio-horarios-m04.js";
import { RepositorioOcupacionCf01 } from "../../disponibilidad/infraestructura/repositorio-ocupacion-cf01.js";
import { CoordinadorInicioGrasSql } from "../../piloto/infraestructura/coordinador-inicio-gras.js";
import { crearObligacionInicioM08 } from "../../pagos/aplicacion/obligacion-inicio-gras.js";
import { RepositorioObligacionInicioSql } from "../../pagos/infraestructura/repositorio-obligacion-inicio-sql.js";
import { ContinuidadGras } from "../../pagos/aplicacion/continuidad-gras.js";
import type { ProveedorPagos } from "../../pagos/aplicacion/puertos.js";
import { RepositorioContinuidadGrasSql } from "../../pagos/infraestructura/repositorio-continuidad-gras-sql.js";
import { unidadesDeSeleccion } from "../../recursos/aplicacion/configuracion-comercial-gras.js";
import { CANON_GRAS_V2 } from "../aplicacion/canon-gras-v2.js";
import { crearConfirmacionReservasGras } from "../aplicacion/confirmar-reserva-gras.js";
import { crearConsultasReservasGras } from "../aplicacion/consultar-reservas-gras.js";
import { crearLecturaReservasConfirmadasM05 } from "../aplicacion/lectura-reservas-confirmadas-gras.js";
import type {
  AutoridadDestinoM05,
  AutorizacionServicioConfirmacion,
  DisponibilidadExternaConfirmacion,
  LectorVigenciaM05,
  RevalidacionSesionM01,
} from "../aplicacion/puertos-confirmacion-gras.js";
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
import { crearRepositorioReservasGrasSql } from "./repositorio-reservas-gras-sql.js";
import { crearReferenciaOpacaClienteHmac } from "./referencia-opaca-cliente.js";
import { crearHttpOperacionesGras } from "../presentacion/http-operaciones-gras.js";
import { crearHttpOperacionGrasB, crearHttpReservasGras } from "../presentacion/http-reservas-gras.js";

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
  consulta: Readonly<{ establecimientoId: string; recursoId?: string; desdeMs: number; hastaMs: number; ahoraMs: number }>,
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
  const version = Number(db.prepare("PRAGMA user_version").get()?.user_version ?? 0);
  if (!tieneConfirmadas) {
    return { estado: "no_acreditado" };
  }
  if (version >= 7) {
    if (tieneConfirmadas.estado !== "cubierta") return { estado: "no_acreditado" };
  } else if (tieneConfirmadas.estado !== "excluida") {
    return { estado: "no_acreditado" };
  }
  return {
    estado: "acreditado",
    revision: vigente.acreditacion_id,
    huella: fila.huella,
    modo: tieneConfirmadas.estado === "cubierta" ? "cubierto" : "excluido",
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
    nuevaReservaId?: () => string;
    nuevoIntentoId?: () => string;
  }>;
  claveReferenciaOpaca?: Uint8Array;
  proveedorPagos?: ProveedorPagos;
  ambientePagos?: Readonly<{ proveedor: string; entorno: string }>;
  autorizacionServicio?: AutorizacionServicioConfirmacion;
}>;

export function crearEvaluadorObs01Real(autoridad: AutoridadPilotoM04): EvaluadorObs01Aislado {
  return (_db, consulta) => {
    const res = autoridad.evaluarComercialGras(consulta.establecimientoId, consulta.ahoraMs,
      { desdeMs: consulta.desdeMs, hastaMs: consulta.hastaMs, recursoId: consulta.recursoId });
    if (res.estado !== "acreditado") return res;
    return {
      estado: "acreditado",
      revision: res.id,
      huella: res.huella,
      modo: res.modo,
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

  const revalidacionM01Rol: RevalidacionSesionM01 = {
    revalidar(scope: Corte, ahoraMs: number, actor: Actor, rolExigido: "cliente" | "propietario") {
      const huella = huellasPorActor.get(actor);
      if (!huella) {
        return { ok: false, error: "SESION_REQUERIDA" };
      }
      const dbCorte = resolverDb(scope, false);
      const principal = consultarPrincipalPorHuella(dbCorte, huella, ahoraMs);
      if (!principal || principal.usuarioId !== actor.id) {
        return { ok: false, error: "SESION_REQUERIDA" };
      }
      if (!principal.roles.includes(rolExigido)) {
        return { ok: false, error: "ROL_NO_PERMITIDO" };
      }
      return { ok: true, valor: actor };
    },
  };

  const revalidacionM01: RevalidacionAutorizacionM01 = {
    revalidar(scope: Corte, ahoraMs: number, actor: Actor) {
      return revalidacionM01Rol.revalidar(scope, ahoraMs, actor, "cliente");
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
      const limites = horarios.limites(consulta.establecimientoId, consulta.recursoId);
      if (!historia.length) return { estado: "no_acreditada" };
      const fechas = new Set(consulta.claves.map((c) => c.split(".")[2]));
      const porClave = new Map<string, BloqueMallaCF01>();
      const revisionesUsadas = new Map<string, number>();

      for (const fecha of fechas) {
        const jornada = generarBloques(historia, fecha, consulta.recursoId, limites);
        // UX03: conservar g1, pero cotejar la revisión individual y el arrastre en la huella de malla.
        const hoy = vigente(limites, fecha), vispera = desplazar(fecha, -1);
        if (hoy) revisionesUsadas.set("limite:" + hoy.id, 1);
        const anterior = vispera && vigente(limites, vispera);
        if (anterior && hoy?.dias) revisionesUsadas.set("limite:" + anterior.id, 1);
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
  const repoReservas = crearRepositorioReservasGrasSql(resolverDb as never);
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
  const lecturaReservasConfirmadas = crearLecturaReservasConfirmadasM05(repoReservas, {
    evaluarCobertura(scope, consulta) {
      const dbCorte = resolverDb(scope, false);
      const res = evaluarObs01(dbCorte, {
        establecimientoId: consulta.establecimientoId,
        desdeMs: consulta.inicioMs,
        hastaMs: consulta.finMs,
        ahoraMs: consulta.ahoraMs,
      });
      if (res.estado !== "acreditado" || res.modo !== "cubierto") return [];
      return [
        {
          productor: "m05-reservas",
          revision: res.revision,
          huella: res.huella,
          estado: "cubierto",
          desdeMs: res.desdeMs,
          hastaMs: res.hastaMs,
        },
      ];
    },
  });

  const tieneReservasB =
    deps.db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'm05_b_reservas_gras'").get() !== undefined;
  const cf02 = new CondicionesGrasCF02({
    verificador: coordinador,
    m02: repoM02,
    m03: repoM03,
    malla: mallaCF01,
    retenciones: lecturaRetencionesM05 as never,
    ...(tieneReservasB ? { reservasConfirmadas: lecturaReservasConfirmadas as never } : {}),
    obs01,
    canon: CANON_GRAS_V2,
    reloj,
    productoresRequeridos: tieneReservasB
      ? ["cf01", "m04", "m05", "m05-reservas", "obs01"]
      : ["cf01", "m04", "m05", "obs01"],
  });

  // DH-UX02-03: jornada M04 y resolución CF02 por bloque en un único corte de lectura del coordinador.
  const horariosTarifas = new ConsultarHorariosTarifasGras(coordinador, cf02, {
    recursoPublico(corte, recursoId) {
      const recurso = repoM03.recurso(corte, recursoId);
      if (!recurso || !recurso.activo || recurso.modalidad !== "gras_sintetico") return null;
      const ficha = repoM02.establecimiento(corte, recurso.establecimientoId);
      if (!ficha || ficha.categoria !== "cancha" || ficha.estadoPublicacion !== "publicado") return null;
      return { establecimientoId: recurso.establecimientoId };
    },
    jornada(corte, establecimientoId, recursoId, fecha) {
      const horarios = new RepositorioHorariosM04(resolverDb(corte as unknown as object, false));
      if (!horarios.procedenciaRecurso(establecimientoId, recursoId)) {
        return { estadoConfiguracion: "indeterminada", motivo: "procedencia_no_acreditada", bloques: [] };
      }
      const jornada = generarBloques(horarios.historia(establecimientoId), fecha, recursoId, horarios.limites(establecimientoId, recursoId));
      if (jornada.estadoConfiguracion === "indeterminada") {
        return { estadoConfiguracion: "indeterminada", motivo: jornada.motivo ?? "horario_ausente", bloques: [] };
      }
      return {
        estadoConfiguracion: jornada.estadoConfiguracion === "generada" ? "generada" : "cerrada",
        bloques: jornada.bloques,
      };
    },
  }, reloj);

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
      // UX02 FINAL-REMEDIATION-M05-01: solo la Reserva confirmada y persistida por M05-B deja de contar en el límite.
      ...(tieneReservasB
        ? { confirmaciones: { reservaConfirmada: (corte: never, procesoId: string) =>
            repoReservas.reservaPorProceso(corte, procesoId) !== null } }
        : {}),
    }),
    ...crearConsultarOperacionGras({
      ambito: coordinador as never,
      repo: repoM05,
      autorizacion: revalidacionM01,
    }),
  };

  const autenticarSesionCliente = async (token: string, rolExigido?: Actor["rol"]): Promise<Actor | null> => {
    const huella = deps.secretos.huellaToken(token);
    if (!huella) return null;
    const res = deps.acceso.resolverPrincipal(token);
    if (res.estado !== "autenticado") return null;
    // D-11 (ADM01): con varios roles, el actor asume el rol que exige la operación si la cuenta lo tiene.
    const rol = rolExigido && res.principal.roles.includes(rolExigido)
      ? rolExigido
      : res.principal.roles.includes("cliente")
      ? "cliente"
      : res.principal.roles.includes("propietario")
        ? "propietario"
        : "administrador";
    const actor: Actor = Object.freeze({ id: res.principal.usuarioId, rol });
    huellasPorActor.set(actor, huella);
    return actor;
  };

  const repoContinuidadM08 = new RepositorioContinuidadGrasSql(deps.db, resolverDb);
  const proveedorPagos: ProveedorPagos = deps.proveedorPagos ?? {
    async iniciar() {
      throw new Error("Proveedor de pagos no habilitado");
    },
    async consultar() {
      throw new Error("Proveedor de pagos no habilitado");
    },
    async verificarNotificacion() {
      throw new Error("Proveedor de pagos no habilitado");
    },
  };
  let m05Destino!: AutoridadDestinoM05;
  let m05Vigencia!: LectorVigenciaM05;
  const continuidadM08 = new ContinuidadGras<Actor>(
    coordinador as unknown as ConstructorParameters<typeof ContinuidadGras<Actor>>[0],
    repoContinuidadM08,
    {
      acreditaDestino: (scope, identidad, destino) =>
        m05Destino.acreditaDestino(scope as unknown as Parameters<AutoridadDestinoM05["acreditaDestino"]>[0], identidad, destino),
      vigencia: (corte, sujeto, ahoraMs) =>
        m05Vigencia.vigencia(corte as unknown as Parameters<LectorVigenciaM05["vigencia"]>[0], sujeto, ahoraMs),
    },
    (corte, actor, _ctx, _accion, clienteId) => {
      const r = revalidacionM01Rol.revalidar(
        corte as unknown as Parameters<RevalidacionSesionM01["revalidar"]>[0],
        coordinador.ahoraEn(corte),
        actor,
        "cliente",
      );
      return r.ok && r.valor.id === clienteId ? r.valor.id : null;
    },
    proveedorPagos,
    deps.ambientePagos ?? { proveedor: "deshabilitado", entorno: "piloto" },
    () => (deps.generadorIds?.nuevoIntentoId ? deps.generadorIds.nuevoIntentoId() : randomUUID()),
  );

  const disponibilidadExterna: DisponibilidadExternaConfirmacion = {
    horario(corte, consulta) {
      return consulta.claves.length > 0 && mallaCF01.bloques(corte as never, consulta).estado === "acreditada";
    },
    evaluar(corte, consulta) {
      const dbCorte = resolverDb(corte as unknown as object, false);
      const u = unidadesDeSeleccion(repoM03, corte as never, {
        establecimientoId: consulta.establecimientoId,
        recursoId: consulta.recursoId,
        inicioMs: consulta.inicioMs,
        finMs: consulta.finMs,
      });
      if (u.estado !== "resuelta") return "no_acreditada";
      const esperadas = new Set(consulta.unidades);
      if (u.unidades.length !== esperadas.size || u.unidades.some((id) => !esperadas.has(id))) {
        return "impedimento";
      }
      const cf01 = new RepositorioOcupacionCf01(dbCorte);
      if (cf01.interfiere(consulta.establecimientoId, consulta.unidades, consulta.inicioMs, consulta.finMs)) {
        return "impedimento";
      }
      const obs = evaluarObs01(dbCorte, {
        recursoId: consulta.recursoId,
        establecimientoId: consulta.establecimientoId,
        desdeMs: consulta.inicioMs,
        hastaMs: consulta.finMs,
        ahoraMs: consulta.ahoraMs,
      });
      return obs.estado === "acreditado" ? "acreditada" : "no_acreditada";
    },
  };

  const confirmacionBundle = crearConfirmacionReservasGras({
    ambito: coordinador as never,
    repoInicio: repoM05,
    repoReservas,
    m02: lecturaTitularM02 as never,
    disponibilidad: disponibilidadExterna,
    situacionM08: {
      situacion: (corte, sujeto) =>
        continuidadM08.situacion(corte as unknown as Parameters<typeof continuidadM08.situacion>[0], sujeto),
    },
    aplicacionM08: {
      aplicarParaConfirmar: (scope, solicitud) =>
        continuidadM08.aplicarParaConfirmar(
          scope as unknown as Parameters<typeof continuidadM08.aplicarParaConfirmar>[0],
          solicitud,
        ),
    },
    autorizacion: revalidacionM01Rol,
    autorizacionServicio: deps.autorizacionServicio,
    generadorIds: {
      nuevaReservaId: () => (deps.generadorIds?.nuevaReservaId ? deps.generadorIds.nuevaReservaId() : randomUUID()),
    },
  });
  m05Destino = confirmacionBundle.autoridadDestino;
  m05Vigencia = confirmacionBundle.lectorVigencia;

  const consultasReservas = crearConsultasReservasGras({
    ambito: coordinador as never,
    repoInicio: repoM05,
    repoReservas,
    m02: lecturaTitularM02 as never,
    autorizacion: revalidacionM01Rol,
    resumenM08: {
      resumen: (corte, sujeto) =>
        continuidadM08.resumen(corte as unknown as Parameters<typeof continuidadM08.resumen>[0], sujeto),
    },
    referenciaCliente: crearReferenciaOpacaClienteHmac(deps.claveReferenciaOpaca ?? randomBytes(32)),
    // UX02 R3 (OBS-VP-09): cancha y establecimiento actuales de la Reserva, en el mismo corte de lectura.
    identificacion: {
      identificacion(corte, establecimientoId, recursoId) {
        const dbCorte = resolverDb(corte as unknown as object, false);
        const r = dbCorte.prepare("SELECT nombre, activo FROM recursos WHERE id = ? AND establecimiento_id = ?")
          .get(recursoId, establecimientoId);
        const e = dbCorte.prepare(
          "SELECT nombre, distrito, direccion, referencia, latitud, longitud FROM establecimientos WHERE id = ?",
        ).get(establecimientoId);
        return {
          fuente: "datos_actuales",
          recurso: r && typeof r.nombre === "string" ? { nombre: r.nombre, activo: r.activo === 1 } : null,
          establecimiento: e && typeof e.nombre === "string"
            ? {
                nombre: e.nombre,
                distrito: String(e.distrito),
                direccion: String(e.direccion),
                referencia: typeof e.referencia === "string" ? e.referencia : null,
                coordenadas: typeof e.latitud === "number" && typeof e.longitud === "number"
                  ? { latitud: e.latitud, longitud: e.longitud } : null,
              }
            : null,
        };
      },
    },
  });

  return {
    coordinador,
    cf02,
    operacionesM05,
    continuidadM08,
    autenticarActor: autenticarSesionCliente,
    revalidarActor: (corte: object, actor: Actor, rol: "cliente" | "propietario") => {
      const resultado = revalidacionM01Rol.revalidar(corte as Corte, coordinador.ahoraEn(corte), actor, rol);
      return resultado.ok ? resultado.valor.id : null;
    },
    confirmacionReservas: confirmacionBundle.confirmacion,
    // Puerto de vigencia M05 que la composición de pagos M08 (componerPreferenciasMp) recibe como `m05`.
    lectorVigenciaM05: confirmacionBundle.lectorVigencia,
    consultasReservas,
    lectorEvaluaciones: confirmacionBundle.lectorEvaluaciones,
    lecturaReservasConfirmadas,
    atenderPoliticaComercial: crearHttpPoliticaComercialGras(gestionM02, deps.origen),
    atenderConfiguracionComercial: crearHttpConfiguracionComercialGras(gestionM03, deps.origen),
    atenderCondicionesGras: crearHttpCondicionesGras(
      new ConsultaPublicaCondicionesGras(cf02, coordinador),
    ),
    horariosTarifas,
    atenderHorariosTarifas: crearHttpHorariosTarifasGras(horariosTarifas),
    atenderOperacionGrasB: crearHttpOperacionGrasB(consultasReservas, autenticarSesionCliente),
    atenderOperacionesGras: crearHttpOperacionesGras(operacionesM05, autenticarSesionCliente),
    atenderReservasGras: crearHttpReservasGras(
      { confirmacion: confirmacionBundle.confirmacion, consultas: consultasReservas },
      autenticarSesionCliente,
    ),
  };
}

/**
 * Guarda de compromisos comerciales M05 (Reservas confirmadas y retenciones activas) para
 * escritores operativos (CF01, M04, M03, M02). Se ejecuta en la transacción del escritor.
 */
export function crearGuardasCompromisosComerciales(db: DatabaseSync) {
  const tieneTablasB = (): boolean =>
    db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'm05_b_reservas_gras'").get() !== undefined;
  const tieneTablasA = (): boolean =>
    db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = 'm05_a_retenciones_gras'").get() !== undefined;

  return {
    compromete(establecimientoId: string, desdeMs: number, ahoraMs: number): boolean {
      if (tieneTablasB()) {
        const res = db
          .prepare(
            `SELECT 1 FROM m05_b_reservas_gras rv
             JOIN m05_a_retenciones_gras ret ON ret.proceso_id = rv.proceso_id AND ret.retencion_id = rv.retencion_id
             WHERE rv.establecimiento_id = ? AND ret.fin_uso_ms > ? LIMIT 1`,
          )
          .get(establecimientoId, desdeMs);
        if (res !== undefined) return true;
      }
      if (tieneTablasA()) {
        const ret = db
          .prepare(
            `SELECT 1 FROM m05_a_retenciones_gras ret
             JOIN m05_a_inicios_gras ini ON ini.proceso_id = ret.proceso_id
             JOIN m05_a_resultados_inicio r ON r.proceso_id = ret.proceso_id
             WHERE ini.establecimiento_id = ? AND ret.vence_en_ms > ? AND ret.fin_uso_ms > ? LIMIT 1`,
          )
          .get(establecimientoId, ahoraMs, desdeMs);
        if (ret !== undefined) return true;
      }
      return false;
    },
    interfiere(establecimientoId: string, unidades: readonly string[], inicioMs: number, finMs: number, ahoraMs: number): boolean {
      if (!unidades.length) return false;
      const unidadesJson = JSON.stringify(unidades);
      if (tieneTablasB()) {
        const res = db
          .prepare(
            `SELECT 1 FROM m05_b_reservas_gras rv
             JOIN m05_a_retenciones_gras ret ON ret.proceso_id = rv.proceso_id AND ret.retencion_id = rv.retencion_id
             JOIN m05_a_retencion_unidades u ON u.proceso_id = rv.proceso_id AND u.retencion_id = rv.retencion_id
             WHERE rv.establecimiento_id = ? AND ret.inicio_uso_ms < ? AND ret.fin_uso_ms > ?
               AND u.unidad_id IN (SELECT value FROM json_each(?)) LIMIT 1`,
          )
          .get(establecimientoId, finMs, inicioMs, unidadesJson);
        if (res !== undefined) return true;
      }
      if (tieneTablasA()) {
        const ret = db
          .prepare(
            `SELECT 1 FROM m05_a_retenciones_gras ret
             JOIN m05_a_inicios_gras ini ON ini.proceso_id = ret.proceso_id
             JOIN m05_a_resultados_inicio r ON r.proceso_id = ret.proceso_id
             JOIN m05_a_retencion_unidades u ON u.proceso_id = ret.proceso_id AND u.retencion_id = ret.retencion_id
             WHERE ini.establecimiento_id = ? AND ret.vence_en_ms > ?
               AND ret.inicio_uso_ms < ? AND ret.fin_uso_ms > ?
               AND u.unidad_id IN (SELECT value FROM json_each(?)) LIMIT 1`,
          )
          .get(establecimientoId, ahoraMs, finMs, inicioMs, unidadesJson);
        if (ret !== undefined) return true;
      }
      return false;
    },
    /**
     * DH-UX02-02: fin máximo de las Reservas confirmadas o retenciones activas cuyo uso abarca el instante
     * (inicio < instante < fin); `undefined` si ninguna lo abarca.
     */
    abarcaHasta(establecimientoId: string, instanteMs: number, ahoraMs: number): number | undefined {
      const fines: number[] = [];
      if (tieneTablasB()) {
        const fin = db
          .prepare(
            `SELECT MAX(ret.fin_uso_ms) AS fin FROM m05_b_reservas_gras rv
             JOIN m05_a_retenciones_gras ret ON ret.proceso_id = rv.proceso_id AND ret.retencion_id = rv.retencion_id
             WHERE rv.establecimiento_id = ? AND ret.inicio_uso_ms < ? AND ret.fin_uso_ms > ?`,
          )
          .get(establecimientoId, instanteMs, instanteMs)?.fin;
        if (fin !== null && fin !== undefined) fines.push(Number(fin));
      }
      if (tieneTablasA()) {
        const fin = db
          .prepare(
            `SELECT MAX(ret.fin_uso_ms) AS fin FROM m05_a_retenciones_gras ret
             JOIN m05_a_inicios_gras ini ON ini.proceso_id = ret.proceso_id
             JOIN m05_a_resultados_inicio r ON r.proceso_id = ret.proceso_id
             WHERE ini.establecimiento_id = ? AND ret.vence_en_ms > ?
               AND ret.inicio_uso_ms < ? AND ret.fin_uso_ms > ?`,
          )
          .get(establecimientoId, ahoraMs, instanteMs, instanteMs)?.fin;
        if (fin !== null && fin !== undefined) fines.push(Number(fin));
      }
      return fines.length ? Math.max(...fines) : undefined;
    },
  };
}

/**
 * UX02 R3 (OBS-VP-10): compromisos comerciales M05 para la agenda operativa del propietario, leídos en el corte
 * abierto por la consulta. Reservas confirmadas y retenciones vigentes que aún no son Reserva; sin datos del cliente.
 */
export function crearLecturaAgendaComercial(db: DatabaseSync) {
  const existe = (tabla: string): boolean =>
    db.prepare("SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name = ?").get(tabla) !== undefined;
  return {
    compromisos(establecimientoId: string, inicioMs: number, finMs: number, ahoraMs: number) {
      const salida: Array<{ origen: "reserva" | "retencion"; recursoId: string; inicioMs: number; finMs: number;
        reservaId?: string; venceEnMs?: number }> = [];
      const conReservas = existe("m05_b_reservas_gras");
      if (conReservas) {
        for (const f of db.prepare(
          `SELECT rv.reserva_id, ini.recurso_id, ret.inicio_uso_ms, ret.fin_uso_ms FROM m05_b_reservas_gras rv
           JOIN m05_a_retenciones_gras ret ON ret.proceso_id = rv.proceso_id AND ret.retencion_id = rv.retencion_id
           JOIN m05_a_inicios_gras ini ON ini.proceso_id = rv.proceso_id
           WHERE rv.establecimiento_id = ? AND ret.inicio_uso_ms < ? AND ret.fin_uso_ms > ?
           ORDER BY ret.inicio_uso_ms, rv.reserva_id`,
        ).all(establecimientoId, finMs, inicioMs)) {
          salida.push({ origen: "reserva", reservaId: String(f.reserva_id), recursoId: String(f.recurso_id),
            inicioMs: Number(f.inicio_uso_ms), finMs: Number(f.fin_uso_ms) });
        }
      }
      if (existe("m05_a_retenciones_gras")) {
        const sinReserva = conReservas
          ? "AND NOT EXISTS (SELECT 1 FROM m05_b_reservas_gras rv WHERE rv.proceso_id = ret.proceso_id)" : "";
        for (const f of db.prepare(
          `SELECT ini.recurso_id, ret.inicio_uso_ms, ret.fin_uso_ms, ret.vence_en_ms FROM m05_a_retenciones_gras ret
           JOIN m05_a_inicios_gras ini ON ini.proceso_id = ret.proceso_id
           JOIN m05_a_resultados_inicio r ON r.proceso_id = ret.proceso_id
           WHERE ini.establecimiento_id = ? AND ret.vence_en_ms > ? AND ret.inicio_uso_ms < ? AND ret.fin_uso_ms > ?
             ${sinReserva}
           ORDER BY ret.inicio_uso_ms, ret.proceso_id`,
        ).all(establecimientoId, ahoraMs, finMs, inicioMs)) {
          salida.push({ origen: "retencion", recursoId: String(f.recurso_id), inicioMs: Number(f.inicio_uso_ms),
            finMs: Number(f.fin_uso_ms), venceEnMs: Number(f.vence_en_ms) });
        }
      }
      return salida;
    },
  };
}
