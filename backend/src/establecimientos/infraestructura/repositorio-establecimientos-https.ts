import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { enEscritura } from "../../piloto/infraestructura/base-https.js";
import { crearClaveBusquedaCatalogo, type ParametrosConsultaCatalogo }
  from "../aplicacion/consultar-catalogo-establecimientos.js";
import type { AlmacenEstablecimientos } from "../aplicacion/gestion-https.js";
import type { EstadoPublicacion, FichaPropia, FichaRevision, SolicitudCorreccion, CorreccionInterna, SemanaAtencion } from "../dominio/gestion-https.js";
import type { CategoriaEstablecimiento, DistritoDemoHuamanga } from "../dominio/establecimiento.js";
import type { EstadoAdministrativo, FiltroRevision, ObservacionAdministrativa } from "../aplicacion/gestion-https.js";
import { condicionNoSuspendido, tieneEstadoAdministrativo } from "./estado-administrativo-sql.js";

type Fila = { version_edicion?: number; ubicacion_confirmada?: number; id: string; nombre: string; categoria: CategoriaEstablecimiento; descripcion: string | null;
  distrito: DistritoDemoHuamanga; direccion: string; referencia: string | null;
  latitud: number | null; longitud: number | null; estado: EstadoPublicacion; numero: string | null; autoriza: number };

function descriptiva(f: Fila, publica = false) {
  return { establecimientoId: f.id, nombrePublico: f.nombre, categoria: f.categoria,
    ...(f.descripcion !== null ? { descripcionPublica: f.descripcion } : {}),
    ubicacion: {
      distrito: f.distrito, direccionCivil: f.direccion,
      ...(f.referencia !== null ? { referencia: f.referencia } : {}),
      ...((!publica || f.ubicacion_confirmada === 1) && f.latitud !== null && f.longitud !== null ? { coordenadas: { latitud: f.latitud, longitud: f.longitud } } : {}),
    } };
}

function propia(f: Fila): FichaPropia {
  return { ...descriptiva(f), estadoPublicacion: f.estado,
    ...(f.numero !== null ? { contactoWhatsApp: { numero: f.numero, autorizarPublicacion: f.autoriza === 1 } } : {}) };
}

function revision(f: Fila & { acredita: number }): FichaRevision {
  return { ...descriptiva(f), estadoPublicacion: f.estado, titularidadAcreditada: f.acredita === 1 };
}

const CONSULTA_REVISION = `SELECT e.*, EXISTS (SELECT 1 FROM establecimientos_titularidad t
  WHERE t.establecimiento_id = e.id) AS acredita FROM establecimientos e`;
const CONSULTA_REVISION_E = CONSULTA_REVISION;
const OBSERVACION_ABIERTA = `EXISTS (SELECT 1 FROM establecimientos_evento o WHERE o.establecimiento_id = e.id
  AND o.tipo = 'observacion' AND NOT EXISTS (SELECT 1 FROM establecimientos_evento r WHERE r.tipo = 'observacion_atendida'
  AND json_extract(r.detalle, '$.observacionId') = o.id))`;

export class RepositorioEstablecimientosHttps implements AlmacenEstablecimientos {
  private readonly versionada: boolean;

  private incrementarVersion(id: string) {
    if (this.versionada && this.db.prepare("UPDATE establecimientos SET version_edicion=version_edicion+1 WHERE id=?")
      .run(id).changes !== 1) throw new Error("No se confirmó la versión de la ficha");
  }

  atencion(id: string): unknown {
    if (!this.versionada) return null;
    const semana = this.db.prepare("SELECT atencion_informativa FROM establecimientos WHERE id=?").get(id)?.atencion_informativa;
    return typeof semana === "string" ? JSON.parse(semana) : null;
  }

  private control(f: Fila) {
    if (!this.versionada) return {};
    const ultima = this.correccion(f.id);
    let correccionUbicacion: SolicitudCorreccion | null = null;
    if (ultima) {
      const { solicitante, revisor, versionDecision, ...publicableEnDetallePrivado } = ultima;
      correccionUbicacion = publicableEnDetallePrivado;
    }
    return { versionEdicion: f.version_edicion, ubicacionConfirmada: f.ubicacion_confirmada === 1, correccionUbicacion };
  }

  correccion(id: string, solicitud?: string): CorreccionInterna | undefined {
    const f = this.db.prepare(`SELECT id,propuesta,motivo,estado,solicitante,revisor,version_decision,motivo_decision
      FROM establecimientos_correcciones WHERE establecimiento_id=? AND (? IS NULL OR id=?)
      ORDER BY version_base DESC LIMIT 1`).get(id, solicitud ?? null, solicitud ?? null);
    if (!f) return;
    return { solicitudId: String(f.id), ubicacion: JSON.parse(String(f.propuesta)), motivo: String(f.motivo),
      estado: f.estado as CorreccionInterna["estado"], solicitante: String(f.solicitante),
      revisor: f.revisor as string | null, versionDecision: f.version_decision as number | null,
      ...(f.motivo_decision ? { motivoDecision: String(f.motivo_decision) } : {}) };
  }

  solicitar(actual: FichaPropia, solicitud: SolicitudCorreccion, titular: string, fecha: number) {
    this.db.prepare(`INSERT INTO establecimientos_correcciones
      (id, establecimiento_id, version_base, propuesta, anterior, solicitante, creada_en, estado, motivo)
      VALUES (?,?,?,?,?,?,?,'pendiente',?)`).run(solicitud.solicitudId, actual.establecimientoId, actual.versionEdicion!,
      JSON.stringify(solicitud.ubicacion), JSON.stringify({ ...actual.ubicacion, ubicacionConfirmada: actual.ubicacionConfirmada }),
      titular, fecha, solicitud.motivo);
    this.incrementarVersion(actual.establecimientoId);
  }

  decidir(id: string, solicitud: CorreccionInterna, decision: "aprobada" | "rechazada", version: number,
    actor: string, motivo: string, fecha: number) {
    const efecto = this.db.prepare(`UPDATE establecimientos_correcciones SET estado=?, revisor=?, resuelta_en=?,
      motivo_decision=?, version_decision=? WHERE id=? AND establecimiento_id=? AND estado='pendiente'`)
      .run(decision, actor, fecha, motivo, version, solicitud.solicitudId, id);
    if (efecto.changes !== 1) throw new Error("No se confirmó la resolución");
    if (decision === "aprobada") {
      const u = solicitud.ubicacion;
      const guardada = this.db.prepare(`UPDATE establecimientos SET distrito=?, direccion=?, referencia=?, latitud=?,
        longitud=?, ubicacion_confirmada=? WHERE id=? AND estado='publicado' AND version_edicion=?`)
        .run(u.distrito, u.direccionCivil, u.referencia ?? null, u.coordenadas?.latitud ?? null,
          u.coordenadas?.longitud ?? null, Number(u.ubicacionConfirmada), id, version);
      if (guardada.changes !== 1) throw new Error("No se confirmó la ubicación");
    }
    this.incrementarVersion(id);
  }

  private invalidarPendiente(id: string, actor: string, fecha: number, motivo: string) {
    if (this.versionada) this.db.prepare(`UPDATE establecimientos_correcciones SET estado='invalidada', revisor=?,
      resuelta_en=?, motivo_decision=? WHERE establecimiento_id=? AND estado='pendiente'`).run(actor, fecha, motivo, id);
  }

  constructor(private readonly db: DatabaseSync) {
    this.versionada = Number(db.prepare("PRAGMA user_version").get()?.user_version) >= 11;
    db.function("establecimientos_contiene", { deterministic: true }, (a, b, clave) => {
      const coincide = (valor: unknown) =>
        typeof valor === "string" && crearClaveBusquedaCatalogo(valor).includes(String(clave));
      return Number(coincide(a) || coincide(b));
    });
  }

  escribir<T>(efecto: () => T): T { return enEscritura(this.db, efecto); }

  insertar(ficha: FichaPropia, titular: string, fecha: number): void {
    const { establecimientoId: id, ubicacion: u, contactoWhatsApp: contacto } = ficha;
    this.db.prepare(`INSERT INTO establecimientos
      (id,nombre,categoria,descripcion,distrito,direccion,referencia,latitud,longitud,estado,numero,autoriza) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'borrador', ?, ?)`)
      .run(id, ficha.nombrePublico, ficha.categoria, ficha.descripcionPublica ?? null, u.distrito, u.direccionCivil,
        u.referencia ?? null, u.coordenadas?.latitud ?? null, u.coordenadas?.longitud ?? null,
        contacto?.numero ?? null, Number(contacto?.autorizarPublicacion ?? false));
    if (this.versionada && ficha.ubicacionConfirmada) {
      this.db.prepare("UPDATE establecimientos SET ubicacion_confirmada=1 WHERE id=?").run(id);
    }
    this.db.prepare("INSERT INTO establecimientos_titularidad VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, titular, id, "alta-https", titular, fecha);
    this.registrarEstado(id, null, "borrador", titular, fecha);
    if (contacto) this.registrarContacto(undefined, ficha, titular, fecha);
  }

  actualizar(anterior: FichaPropia, ficha: FichaPropia, actor: string, fecha: number): void {
    const { ubicacion: u, contactoWhatsApp: contacto } = ficha;
    const extras = this.versionada ? [Number(ficha.ubicacionConfirmada ?? false),
      ficha.atencionInformativa ? JSON.stringify(ficha.atencionInformativa) : null] : [];
    const actualizado = this.db.prepare(`UPDATE establecimientos SET nombre=?, descripcion=?, distrito=?, direccion=?,
      referencia=?, latitud=?, longitud=?, numero=?, autoriza=?
      ${this.versionada ? ", ubicacion_confirmada=?, atencion_informativa=?, version_edicion=version_edicion+1" : ""}
      WHERE id=? AND estado=?`)
      .run(ficha.nombrePublico, ficha.descripcionPublica ?? null, u.distrito, u.direccionCivil, u.referencia ?? null,
        u.coordenadas?.latitud ?? null, u.coordenadas?.longitud ?? null,
        contacto?.numero ?? null, Number(contacto?.autorizarPublicacion ?? false),
        ...extras, ficha.establecimientoId, anterior.estadoPublicacion);
    if (actualizado.changes !== 1) throw new Error("No se confirmó la edición");
    if (anterior.ubicacion.referencia !== u.referencia) {
      this.invalidarPendiente(ficha.establecimientoId, actor, fecha, "Cambió la referencia de llegada.");
    }
    if (anterior.contactoWhatsApp?.numero !== contacto?.numero
      || anterior.contactoWhatsApp?.autorizarPublicacion !== contacto?.autorizarPublicacion) {
      this.registrarContacto(anterior, ficha, actor, fecha);
    }
  }

  cambiarEstado(id: string, anterior: EstadoPublicacion, nuevo: EstadoPublicacion,
    actor: string, fecha: number, motivo?: string): void {
    const cambio = this.db.prepare("UPDATE establecimientos SET estado=? WHERE id=? AND estado=?")
      .run(nuevo, id, anterior);
    if (cambio.changes !== 1) throw new Error("No se confirmó la transición");
    this.incrementarVersion(id);
    if (nuevo === "retirado") this.invalidarPendiente(id, actor, fecha, "Se retiró el establecimiento.");
    this.registrarEstado(id, anterior, nuevo, actor, fecha, motivo);
  }

  private registrarEstado(id: string, anterior: EstadoPublicacion | null, nuevo: EstadoPublicacion,
    actor: string, fecha: number, motivo?: string) {
    this.db.prepare("INSERT INTO establecimientos_historial_estado VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, anterior, nuevo, actor, fecha, motivo ?? null);
  }

  private registrarContacto(anterior: FichaPropia | undefined, ficha: FichaPropia, actor: string, fecha: number) {
    const a = anterior?.contactoWhatsApp;
    const b = ficha.contactoWhatsApp;
    this.db.prepare("INSERT INTO establecimientos_historial_contacto VALUES (?, ?, ?, ?, ?, ?, ?)")
      .run(ficha.establecimientoId, a?.numero ?? null, Number(a?.autorizarPublicacion ?? false),
        b?.numero ?? null, Number(b?.autorizarPublicacion ?? false), actor, fecha);
  }

  propia(id: string, titular: string) {
    const f = this.db.prepare(`SELECT e.* FROM establecimientos e JOIN establecimientos_titularidad t
      ON t.establecimiento_id = e.id WHERE e.id = ? AND t.titular_id = ?`).get(id, titular) as Fila | undefined;
    return f && { ...propia(f), ...this.control(f),
      ...(this.versionada && f.categoria !== "cancha" ? { atencionInformativa: this.atencion(id) as SemanaAtencion | null } : {}) };
  }

  revision(id: string) {
    const f = this.db.prepare(CONSULTA_REVISION + " WHERE id = ?").get(id) as (Fila & { acredita: number }) | undefined;
    return f && { ...revision(f), ...this.control(f) };
  }

  titular(id: string): string | undefined {
    return this.db.prepare("SELECT titular_id FROM establecimientos_titularidad WHERE establecimiento_id=?")
      .get(id)?.titular_id as string | undefined;
  }

  tieneTitularidadVigente(titular: string): boolean {
    return Boolean(this.db.prepare(`SELECT 1 FROM establecimientos_titularidad t
      JOIN establecimientos e ON e.id = t.establecimiento_id
      WHERE t.titular_id = ? AND e.estado <> 'retirado' LIMIT 1`).get(titular));
  }

  publicacion(id: string) {
    const f = this.db.prepare("SELECT * FROM establecimientos e WHERE e.id=? AND e.estado='publicado'"
      + condicionNoSuspendido(this.db, "e")).get(id) as Fila | undefined;
    if (!f) return;
    return { ...descriptiva(f, true), servicios: [], horariosAtencion: [], tarifasReferenciales: [], condicionesPublicas: [],
      recursos: [], ...(f.autoriza === 1 && f.numero && /^\+[1-9][0-9]{7,14}$/.test(f.numero)
        ? { enlaceWhatsApp: "https://wa.me/" + f.numero.slice(1) } : {}) };
  }

  listarPropias(titular: string, limite: number, desplazamiento: number) {
    return (this.db.prepare(`SELECT e.* FROM establecimientos e JOIN establecimientos_titularidad t
      ON t.establecimiento_id=e.id WHERE t.titular_id=? ORDER BY e.id LIMIT ? OFFSET ?`)
      .all(titular, limite, desplazamiento) as Fila[]).map(propia);
  }

  listarRevision(limite: number, desplazamiento: number, filtro: FiltroRevision = {}) {
    const condiciones: string[] = [];
    const valores: SQLInputValue[] = [];
    const v9 = tieneEstadoAdministrativo(this.db);
    for (const [clausula, dato] of [
      ["e.estado=?", filtro.estado], ["e.distrito=?", filtro.distrito],
      ["establecimientos_contiene(e.nombre, e.descripcion, ?)=1", filtro.q],
      ["establecimientos_contiene(e.direccion, e.referencia, ?)=1", filtro.ubicacion],
    ] as const) {
      if (dato !== undefined) { condiciones.push(clausula); valores.push(dato); }
    }
    if (filtro.estadoAdministrativo && v9) {
      condiciones.push("COALESCE((SELECT a.estado FROM establecimientos_estado_administrativo a WHERE a.establecimiento_id=e.id), 'activo')=?");
      valores.push(filtro.estadoAdministrativo);
    } else if (filtro.estadoAdministrativo === "suspendido") condiciones.push("0");
    if (filtro.observacionAbierta) condiciones.push(v9 ? "e.estado='borrador' AND " + OBSERVACION_ABIERTA : "0");
    const donde = condiciones.length ? " WHERE " + condiciones.join(" AND ") : "";
    const filas = this.db.prepare(CONSULTA_REVISION_E + donde + " ORDER BY e.id LIMIT ? OFFSET ?")
      .all(...valores, limite, desplazamiento) as (Fila & { acredita: number })[];
    return filas.map(f => ({ ...revision(f), ...this.administrativa(f.id, false) }));
  }

  /** ADM01 (E1–E3): titular, estado administrativo y observaciones; vacío en bases anteriores a v9. */
  administrativa(id: string, detalle: boolean) {
    const titular = this.db.prepare(`SELECT c.id, c.correo, c.habilitada FROM establecimientos_titularidad t
      JOIN usuarios_cuenta c ON c.id = t.titular_id WHERE t.establecimiento_id = ?`).get(id);
    const base = titular ? { titular: { usuarioId: String(titular.id), correo: String(titular.correo),
      estado: Number(titular.habilitada) === 1 ? "habilitada" : "suspendida" } } : {};
    if (!tieneEstadoAdministrativo(this.db)) return { ...base, estadoAdministrativo: "activo" as const, observacionAbierta: false };
    const estado = this.estadoAdministrativo(id);
    const observaciones = this.observaciones(id, 20);
    const observacionAbierta = observaciones.some(o => o.estado === "abierta");
    return detalle
      ? { ...base, estadoAdministrativo: estado.estado, administracion: estado, observacionAbierta, observaciones }
      : { ...base, estadoAdministrativo: estado.estado, observacionAbierta };
  }

  estadoAdministrativo(id: string): EstadoAdministrativo {
    if (!tieneEstadoAdministrativo(this.db)) return { estado: "activo" };
    const f = this.db.prepare("SELECT estado, motivo, fecha FROM establecimientos_estado_administrativo WHERE establecimiento_id=?").get(id);
    if (!f) return { estado: "activo" };
    return { estado: f.estado === "suspendido" ? "suspendido" : "activo", motivo: String(f.motivo),
      desde: new Date(Number(f.fecha)).toISOString() };
  }

  cambiarEstadoAdministrativo(id: string, nuevo: "activo" | "suspendido", motivo: string, actor: string, fecha: number,
    eventoId: string): void {
    this.incrementarVersion(id);
    const existe = this.db.prepare("SELECT 1 FROM establecimientos_estado_administrativo WHERE establecimiento_id=?").get(id);
    if (existe) {
      const cambio = this.db.prepare(`UPDATE establecimientos_estado_administrativo SET estado=?, motivo=?, actor=?, fecha=?
        WHERE establecimiento_id=? AND estado<>?`).run(nuevo, motivo, actor, fecha, id, nuevo);
      if (cambio.changes !== 1) throw new Error("Estado administrativo concurrente");
    } else {
      this.db.prepare("INSERT INTO establecimientos_estado_administrativo VALUES (?, ?, ?, ?, ?)").run(id, nuevo, motivo, actor, fecha);
    }
    this.db.prepare("INSERT INTO establecimientos_evento VALUES (?, ?, ?, ?, ?, ?)")
      .run(eventoId, id, nuevo === "suspendido" ? "suspension" : "reactivacion", JSON.stringify({ motivo }), actor, fecha);
  }

  observaciones(id: string, limite: number): ObservacionAdministrativa[] {
    if (!tieneEstadoAdministrativo(this.db)) return [];
    return this.db.prepare(`SELECT o.id, json_extract(o.detalle, '$.texto') AS texto, o.fecha, c.correo,
      EXISTS (SELECT 1 FROM establecimientos_evento r WHERE r.tipo='observacion_atendida'
        AND json_extract(r.detalle, '$.observacionId') = o.id) AS atendida
      FROM establecimientos_evento o JOIN usuarios_cuenta c ON c.id = o.actor
      WHERE o.establecimiento_id = ? AND o.tipo = 'observacion' ORDER BY o.fecha DESC, o.id LIMIT ?`).all(id, limite)
      .map(f => ({ observacionId: String(f.id), texto: String(f.texto), creadaEn: new Date(Number(f.fecha)).toISOString(),
        autor: { correo: String(f.correo) }, estado: Number(f.atendida) === 1 ? "atendida" as const : "abierta" as const }));
  }

  agregarObservacion(id: string, texto: string, actor: string, fecha: number, eventoId: string): void {
    this.db.prepare("INSERT INTO establecimientos_evento VALUES (?, ?, 'observacion', ?, ?, ?)")
      .run(eventoId, id, JSON.stringify({ texto }), actor, fecha);
  }

  /** Al publicar se cierran las observaciones abiertas con un evento `observacion_atendida` por observación. */
  cerrarObservaciones(id: string, actor: string, fecha: number, nuevoId: () => string): void {
    if (!tieneEstadoAdministrativo(this.db)) return;
    for (const o of this.observaciones(id, 1000).filter(x => x.estado === "abierta")) {
      this.db.prepare("INSERT INTO establecimientos_evento VALUES (?, ?, 'observacion_atendida', ?, ?, ?)")
        .run(nuevoId(), id, JSON.stringify({ observacionId: o.observacionId, motivo: "publicacion" }), actor, fecha);
    }
  }

  /** D-12: rastro de la edición de una ficha publicada con los valores anteriores y nuevos de los campos cambiados. */
  registrarEdicionPublicada(id: string, anterior: Record<string, unknown>, nuevo: Record<string, unknown>, actor: string,
    fecha: number, eventoId: string): void {
    if (!tieneEstadoAdministrativo(this.db)) return;
    this.db.prepare("INSERT INTO establecimientos_evento VALUES (?, ?, 'edicion_publicada', ?, ?, ?)")
      .run(eventoId, id, JSON.stringify({ anterior, nuevo }), actor, fecha);
  }

  /** Reservas confirmadas de la ficha cuyo uso termina después de `ahora` (informativo; no se modifican). */
  reservasConfirmadasFuturas(id: string, ahora: number): number {
    const tabla = this.db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='m05_b_reservas_gras'").get();
    if (!tabla) return 0;
    return Number(this.db.prepare(`SELECT COUNT(*) AS n FROM m05_b_reservas_gras b
      JOIN m05_a_retenciones_gras r ON r.proceso_id = b.proceso_id WHERE b.establecimiento_id = ? AND r.fin_uso_ms > ?`)
      .get(id, ahora)?.n ?? 0);
  }

  async leerPagina(p: ParametrosConsultaCatalogo) {
    const filtros = ["estado='publicado'" + condicionNoSuspendido(this.db, "establecimientos")];
    const valores: SQLInputValue[] = [];
    for (const [clausula, dato] of [
      ["categoria=?", p.categoria], ["distrito=?", p.distrito],
      ["establecimientos_contiene(nombre, descripcion, ?)=1", p.q],
      ["establecimientos_contiene(direccion, referencia, ?)=1", p.ubicacion],
    ]) {
      if (dato !== undefined) { filtros.push(clausula!); valores.push(dato); }
    }
    const filas = this.db.prepare(`SELECT * FROM establecimientos WHERE ${filtros.join(" AND ")}
      ORDER BY id LIMIT ? OFFSET ?`).all(...valores, p.limite + 1, p.desplazamiento) as Fila[];
    return { establecimientos: filas.slice(0, p.limite).map(f => ({ ...descriptiva(f, true), servicios: [] })),
      hayMas: filas.length > p.limite };
  }
}
