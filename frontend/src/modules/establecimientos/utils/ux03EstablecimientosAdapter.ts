import { ApiError, callRaw } from "../../../shared/api/httpClient";
import { M02HttpError, isUncertainM02MutationError } from "../api/establecimientos.https.api";
import { getOwnerGalleryHttps } from "../api/multimedia.https.api";
import { getPoliticaComercialGrasHttps, type PoliticaComercialGras } from "../api/politicaComercialGras.https.api";
import type {
  M02Alta,
  M02Coordenadas,
  M02Distrito,
  M02Edicion,
  M02Ficha,
  M02Propia,
  M02Revision,
} from "../types/establecimiento.https";
import type { M02Galeria } from "../types/multimedia.https";
import type { Ux03AtencionActual, Ux03DiaHorario } from "./ux03HorarioAtencion";

export type Ux03Par = M02Coordenadas;

export interface Ux03Lugar {
  distrito: M02Distrito;
  direccionCivil: string;
  referencia?: string;
  coordenadas?: Ux03Par;
  ubicacionConfirmada: boolean;
}

export type Ux03EstadoSolicitudCorreccion = "pendiente" | "aprobada" | "rechazada" | "invalidada";

export interface Ux03SolicitudCorreccion {
  solicitudId: string;
  ubicacion: Ux03Lugar;
  motivo: string;
  estado: Ux03EstadoSolicitudCorreccion;
  motivoDecision?: string;
}

export interface Ux03Control {
  versionEdicion?: number;
  ubicacionConfirmada?: boolean;
  correccionUbicacion?: Ux03SolicitudCorreccion | null;
}

export type Ux03Propia = M02Propia &
  Ux03Control & {
    atencionInformativa?: Ux03DiaHorario[] | null;
  };

export type Ux03Revision = M02Revision & Ux03Control;

export type Ux03Ficha = M02Ficha & {
  atencionActual?: Ux03AtencionActual;
};

export interface Ux03RespuestaFicha {
  estado: "encontrada";
  establecimiento: Ux03Ficha;
}

export type Ux03Alta = M02Alta & {
  ubicacionConfirmada?: boolean;
};

export type Ux03Edicion =
  | (M02Edicion & { versionEsperada?: number; ubicacionConfirmada?: boolean })
  | { versionEsperada: number; solicitarCorreccion: { ubicacion: Ux03Lugar; motivo: string } }
  | { versionEsperada: number; atencionInformativa: Ux03DiaHorario[] | null };

export interface Ux03DecisionCorreccion {
  versionEsperada: number;
  estadoEsperado: "pendiente";
  decision: "aprobada" | "rechazada";
  motivo: string;
}

const TIMEOUT_MS = 12_000;

function withTimeout(signal?: AbortSignal): AbortSignal {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  return signal ? AbortSignal.any([signal, timeout]) : timeout;
}

async function callUx03Json<T>(
  path: string,
  expectedStatus: number | number[],
  options: RequestInit,
): Promise<T> {
  const response = await callRaw(path, options);
  const allowed = Array.isArray(expectedStatus) ? expectedStatus : [expectedStatus];
  if (!allowed.includes(response.status)) {
    const rawBody = await response.json().catch(() => null);
    const bodyObj =
      rawBody && typeof rawBody === "object" && !Array.isArray(rawBody)
        ? (rawBody as Record<string, unknown>)
        : {};
    // Interpretar exclusivamente por `error` (jamás `codigo`).
    const code = typeof bodyObj.error === "string" ? bodyObj.error : undefined;
    const mensaje = typeof bodyObj.mensaje === "string" ? bodyObj.mensaje : undefined;
    throw new M02HttpError(response.status, code, mensaje, bodyObj);
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export function crearEstablecimientoUx03Https(
  body: Ux03Alta,
  signal?: AbortSignal,
): Promise<Ux03Propia> {
  return callUx03Json<Ux03Propia>("/v1/propietario/establecimientos", 201, {
    method: "POST",
    credentials: "include",
    redirect: "error",
    signal: withTimeout(signal),
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  });
}

export function leerEstablecimientoPropioUx03Https(
  establecimientoId: string,
  signal?: AbortSignal,
): Promise<Ux03Propia> {
  return callUx03Json<Ux03Propia>(
    `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}`,
    200,
    {
      method: "GET",
      credentials: "include",
      redirect: "error",
      signal: withTimeout(signal),
    },
  );
}

export function editarEstablecimientoPropioUx03Https(
  establecimientoId: string,
  body: Ux03Edicion,
  signal?: AbortSignal,
): Promise<Ux03Propia> {
  return callUx03Json<Ux03Propia>(
    `/v1/propietario/establecimientos/${encodeURIComponent(establecimientoId)}`,
    200,
    {
      method: "PATCH",
      credentials: "include",
      redirect: "error",
      signal: withTimeout(signal),
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(body),
    },
  );
}

export function leerFichaPublicaUx03Https(
  establecimientoId: string,
  signal?: AbortSignal,
): Promise<Ux03RespuestaFicha> {
  return callUx03Json<Ux03RespuestaFicha>(
    `/v1/establecimientos/${encodeURIComponent(establecimientoId)}`,
    200,
    {
      method: "GET",
      redirect: "error",
      signal: withTimeout(signal),
    },
  );
}

export function leerRevisionAdminUx03Https(
  establecimientoId: string,
  signal?: AbortSignal,
): Promise<Ux03Revision> {
  return callUx03Json<Ux03Revision>(
    `/v1/admin/establecimientos/${encodeURIComponent(establecimientoId)}`,
    200,
    {
      method: "GET",
      credentials: "include",
      redirect: "error",
      signal: withTimeout(signal),
    },
  );
}

/**
 * Compatible 1 a 1 con `resolverCorreccion(id, solicitudId, decision)` de `frontend/src/shared/ux03.ts` (R1.1).
 * `PATCH /api/v1/admin/establecimientos/{id}/correcciones-ubicacion/{solicitudId}`.
 */
export function resolverCorreccion(
  establecimientoId: string,
  solicitudId: string,
  decision: Ux03DecisionCorreccion,
  signal?: AbortSignal,
): Promise<Ux03Revision> {
  const payload: Ux03DecisionCorreccion = {
    versionEsperada: decision.versionEsperada,
    estadoEsperado: "pendiente",
    decision: decision.decision,
    motivo: decision.motivo.trim(),
  };
  return callUx03Json<Ux03Revision>(
    `/v1/admin/establecimientos/${encodeURIComponent(establecimientoId)}/correcciones-ubicacion/${encodeURIComponent(solicitudId)}`,
    200,
    {
      method: "PATCH",
      credentials: "include",
      redirect: "error",
      signal: withTimeout(signal),
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(payload),
    },
  );
}

export function describirErrorEdicionEstablecimiento(err: unknown): string {
  if (err instanceof M02HttpError || err instanceof ApiError) {
    const code = err.code;
    const msg = err instanceof M02HttpError ? err.mensaje : undefined;
    if (err.status === 409) {
      switch (code) {
        case "revision_desactualizada":
          return msg ?? "Se guardaron otros cambios recientemente. Actualizamos la información para que revises antes de continuar.";
        case "correccion_pendiente":
          return "Ya existe una solicitud de corrección de ubicación pendiente de revisión para este establecimiento.";
        case "establecimiento_suspendido":
          return "Este establecimiento se encuentra suspendido temporalmente por administración y no admite este cambio ahora.";
        case "compromisos_vigentes":
          return "Existen reservas, pagos en proceso o compromisos activos que impiden aplicar el cambio geográfico en este momento.";
        case "ocupacion_incompatible":
          return "Existen reservas o compromisos activos que impiden modificar la ubicación actual.";
        case "conflicto_estado":
          return msg ?? "El estado actual del establecimiento no permite esta modificación. Se recargó la información vigente.";
        default:
          return msg ?? "No se pudo aplicar el cambio porque el estado del establecimiento cambió. Revisa los datos actualizados.";
      }
    }
    if (err.status === 400) return msg ?? "Revisa que los datos ingresados tengan un formato válido.";
    if (err.status === 401) return "Tu sesión expiró. Inicia sesión nuevamente.";
    if (err.status === 403) return "No tienes permisos para realizar esta acción.";
    if (err.status === 404) return "El establecimiento solicitado no se encuentra disponible.";
    if (err.status === 503) return "El servicio no está disponible temporalmente. Verifica el estado antes de reintentar.";
  }
  if (isUncertainM02MutationError(err)) {
    return "No pudimos confirmar si el cambio llegó a guardarse por un corte temporal de conexión.";
  }
  return "No se pudo completar la operación en este momento.";
}

/* ============================================================================
 * Guía de preparación del establecimiento (D-UX03-06 · Mandato §17)
 * Derivada exclusivamente de lecturas autoritativas, sin porcentajes ficticios
 * y sin convertir elementos opcionales en obligatorios.
 * ============================================================================ */

export type EstadoItemGuiaPreparacion =
  | "completado"
  | "pendiente"
  | "opcional"
  | "requiere_revision"
  | "bloqueado";

export interface ItemGuiaPreparacion {
  clave:
    | "informacion_general"
    | "ubicacion"
    | "contacto"
    | "fotografias"
    | "horarios"
    | "recursos"
    | "tarifas"
    | "preparacion_operativa"
    | "activacion"
    | "publicacion_administrativa";
  titulo: string;
  estado: EstadoItemGuiaPreparacion;
  etiquetaEstado: string;
  resumen: string;
  accionLabel?: string;
  accionRuta?: string;
}

export interface ResumenRecursoSnapshot {
  recursoId: string;
  nombre: string;
  activo: boolean;
}

export interface ResumenEstadoCanchasSnapshot {
  horario: "registrado" | "pendiente";
  politicaComercial: "registrada" | "pendiente";
  validacionTecnica: "vigente" | "pendiente";
  cobertura: "acreditada" | "indeterminada";
  estadoRevision: "vigente" | "programada" | null;
  canchas: Array<{
    recursoId: string;
    nombre: string;
    activo: boolean;
    publicable: boolean;
    pendientes: string[];
    fueraDeDistribucion?: boolean;
  }>;
}

export interface ResumenHorarioGeneralSnapshot {
  estadoHorario: "ausente" | "registrado";
  revisionVigente: string | null;
  vigenteDesde?: string;
}

export interface FuentesGuiaPreparacion {
  establecimiento: Ux03Propia;
  galeria: M02Galeria | null;
  recursos: ResumenRecursoSnapshot[] | null;
  hayMasRecursos?: boolean;
  politicaGras: PoliticaComercialGras | null;
  horarioGras: ResumenHorarioGeneralSnapshot | null;
  estadoCanchas: ResumenEstadoCanchasSnapshot | null;
  erroresLectura: string[];
}

export async function consultarFuentesGuiaPreparacion(
  establecimiento: Ux03Propia,
  signal?: AbortSignal,
): Promise<FuentesGuiaPreparacion> {
  const estId = establecimiento.establecimientoId;
  const esCancha = establecimiento.categoria === "cancha";
  const erroresLectura: string[] = [];

  const [galeriaRes, recursosRes, politicaRes, horarioRes, canchasRes] = await Promise.all([
    getOwnerGalleryHttps({ entidad: "establecimiento", establecimientoId: estId }, signal).catch(() => {
      erroresLectura.push("fotografías");
      return null;
    }),
    callUx03Json<{ recursos: ResumenRecursoSnapshot[]; navegacion?: { hayMas?: boolean } }>(
      `/v1/propietario/establecimientos/${encodeURIComponent(estId)}/recursos?limite=50`,
      200,
      { method: "GET", credentials: "include", redirect: "error", signal: withTimeout(signal) },
    ).catch(() => {
      erroresLectura.push("recursos");
      return null;
    }),
    esCancha
      ? getPoliticaComercialGrasHttps(estId, signal).catch(() => {
          erroresLectura.push("tarifas");
          return null;
        })
      : Promise.resolve(null),
    esCancha
      ? callUx03Json<ResumenHorarioGeneralSnapshot>(
          `/v1/propietario/establecimientos/${encodeURIComponent(estId)}/horarios-atencion`,
          200,
          { method: "GET", credentials: "include", redirect: "error", signal: withTimeout(signal) },
        ).catch(() => {
          erroresLectura.push("horarios");
          return null;
        })
      : Promise.resolve(null),
    esCancha
      ? callUx03Json<ResumenEstadoCanchasSnapshot>(
          `/v1/propietario/establecimientos/${encodeURIComponent(estId)}/configuracion-canchas`,
          200,
          { method: "GET", credentials: "include", redirect: "error", signal: withTimeout(signal) },
        ).catch(() => {
          erroresLectura.push("configuración de canchas");
          return null;
        })
      : Promise.resolve(null),
  ]);

  return {
    establecimiento,
    galeria: galeriaRes,
    recursos: recursosRes ? recursosRes.recursos : null,
    hayMasRecursos: Boolean(recursosRes?.navegacion?.hayMas),
    politicaGras: politicaRes,
    horarioGras: horarioRes,
    estadoCanchas: canchasRes,
    erroresLectura,
  };
}

function etiquetaEstadoGuia(estado: EstadoItemGuiaPreparacion): string {
  switch (estado) {
    case "completado":
      return "Completado";
    case "pendiente":
      return "Pendiente";
    case "opcional":
      return "Opcional";
    case "requiere_revision":
      return "Requiere revisión";
    case "bloqueado":
      return "Bloqueado";
  }
}

export function derivarGuiaPreparacionEstablecimiento(
  fuentes: FuentesGuiaPreparacion,
): {
  items: ItemGuiaPreparacion[];
  notaSeparacionPublicacionYReservas: string;
} {
  const est = fuentes.establecimiento;
  const idEnc = encodeURIComponent(est.establecimientoId);
  const esCancha = est.categoria === "cancha";
  const esRetirado = est.estadoPublicacion === "retirado";
  const esSuspendido = est.estadoAdministrativo === "suspendido";
  const rutaEditar = `/cuenta/establecimientos/${idEnc}/editar`;
  const observacionesAbiertas = (est.observaciones ?? []).filter((o) => o.estado === "abierta");

  const items: ItemGuiaPreparacion[] = [];

  // 1. Información general
  const tieneBasicos = Boolean(est.nombrePublico.trim());
  items.push({
    clave: "informacion_general",
    titulo: "Información general",
    estado: esRetirado
      ? "bloqueado"
      : observacionesAbiertas.length > 0
        ? "requiere_revision"
        : tieneBasicos
          ? "completado"
          : "pendiente",
    etiquetaEstado: etiquetaEstadoGuia(
      esRetirado
        ? "bloqueado"
        : observacionesAbiertas.length > 0
          ? "requiere_revision"
          : tieneBasicos
            ? "completado"
            : "pendiente",
    ),
    resumen: observacionesAbiertas.length > 0
      ? `Nombre y categoría registrados. Tienes ${observacionesAbiertas.length} ${
          observacionesAbiertas.length === 1 ? "observación administrativa abierta" : "observaciones administrativas abiertas"
        } por atender.`
      : est.descripcionPublica?.trim()
        ? "Nombre comercial, categoría y descripción configurados."
        : "Nombre comercial y categoría listos (puedes añadir una descripción opcional).",
    ...(!esRetirado ? { accionLabel: "Editar datos generales", accionRuta: `${rutaEditar}?seccion=general` } : {}),
  });

  // 2. Ubicación
  const tieneDireccion = Boolean(est.ubicacion.direccionCivil.trim());
  const tieneSolicitudPendiente = est.correccionUbicacion?.estado === "pendiente";
  const tieneMapaConfirmado = Boolean(est.ubicacion.coordenadas && est.ubicacionConfirmada);
  const estadoUbic: EstadoItemGuiaPreparacion = esRetirado
    ? "bloqueado"
    : tieneSolicitudPendiente
      ? "requiere_revision"
      : !tieneDireccion
        ? "pendiente"
        : "completado";
  items.push({
    clave: "ubicacion",
    titulo: "Ubicación",
    estado: estadoUbic,
    etiquetaEstado: etiquetaEstadoGuia(estadoUbic),
    resumen: tieneSolicitudPendiente
      ? "Dirección vigente publicada · Hay una solicitud de corrección geográfica pendiente de decisión administrativa."
      : tieneMapaConfirmado
        ? "Dirección, distrito y punto de entrada confirmado para el mapa y «Cómo llegar»."
        : est.ubicacion.coordenadas && !est.ubicacionConfirmada
          ? "Dirección registrada. Tienes coordenadas previas sin confirmar; confírmalas si deseas mostrar marcador público."
          : "Dirección y distrito registrados (marcar la entrada exacta en el mapa es opcional).",
    ...(!esRetirado && !esSuspendido
      ? { accionLabel: tieneMapaConfirmado ? "Revisar ubicación" : "Configurar entrada en mapa", accionRuta: `${rutaEditar}?seccion=ubicacion` }
      : {}),
  });

  // 3. Contacto WhatsApp (siempre opcional, nunca obligatorio para publicar ni reservar)
  const contacto = est.contactoWhatsApp;
  const estadoContacto: EstadoItemGuiaPreparacion =
    contacto && contacto.numero.trim() && contacto.autorizarPublicacion ? "completado" : "opcional";
  items.push({
    clave: "contacto",
    titulo: "Contacto por WhatsApp",
    estado: estadoContacto,
    etiquetaEstado: etiquetaEstadoGuia(estadoContacto),
    resumen:
      contacto && contacto.numero.trim()
        ? contacto.autorizarPublicacion
          ? "Número registrado y autorizado para mostrarse en la ficha pública."
          : "Número guardado en privado (desactivado para el público). Es opcional."
        : "Opcional · Añade y autoriza un número si deseas que tus clientes te consulten por WhatsApp.",
    ...(!esRetirado ? { accionLabel: "Configurar WhatsApp", accionRuta: `${rutaEditar}?seccion=contacto` } : {}),
  });

  // 4. Fotografías (siempre opcionales)
  const totalFotos = fuentes.galeria?.fotografias.length ?? 0;
  const estadoFotos: EstadoItemGuiaPreparacion = totalFotos > 0 ? "completado" : "opcional";
  items.push({
    clave: "fotografias",
    titulo: "Fotografías",
    estado: estadoFotos,
    etiquetaEstado: etiquetaEstadoGuia(estadoFotos),
    resumen:
      fuentes.galeria === null
        ? "Opcional · No pudimos verificar la galería en este momento."
        : totalFotos > 0
          ? `${totalFotos} ${totalFotos === 1 ? "fotografía publicada en galería" : "fotografías en la galería"} con portada seleccionada.`
          : "Opcional · Sube fotografías reales de tus instalaciones para mejorar tu presentación comercial.",
    ...(!esRetirado ? { accionLabel: "Gestionar fotografías", accionRuta: `${rutaEditar}?seccion=fotografias` } : {}),
  });

  // 5. Horarios
  if (esCancha) {
    const horarioRegistrado =
      fuentes.estadoCanchas?.horario === "registrado" || fuentes.horarioGras?.estadoHorario === "registrado";
    const estadoHor: EstadoItemGuiaPreparacion = esRetirado || esSuspendido
      ? "bloqueado"
      : horarioRegistrado
        ? "completado"
        : "pendiente";
    items.push({
      clave: "horarios",
      titulo: "Horarios de atención",
      estado: estadoHor,
      etiquetaEstado: etiquetaEstadoGuia(estadoHor),
      resumen: horarioRegistrado
        ? fuentes.horarioGras?.revisionVigente
          ? "Horario semanal vigente configurado para tus canchas."
          : "Horario semanal programado (entrará en vigor en la fecha indicada)."
        : "Configura los días y horas de atención para generar los bloques de reserva de tus canchas.",
      ...(!esRetirado && !esSuspendido
        ? { accionLabel: "Configurar horarios", accionRuta: `/cuenta/establecimientos/${idEnc}/disponibilidad` }
        : {}),
    });
  } else {
    const tieneInformativo =
      Array.isArray(est.atencionInformativa) && est.atencionInformativa.some((d) => d.intervalos.length > 0);
    const estadoHorNoCancha: EstadoItemGuiaPreparacion = tieneInformativo ? "completado" : "opcional";
    items.push({
      clave: "horarios",
      titulo: "Horarios de atención",
      estado: estadoHorNoCancha,
      etiquetaEstado: etiquetaEstadoGuia(estadoHorNoCancha),
      resumen: tieneInformativo
        ? "Horario informativo semanal configurado para orientar a tus clientes en la ficha pública."
        : "Opcional · Informa tus días y horas de atención en la ficha pública.",
      ...(!esRetirado && !esSuspendido
        ? { accionLabel: "Configurar horarios", accionRuta: `${rutaEditar}?seccion=horarios` }
        : {}),
    });
  }

  // 6. Recursos
  const recursosActivosEnDistribucion = esCancha && fuentes.estadoCanchas
    ? fuentes.estadoCanchas.canchas.filter((c) => !c.fueraDeDistribucion)
    : fuentes.recursos ?? [];
  const cantidadRecursos = recursosActivosEnDistribucion.length;
  const estadoRec: EstadoItemGuiaPreparacion = esRetirado
    ? "bloqueado"
    : cantidadRecursos > 0
      ? "completado"
      : "pendiente";
  items.push({
    clave: "recursos",
    titulo: esCancha ? "Canchas registradas" : "Recursos y espacios",
    estado: estadoRec,
    etiquetaEstado: etiquetaEstadoGuia(estadoRec),
    resumen:
      fuentes.recursos === null && !fuentes.estadoCanchas
        ? "Consulta tus recursos registrados para continuar."
        : cantidadRecursos > 0
          ? `${cantidadRecursos}${fuentes.hayMasRecursos ? "+" : ""} ${
              esCancha
                ? cantidadRecursos === 1
                  ? "cancha configurada"
                  : "canchas configuradas"
                : cantidadRecursos === 1
                  ? "recurso registrado"
                  : "recursos registrados"
            }.`
          : esCancha
            ? "Registra cuántas canchas tiene tu establecimiento."
            : "Registra al menos una sala o ambiente de tu establecimiento.",
    ...(!esRetirado
      ? {
          accionLabel: esCancha ? "Configurar mis canchas" : "Gestionar recursos",
          accionRuta: esCancha
            ? `/cuenta/establecimientos/${idEnc}/espacio`
            : `/cuenta/establecimientos/${idEnc}/recursos`,
        }
      : {}),
  });

  // 7. Tarifas
  if (esCancha) {
    const tieneTarifas =
      fuentes.estadoCanchas?.politicaComercial === "registrada" || fuentes.politicaGras !== null;
    const estadoTar: EstadoItemGuiaPreparacion = esRetirado
      ? "bloqueado"
      : tieneTarifas
        ? "completado"
        : "pendiente";
    items.push({
      clave: "tarifas",
      titulo: "Tarifas de reserva",
      estado: estadoTar,
      etiquetaEstado: etiquetaEstadoGuia(estadoTar),
      resumen: tieneTarifas
        ? "Precios por hora y modalidad de pago configurados en soles (PEN)."
        : "Establece tus precios por franja horaria y modalidad de adelanto o pago total.",
      ...(!esRetirado
        ? {
            accionLabel: "Establecer tarifas",
            accionRuta: `/cuenta/establecimientos/${idEnc}/espacio`,
          }
        : {}),
    });
  } else {
    items.push({
      clave: "tarifas",
      titulo: "Tarifas referenciales",
      estado: "opcional",
      etiquetaEstado: etiquetaEstadoGuia("opcional"),
      resumen: "Opcional · Puedes indicar una tarifa referencial informativa en cada sala o espacio.",
      ...(!esRetirado
        ? { accionLabel: "Revisar recursos", accionRuta: `/cuenta/establecimientos/${idEnc}/recursos` }
        : {}),
    });
  }

  // 8. Preparación operativa
  if (esCancha) {
    const ec = fuentes.estadoCanchas;
    let estadoPrep: EstadoItemGuiaPreparacion = "pendiente";
    let resumenPrep = "Confirma que tus horarios ocupados y reservas tomadas fuera de la plataforma estén al día.";
    let accionPrepLabel: string | undefined = "Revisar preparación";
    let accionPrepRuta: string | undefined = `/cuenta/establecimientos/${idEnc}/espacio`;

    if (esRetirado || esSuspendido) {
      estadoPrep = "bloqueado";
      resumenPrep = esRetirado
        ? "Establecimiento retirado: sin operación activa."
        : "Operación pausada mientras dure la suspensión administrativa.";
      accionPrepLabel = undefined;
      accionPrepRuta = undefined;
    } else if (ec) {
      if (ec.validacionTecnica === "pendiente") {
        estadoPrep = "requiere_revision";
        resumenPrep = "Requiere revisión operativa de la plataforma antes de habilitar reservas en línea.";
        accionPrepLabel = undefined;
        accionPrepRuta = undefined;
      } else if (ec.cobertura === "acreditada") {
        estadoPrep = "completado";
        resumenPrep = "Declaración de compromisos y preparación operativa vigentes.";
      } else {
        estadoPrep = "pendiente";
        resumenPrep = "Falta confirmar o renovar tu declaración sobre compromisos externos.";
      }
    }
    items.push({
      clave: "preparacion_operativa",
      titulo: "Preparación operativa",
      estado: estadoPrep,
      etiquetaEstado: etiquetaEstadoGuia(estadoPrep),
      resumen: resumenPrep,
      ...(accionPrepLabel && accionPrepRuta ? { accionLabel: accionPrepLabel, accionRuta: accionPrepRuta } : {}),
    });
  } else {
    items.push({
      clave: "preparacion_operativa",
      titulo: "Preparación operativa",
      estado: esRetirado ? "bloqueado" : "completado",
      etiquetaEstado: etiquetaEstadoGuia(esRetirado ? "bloqueado" : "completado"),
      resumen: esRetirado
        ? "Establecimiento retirado."
        : "No requiere configuración espacial adicional para esta categoría.",
    });
  }

  // 9. Activación de recursos
  if (esCancha && fuentes.estadoCanchas) {
    const enDist = fuentes.estadoCanchas.canchas.filter((c) => !c.fueraDeDistribucion);
    const activas = enDist.filter((c) => c.activo);
    const publicables = enDist.filter((c) => c.publicable);
    const estadoAct: EstadoItemGuiaPreparacion = esRetirado
      ? "bloqueado"
      : enDist.length > 0 && activas.length === enDist.length
        ? "completado"
        : "pendiente";
    items.push({
      clave: "activacion",
      titulo: "Activación de canchas",
      estado: estadoAct,
      etiquetaEstado: etiquetaEstadoGuia(estadoAct),
      resumen:
        enDist.length === 0
          ? "Registra primero tus canchas para poder activarlas."
          : `${activas.length} de ${enDist.length} ${
              enDist.length === 1 ? "cancha activa" : "canchas activas"
            } (${publicables.length} ${
              publicables.length === 1 ? "lista para reservas" : "listas para reservas"
            }).`,
      ...(!esRetirado
        ? { accionLabel: "Revisar y activar canchas", accionRuta: `/cuenta/establecimientos/${idEnc}/espacio` }
        : {}),
    });
  } else {
    const lista = fuentes.recursos ?? [];
    const activos = lista.filter((r) => r.activo);
    const estadoActGen: EstadoItemGuiaPreparacion = esRetirado
      ? "bloqueado"
      : lista.length > 0 && activos.length > 0
        ? "completado"
        : "pendiente";
    items.push({
      clave: "activacion",
      titulo: "Activación de recursos",
      estado: estadoActGen,
      etiquetaEstado: etiquetaEstadoGuia(estadoActGen),
      resumen:
        lista.length === 0
          ? "Registra un recurso para poder activarlo en tu inventario."
          : `${activos.length} de ${lista.length} ${lista.length === 1 ? "recurso activo" : "recursos activos"}.`,
      ...(!esRetirado
        ? { accionLabel: "Ver estado de recursos", accionRuta: `/cuenta/establecimientos/${idEnc}/recursos` }
        : {}),
    });
  }

  // 10. Publicación administrativa (separada explícitamente de la elegibilidad para reservas)
  let estadoPub: EstadoItemGuiaPreparacion = "requiere_revision";
  let resumenPub = "En borrador: la administración revisará los datos mínimos antes de publicar la ficha en el portal.";
  if (esRetirado) {
    estadoPub = "bloqueado";
    resumenPub = "Establecimiento retirado definitivamente del portal público.";
  } else if (esSuspendido) {
    estadoPub = "bloqueado";
    resumenPub = est.motivoSuspension
      ? `Suspendido temporalmente por administración (${est.motivoSuspension}).`
      : "Suspendido temporalmente por administración: no aparece en el portal público.";
  } else if (est.estadoPublicacion === "publicado") {
    estadoPub = "completado";
    resumenPub = "Ficha publicada y visible en el catálogo de UrbanPulse.";
  } else if (observacionesAbiertas.length > 0) {
    estadoPub = "requiere_revision";
    resumenPub = "Borrador con observaciones administrativas pendientes de subsanar antes de su publicación.";
  }
  items.push({
    clave: "publicacion_administrativa",
    titulo: "Publicación administrativa",
    estado: estadoPub,
    etiquetaEstado: etiquetaEstadoGuia(estadoPub),
    resumen: resumenPub,
    ...(est.estadoPublicacion === "publicado" && !esSuspendido
      ? { accionLabel: "Ver ficha pública", accionRuta: `/establecimientos/${idEnc}` }
      : observacionesAbiertas.length > 0 && !esRetirado
        ? { accionLabel: "Atender observaciones", accionRuta: `${rutaEditar}?seccion=general` }
        : {}),
  });

  return {
    items,
    notaSeparacionPublicacionYReservas:
      "La publicación administrativa hace visible tu ficha informativa en el catálogo, pero recibir reservas en línea depende además de tener tus recursos activos, horarios, tarifas y disponibilidad vigente.",
  };
}
