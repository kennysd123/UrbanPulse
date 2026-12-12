import { createHash } from "node:crypto";
import type { PuertoIdentidad } from "../../usuarios/aplicacion/puerto-identidad.js";
import { autorizarPropietario } from "../../establecimientos/aplicacion/autorizacion-propietario.js";
import {
  claveGaleria, LIMITES_MULTIMEDIA, maximoDe, PATRON_CLAVE_IDEMPOTENCIA, PATRON_ID_MULTIMEDIA, RechazoImagen,
  TIPOS_ADMITIDOS, type FotografiaDto, type ReferenciaGaleria, type VarianteFotografia,
} from "../dominio/fotografias.js";
import {
  ErrorAlmacen, type AlmacenObjetos, type ArchivoRecibido, type FilaFotografia, type ProcesadorImagenes,
  type PuertosEntidades, type RepositorioFotografias,
} from "./puertos.js";

export type EstadoErrorMultimedia = 400 | 401 | 403 | 404 | 409 | 413 | 415 | 422 | 503;

export class ErrorMultimedia extends Error {
  constructor(readonly estado: EstadoErrorMultimedia, readonly codigo?: string,
    readonly extra: Readonly<Record<string, unknown>> = {}) {
    super(`Operación multimedia denegada (${estado}${codigo ? ` ${codigo}` : ""})`);
  }
}

const RUTA_PUBLICA = "/api/v1/establecimientos";

/** URL de contenido servida por el backend (nunca una URL del proveedor de almacenamiento). */
export function urlContenido(fila: Pick<FilaFotografia, "id" | "establecimientoId" | "recursoId">, variante: VarianteFotografia) {
  const recurso = fila.recursoId === null ? "" : `/recursos/${fila.recursoId}`;
  return `${RUTA_PUBLICA}/${fila.establecimientoId}${recurso}/fotografias/${fila.id}/${variante}`;
}

export function proyectar(fila: FilaFotografia): FotografiaDto {
  return {
    fotografiaId: fila.id, orden: fila.orden ?? 0, portada: fila.portada, ancho: fila.ancho, alto: fila.alto,
    bytes: fila.bytes, miniatura: { ancho: fila.anchoMiniatura, alto: fila.altoMiniatura, bytes: fila.bytesMiniatura },
    creadaEn: new Date(fila.creadaEn).toISOString(),
    urls: { principal: urlContenido(fila, "principal"), miniatura: urlContenido(fila, "miniatura") },
  };
}

export type ContenidoFotografia = Readonly<{ datos?: Buffer; etiqueta: string; noModificado: boolean; publico: boolean }>;

/**
 * Casos de uso de las galerías (ADM01-E). Las transacciones SQLite son cortas y nunca esperan al almacenamiento:
 * 1) validación y procesamiento fuera de transacción; 2) registro `pendiente` (reserva el cupo); 3) carga de los
 * objetos; 4) publicación. Si la carga falla o es incierta, la fotografía queda `fallida` con obligación persistente
 * de limpieza; si el proceso se interrumpe, la conciliación vence la pendiente y limpia sus objetos.
 */
export class GestionFotografias {
  private activos = 0;
  private readonly espera: (() => void)[] = [];

  constructor(
    private readonly identidad: PuertoIdentidad,
    private readonly entidades: PuertosEntidades,
    private readonly repo: RepositorioFotografias,
    private readonly almacen: AlmacenObjetos | undefined,
    private readonly procesador: ProcesadorImagenes,
    private readonly prefijo: string,
    private readonly nuevoId: () => string,
    private readonly ahora: () => number = Date.now,
    private readonly agendarLimpieza: () => void = () => {},
  ) {}

  get habilitado(): boolean { return this.almacen !== undefined; }

  // ── Autorización ────────────────────────────────────────────────────────────────────────────────────────────

  /** Propietario titular de la entidad, con la entidad gestionable (no retirada). */
  private autorizarGestion(token: string | undefined, ref: ReferenciaGaleria): string {
    validarReferencia(ref);
    const acceso = autorizarPropietario(this.identidad, token, () => true);
    if (acceso.estado !== "permitida") {
      throw new ErrorMultimedia(acceso.estado === "sin-credencial" ? 401 : acceso.estado === "prohibida" ? 403 : 503);
    }
    const ficha = this.entidades.establecimientoPropio(ref.establecimientoId, acceso.usuarioId);
    if (!ficha) throw new ErrorMultimedia(404);
    if (ref.recursoId !== undefined && !this.entidades.recurso(ref.establecimientoId, ref.recursoId)) throw new ErrorMultimedia(404);
    if (ficha.estadoPublicacion === "retirado") throw new ErrorMultimedia(409, "establecimiento_retirado");
    return acceso.usuarioId;
  }

  /** Visibilidad del contenido: pública si la entidad es pública; si no, solo titular o administrador. */
  private visibilidad(token: string | undefined, ref: ReferenciaGaleria): "publica" | "privada" {
    const recurso = ref.recursoId === undefined ? undefined : this.entidades.recurso(ref.establecimientoId, ref.recursoId);
    if (ref.recursoId !== undefined && !recurso) throw new ErrorMultimedia(404);
    if (this.entidades.establecimientoVisible(ref.establecimientoId) && (recurso === undefined || recurso.activo)) return "publica";
    const principal = this.identidad.resolverPrincipal(token);
    if (principal.estado === "fallo-tecnico") throw new ErrorMultimedia(503);
    if (principal.estado !== "autenticado") throw new ErrorMultimedia(404);
    const { usuarioId, roles } = principal.principal;
    if (roles.includes("administrador") && this.entidades.establecimientoExiste(ref.establecimientoId)) return "privada";
    if (roles.includes("propietario") && this.entidades.establecimientoPropio(ref.establecimientoId, usuarioId)) return "privada";
    // No se revela la existencia de contenido privado ajeno.
    throw new ErrorMultimedia(404);
  }

  // ── Consultas ───────────────────────────────────────────────────────────────────────────────────────────────

  galeria(token: string | undefined, ref: ReferenciaGaleria) {
    return this.repo.leer(() => {
      this.autorizarGestionLectura(token, ref);
      return this.vista(ref);
    });
  }

  /** La lectura de la galería propia se admite también en establecimientos retirados (historial). */
  private autorizarGestionLectura(token: string | undefined, ref: ReferenciaGaleria): string {
    try {
      return this.autorizarGestion(token, ref);
    } catch (error) {
      if (error instanceof ErrorMultimedia && error.codigo === "establecimiento_retirado") {
        const principal = this.identidad.resolverPrincipal(token);
        if (principal.estado === "autenticado") return principal.principal.usuarioId;
      }
      throw error;
    }
  }

  private vista(ref: ReferenciaGaleria) {
    const galeria = claveGaleria(ref);
    const filas = this.repo.listar(galeria);
    return {
      entidad: ref.entidad, establecimientoId: ref.establecimientoId,
      ...(ref.recursoId !== undefined ? { recursoId: ref.recursoId } : {}),
      habilitada: this.habilitado,
      limites: limitesPublicados(ref),
      cargasEnCurso: this.repo.cargasEnCurso(galeria),
      fotografias: filas.map(f => ({ ...proyectar(f), contenidoDisponible: f.proveedor === this.almacen?.proveedor })),
    };
  }

  /** Proyección pública (ficha y recursos): solo disponibles del proveedor configurado. */
  publicas(ref: ReferenciaGaleria): FotografiaDto[] {
    if (!this.almacen) return [];
    return this.repo.listar(claveGaleria(ref)).filter(f => f.proveedor === this.almacen!.proveedor).map(proyectar);
  }

  /** Portada por establecimiento para el catálogo (sin consultar el almacenamiento). */
  portadas(establecimientoIds: readonly string[]): Map<string, FotografiaDto> {
    const resultado = new Map<string, FotografiaDto>();
    if (!this.almacen || !establecimientoIds.length) return resultado;
    for (const [id, fila] of this.repo.portadas(establecimientoIds, this.almacen.proveedor)) resultado.set(id, proyectar(fila));
    return resultado;
  }

  /** Contenido binario autorizado. La etiqueta es estable: el contenido de una fotografía nunca cambia. */
  async contenido(token: string | undefined, ref: ReferenciaGaleria, fotografiaId: string, variante: VarianteFotografia,
    etiquetaCliente?: string): Promise<ContenidoFotografia> {
    validarReferencia(ref);
    if (!PATRON_ID_MULTIMEDIA.test(fotografiaId)) throw new ErrorMultimedia(400);
    const { fila, visibilidad } = this.repo.leer(() => {
      const visibilidad = this.visibilidad(token, ref);
      const fila = this.repo.buscar(fotografiaId);
      if (!fila || fila.estado !== "disponible" || fila.galeria !== claveGaleria(ref)) throw new ErrorMultimedia(404);
      return { fila, visibilidad };
    });
    if (!this.almacen) throw new ErrorMultimedia(503, "multimedia_no_disponible");
    if (fila.proveedor !== this.almacen.proveedor) throw new ErrorMultimedia(404, "contenido_no_disponible");
    const etiqueta = `"${fila.id}.${variante}"`;
    const publico = visibilidad === "publica";
    if (etiquetaCliente !== undefined && etiquetaCliente.split(",").map(e => e.trim().replace(/^W\//, "")).includes(etiqueta)) {
      return { etiqueta, noModificado: true, publico };
    }
    let datos: Buffer | undefined;
    try {
      datos = await this.almacen.leer(variante === "principal" ? fila.clavePrincipal : fila.claveMiniatura);
    } catch {
      throw new ErrorMultimedia(503, "multimedia_no_disponible");
    }
    if (!datos) throw new ErrorMultimedia(404, "contenido_no_disponible");
    return { datos, etiqueta, noModificado: false, publico };
  }

  /** Comprobación previa a leer el cuerpo de una carga: sesión, titularidad, estado y almacenamiento configurado. */
  prevalidarCarga(token: string | undefined, ref: ReferenciaGaleria): void {
    this.repo.leer(() => this.autorizarGestion(token, ref));
    if (!this.almacen) throw new ErrorMultimedia(503, "multimedia_no_disponible");
  }

  // ── Mutaciones ──────────────────────────────────────────────────────────────────────────────────────────────

  async cargar(token: string | undefined, ref: ReferenciaGaleria, archivo: ArchivoRecibido, claveIdempotencia?: string) {
    return this.cargarOReemplazar(token, ref, archivo, claveIdempotencia, undefined);
  }

  async reemplazar(token: string | undefined, ref: ReferenciaGaleria, anteriorId: string, archivo: ArchivoRecibido,
    claveIdempotencia?: string) {
    if (!PATRON_ID_MULTIMEDIA.test(anteriorId)) throw new ErrorMultimedia(400);
    return this.cargarOReemplazar(token, ref, archivo, claveIdempotencia, anteriorId);
  }

  private async cargarOReemplazar(token: string | undefined, ref: ReferenciaGaleria, archivo: ArchivoRecibido,
    claveIdempotencia: string | undefined, anteriorId: string | undefined) {
    if (claveIdempotencia !== undefined && !PATRON_CLAVE_IDEMPOTENCIA.test(claveIdempotencia)) throw new ErrorMultimedia(400);
    const galeria = claveGaleria(ref);
    // 1. Prevalidación rápida (antes de procesar): autorización, estado, cupo e idempotencia.
    const repeticion = this.repo.leer(() => {
      this.autorizarGestion(token, ref);
      if (!this.almacen) throw new ErrorMultimedia(503, "multimedia_no_disponible");
      const previa = claveIdempotencia === undefined ? undefined : this.repo.porIdempotencia(galeria, claveIdempotencia);
      if (previa) return previa;
      this.comprobarObjetivo(galeria, anteriorId);
      return undefined;
    });
    if (repeticion) return this.repetida(repeticion, archivo);

    // 2. Validación y optimización fuera de cualquier transacción, con concurrencia limitada.
    const imagen = await this.conTurno(() => this.procesador.procesar(archivo)).catch(error => {
      if (error instanceof RechazoImagen) {
        const estado = error.motivo === "archivo_demasiado_grande" ? 413
          : error.motivo === "formato_no_admitido" || error.motivo === "formato_no_coincide" ? 415 : 422;
        throw new ErrorMultimedia(estado, error.motivo);
      }
      throw error;
    });

    // 3. Registro pendiente: reserva el cupo con las mismas comprobaciones, ya serializadas.
    const id = this.nuevoId();
    const base = `${this.prefijo}/establecimientos/${ref.establecimientoId}${ref.recursoId ? `/recursos/${ref.recursoId}` : ""}/${id}`;
    const almacen = this.almacen!;
    const fila: FilaFotografia = {
      id, galeria, establecimientoId: ref.establecimientoId, recursoId: ref.recursoId ?? null, estado: "pendiente",
      proveedor: almacen.proveedor, clavePrincipal: `${base}/principal.webp`, claveMiniatura: `${base}/miniatura.webp`,
      ancho: imagen.principal.ancho, alto: imagen.principal.alto, bytes: imagen.principal.datos.length,
      anchoMiniatura: imagen.miniatura.ancho, altoMiniatura: imagen.miniatura.alto, bytesMiniatura: imagen.miniatura.datos.length,
      formatoOrigen: imagen.formatoOrigen, bytesOrigen: imagen.bytesOrigen, huellaOrigen: imagen.huellaOrigen,
      orden: null, portada: false, reemplazaId: anteriorId ?? null, claveIdempotencia: claveIdempotencia ?? null,
      creadaPor: "", creadaEn: this.ahora(),
    };
    const repetida = this.repo.escribir(() => {
      const actor = this.autorizarGestion(token, ref);
      const previa = claveIdempotencia === undefined ? undefined : this.repo.porIdempotencia(galeria, claveIdempotencia);
      if (previa) return previa;
      this.comprobarObjetivo(galeria, anteriorId);
      this.repo.insertarPendiente({ ...fila, creadaPor: actor, creadaEn: this.ahora() });
      return undefined;
    });
    if (repetida) return this.repetida(repetida, archivo);

    // 4. Carga de los objetos (fuera de transacción). Un fallo o resultado incierto no deja la fotografía visible.
    try {
      await almacen.guardar(fila.clavePrincipal, imagen.principal.datos, "image/webp");
      await almacen.guardar(fila.claveMiniatura, imagen.miniatura.datos, "image/webp");
    } catch (error) {
      this.repo.escribir(() => this.repo.marcarFallida(id, "carga_fallida", this.ahora()));
      this.agendarLimpieza();
      const incierto = error instanceof ErrorAlmacen && error.tipo === "incierto";
      throw new ErrorMultimedia(503, incierto ? "carga_no_confirmada" : "multimedia_no_disponible");
    }

    // 5. Publicación (o sustitución) en una transacción corta.
    const publicada = this.repo.escribir(() => {
      const actual = this.repo.buscar(id);
      if (!actual || actual.estado !== "pendiente") return undefined;
      if (anteriorId === undefined) return this.repo.publicar(id, this.ahora());
      const sustituida = this.repo.sustituir(id, anteriorId, actual.creadaPor, this.ahora());
      if (!sustituida) this.repo.marcarFallida(id, "carga_fallida", this.ahora());
      return sustituida;
    });
    if (!publicada) {
      this.agendarLimpieza();
      throw anteriorId === undefined ? new ErrorMultimedia(503, "carga_no_confirmada")
        : new ErrorMultimedia(409, "fotografia_no_disponible");
    }
    if (anteriorId !== undefined) this.agendarLimpieza();
    return { estado: 201 as const, fotografia: proyectar(publicada) };
  }

  /** Repetición de una carga con la misma clave de idempotencia: misma respuesta, sin otra carga. */
  private repetida(previa: FilaFotografia, archivo: ArchivoRecibido) {
    if (previa.estado === "pendiente") throw new ErrorMultimedia(409, "carga_en_proceso");
    if (previa.huellaOrigen !== createHash("sha256").update(archivo.datos).digest("hex")) {
      throw new ErrorMultimedia(409, "clave_idempotencia_reutilizada");
    }
    return { estado: 200 as const, fotografia: proyectar(previa) };
  }

  /** Cupo de la galería (cargas nuevas) o existencia de la fotografía a reemplazar. */
  private comprobarObjetivo(galeria: string, anteriorId: string | undefined) {
    if (anteriorId !== undefined) {
      const anterior = this.repo.buscar(anteriorId);
      if (!anterior || anterior.galeria !== galeria) throw new ErrorMultimedia(404);
      if (anterior.estado !== "disponible") throw new ErrorMultimedia(409, "fotografia_no_disponible");
      return;
    }
    const entidad = galeria.endsWith("/") ? "establecimiento" : "recurso";
    const maximo = maximoDe(entidad);
    if (this.repo.ocupadas(galeria) >= maximo) throw new ErrorMultimedia(409, "cupo_fotografias_agotado", { maximo });
  }

  eliminar(token: string | undefined, ref: ReferenciaGaleria, fotografiaId: string) {
    if (!PATRON_ID_MULTIMEDIA.test(fotografiaId)) throw new ErrorMultimedia(400);
    const vista = this.repo.escribir(() => {
      const actor = this.autorizarGestion(token, ref);
      const fila = this.repo.buscar(fotografiaId);
      if (!fila || fila.galeria !== claveGaleria(ref)) throw new ErrorMultimedia(404);
      if (fila.estado !== "disponible") throw new ErrorMultimedia(409, "fotografia_no_disponible");
      this.repo.eliminar(fotografiaId, actor, this.ahora());
      return this.vista(ref);
    });
    this.agendarLimpieza();
    return vista;
  }

  organizar(token: string | undefined, ref: ReferenciaGaleria, entrada: unknown) {
    if (entrada === null || typeof entrada !== "object" || Array.isArray(entrada)) throw new ErrorMultimedia(400);
    const claves = Object.keys(entrada);
    const { orden, portadaId } = entrada as Record<string, unknown>;
    if (!claves.length || claves.some(c => c !== "orden" && c !== "portadaId")) throw new ErrorMultimedia(400);
    if (orden !== undefined && (!Array.isArray(orden) || orden.length > 10
      || orden.some(id => typeof id !== "string" || !PATRON_ID_MULTIMEDIA.test(id)) || new Set(orden).size !== orden.length)) {
      throw new ErrorMultimedia(400);
    }
    if (portadaId !== undefined && (typeof portadaId !== "string" || !PATRON_ID_MULTIMEDIA.test(portadaId))) {
      throw new ErrorMultimedia(400);
    }
    return this.repo.escribir(() => {
      const actor = this.autorizarGestion(token, ref);
      const galeria = claveGaleria(ref);
      const actuales = this.repo.listar(galeria).map(f => f.id);
      if (orden !== undefined && (orden.length !== actuales.length || !actuales.every(id => (orden as string[]).includes(id)))) {
        throw new ErrorMultimedia(409, "galeria_cambiada");
      }
      if (portadaId !== undefined && !actuales.includes(portadaId)) throw new ErrorMultimedia(409, "galeria_cambiada");
      this.repo.organizar(galeria, orden as string[] | undefined, portadaId as string | undefined, actor, this.ahora());
      return this.vista(ref);
    });
  }

  // ── Concurrencia de procesamiento ───────────────────────────────────────────────────────────────────────────

  private async conTurno<T>(tarea: () => Promise<T>): Promise<T> {
    if (this.activos >= LIMITES_MULTIMEDIA.procesamientosSimultaneos) {
      if (this.espera.length >= LIMITES_MULTIMEDIA.procesamientosEnEspera) {
        throw new ErrorMultimedia(503, "procesamiento_saturado");
      }
      await new Promise<void>(r => this.espera.push(r));
    } else {
      this.activos++;
    }
    try {
      return await tarea();
    } finally {
      const siguiente = this.espera.shift();
      if (siguiente) siguiente(); else this.activos--;
    }
  }
}

function validarReferencia(ref: ReferenciaGaleria): void {
  if (!PATRON_ID_MULTIMEDIA.test(ref.establecimientoId)
    || (ref.entidad === "recurso") !== (ref.recursoId !== undefined)
    || (ref.recursoId !== undefined && !PATRON_ID_MULTIMEDIA.test(ref.recursoId))) {
    throw new ErrorMultimedia(400);
  }
}

export function limitesPublicados(ref: Pick<ReferenciaGaleria, "entidad">) {
  return {
    maximoFotografias: maximoDe(ref.entidad),
    bytesMaximos: LIMITES_MULTIMEDIA.bytesMaximos,
    tiposAdmitidos: Object.values(TIPOS_ADMITIDOS).map(t => t.mime[0]),
    extensionesAdmitidas: ["jpg", "jpeg", "png", "webp"],
    pixelesMaximos: LIMITES_MULTIMEDIA.pixelesMaximos,
    ladoMaximo: LIMITES_MULTIMEDIA.ladoMaximo,
    ladoMinimo: LIMITES_MULTIMEDIA.ladoMinimo,
  };
}
