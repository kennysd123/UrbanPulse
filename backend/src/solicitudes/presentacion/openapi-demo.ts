import { RUTA_SOLICITUDES_EVENTO } from "./controlador-solicitud-evento.js";
import { RUTA_REVISION_BLOQUES } from "../../recursos/presentacion/controlador-revision-bloques-piloto.js";
import { operacionRevisionBloquesPiloto } from "../../recursos/presentacion/openapi-revision-bloques-piloto.js";
import {
  esquemasConfiguracionTemporal, rutasConfiguracionTemporal,
} from "../../recursos/presentacion/openapi-configuracion-temporal-demo.js";
import {
  esquemasRecursosPropios, rutasRecursosPropios,
} from "../../recursos/presentacion/openapi-recursos-propios-demo.js";
import {
  esquemasSolicitudesContextuales, rutasSolicitudesContextuales,
} from "./openapi-solicitudes-contextuales-demo.js";
import { RUTA_AGENDA_CANCHA, RUTA_DISPONIBILIDAD_CANCHA } from "../../disponibilidad/presentacion/controlador-disponibilidad-publica-cancha.js";
import { esquemasAgendaCancha, operacionAgendaCancha } from "../../disponibilidad/presentacion/openapi-agenda-publica-cancha.js";
import {
  esquemasDisponibilidadCancha, operacionDisponibilidadCancha,
} from "../../disponibilidad/presentacion/openapi-disponibilidad-publica-cancha.js";
import { RUTA_FICHA_BORRADOR, RUTA_REGISTRO_ESTABLECIMIENTO } from "../../establecimientos/presentacion/controlador-registro-establecimiento-demo.js";
import {
  esquemaEdicionBorradorDemo, esquemasListadoBorradoresDemo, esquemasRegistroEstablecimientoDemo,
  operacionEdicionBorradorDemo, operacionFichaBorradorDemo, operacionListadoBorradoresDemo, operacionRegistroEstablecimientoDemo,
} from "../../establecimientos/presentacion/openapi-registro-establecimiento-demo.js";

const ref = (nombre: string) => ({ $ref: `#/components/schemas/${nombre}` });
const identificador = { type: "string", minLength: 1, pattern: "\\S" };
export const ejemploSolicitud = {
  solicitudId: "swagger-evento-001",
  clienteId: "cliente-demo",
  unidadId: "ambiente-demo",
  modalidad: "salon",
  fechaEvento: { anio: 2027, mes: 1, dia: 20 },
  cantidadPersonas: 30,
  serviciosSolicitados: [],
};
const ejemploCompleto = {
  ...ejemploSolicitud,
  solicitudId: "swagger-evento-002",
  modalidad: "recreo",
  horaInicio: { hora: 18, minuto: 0 },
  horaFin: { hora: 22, minuto: 0 },
  fechaFin: { anio: 2027, mes: 1, dia: 20 },
};

export const ejemploEstablecimientoResumen = {
  establecimientoId: "demo-est-cancha-01",
  nombrePublico: "Cancha Sintética Demo Alfa",
  categoria: "cancha",
  descripcionPublica: "Instalación deportiva sintética de demostración para fútbol y recreación.",
  ubicacion: {
    distrito: "ayacucho",
    direccionCivil: "Av. Demostración 101",
    referencia: "Frente al parque sintético",
    coordenadas: { latitud: -13.15878, longitud: -74.22321 },
  },
  servicios: ["Estacionamiento", "Iluminación nocturna", "Vestuarios"],
  tarifaDesde: {
    concepto: "Hora diurna de juego",
    montoCentimos: 3000,
    moneda: "PEN",
    criterio: "por_hora",
  },
};

export const ejemploEstablecimientoDetalle = {
  ...ejemploEstablecimientoResumen,
  horariosAtencion: [
    { dias: "Lunes a Domingo", horaApertura: "07:00", horaCierre: "23:00" },
  ],
  tarifasReferenciales: [],
  condicionesPublicas: [
    "Uso obligatorio de calzado para césped artificial.",
    "Tolerancia de espera máxima de 10 minutos.",
  ],
  recursos: [
    {
      recursoId: "demo-rec-cancha-01-a",
      nombre: "Cancha 1 (Fútbol 7)",
      modalidad: "gras_sintetico",
      capacidadReferencial: 14,
      tarifaReferencial: {
        concepto: "Hora diurna de juego",
        montoCentimos: 4000,
        moneda: "PEN",
        criterio: "por_hora",
      },
    },
    {
      recursoId: "demo-rec-cancha-01-b",
      nombre: "Cancha 2 (Fútbol 5)",
      modalidad: "gras_sintetico",
      capacidadReferencial: 10,
      tarifaReferencial: {
        concepto: "Hora diurna de juego",
        montoCentimos: 3000,
        moneda: "PEN",
        criterio: "por_hora",
      },
    },
  ],
};

const json = (schema: unknown, example?: unknown) => ({
  "application/json": { schema, ...(example === undefined ? {} : { example }) },
});
const error = (description: string, codigo: string) => ({
  description,
  content: json(ref("Error"), { error: codigo, mensaje: description }),
});
const respuesta = (estado: string) => ({
  type: "object",
  required: ["estado", "solicitud"],
  properties: { estado: { type: "string", enum: [estado] }, solicitud: ref("SolicitudEvento") },
});

/** Describe la demo observada; no introduce contratos de negocio adicionales. */
export function crearOpenApiDemo(
  conLectura: boolean,
  conColeccion = false,
  conEstablecimientos = false,
  conRegistroEstablecimiento = false,
  conListadoBorradores = false,
  conEdicionBorrador = false,
  conDisponibilidadCancha = false,
  conSolicitudesContextuales = false,
  conRecursosPropios = false,
  conConfiguracionTemporal = false,
  conAgendaCancha = false,
  conRevisionBloques = false,
) {
  const paths: Record<string, unknown> = {
    [RUTA_SOLICITUDES_EVENTO]: {
      post: {
        operationId: "registrarSolicitudEvento",
        tags: ["Solicitudes de evento"],
        summary: "Registrar una solicitud inicial",
        description:
          "Escribe en la base local. No confirma una reserva, retiene disponibilidad ni procesa pagos. Cambie solicitudId para cada registro. Límite del cuerpo: 65536 bytes.",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: ref("SolicitudEvento"),
              examples: {
                sinHorario: { summary: "Solicitud sin horario", value: ejemploSolicitud },
                conHorario: { summary: "Solicitud con horario", value: ejemploCompleto },
              },
            },
          },
        },
        responses: {
          "201": {
            description: "Solicitud registrada",
            headers: {
              Location: {
                description: "Ruta de la solicitud con identificador codificado",
                schema: { type: "string" },
              },
            },
            content: json(respuesta("registrada"), {
              estado: "registrada",
              solicitud: ejemploSolicitud,
            }),
          },
          "400": {
            description: "JSON inválido, cuerpo no objeto o solicitud inválida",
            content: {
              "application/json": {
                schema: { oneOf: [ref("Error"), ref("ErrorValidacion")] },
                examples: {
                  json: {
                    value: {
                      error: "json_invalido",
                      mensaje: "El cuerpo de la petición no contiene una cadena JSON válida.",
                    },
                  },
                  objeto: {
                    value: {
                      error: "cuerpo_no_objeto",
                      mensaje: "El cuerpo de la petición debe ser un objeto JSON.",
                    },
                  },
                  validacion: {
                    value: {
                      error: "solicitud_invalida",
                      motivos: [{ tipo: "dato-ausente", campo: "solicitudId" }],
                    },
                  },
                },
              },
            },
          },
          "405": {
            ...error("Método no admitido en la colección", "metodo_no_permitido"),
            headers: { Allow: { schema: { type: "string", enum: ["POST"] } } },
          },
          "409": error("Identificador ya registrado", "id_duplicado"),
          "413": error("Cuerpo superior a 65536 bytes", "peticion_demasiado_grande"),
          "415": error(
            "Se requiere Content-Type application/json",
            "tipo_contenido_no_soportado",
          ),
          "500": error(
            "Fallo interno o del despachador HTTP (error_interno o error_fatal)",
            "error_interno",
          ),
          "503": error("Registro persistente no acreditado", "persistencia_no_acreditada"),
        },
      },
    },
  };

  if (conLectura) {
    paths[`${RUTA_SOLICITUDES_EVENTO}/{solicitudId}`] = {
      get: {
        operationId: "consultarSolicitudEvento",
        tags: ["Solicitudes de evento"],
        summary: "Consultar una solicitud por identificador",
        description:
          "Lectura local sin cuerpo ni parámetros de consulta. Identificador en un único segmento correctamente codificado; no admite los identificadores punto y doble punto. No confirma reservas. Otros métodos en esta ruta reciben 404 del despachador existente.",
        parameters: [
          {
            name: "solicitudId",
            in: "path",
            required: true,
            schema: identificador,
            example: ejemploSolicitud.solicitudId,
          },
        ],
        responses: {
          "200": {
            description: "Solicitud encontrada",
            headers: { "Cache-Control": { schema: { type: "string", enum: ["no-store"] } } },
            content: json(respuesta("encontrada"), {
              estado: "encontrada",
              solicitud: ejemploSolicitud,
            }),
          },
          "400": error(
            "Ruta o identificador inválido, query o cuerpo no admitido (ruta_invalida, identificador_invalido o peticion_invalida)",
            "ruta_invalida",
          ),
          "404": error("Solicitud inexistente", "solicitud_no_encontrada"),
          "500": error("Fallo no recuperable en el despachador HTTP", "error_fatal"),
          "503": error("Lectura local no acreditada", "lectura_no_acreditada"),
        },
      },
    };
  }

  if (conColeccion) {
    paths["/api/v1/demo/solicitudes-evento"] = { get: operacionColeccion() };
  }

  if (conSolicitudesContextuales) Object.assign(paths, rutasSolicitudesContextuales);
  if (conRecursosPropios) Object.assign(paths, rutasRecursosPropios);
  if (conConfiguracionTemporal) Object.assign(paths, rutasConfiguracionTemporal);

  if (conDisponibilidadCancha) {
    paths[RUTA_DISPONIBILIDAD_CANCHA] = { get: operacionDisponibilidadCancha };
  }
  if (conAgendaCancha) paths[RUTA_AGENDA_CANCHA] = { get: operacionAgendaCancha };
  if (conRevisionBloques) paths[RUTA_REVISION_BLOQUES] = { post: operacionRevisionBloquesPiloto };

  if (conEstablecimientos) {
    paths["/api/v1/demo/establecimientos"] = { get: operacionCatalogoEstablecimientos() };
    paths["/api/v1/demo/establecimientos/{establecimientoId}"] = {
      get: operacionFichaEstablecimiento(),
    };
  }

  if (conRegistroEstablecimiento) {
    paths[RUTA_REGISTRO_ESTABLECIMIENTO] = {
      post: operacionRegistroEstablecimientoDemo(conListadoBorradores),
      ...(conListadoBorradores ? { get: operacionListadoBorradoresDemo() } : {}),
    };
    if (conListadoBorradores) {
      paths[RUTA_FICHA_BORRADOR] = {
        get: operacionFichaBorradorDemo(conEdicionBorrador),
        ...(conEdicionBorrador ? { patch: operacionEdicionBorradorDemo() } : {}),
      };
    }
  }

  return {
    openapi: "3.0.3",
    info: {
      title: "UrbanPulse — API de demostración",
      version: "0.0.0",
      description:
        "Demo local. Try it out ejecuta operaciones reales sobre la base de demostración. Registrar una solicitud no confirma una reserva ni procesa pagos. Los horarios son meramente informativos y no constituyen disponibilidad efectiva. Las tarifas son puramente referenciales en céntimos enteros (PEN) y no fijan importes de reserva. Esta documentación no aprueba el stack definitivo ni nuevas funciones de negocio.",
    },
    servers: [{ url: "/", description: "Servidor local actual" }],
    paths,
    components: {
      ...(conRegistroEstablecimiento || conSolicitudesContextuales || conRecursosPropios || conConfiguracionTemporal || conRevisionBloques ? {
        securitySchemes: {
          ...(conRegistroEstablecimiento || conRecursosPropios || conConfiguracionTemporal || conRevisionBloques
            ? { bearerPropietarioDemo: { type: "http", scheme: "bearer" } } : {}),
          ...(conSolicitudesContextuales ? { bearerSolicitudesDemo: { type: "http", scheme: "bearer" } } : {}),
        },
      } : {}),
      schemas: {
        ...(conConfiguracionTemporal ? esquemasConfiguracionTemporal : {}),
        ...(conDisponibilidadCancha ? esquemasDisponibilidadCancha : {}),
        ...(conAgendaCancha ? esquemasAgendaCancha : {}),
        ...(conRegistroEstablecimiento ? esquemasRegistroEstablecimientoDemo : {}),
        ...(conRegistroEstablecimiento && conListadoBorradores ? esquemasListadoBorradoresDemo : {}),
        ...(conRegistroEstablecimiento && conListadoBorradores && conEdicionBorrador ? esquemaEdicionBorradorDemo : {}),
        ...(conColeccion ? esquemasColeccion() : {}),
        ...(conSolicitudesContextuales ? {
          ...esquemasSolicitudesContextuales,
          NavegacionColeccion: esquemasColeccion().NavegacionColeccion,
        } : {}),
        ...(conRecursosPropios ? {
          ...esquemasRecursosPropios,
          NavegacionColeccion: esquemasColeccion().NavegacionColeccion,
        } : {}),
        ...(conEstablecimientos ? esquemasEstablecimientos() : {}),
        FechaCivil: {
          type: "object",
          required: ["anio", "mes", "dia"],
          description:
            "Fecha civil válida; el backend valida los días del mes y años bisiestos.",
          properties: {
            anio: { type: "integer", minimum: 1, maximum: 9999 },
            mes: { type: "integer", minimum: 1, maximum: 12 },
            dia: { type: "integer", minimum: 1, maximum: 31 },
          },
        },
        HoraCivil: {
          type: "object",
          required: ["hora", "minuto"],
          properties: {
            hora: { type: "integer", minimum: 0, maximum: 23 },
            minuto: { type: "integer", minimum: 0, maximum: 59 },
          },
        },
        SolicitudEvento: {
          type: "object",
          required: [
            "solicitudId",
            "clienteId",
            "unidadId",
            "modalidad",
            "fechaEvento",
            "cantidadPersonas",
            "serviciosSolicitados",
          ],
          properties: {
            solicitudId: identificador,
            clienteId: identificador,
            unidadId: identificador,
            modalidad: { type: "string", enum: ["salon", "recreo"] },
            fechaEvento: ref("FechaCivil"),
            cantidadPersonas: {
              type: "integer",
              minimum: 1,
              maximum: Number.MAX_SAFE_INTEGER,
            },
            serviciosSolicitados: { type: "array", items: identificador },
            horaInicio: ref("HoraCivil"),
            horaFin: ref("HoraCivil"),
            fechaFin: ref("FechaCivil"),
          },
        },
        Error: {
          type: "object",
          required: ["error", "mensaje"],
          properties: { error: { type: "string" }, mensaje: { type: "string" } },
        },
        ErrorValidacion: {
          type: "object",
          required: ["error", "motivos"],
          properties: {
            error: { type: "string", enum: ["solicitud_invalida"] },
            motivos: {
              type: "array",
              items: {
                type: "object",
                required: ["tipo", "campo"],
                properties: {
                  tipo: {
                    type: "string",
                    enum: ["dato-ausente", "dato-invalido", "modalidad-no-admitida"],
                  },
                  campo: { type: "string" },
                },
              },
            },
          },
        },
      },
    },
  };
}

function esquemasColeccion() {
  return {
    NavegacionColeccion: {
      type: "object",
      additionalProperties: false,
      required: [
        "limite",
        "desplazamiento",
        "hayMas",
        "siguienteDesplazamiento",
        "limiteNavegacionAlcanzado",
      ],
      properties: {
        limite: { type: "integer", minimum: 1, maximum: 50 },
        desplazamiento: { type: "integer", minimum: 0, maximum: 10000 },
        hayMas: {
          type: "boolean",
          description:
            "Había una fila adicional al realizar esta lectura; no garantiza una página futura.",
        },
        siguienteDesplazamiento: {
          type: "integer",
          minimum: 0,
          maximum: 10000,
          nullable: true,
        },
        limiteNavegacionAlcanzado: {
          type: "boolean",
          description:
            "Hay más filas, pero el siguiente desplazamiento superaría 10000. No significa fin de colección.",
        },
      },
    },
    ColeccionSolicitudesEvento: {
      type: "object",
      additionalProperties: false,
      required: ["estado", "solicitudes", "navegacion"],
      properties: {
        estado: { type: "string", enum: ["consultada"] },
        solicitudes: { type: "array", maxItems: 50, items: ref("SolicitudEvento") },
        navegacion: ref("NavegacionColeccion"),
      },
    },
  };
}

function esquemasEstablecimientos() {
  return {
    CategoriaEstablecimiento: {
      type: "string",
      enum: ["cancha", "karaoke", "salon", "recreo"],
    },
    DistritoDemo: {
      type: "string",
      enum: [
        "ayacucho",
        "san_juan_bautista",
        "carmen_alto",
        "jesus_nazareno",
        "quinua",
        "andres_avelino_caceres",
      ],
    },
    Coordenadas: {
      type: "object",
      required: ["latitud", "longitud"],
      properties: {
        latitud: { type: "number", minimum: -90, maximum: 90 },
        longitud: { type: "number", minimum: -180, maximum: 180 },
      },
    },
    UbicacionPublica: {
      type: "object",
      required: ["distrito", "direccionCivil"],
      properties: {
        distrito: ref("DistritoDemo"),
        direccionCivil: { type: "string" },
        referencia: { type: "string" },
        coordenadas: ref("Coordenadas"),
      },
    },
    TarifaReferencial: {
      type: "object",
      required: ["concepto", "montoCentimos", "moneda", "criterio"],
      properties: {
        concepto: { type: "string" },
        montoCentimos: { type: "integer", minimum: 0 },
        moneda: { type: "string", enum: ["PEN"] },
        criterio: { type: "string", enum: ["por_hora", "por_evento", "por_persona"] },
      },
    },
    HorarioAtencion: {
      type: "object",
      required: ["dias", "horaApertura", "horaCierre"],
      properties: {
        dias: { type: "string" },
        horaApertura: { type: "string" },
        horaCierre: { type: "string" },
      },
    },
    RecursoInformativo: {
      type: "object",
      required: ["recursoId", "nombre", "modalidad"],
      properties: {
        recursoId: identificador,
        nombre: { type: "string" },
        modalidad: { type: "string" },
        capacidadReferencial: { type: "integer", minimum: 1 },
        tarifaReferencial: ref("TarifaReferencial"),
      },
    },
    EstablecimientoResumen: {
      type: "object",
      required: [
        "establecimientoId",
        "nombrePublico",
        "categoria",
        "ubicacion",
        "servicios",
      ],
      properties: {
        establecimientoId: identificador,
        nombrePublico: { type: "string" },
        categoria: ref("CategoriaEstablecimiento"),
        descripcionPublica: { type: "string" },
        ubicacion: ref("UbicacionPublica"),
        servicios: { type: "array", items: { type: "string" } },
        tarifaDesde: ref("TarifaReferencial"),
      },
    },
    EstablecimientoDetalle: {
      type: "object",
      required: [
        "establecimientoId",
        "nombrePublico",
        "categoria",
        "ubicacion",
        "servicios",
        "horariosAtencion",
        "tarifasReferenciales",
        "condicionesPublicas",
        "recursos",
      ],
      properties: {
        establecimientoId: identificador,
        nombrePublico: { type: "string" },
        categoria: ref("CategoriaEstablecimiento"),
        descripcionPublica: { type: "string" },
        ubicacion: ref("UbicacionPublica"),
        servicios: { type: "array", items: { type: "string" } },
        horariosAtencion: { type: "array", items: ref("HorarioAtencion") },
        tarifasReferenciales: { type: "array", items: ref("TarifaReferencial") },
        condicionesPublicas: { type: "array", items: { type: "string" } },
        recursos: { type: "array", items: ref("RecursoInformativo") },
      },
    },
    NavegacionCatalogo: {
      type: "object",
      additionalProperties: false,
      required: [
        "limite",
        "desplazamiento",
        "hayMas",
        "siguienteDesplazamiento",
        "limiteNavegacionAlcanzado",
      ],
      properties: {
        limite: { type: "integer", minimum: 1, maximum: 50 },
        desplazamiento: { type: "integer", minimum: 0, maximum: 10000 },
        hayMas: { type: "boolean" },
        siguienteDesplazamiento: {
          type: "integer",
          minimum: 0,
          maximum: 10000,
          nullable: true,
        },
        limiteNavegacionAlcanzado: { type: "boolean" },
      },
    },
    ColeccionEstablecimientos: {
      type: "object",
      additionalProperties: false,
      required: ["estado", "establecimientos", "navegacion"],
      properties: {
        estado: { type: "string", enum: ["consultada"] },
        establecimientos: {
          type: "array",
          maxItems: 50,
          items: ref("EstablecimientoResumen"),
        },
        navegacion: ref("NavegacionCatalogo"),
      },
    },
    RespuestaFichaEstablecimiento: {
      type: "object",
      required: ["estado", "establecimiento"],
      properties: {
        estado: { type: "string", enum: ["encontrada"] },
        establecimiento: ref("EstablecimientoDetalle"),
      },
    },
  };
}

function operacionColeccion() {
  const cabeceras = {
    "Cache-Control": { schema: { type: "string", enum: ["no-store"] } },
    "Content-Length": {
      description: "Longitud del JSON en bytes UTF-8; HEAD no transmite cuerpo.",
      schema: { type: "integer", minimum: 0 },
    },
  };
  const ejemplo = (solicitudes: unknown[], desplazamiento = 0, hayMas = false) => ({
    estado: "consultada",
    solicitudes,
    navegacion: {
      limite: 20,
      desplazamiento,
      hayMas,
      siguienteDesplazamiento: null,
      limiteNavegacionAlcanzado: hayMas && desplazamiento + 20 > 10000,
    },
  });
  const respuestaError = (description: string, codigo: string, mensaje: string) => ({
    description,
    headers: cabeceras,
    content: json(ref("Error"), { error: codigo, mensaje }),
  });
  return {
    operationId: "consultarColeccionSolicitudesEvento",
    tags: ["Solicitudes de evento"],
    summary: "Consultar una colección paginada de solicitudes iniciales",
    description:
      "Demostración local en 127.0.0.1, exclusivamente con datos sintéticos y sin identidad o autorización real. Orden técnico solicitud_id COLLATE BINARY ASC, no cronológico. Sin instantánea entre páginas: inserciones pueden repetir u omitir elementos durante el recorrido. Solo admite limite y desplazamiento, una vez cada uno, en decimal canónico: sin signos, espacios, ceros iniciales, porcentajes codificados ni +. Rechaza parámetros desconocidos, duplicados o vacíos. No admite cuerpo declarado, fragmentos literales ni destinos absolutos. No consulta disponibilidad ni confirma reservas o pagos. Métodos distintos de GET reciben 405; HEAD no transmite cuerpo.",
    parameters: [
      {
        name: "limite",
        in: "query",
        required: false,
        description: "Máximo de solicitudes por página; decimal canónico de 1 a 50.",
        schema: { type: "integer", default: 20, minimum: 1, maximum: 50 },
        example: 20,
      },
      {
        name: "desplazamiento",
        in: "query",
        required: false,
        description: "Posición inicial de lectura; decimal canónico de 0 a 10000.",
        schema: { type: "integer", default: 0, minimum: 0, maximum: 10000 },
        example: 0,
      },
    ],
    responses: {
      "200": {
        description:
          "Colección consultada, incluso vacía. Content-Type: application/json; charset=utf-8.",
        headers: cabeceras,
        content: {
          "application/json": {
            schema: ref("ColeccionSolicitudesEvento"),
            examples: {
              vacia: { value: ejemplo([]) },
              conDatos: { value: ejemplo([ejemploSolicitud]) },
              limiteNavegacion: {
                value: ejemplo(
                  Array.from({ length: 20 }, (_, i) => ({
                    ...ejemploSolicitud,
                    solicitudId: `demo-tope-${String(i).padStart(2, "0")}`,
                  })),
                  10000,
                  true,
                ),
              },
            },
          },
        },
      },
      "400": {
        description:
          "Parámetros o petición inválidos. Si se declara cuerpo, se cierra la conexión sin esperar su recepción completa.",
        headers: {
          ...cabeceras,
          Connection: {
            description: "close cuando se rechaza cuerpo declarado.",
            schema: { type: "string", enum: ["close"] },
          },
        },
        content: {
          "application/json": {
            schema: ref("Error"),
            examples: {
              parametros: {
                value: {
                  error: "parametros_invalidos",
                  mensaje:
                    "Solo se admiten limite entre 1 y 50 y desplazamiento entre 0 y 10000, sin repeticiones.",
                },
              },
              peticion: {
                value: {
                  error: "peticion_invalida",
                  mensaje:
                    "La consulta de colección no admite cuerpo ni fragmento y requiere una ruta de origen válida.",
                },
              },
            },
          },
        },
      },
      "405": {
        ...respuestaError(
          "Método distinto de GET sobre esta ruta; HEAD devuelve cabeceras sin cuerpo.",
          "metodo_no_permitido",
          "La consulta de colección solo admite GET.",
        ),
        headers: { ...cabeceras, Allow: { schema: { type: "string", enum: ["GET"] } } },
      },
      "503": respuestaError(
        "Fallo de lectura; no se presenta una colección vacía ni parcial.",
        "lectura_no_acreditada",
        "No se pudo completar la lectura de la colección en el almacenamiento local.",
      ),
      "500": respuestaError(
        "Fallo inesperado fuera del contrato de lectura.",
        "error_interno",
        "Ocurrió un error inesperado al procesar la consulta de colección.",
      ),
    },
  };
}

function operacionCatalogoEstablecimientos() {
  const cabeceras = {
    "Cache-Control": { schema: { type: "string", enum: ["no-store"] } },
    "Content-Length": {
      description: "Longitud del JSON en bytes UTF-8; HEAD no transmite cuerpo.",
      schema: { type: "integer", minimum: 0 },
    },
  };
  const respuestaError = (description: string, codigo: string, mensaje: string) => ({
    description,
    headers: cabeceras,
    content: json(ref("Error"), { error: codigo, mensaje }),
  });
  return {
    operationId: "consultarCatalogoEstablecimientos",
    tags: ["Establecimientos"],
    summary: "Consultar catálogo público paginado de establecimientos",
    description:
      "Demostración local en 127.0.0.1 con datos exclusivamente sintéticos. Solo retorna establecimientos publicados. Orden determinista por establecimiento_id COLLATE BINARY ASC. Tarifas referenciales orientativas; no constituyen reserva ni disponibilidad efectiva. Métodos distintos de GET reciben 405 Method Not Allowed (Allow: GET; HEAD sin cuerpo).",
    parameters: [
      {
        name: "ubicacion",
        in: "query",
        required: false,
        allowReserved: false,
        schema: { type: "string" },
        description: "Subcadena literal en la dirección civil o la referencia pública. NFC, recorte exterior y 1–100 puntos de código antes de convertir a minúsculas Unicode; conserva espacios interiores, tildes y ñ. % y _ son literales. Se decodifica una sola vez (+ es espacio, %2B es +). Se combina mediante AND con q, servicio, categoria y distrito antes de paginar. Ejemplo válido: ?ubicacion=parque%20sint%C3%A9tico&distrito=ayacucho. Ejemplos inválidos (400): ?ubicacion=, ?ubicacion=a&ubicacion=b, ?ubicacion=%C3.",
        examples: {
          direccion: { value: "Demostración" },
          referencia: { value: "parque sintético" },
          literal: { value: "100%_" },
        },
      },
      {
        name: "servicio",
        in: "query",
        required: false,
        allowReserved: false,
        schema: { type: "string" },
        description: "Subcadena literal en cada elemento del arreglo público servicios, sin concatenarlos. Basta una coincidencia. NFC, recorte exterior y 1–100 puntos de código antes de minúsculas Unicode y NFC nuevamente. Conserva tildes, ñ, emoji y espacios interiores; sin controles ni sustitutos aislados. %, _, comillas y barra inversa son literales. Decodificación URL una sola vez (+ es espacio, %2B es +); sin repetición. AND con q, categoria y distrito. La longitud efectiva se valida tras normalización y recorte, no sobre el valor bruto. Búsqueda textual informativa: piscina coincide con Sin piscina; wifi no coincide con Wi-Fi. No acredita disponibilidad, contratación ni inclusión en una cotización. Ejemplo: ?servicio=estacionamiento&categoria=cancha&distrito=ayacucho.",
        examples: {
          estacionamiento: { value: "Estacionamiento" },
          iluminacion: { value: "Iluminación nocturna" },
        },
      },
      {
        name: "q",
        in: "query",
        required: false,
        allowReserved: false,
        schema: { type: "string" },
        description: "Subcadena literal en nombre o descripción públicos. NFC, recorte exterior y 1–100 puntos de código antes de convertir a minúsculas Unicode; conserva espacios interiores, tildes y ñ. % y _ son literales. Sin controles ni sustitutos aislados; sin repetición; decodificación URL una sola vez (+ es espacio, %2B es +). AND con categoria y distrito. No busca disponibilidad, servicios, precios ni recursos; no ordena por relevancia. Ejemplo combinado: ?q=sal%C3%B3n&categoria=salon&distrito=ayacucho. La longitud efectiva se valida después de normalizar, no sobre el valor bruto.",
        examples: {
          acentos: { value: "SALÓN" },
          enye: { value: "Peña" },
          literal: { value: "100%_" },
        },
      },
      {
        name: "limite",
        in: "query",
        required: false,
        description: "Máximo de establecimientos por página; decimal canónico de 1 a 50.",
        schema: { type: "integer", default: 20, minimum: 1, maximum: 50 },
        example: 20,
      },
      {
        name: "desplazamiento",
        in: "query",
        required: false,
        description: "Posición inicial de lectura; decimal canónico de 0 a 10000.",
        schema: { type: "integer", default: 0, minimum: 0, maximum: 10000 },
        example: 0,
      },
      {
        name: "categoria",
        in: "query",
        required: false,
        description: "Filtro por modalidad funcional del establecimiento.",
        schema: ref("CategoriaEstablecimiento"),
        example: "cancha",
      },
      {
        name: "distrito",
        in: "query",
        required: false,
        description: "Filtro por distrito civil representativo de la demo.",
        schema: ref("DistritoDemo"),
        example: "ayacucho",
      },
    ],
    responses: {
      "200": {
        description: "Catálogo consultado exitosamente.",
        headers: cabeceras,
        content: {
          "application/json": {
            schema: ref("ColeccionEstablecimientos"),
            examples: {
              vacia: { value: { estado: "consultada", establecimientos: [], navegacion: {
                limite: 20, desplazamiento: 0, hayMas: false,
                siguienteDesplazamiento: null, limiteNavegacionAlcanzado: false,
              } } },
              conDatos: {
                value: {
                  estado: "consultada",
                  establecimientos: [ejemploEstablecimientoResumen],
                  navegacion: {
                    limite: 20,
                    desplazamiento: 0,
                    hayMas: false,
                    siguienteDesplazamiento: null,
                    limiteNavegacionAlcanzado: false,
                  },
                },
              },
            },
          },
        },
      },
      "400": {
        description: "Parámetros o petición inválidos, incluido q, servicio o ubicacion vacío, controles, longitud efectiva fuera de rango, duplicados o codificación URL inválida.",
        headers: {
          ...cabeceras,
          Connection: {
            description: "close cuando se rechaza cuerpo declarado.",
            schema: { type: "string", enum: ["close"] },
          },
        },
        content: {
          "application/json": {
            schema: ref("Error"),
            examples: {
              parametros: {
                value: {
                  error: "parametros_invalidos",
                  mensaje:
                    "Solo se admiten limite (1 a 50), desplazamiento (0 a 10000), categoria, distrito, q, servicio y ubicacion opcionales válidos, sin repeticiones.",
                },
              },
              peticion: {
                value: {
                  error: "peticion_invalida",
                  mensaje:
                    "La consulta de catálogo no admite cuerpo ni fragmento y requiere una ruta de origen válida.",
                },
              },
            },
          },
        },
      },
      "405": {
        ...respuestaError(
          "Método no admitido; HEAD devuelve cabeceras sin cuerpo.",
          "metodo_no_permitido",
          "La consulta de catálogo solo admite GET.",
        ),
        headers: { ...cabeceras, Allow: { schema: { type: "string", enum: ["GET"] } } },
      },
      "503": respuestaError(
        "Fallo de lectura en almacenamiento local.",
        "lectura_no_acreditada",
        "No se pudo completar la lectura del catálogo en el almacenamiento local.",
      ),
      "500": respuestaError(
        "Fallo inesperado.",
        "error_interno",
        "Ocurrió un error inesperado al procesar la consulta del catálogo.",
      ),
    },
  };
}

function operacionFichaEstablecimiento() {
  const cabeceras = {
    "Cache-Control": { schema: { type: "string", enum: ["no-store"] } },
    "Content-Length": {
      description: "Longitud del JSON en bytes UTF-8; HEAD no transmite cuerpo.",
      schema: { type: "integer", minimum: 0 },
    },
  };
  const respuestaError = (description: string, codigo: string, mensaje: string) => ({
    description,
    headers: cabeceras,
    content: json(ref("Error"), { error: codigo, mensaje }),
  });
  return {
    operationId: "consultarFichaEstablecimiento",
    tags: ["Establecimientos"],
    summary: "Consultar ficha pública detallada de un establecimiento",
    description:
      "Proyección de las ocho categorías informativas D1 y recursos asociados activos. 404 neutral para inexistentes, borradores o dados de baja. No revela información privada ni credenciales. Horarios no representan disponibilidad de turnos. Tarifas son referenciales en céntimos enteros (PEN).",
    parameters: [
      {
        name: "establecimientoId",
        in: "path",
        required: true,
        schema: identificador,
        example: "demo-est-cancha-01",
      },
    ],
    responses: {
      "200": {
        description: "Ficha encontrada.",
        headers: cabeceras,
        content: {
          "application/json": {
            schema: ref("RespuestaFichaEstablecimiento"),
            examples: {
              completa: {
                value: {
                  estado: "encontrada",
                  establecimiento: ejemploEstablecimientoDetalle,
                },
              },
            },
          },
        },
      },
      "400": error(
        "Identificador o ruta inválida (ruta_invalida, identificador_invalido o peticion_invalida)",
        "ruta_invalida",
      ),
      "404": error(
        "Establecimiento inexistente o no publicado.",
        "establecimiento_no_encontrado",
      ),
      "405": {
        ...respuestaError(
          "Método no admitido; HEAD devuelve cabeceras sin cuerpo.",
          "metodo_no_permitido",
          "La consulta de ficha de establecimiento solo admite GET.",
        ),
        headers: { ...cabeceras, Allow: { schema: { type: "string", enum: ["GET"] } } },
      },
      "503": respuestaError(
        "Fallo de lectura en almacenamiento local.",
        "lectura_no_acreditada",
        "No se pudo completar la lectura del establecimiento en el almacenamiento local.",
      ),
      "500": respuestaError(
        "Fallo inesperado.",
        "error_interno",
        "Ocurrió un error inesperado al procesar la consulta de la ficha.",
      ),
    },
  };
}
