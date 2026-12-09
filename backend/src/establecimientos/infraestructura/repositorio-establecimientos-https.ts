import type { DatabaseSync, SQLInputValue } from "node:sqlite";
import { enEscritura } from "../../piloto/infraestructura/base-https.js";
import { crearClaveBusquedaCatalogo, type ParametrosConsultaCatalogo }
  from "../aplicacion/consultar-catalogo-establecimientos.js";
import type { AlmacenEstablecimientos } from "../aplicacion/gestion-https.js";
import type { EstadoPublicacion, FichaPropia, FichaRevision } from "../dominio/gestion-https.js";
import type { CategoriaEstablecimiento, DistritoDemoHuamanga } from "../dominio/establecimiento.js";

type Fila = { id: string; nombre: string; categoria: CategoriaEstablecimiento; descripcion: string | null;
  distrito: DistritoDemoHuamanga; direccion: string; referencia: string | null;
  latitud: number | null; longitud: number | null; estado: EstadoPublicacion; numero: string | null; autoriza: number };

function descriptiva(f: Fila) {
  return { establecimientoId: f.id, nombrePublico: f.nombre, categoria: f.categoria,
    ...(f.descripcion !== null ? { descripcionPublica: f.descripcion } : {}),
    ubicacion: {
      distrito: f.distrito, direccionCivil: f.direccion,
      ...(f.referencia !== null ? { referencia: f.referencia } : {}),
      ...(f.latitud !== null && f.longitud !== null ? { coordenadas: { latitud: f.latitud, longitud: f.longitud } } : {}),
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

export class RepositorioEstablecimientosHttps implements AlmacenEstablecimientos {
  constructor(private readonly db: DatabaseSync) {
    db.function("establecimientos_contiene", { deterministic: true }, (a, b, clave) => {
      const coincide = (valor: unknown) =>
        typeof valor === "string" && crearClaveBusquedaCatalogo(valor).includes(String(clave));
      return Number(coincide(a) || coincide(b));
    });
  }

  escribir<T>(efecto: () => T): T { return enEscritura(this.db, efecto); }

  insertar(ficha: FichaPropia, titular: string, fecha: number): void {
    const { establecimientoId: id, ubicacion: u, contactoWhatsApp: contacto } = ficha;
    this.db.prepare(`INSERT INTO establecimientos VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'borrador', ?, ?)`)
      .run(id, ficha.nombrePublico, ficha.categoria, ficha.descripcionPublica ?? null, u.distrito, u.direccionCivil,
        u.referencia ?? null, u.coordenadas?.latitud ?? null, u.coordenadas?.longitud ?? null,
        contacto?.numero ?? null, Number(contacto?.autorizarPublicacion ?? false));
    this.db.prepare("INSERT INTO establecimientos_titularidad VALUES (?, ?, ?, ?, ?, ?)")
      .run(id, titular, id, "alta-https", titular, fecha);
    this.registrarEstado(id, null, "borrador", titular, fecha);
    if (contacto) this.registrarContacto(undefined, ficha, titular, fecha);
  }

  actualizar(anterior: FichaPropia, ficha: FichaPropia, actor: string, fecha: number): void {
    const { ubicacion: u, contactoWhatsApp: contacto } = ficha;
    const actualizado = this.db.prepare(`UPDATE establecimientos SET nombre=?, descripcion=?, distrito=?, direccion=?,
      referencia=?, latitud=?, longitud=?, numero=?, autoriza=? WHERE id=? AND estado=?`)
      .run(ficha.nombrePublico, ficha.descripcionPublica ?? null, u.distrito, u.direccionCivil, u.referencia ?? null,
        u.coordenadas?.latitud ?? null, u.coordenadas?.longitud ?? null,
        contacto?.numero ?? null, Number(contacto?.autorizarPublicacion ?? false),
        ficha.establecimientoId, anterior.estadoPublicacion);
    if (actualizado.changes !== 1) throw new Error("No se confirmó la edición");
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
    return f && propia(f);
  }

  revision(id: string) {
    const f = this.db.prepare(CONSULTA_REVISION + " WHERE id = ?").get(id) as (Fila & { acredita: number }) | undefined;
    return f && revision(f);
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
    const f = this.db.prepare("SELECT * FROM establecimientos WHERE id=? AND estado='publicado'").get(id) as Fila | undefined;
    if (!f) return;
    return { ...descriptiva(f), servicios: [], horariosAtencion: [], tarifasReferenciales: [], condicionesPublicas: [],
      recursos: [], ...(f.autoriza === 1 && f.numero && /^\+[1-9][0-9]{7,14}$/.test(f.numero)
        ? { enlaceWhatsApp: "https://wa.me/" + f.numero.slice(1) } : {}) };
  }

  listarPropias(titular: string, limite: number, desplazamiento: number) {
    return (this.db.prepare(`SELECT e.* FROM establecimientos e JOIN establecimientos_titularidad t
      ON t.establecimiento_id=e.id WHERE t.titular_id=? ORDER BY e.id LIMIT ? OFFSET ?`)
      .all(titular, limite, desplazamiento) as Fila[]).map(propia);
  }

  listarRevision(limite: number, desplazamiento: number) {
    return (this.db.prepare(CONSULTA_REVISION + " ORDER BY id LIMIT ? OFFSET ?")
      .all(limite, desplazamiento) as (Fila & { acredita: number })[]).map(revision);
  }

  async leerPagina(p: ParametrosConsultaCatalogo) {
    const filtros = ["estado='publicado'"];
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
    return { establecimientos: filas.slice(0, p.limite).map(f => ({ ...descriptiva(f), servicios: [] })),
      hayMas: filas.length > p.limite };
  }
}
