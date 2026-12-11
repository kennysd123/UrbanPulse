/**
 * ADM01 (HU15/HU16, RF21/RF22; D-01, D-02, D-03, D-10): solicitudes del rol propietario y administración mínima
 * de cuentas. Cada escritura revalida la sesión y el rol en su propia transacción (`BEGIN IMMEDIATE`), de modo que
 * una decisión concurrente, una suspensión o una revocación de sesión se serializan con ella.
 *
 * Límites: la aprobación concede solo `propietario` y conserva `cliente`; ninguna operación asigna `administrador`
 * ni suspende administradores; la suspensión no toca reservas, pagos, obligaciones, saldos, titularidades ni
 * establecimientos.
 */
import type { PrincipalAutenticado, RolUsuario } from "./puerto-identidad.js";

export const DISTRITOS_SOLICITUD = ["ayacucho", "san_juan_bautista", "carmen_alto", "jesus_nazareno", "quinua",
  "andres_avelino_caceres"] as const;
export const ESTADOS_SOLICITUD = ["pendiente", "aprobada", "rechazada"] as const;
export const ESTADOS_CUENTA = ["habilitada", "suspendida"] as const;
export const ROLES = ["cliente", "propietario", "administrador"] as const;
export type EstadoSolicitud = (typeof ESTADOS_SOLICITUD)[number];
export type EstadoCuenta = (typeof ESTADOS_CUENTA)[number];
export type Distrito = (typeof DISTRITOS_SOLICITUD)[number];

export type ErrorAdministracion =
  | { estado: 400 | 401 | 403 | 404 | 503 }
  | { estado: 409; error: "solicitud_pendiente"; mensaje: string; solicitudId: string }
  | { estado: 409; error: "conflicto_estado"; mensaje: string; estadoActual: string }
  | { estado: 409; error: "cuenta_suspendida"; mensaje: string }
  | { estado: 409; error: "operaciones_en_curso"; mensaje: string; retencionesVigentes: number; pagosEnCurso: number };

export class FalloAdministracion extends Error {
  constructor(readonly detalle: ErrorAdministracion) { super("Operación administrativa denegada"); }
}
const fallo = (detalle: ErrorAdministracion): never => { throw new FalloAdministracion(detalle); };

export type FilaSolicitud = Readonly<{
  id: string; cuentaId: string; estado: EstadoSolicitud; nombreComercial: string; distrito: Distrito; telefono: string;
  mensaje: string | null; creadaEn: number; decididaPor: string | null; decididaEn: number | null; motivo: string | null;
  correoSolicitante: string; solicitanteHabilitada: boolean; correoDecisor: string | null;
}>;
export type FilaCuenta = Readonly<{ id: string; correo: string; habilitada: boolean; creadaEn: number; roles: readonly RolUsuario[];
  establecimientosTitular: number; solicitudPendiente: boolean }>;
export type FiltroUsuarios = Readonly<{ q?: string; rol?: RolUsuario; estado?: EstadoCuenta }>;
export type FiltroSolicitudes = Readonly<{ q?: string; estado?: EstadoSolicitud }>;
export type Pagina = Readonly<{ limite: number; desplazamiento: number }>;
export type OperacionesEnCursoCuenta = Readonly<{ retencionesVigentes: number; pagosEnCurso: number }>;

export interface AlmacenAdministracionUsuarios {
  escribir<T>(efecto: () => T): T;
  leer<T>(consulta: () => T): T;
  principal(huella: string, ahora: number): PrincipalAutenticado | undefined;
  cuenta(id: string): FilaCuenta | undefined;
  solicitudPendiente(cuentaId: string): string | undefined;
  insertarSolicitud(fila: Readonly<{ id: string; cuentaId: string; nombreComercial: string; distrito: Distrito;
    telefono: string; mensaje: string | null; creadaEn: number }>): void;
  solicitud(id: string): FilaSolicitud | undefined;
  solicitudesDeCuenta(cuentaId: string, limite: number): FilaSolicitud[];
  listarSolicitudes(filtro: FiltroSolicitudes, pagina: Pagina): FilaSolicitud[];
  decidir(id: string, estado: "aprobada" | "rechazada", actor: string, fecha: number, motivo: string | null): boolean;
  otorgarPropietario(cuentaId: string, solicitudId: string, actor: string, fecha: number, eventoId: string): void;
  listarCuentas(filtro: FiltroUsuarios, pagina: Pagina): FilaCuenta[];
  cambiarHabilitacion(cuentaId: string, habilitada: boolean, actor: string, fecha: number, motivo: string, eventoId: string): void;
  detalleCuenta(cuentaId: string): Readonly<{ eventos: unknown[]; establecimientos: unknown[] }>;
  resumen(ahora: number): Readonly<Record<string, unknown>>;
}

export interface DependenciasAdministracion {
  almacen: AlmacenAdministracionUsuarios;
  huella: (token: string | undefined) => string | undefined;
  operacionesCliente: (cuentaId: string, ahora: number) => OperacionesEnCursoCuenta;
  acreditacionTecnica: (ahora: number) => Readonly<{ estado: string; venceEn?: string }>;
  nuevoId: () => string;
  ahora: () => number;
}

function cerrado(valor: unknown, obligatorios: readonly string[], opcionales: readonly string[] = []): valor is Record<string, unknown> {
  if (typeof valor !== "object" || valor === null || Array.isArray(valor)) return false;
  const claves = Object.keys(valor);
  return obligatorios.every(k => Object.hasOwn(valor, k)) && claves.every(k => obligatorios.includes(k) || opcionales.includes(k));
}

function textoAcotado(valor: unknown, maximo: number): string | undefined {
  if (typeof valor !== "string" || /[\u0000-\u001f\u007f]/u.test(valor.replace(/[\r\n\t]/g, " "))) return;
  const limpio = valor.trim();
  return limpio && [...limpio].length <= maximo ? limpio : undefined;
}

const iso = (ms: number | null) => ms === null ? undefined : new Date(ms).toISOString();

function dtoSolicitud(f: FilaSolicitud) {
  return { solicitudId: f.id, estado: f.estado, nombreComercial: f.nombreComercial, distrito: f.distrito,
    telefono: f.telefono, ...(f.mensaje !== null ? { mensaje: f.mensaje } : {}), creadaEn: iso(f.creadaEn)!,
    ...(f.decididaEn !== null ? { decididaEn: iso(f.decididaEn) } : {}), ...(f.motivo !== null ? { motivo: f.motivo } : {}) };
}

function dtoSolicitudAdmin(f: FilaSolicitud) {
  return { ...dtoSolicitud(f), solicitante: { usuarioId: f.cuentaId, correo: f.correoSolicitante,
    estado: f.solicitanteHabilitada ? "habilitada" : "suspendida" },
  ...(f.correoDecisor !== null ? { decididaPor: { correo: f.correoDecisor } } : {}) };
}

function dtoCuenta(f: FilaCuenta) {
  return { usuarioId: f.id, correo: f.correo, roles: [...f.roles], estado: f.habilitada ? "habilitada" : "suspendida",
    creadaEn: iso(f.creadaEn)!, establecimientosTitular: f.establecimientosTitular, solicitudPendiente: f.solicitudPendiente };
}

function navegar<T>(filas: T[], p: Pagina) {
  const hayMas = filas.length > p.limite;
  const siguiente = p.desplazamiento + p.limite;
  const limiteNavegacionAlcanzado = hayMas && siguiente > 10000;
  return { elementos: filas.slice(0, p.limite), navegacion: { limite: p.limite, desplazamiento: p.desplazamiento, hayMas,
    siguienteDesplazamiento: hayMas && !limiteNavegacionAlcanzado ? siguiente : null, limiteNavegacionAlcanzado } };
}

export class AdministracionUsuarios {
  constructor(private readonly d: DependenciasAdministracion) {}

  /** Revalida la sesión en el corte vigente; `rol` exige ese rol efectivo. */
  private actor(token: string | undefined, rol?: RolUsuario): PrincipalAutenticado {
    const huella = this.d.huella(token);
    const principal = huella ? this.d.almacen.principal(huella, this.d.ahora()) : undefined;
    if (!principal) return fallo({ estado: 401 });
    if (rol && !principal.roles.includes(rol)) return fallo({ estado: 403 });
    return principal;
  }

  /** N1: un cliente sin rol propietario ni administrador solicita el rol propietario. */
  solicitar(token: string | undefined, entrada: unknown) {
    if (!cerrado(entrada, ["nombreComercial", "distrito", "telefono"], ["mensaje"])) return fallo({ estado: 400 });
    const nombreComercial = textoAcotado(entrada.nombreComercial, 120);
    const distrito = DISTRITOS_SOLICITUD.find(d => d === entrada.distrito);
    const telefono = typeof entrada.telefono === "string" ? entrada.telefono.trim().replace(/[ ()-]/g, "") : "";
    const mensaje = entrada.mensaje === undefined || entrada.mensaje === null ? null : textoAcotado(entrada.mensaje, 500);
    if (!nombreComercial || !distrito || !/^\+[1-9][0-9]{7,14}$/.test(telefono) || mensaje === undefined) {
      return fallo({ estado: 400 });
    }
    return this.d.almacen.escribir(() => {
      const actor = this.actor(token);
      if (actor.roles.includes("propietario") || actor.roles.includes("administrador")) return fallo({ estado: 403 });
      const cuenta = this.d.almacen.cuenta(actor.usuarioId);
      if (!cuenta?.habilitada) return fallo({ estado: 409, error: "cuenta_suspendida", mensaje: "La cuenta está suspendida." });
      const pendiente = this.d.almacen.solicitudPendiente(actor.usuarioId);
      if (pendiente) return fallo({ estado: 409, error: "solicitud_pendiente", solicitudId: pendiente,
        mensaje: "Ya existe una solicitud pendiente para esta cuenta." });
      const id = this.d.nuevoId();
      this.d.almacen.insertarSolicitud({ id, cuentaId: actor.usuarioId, nombreComercial, distrito, telefono, mensaje,
        creadaEn: this.d.ahora() });
      return dtoSolicitud(this.d.almacen.solicitud(id)!);
    });
  }

  /** N2: solicitudes propias (20 más recientes). */
  propias(token: string | undefined) {
    return this.d.almacen.leer(() => {
      const actor = this.actor(token);
      return { solicitudes: this.d.almacen.solicitudesDeCuenta(actor.usuarioId, 20).map(dtoSolicitud) };
    });
  }

  /** N3 */
  listarSolicitudes(token: string | undefined, filtro: FiltroSolicitudes, pagina: Pagina) {
    return this.d.almacen.leer(() => {
      this.actor(token, "administrador");
      const { elementos, navegacion } = navegar(this.d.almacen.listarSolicitudes(filtro,
        { limite: pagina.limite + 1, desplazamiento: pagina.desplazamiento }), pagina);
      return { solicitudes: elementos.map(dtoSolicitudAdmin), navegacion };
    });
  }

  /** N4 */
  solicitud(token: string | undefined, id: string) {
    return this.d.almacen.leer(() => {
      this.actor(token, "administrador");
      const fila = this.d.almacen.solicitud(id);
      return fila ? dtoSolicitudAdmin(fila) : fallo({ estado: 404 });
    });
  }

  /** N5: aprobar o rechazar con compare-and-set; la aprobación concede solo `propietario` en la misma transacción. */
  decidir(token: string | undefined, id: string, entrada: unknown) {
    if (!cerrado(entrada, ["estadoEsperado", "estado"], ["motivo"]) || entrada.estadoEsperado !== "pendiente"
      || (entrada.estado !== "aprobada" && entrada.estado !== "rechazada")) return fallo({ estado: 400 });
    const estado = entrada.estado;
    const motivo = entrada.motivo === undefined ? null : textoAcotado(entrada.motivo, 500);
    if (motivo === undefined || (estado === "rechazada") !== (motivo !== null)) return fallo({ estado: 400 });
    return this.d.almacen.escribir(() => {
      const actor = this.actor(token, "administrador");
      const actual = this.d.almacen.solicitud(id);
      if (!actual) return fallo({ estado: 404 });
      if (actual.cuentaId === actor.usuarioId) return fallo({ estado: 403 });
      if (actual.estado !== "pendiente") return fallo({ estado: 409, error: "conflicto_estado", estadoActual: actual.estado,
        mensaje: "La solicitud ya fue decidida." });
      if (estado === "aprobada" && !actual.solicitanteHabilitada) {
        return fallo({ estado: 409, error: "cuenta_suspendida", mensaje: "La cuenta solicitante está suspendida." });
      }
      const fecha = this.d.ahora();
      if (!this.d.almacen.decidir(id, estado, actor.usuarioId, fecha, motivo)) {
        return fallo({ estado: 409, error: "conflicto_estado", estadoActual: "decidida", mensaje: "La solicitud ya fue decidida." });
      }
      if (estado === "aprobada") this.d.almacen.otorgarPropietario(actual.cuentaId, id, actor.usuarioId, fecha, this.d.nuevoId());
      return dtoSolicitudAdmin(this.d.almacen.solicitud(id)!);
    });
  }

  /** N6 */
  listarUsuarios(token: string | undefined, filtro: FiltroUsuarios, pagina: Pagina) {
    return this.d.almacen.leer(() => {
      this.actor(token, "administrador");
      const { elementos, navegacion } = navegar(this.d.almacen.listarCuentas(filtro,
        { limite: pagina.limite + 1, desplazamiento: pagina.desplazamiento }), pagina);
      return { usuarios: elementos.map(dtoCuenta), navegacion };
    });
  }

  /** N7 */
  usuario(token: string | undefined, id: string) {
    return this.d.almacen.leer(() => {
      this.actor(token, "administrador");
      const cuenta = this.d.almacen.cuenta(id);
      if (!cuenta) return fallo({ estado: 404 });
      const detalle = this.d.almacen.detalleCuenta(id);
      return { ...dtoCuenta(cuenta), solicitudes: this.d.almacen.solicitudesDeCuenta(id, 5).map(dtoSolicitud),
        eventos: detalle.eventos, establecimientos: detalle.establecimientos };
    });
  }

  /** N8: suspender o reactivar con motivo; nunca administradores; rechazo temporal con operaciones en curso. */
  cambiarEstado(token: string | undefined, id: string, entrada: unknown) {
    if (!cerrado(entrada, ["estadoEsperado", "estado", "motivo"])) return fallo({ estado: 400 });
    const esperado = ESTADOS_CUENTA.find(e => e === entrada.estadoEsperado);
    const nuevo = ESTADOS_CUENTA.find(e => e === entrada.estado);
    const motivo = textoAcotado(entrada.motivo, 500);
    if (!esperado || !nuevo || esperado === nuevo || !motivo) return fallo({ estado: 400 });
    return this.d.almacen.escribir(() => {
      const actor = this.actor(token, "administrador");
      const cuenta = this.d.almacen.cuenta(id);
      if (!cuenta) return fallo({ estado: 404 });
      if (cuenta.roles.includes("administrador") || cuenta.id === actor.usuarioId) return fallo({ estado: 403 });
      const actual: EstadoCuenta = cuenta.habilitada ? "habilitada" : "suspendida";
      if (actual !== esperado) return fallo({ estado: 409, error: "conflicto_estado", estadoActual: actual,
        mensaje: "El estado de la cuenta cambió. Vuelva a consultarla." });
      const fecha = this.d.ahora();
      if (nuevo === "suspendida") {
        const curso = this.d.operacionesCliente(id, fecha);
        if (curso.retencionesVigentes > 0 || curso.pagosEnCurso > 0) {
          return fallo({ estado: 409, error: "operaciones_en_curso", ...curso,
            mensaje: "La cuenta tiene una reserva o un pago en proceso. Inténtelo cuando termine." });
        }
      }
      this.d.almacen.cambiarHabilitacion(id, nuevo === "habilitada", actor.usuarioId, fecha, motivo, this.d.nuevoId());
      return dtoCuenta(this.d.almacen.cuenta(id)!);
    });
  }

  /** N9: resumen en un solo corte. */
  resumen(token: string | undefined) {
    return this.d.almacen.leer(() => {
      this.actor(token, "administrador");
      const ahora = this.d.ahora();
      return { consultadoEn: iso(ahora)!, ...this.d.almacen.resumen(ahora), acreditacionTecnica: this.d.acreditacionTecnica(ahora) };
    });
  }
}
