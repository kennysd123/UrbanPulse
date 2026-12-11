import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { enEscritura } from "../../piloto/infraestructura/base-https.js";
import type { AlmacenAdministracionUsuarios, Distrito, EstadoSolicitud, FilaCuenta, FilaSolicitud, FiltroSolicitudes,
  FiltroUsuarios, Pagina } from "../aplicacion/administracion-usuarios.js";
import type { RolUsuario } from "../aplicacion/puerto-identidad.js";
import { consultarPrincipalPorHuella } from "./repositorio-acceso-sql.js";

/**
 * ADM01: lecturas y escrituras administrativas de M01 sobre SQLite v9. Las lecturas de titularidad y de estado de
 * establecimientos son de solo lectura (modelo administrativo); nunca devuelven credenciales, sales, derivaciones,
 * huellas de sesión, vínculos de cobro ni datos de clientes de reservas.
 */
const SELECT_SOLICITUD = `SELECT s.*, c.correo AS correo_solicitante, c.habilitada AS solicitante_habilitada,
  d.correo AS correo_decisor FROM usuarios_solicitud_propietario s
  JOIN usuarios_cuenta c ON c.id = s.cuenta_id LEFT JOIN usuarios_cuenta d ON d.id = s.decidida_por`;

const SELECT_CUENTA = `SELECT c.id, c.correo, c.habilitada, c.creada_en,
  (SELECT group_concat(r.rol, ',') FROM (SELECT rol FROM usuarios_rol WHERE cuenta_id = c.id ORDER BY rol) r) AS roles,
  (SELECT COUNT(*) FROM establecimientos_titularidad t WHERE t.titular_id = c.id) AS titular,
  EXISTS (SELECT 1 FROM usuarios_solicitud_propietario s WHERE s.cuenta_id = c.id AND s.estado = 'pendiente') AS pendiente
  FROM usuarios_cuenta c`;

function solicitud(f: Record<string, SQLInputValue>): FilaSolicitud {
  return { id: String(f.id), cuentaId: String(f.cuenta_id), estado: f.estado as EstadoSolicitud,
    nombreComercial: String(f.nombre_comercial), distrito: f.distrito as Distrito, telefono: String(f.telefono),
    mensaje: f.mensaje === null ? null : String(f.mensaje), creadaEn: Number(f.creada_en),
    decididaPor: f.decidida_por === null ? null : String(f.decidida_por),
    decididaEn: f.decidida_en === null ? null : Number(f.decidida_en), motivo: f.motivo === null ? null : String(f.motivo),
    correoSolicitante: String(f.correo_solicitante), solicitanteHabilitada: Number(f.solicitante_habilitada) === 1,
    correoDecisor: f.correo_decisor === null ? null : String(f.correo_decisor) };
}

function cuenta(f: Record<string, SQLInputValue>): FilaCuenta {
  return { id: String(f.id), correo: String(f.correo), habilitada: Number(f.habilitada) === 1, creadaEn: Number(f.creada_en),
    roles: f.roles === null ? [] : String(f.roles).split(",") as RolUsuario[], establecimientosTitular: Number(f.titular),
    solicitudPendiente: Number(f.pendiente) === 1 };
}

/** Búsqueda literal sin comodines del usuario: se escapan `%`, `_` y `\`. */
function patron(q: string): string {
  return "%" + q.toLowerCase().replace(/[\\%_]/g, c => "\\" + c) + "%";
}

export class RepositorioAdministracionUsuariosSql implements AlmacenAdministracionUsuarios {
  constructor(private readonly db: DatabaseSync) {}

  escribir<T>(efecto: () => T): T { return enEscritura(this.db, efecto); }

  leer<T>(consulta: () => T): T {
    this.db.exec("BEGIN DEFERRED");
    try {
      const dato = consulta();
      this.db.exec("COMMIT");
      return dato;
    } catch (error) {
      try { if (this.db.isTransaction) this.db.exec("ROLLBACK"); } catch { /* el corte se descarta */ }
      throw error;
    }
  }

  principal(huella: string, ahora: number) { return consultarPrincipalPorHuella(this.db, huella, ahora); }

  cuenta(id: string): FilaCuenta | undefined {
    const f = this.db.prepare(SELECT_CUENTA + " WHERE c.id = ?").get(id);
    return f ? cuenta(f) : undefined;
  }

  solicitudPendiente(cuentaId: string): string | undefined {
    const f = this.db.prepare("SELECT id FROM usuarios_solicitud_propietario WHERE cuenta_id = ? AND estado = 'pendiente'").get(cuentaId);
    return f ? String(f.id) : undefined;
  }

  insertarSolicitud(s: Parameters<AlmacenAdministracionUsuarios["insertarSolicitud"]>[0]): void {
    this.db.prepare(`INSERT INTO usuarios_solicitud_propietario(id, cuenta_id, estado, nombre_comercial, distrito, telefono,
      mensaje, creada_en) VALUES (?, ?, 'pendiente', ?, ?, ?, ?, ?)`)
      .run(s.id, s.cuentaId, s.nombreComercial, s.distrito, s.telefono, s.mensaje, s.creadaEn);
  }

  solicitud(id: string): FilaSolicitud | undefined {
    const f = this.db.prepare(SELECT_SOLICITUD + " WHERE s.id = ?").get(id);
    return f ? solicitud(f) : undefined;
  }

  solicitudesDeCuenta(cuentaId: string, limite: number): FilaSolicitud[] {
    return this.db.prepare(SELECT_SOLICITUD + " WHERE s.cuenta_id = ? ORDER BY s.creada_en DESC, s.id LIMIT ?")
      .all(cuentaId, limite).map(solicitud);
  }

  listarSolicitudes(filtro: FiltroSolicitudes, p: Pagina): FilaSolicitud[] {
    const condiciones: string[] = [];
    const valores: SQLInputValue[] = [];
    if (filtro.estado) { condiciones.push("s.estado = ?"); valores.push(filtro.estado); }
    if (filtro.q) {
      condiciones.push("(lower(c.correo) LIKE ? ESCAPE '\\' OR lower(s.nombre_comercial) LIKE ? ESCAPE '\\')");
      valores.push(patron(filtro.q), patron(filtro.q));
    }
    const donde = condiciones.length ? " WHERE " + condiciones.join(" AND ") : "";
    return this.db.prepare(SELECT_SOLICITUD + donde
      + " ORDER BY (s.estado = 'pendiente') DESC, s.creada_en DESC, s.id LIMIT ? OFFSET ?")
      .all(...valores, p.limite, p.desplazamiento).map(solicitud);
  }

  decidir(id: string, estado: "aprobada" | "rechazada", actor: string, fecha: number, motivo: string | null): boolean {
    return this.db.prepare(`UPDATE usuarios_solicitud_propietario SET estado = ?, decidida_por = ?, decidida_en = ?, motivo = ?
      WHERE id = ? AND estado = 'pendiente'`).run(estado, actor, fecha, motivo, id).changes === 1;
  }

  otorgarPropietario(cuentaId: string, solicitudId: string, actor: string, fecha: number, eventoId: string): void {
    this.db.prepare("INSERT OR IGNORE INTO usuarios_rol VALUES (?, 'propietario')").run(cuentaId);
    this.insertarEvento(eventoId, cuentaId, "rol_otorgado", solicitudId, actor, null, fecha);
  }

  listarCuentas(filtro: FiltroUsuarios, p: Pagina): FilaCuenta[] {
    const condiciones: string[] = [];
    const valores: SQLInputValue[] = [];
    if (filtro.q) { condiciones.push("lower(c.correo) LIKE ? ESCAPE '\\'"); valores.push(patron(filtro.q)); }
    if (filtro.rol) { condiciones.push("EXISTS (SELECT 1 FROM usuarios_rol r WHERE r.cuenta_id = c.id AND r.rol = ?)"); valores.push(filtro.rol); }
    if (filtro.estado) { condiciones.push("c.habilitada = ?"); valores.push(filtro.estado === "habilitada" ? 1 : 0); }
    const donde = condiciones.length ? " WHERE " + condiciones.join(" AND ") : "";
    return this.db.prepare(SELECT_CUENTA + donde + " ORDER BY c.correo, c.id LIMIT ? OFFSET ?")
      .all(...valores, p.limite, p.desplazamiento).map(cuenta);
  }

  cambiarHabilitacion(cuentaId: string, habilitada: boolean, actor: string, fecha: number, motivo: string, eventoId: string): void {
    const cambio = this.db.prepare("UPDATE usuarios_cuenta SET habilitada = ? WHERE id = ? AND habilitada = ?")
      .run(Number(habilitada), cuentaId, Number(!habilitada));
    if (cambio.changes !== 1) throw new Error("Estado de cuenta concurrente");
    // La suspensión revoca todas las sesiones vigentes de la cuenta en la misma transacción.
    if (!habilitada) {
      this.db.prepare("UPDATE usuarios_sesion SET revocada_en = ? WHERE cuenta_id = ? AND revocada_en IS NULL").run(fecha, cuentaId);
    }
    this.insertarEvento(eventoId, cuentaId, habilitada ? "reactivacion" : "suspension", null, actor, motivo, fecha);
  }

  private insertarEvento(id: string, cuentaId: string, tipo: string, solicitudId: string | null, actor: string,
    motivo: string | null, fecha: number) {
    const secuencia = Number(this.db.prepare("SELECT COALESCE(MAX(secuencia), 0) + 1 AS s FROM usuarios_evento WHERE cuenta_id = ?")
      .get(cuentaId)?.s ?? 1);
    this.db.prepare("INSERT INTO usuarios_evento VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run(id, cuentaId, secuencia, tipo, solicitudId, actor, motivo, fecha);
  }

  detalleCuenta(cuentaId: string) {
    const eventos = this.db.prepare(`SELECT e.tipo, e.fecha, e.motivo, a.correo FROM usuarios_evento e
      JOIN usuarios_cuenta a ON a.id = e.actor WHERE e.cuenta_id = ? ORDER BY e.secuencia DESC LIMIT 20`).all(cuentaId)
      .map(f => ({ tipo: String(f.tipo), fecha: new Date(Number(f.fecha)).toISOString(), actor: { correo: String(f.correo) },
        ...(f.motivo !== null ? { motivo: String(f.motivo) } : {}) }));
    const establecimientos = this.db.prepare(`SELECT e.id, e.nombre, e.estado, COALESCE(a.estado, 'activo') AS administrativo
      FROM establecimientos_titularidad t JOIN establecimientos e ON e.id = t.establecimiento_id
      LEFT JOIN establecimientos_estado_administrativo a ON a.establecimiento_id = e.id
      WHERE t.titular_id = ? ORDER BY e.nombre, e.id LIMIT 50`).all(cuentaId)
      .map(f => ({ establecimientoId: String(f.id), nombrePublico: String(f.nombre), estadoPublicacion: String(f.estado),
        estadoAdministrativo: String(f.administrativo) }));
    return { eventos, establecimientos };
  }

  resumen(_ahora: number) {
    const u = this.db.prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(habilitada), 0) AS habilitados,
      (SELECT COUNT(*) FROM usuarios_rol WHERE rol = 'propietario') AS propietarios,
      (SELECT COUNT(*) FROM usuarios_rol WHERE rol = 'administrador') AS administradores FROM usuarios_cuenta`).get()!;
    const e = this.db.prepare(`SELECT
      COALESCE(SUM(estado = 'borrador'), 0) AS borrador, COALESCE(SUM(estado = 'publicado'), 0) AS publicado,
      COALESCE(SUM(estado = 'retirado'), 0) AS retirado,
      (SELECT COUNT(*) FROM establecimientos_estado_administrativo WHERE estado = 'suspendido') AS suspendidos,
      (SELECT COUNT(DISTINCT o.establecimiento_id) FROM establecimientos_evento o JOIN establecimientos x ON x.id = o.establecimiento_id
        WHERE o.tipo = 'observacion' AND x.estado = 'borrador' AND NOT EXISTS (SELECT 1 FROM establecimientos_evento r
          WHERE r.tipo = 'observacion_atendida' AND json_extract(r.detalle, '$.observacionId') = o.id)) AS observados
      FROM establecimientos`).get()!;
    const pendientes = Number(this.db.prepare("SELECT COUNT(*) AS n FROM usuarios_solicitud_propietario WHERE estado = 'pendiente'").get()?.n ?? 0);
    return {
      usuarios: { total: Number(u.total), habilitados: Number(u.habilitados), suspendidos: Number(u.total) - Number(u.habilitados),
        propietarios: Number(u.propietarios), administradores: Number(u.administradores) },
      solicitudesPropietario: { pendientes },
      establecimientos: { borrador: Number(e.borrador), publicado: Number(e.publicado), retirado: Number(e.retirado),
        suspendidos: Number(e.suspendidos), conObservacionAbierta: Number(e.observados) },
    };
  }
}
