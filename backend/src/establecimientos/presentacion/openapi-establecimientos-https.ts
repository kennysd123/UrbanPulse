import { RUTAS_M02 as rutas, ERRORES_M02 } from "./http-establecimientos-https.js";
import { DESAFIO_SESION } from "../../usuarios/presentacion/http-usuarios.js";
import { CATEGORIAS_VALIDAS, DISTRITOS_DEMO_VALIDOS } from "../dominio/establecimiento.js";
import { ESTADOS_PUBLICACION, LIMITE_CUERPO_M02 } from "../dominio/gestion-https.js";

const ref = (nombre: string) => ({ $ref: "#/components/schemas/M02" + nombre });
const objeto = (properties: Record<string,unknown>, required: string[] = []) =>
  ({ type: "object", additionalProperties: false, properties, ...(required.length ? { required } : {}) });
const texto = { type: "string", minLength: 1 };
const nulo = { type: "null" };
const id = { type: "string", pattern: "^[a-zA-Z0-9_-]{1,64}$" };
const categoria = { type: "string", enum: CATEGORIAS_VALIDAS };
const distrito = { type: "string", enum: DISTRITOS_DEMO_VALIDOS };
const estado = { type: "string", enum: ESTADOS_PUBLICACION };
const booleano = { type: "boolean" };
const entero = { type: "integer", minimum: 0 };
const lista = (items: unknown) => ({ type: "array", items });

const coordenadas = objeto({ latitud: { type: "number", minimum: -90, maximum: 90 },
  longitud: { type: "number", minimum: -180, maximum: 180 } }, ["latitud","longitud"]);
const ubicacion = { distrito, direccionCivil: texto, referencia: texto, coordenadas };
const permiteBorrar = (schema: object) => ({ anyOf: [schema, nulo] });
const contact = (normalizado: boolean) => objeto({
  numero: { ...texto, pattern: normalizado ? "^\\+[1-9][0-9]{7,14}$" : "^\\+[0-9 ()-]+$",
    description: "Tras normalizar, prefijo +, 8–15 dígitos y primer dígito distinto de cero." },
  autorizarPublicacion: booleano,
}, ["numero", "autorizarPublicacion"]);
const tarifa = objeto({ concepto:texto, montoCentimos:entero,
  moneda:{ const:"PEN" }, criterio:{ enum:["por_hora","por_evento","por_persona"] } },
  ["concepto","montoCentimos","moneda","criterio"]);
const horario = objeto({ dias:texto,horaApertura:texto,horaCierre:texto },["dias","horaApertura","horaCierre"]);
const recurso = objeto({ recursoId:id,nombre:texto,modalidad:texto,capacidadReferencial:entero,
  tarifaReferencial:tarifa },["recursoId","nombre","modalidad"]);
const ficha = { establecimientoId: id, nombrePublico: texto, categoria,
  descripcionPublica: texto, ubicacion: ref("Ubicacion") };
const requerida = ["establecimientoId","nombrePublico","categoria","ubicacion"];
const propias = objeto({ ...ficha, estadoPublicacion: estado, contactoWhatsApp: ref("Contacto") },
  [...requerida,"estadoPublicacion"]);
const revision = objeto({ ...ficha, estadoPublicacion: estado, titularidadAcreditada: booleano },
  [...requerida,"estadoPublicacion","titularidadAcreditada"]);
const coleccion = (items: string, publica = false) => objeto({
  establecimientos: lista(ref(items)), navegacion: ref("Navegacion"),
  ...(publica ? { estado: { const: "consultada" } } : {}),
}, ["establecimientos","navegacion", ...(publica ? ["estado"] : [])]);
const cabeceras = { "Cache-Control": { schema: { type: "string", const: "no-store" } } };
const privados = [{ sesion: [] }];
const pag = [
  { name: "limite", in: "query", schema: { type:"integer", minimum: 1, maximum: 50, default:20 } },
  { name: "desplazamiento", in: "query", schema: { type:"integer", minimum: 0, maximum:10000, default:0 } },
];
const idParam = [{ name: "establecimientoId", in:"path", required:true, schema:id }];
const json = (schema: object) => ({ "application/json": { schema } });
const entrada = (nombre: string) => ({ required: true,
  description: `JSON UTF-8 cerrado de hasta ${LIMITE_CUERPO_M02} bytes. Origin HTTPS exacto.`, content: json(ref(nombre)) });
type ErrorHttp = keyof typeof ERRORES_M02;

function respuestaErrores(codigos: readonly ErrorHttp[]) {
  return Object.fromEntries(([...codigos, 405, 503] as const).map(c => [c, {
    description: ERRORES_M02[c].mensaje,
    headers: {
      ...cabeceras,
      ...(c === 401 ? { "WWW-Authenticate": { schema: { const: DESAFIO_SESION } } } : {}),
      ...(c === 405 ? { Allow: { schema: { type:"string" } } } : {}),
    },
    content: { "application/json": { schema: ref("Error"), example: ERRORES_M02[c] } },
  }]));
}

function operacion(operationId: string, summary: string, schema: string, codigos: readonly ErrorHttp[],
  privado: boolean, params: object[], body?: string, alta = false) {
  return {
    operationId, summary, tags: ["Establecimientos"],
    ...(privado ? { security: privados } : { security: [] }),
    ...(params.length ? { parameters: params } : {}),
    ...(body ? { requestBody: entrada(body) } : {}),
    responses: {
      [alta ? 201 : 200]: { description: alta ? "Borrador creado" : "Operación completada",
        headers: { ...cabeceras, ...(alta ? { Location: { schema: { type:"string" } } } : {}) },
        content: json(ref(schema)) },
      ...respuestaErrores(codigos),
    },
  };
}

const lecturaPublica = [400] as const;
const lecturaPrivada = [400, 401, 403] as const;
const escritura = [...lecturaPrivada, 413, 415] as const;
const filtros = [
  { name: "q", in: "query", schema: { ...texto, maxLength:100 } },
  { name: "categoria", in: "query", schema: categoria },
  { name: "distrito", in: "query", schema: distrito },
  { name: "ubicacion", in: "query", schema: { ...texto, maxLength:100 } },
];

export function openapiEstablecimientosHttps() {
  return {
    paths: {
      [rutas.publico]: { get: operacion("catalogoEstablecimientos", "Consultar publicados", "Catalogo", lecturaPublica, false,
        [...pag,...filtros]) },
      [rutas.publico + "/{establecimientoId}"]: {
        get: {
          ...operacion("fichaEstablecimiento", "Consultar ficha publicada", "RespuestaFicha", [400,404], false,idParam),
          description: "En una ficha de cancha publicada, establecimiento.recursos incluye solo gras sintético propio y activo, ordenado por ID. La composición actual expone recursoId, nombre y modalidad.",
        },
      },
      [rutas.propietario]: {
        get: operacion("listarEstablecimientosPropios", "Propietario · leer propios", "ColeccionPropia", lecturaPrivada, true,pag),
        post: operacion("altaEstablecimiento", "Propietario · alta propia", "Propia", escritura, true,[],"Alta",true),
      },
      [rutas.propietario + "/{establecimientoId}"]: {
        get: operacion("detalleEstablecimientoPropio","Propietario · detalle propio","Propia",[...lecturaPrivada,404],true,idParam),
        patch: operacion("editarEstablecimientoPropio","Propietario · editar borrador o revocar contacto de publicado propio",
          "Propia",[...escritura,404,409],true,idParam,"Edicion"),
      },
      [rutas.admin]: { get: operacion("listarEstablecimientosRevision","Administrador · listar para revisión RF15",
        "ColeccionRevision",lecturaPrivada,true,pag) },
      [rutas.admin + "/{establecimientoId}"]: { get: operacion("detalleEstablecimientoRevision",
        "Administrador · revisar establecimiento RF15","Revision",[...lecturaPrivada,404],true,idParam) },
      [rutas.admin + "/{establecimientoId}/estado-publicacion"]: { patch: operacion("transicionPublicacion",
        "Administrador · publicar o retirar según estado esperado y permiso RF15","ResultadoEstado",
        [...escritura,404,409],true,idParam,"Transicion") },
    },
    schemas: {
      M02Ubicacion: objeto(ubicacion,["distrito","direccionCivil"]), M02Contacto: contact(true),
      M02Alta: objeto({ nombrePublico:texto,categoria,ubicacion:ref("Ubicacion"),descripcionPublica:texto,
        contactoWhatsApp:contact(false) },["nombrePublico","categoria","ubicacion"]),
      M02Edicion: {
        description: 'En publicado se admite exclusivamente {"contactoWhatsApp":null}. Un retirado no admite edición.',
        ...objeto({ nombrePublico:texto,descripcionPublica:permiteBorrar(texto),
          ubicacion:{ ...objeto({ ...ubicacion,referencia:permiteBorrar(texto),coordenadas:permiteBorrar(coordenadas) }),minProperties:1 },
          contactoWhatsApp:permiteBorrar(contact(false)) }), minProperties:1,
        examples: [{ nombrePublico:"Cancha de ejemplo" }, { contactoWhatsApp:null }],
      },
      M02Transicion: {
        ...objeto({ estadoEsperado:estado,estadoPublicacion:estado,motivo:{ ...texto,maxLength:500 } },
          ["estadoEsperado","estadoPublicacion"]),
        allOf: [{ if: { properties:{ estadoPublicacion:{ const:"retirado" } } }, then: { required:["motivo"] } }],
      },
      M02ResultadoEstado: objeto({ establecimientoId:id,estadoPublicacion:estado },["establecimientoId","estadoPublicacion"]),
      M02Propia: propias, M02Revision: revision,
      M02Catalogo: coleccion("Resumen",true), M02ColeccionPropia: coleccion("Propia"), M02ColeccionRevision:coleccion("Revision"),
      M02Navegacion: objeto({ limite:entero,desplazamiento:entero,hayMas:booleano,
        siguienteDesplazamiento:permiteBorrar(entero),limiteNavegacionAlcanzado:booleano },
        ["limite","desplazamiento","hayMas","siguienteDesplazamiento","limiteNavegacionAlcanzado"]),
      M02Resumen: objeto({ ...ficha,servicios:lista(texto),tarifaDesde:tarifa },[...requerida,"servicios"]),
      M02RespuestaFicha: objeto({ estado:{const:"encontrada"}, establecimiento:ref("Ficha") },["estado","establecimiento"]),
      M02Ficha: objeto({ ...ficha,servicios:lista(texto),horariosAtencion:lista(horario),
        tarifasReferenciales:lista(tarifa),condicionesPublicas:lista(texto),recursos:lista(recurso),
        enlaceWhatsApp:{ type:"string",format:"uri",pattern:"^https://wa\\.me/[1-9][0-9]{7,14}$" } },
        [...requerida,"servicios","horariosAtencion","tarifasReferenciales","condicionesPublicas","recursos"]),
      M02Error: objeto({ error:texto,mensaje:texto },["error","mensaje"]),
    },
  };
}

// Solo para composición oficial. El adaptador demo y las pruebas de preservación consumen el perfil anterior.
export function openapiEstablecimientosUx03() {
  const base = openapiEstablecimientosHttps();
  const propia = rutas.propietario + "/{establecimientoId}";
  const publica = rutas.publico + "/{establecimientoId}";
  const admin = rutas.admin + "/{establecimientoId}";
  const origen = { name: "Origin", in: "header", required: true, schema: { type: "string", format: "uri" },
    description: "Origen HTTPS exacto de la aplicación." };
  const motivo = { ...texto, maxLength: 500, pattern: "\\S" };
  const semana = { ...lista({ $ref: "#/components/schemas/M04Dia" }), minItems: 7, maxItems: 7,
    description: "Días ISO 1–7 únicos en America/Lima. Intervalos no solapados, incluido el arrastre de la víspera." };
  const lugar = {
    ...objeto({ ...ubicacion, ubicacionConfirmada: booleano }, ["distrito", "direccionCivil", "ubicacionConfirmada"]),
    if: { required: ["coordenadas"] },
    then: { properties: { ubicacionConfirmada: { const: true } } },
    else: { properties: { ubicacionConfirmada: { const: false } } },
  };
  const control = {
    versionEdicion: entero, ubicacionConfirmada: booleano,
    correccionUbicacion: permiteBorrar(ref("CorreccionUbicacion")),
  };
  const observaciones = lista({ $ref: "#/components/schemas/ADM01Observacion" });
  const estadoAdministrativo = { type: "string", enum: ["activo", "suspendido"] };
  const foto = { $ref: "#/components/schemas/ADM01EFotografia" };
  const fotografias = lista(foto);
  const alta = {
    ...base.schemas.M02Alta,
    properties: { ...base.schemas.M02Alta.properties, ubicacionConfirmada: booleano },
    if: { properties: { ubicacion: { required: ["coordenadas"] } } },
    then: { required: ["ubicacionConfirmada"], properties: { ubicacionConfirmada: { const: true } } },
    else: { properties: { ubicacionConfirmada: { const: false } } },
    examples: [{ nombrePublico: "Norte", categoria: "cancha", ubicacion: { distrito: "ayacucho", direccionCivil: "Calle 12" } }],
  };
  const propuesta = objeto({ ubicacion: lugar, motivo }, ["ubicacion", "motivo"]);
  const versionEsperada = entero;
  const edicion = {
    description: "Borrador propio o edición limitada de publicado. En publicado mantener separadas las secciones descriptiva, "
      + "contactoWhatsApp, atención informativa y solicitud de corrección. Todo cambio de par requiere versión y confirmación "
      + "expresa al registrar coordenadas. Contacto no nulo publicado requiere versión. Autorizar en false oculta sin borrar. "
      + "Null revoca de manera repetible. Suspendido permite solo ocultar o revocar el contacto. Retirado solo lectura.",
    oneOf: [
      { ...objeto({ ...base.schemas.M02Edicion.properties, versionEsperada, ubicacionConfirmada: booleano }),
        anyOf: ["nombrePublico", "descripcionPublica", "ubicacion", "contactoWhatsApp"].map(campo => ({ required: [campo] })),
        if: { required: ["ubicacion"], properties: { ubicacion: { required: ["coordenadas"] } } },
        then: { required: ["versionEsperada"],
          if: { properties: { ubicacion: { properties: { coordenadas: { type: "object" } } } } },
          then: { required: ["ubicacionConfirmada"], properties: { ubicacionConfirmada: { const: true } } },
          else: { properties: { ubicacionConfirmada: { const: false } } } } },
      objeto({ versionEsperada, solicitarCorreccion: propuesta }, ["versionEsperada", "solicitarCorreccion"]),
      objeto({ versionEsperada, atencionInformativa: permiteBorrar(semana) }, ["versionEsperada", "atencionInformativa"]),
    ],
    examples: [
      { versionEsperada: 3, contactoWhatsApp: { numero: "+51900000001", autorizarPublicacion: true } },
      { contactoWhatsApp: null },
      { versionEsperada: 4, solicitarCorreccion: { motivo: "Corregir numeración", ubicacion: {
        distrito: "ayacucho", direccionCivil: "Calle 14", ubicacionConfirmada: false } } },
    ],
  };
  const ocultar = "Solo publicaciones activas y coordenadas confirmadas para difusión. Sin ubicaciones propuestas ni contactos privados.";
  const sello = { "x-urbanpulse-ux03-geo01": true };
  const conflicto = (description: string, error: string) => ({
    ...respuestaErrores([409])[409], description,
    content: { "application/json": { schema: ref("Error"), example: { error, mensaje: "Revisa la información vigente." } } },
  });
  const editar = operacion("editarEstablecimientoPropio", "Propietario · guardar una sección o proponer una corrección",
    "DetallePropio", [...escritura,404,409], true, [...idParam, origen], "Edicion");
  const resolver = operacion("resolverCorreccionUbicacion", "Administrador · resolver la corrección de ubicación",
    "DetalleRevision", [...escritura,404,409], true,
    [...idParam, { name: "solicitudId", in: "path", required: true, schema: id }, origen], "DecisionUbicacion");
  return {
    paths: {
      ...base.paths,
      [rutas.publico]: { get: { ...base.paths[rutas.publico].get, ...sello, description: ocultar } },
      [publica]: { get: { ...base.paths[publica].get, ...sello,
        description: ocultar + " La ficha expone gras sintético propio y activo. La apertura declarada no implica disponibilidad." } },
      [rutas.propietario]: { ...base.paths[rutas.propietario], post: {
        ...operacion("altaEstablecimiento", "Propietario · alta propia", "DetallePropio", escritura, true, [origen], "Alta", true),
        ...sello, description: "Versión inicial 0. Sin reintento automático si se pierde la respuesta." } },
      [propia]: {
        get: { ...operacion("detalleEstablecimientoPropio", "Propietario · detalle propio", "DetallePropio",
          [...lecturaPrivada,404], true, idParam), ...sello },
        patch: { ...editar, ...sello, description: edicion.description, responses: { ...editar.responses,
          409: conflicto("conflicto_estado, revision_desactualizada, correccion_pendiente o establecimiento_suspendido.",
            "revision_desactualizada") } },
      },
      [admin]: { get: { ...operacion("detalleEstablecimientoRevision", "Administrador · revisar establecimiento RF15",
        "DetalleRevision", [...lecturaPrivada,404], true, idParam), ...sello } },
      [admin + "/correcciones-ubicacion/{solicitudId}"]: { patch: { ...resolver,
        description: "Requiere establecimientos:resolver-ubicacion y publicación activa. Aprobar aplica el lugar propuesto "
          + "solo sin compromisos vigentes. Rechazar lo conserva sin aplicar. La misma decisión exacta del mismo actor no se duplica.",
        responses: { ...resolver.responses,
          409: conflicto("compromisos_vigentes, revision_desactualizada o conflicto_estado.", "compromisos_vigentes") },
      } },
    },
    schemas: {
      ...base.schemas,
      M02Alta: alta, M02Edicion: edicion,
      M02CorreccionUbicacion: objeto({ solicitudId: id, ubicacion: lugar, motivo,
        estado: { type: "string", enum: ["pendiente", "aprobada", "rechazada", "invalidada"] }, motivoDecision: motivo },
        ["solicitudId", "ubicacion", "motivo", "estado"]),
      M02DecisionUbicacion: {
        ...objeto({ versionEsperada, estadoEsperado: { const: "pendiente" },
          decision: { type: "string", enum: ["aprobada", "rechazada"] }, motivo },
        ["versionEsperada", "estadoEsperado", "decision", "motivo"]),
        examples: [{ versionEsperada: 5, estadoEsperado: "pendiente", decision: "aprobada", motivo: "Numeración contrastada" }],
      },
      M02DetallePropio: objeto({ ...propias.properties, ...control, estadoAdministrativo, motivoSuspension: texto,
        observaciones, atencionInformativa: permiteBorrar(semana) }, [...propias.required!, ...Object.keys(control)]),
      M02DetalleRevision: objeto({ ...revision.properties, ...control, estadoAdministrativo, observaciones, fotografias,
        administracion: { $ref: "#/components/schemas/ADM01EstadoAdministrativo" }, observacionAbierta: booleano,
        titular: objeto({ usuarioId: id, correo: texto, estado: { enum: ["habilitada", "suspendida"] } }, ["correo"]) },
        [...revision.required!, ...Object.keys(control)]),
      M02Resumen: { ...base.schemas.M02Resumen, properties: { ...base.schemas.M02Resumen.properties, portada: foto } },
      M02Ficha: objeto({ ...base.schemas.M02Ficha.properties, fotografias,
        recursos: lista({ ...recurso, properties: { ...recurso.properties, fotografias } }),
        horariosAtencion: lista({ ...horario, properties: { ...horario.properties, diaSiguiente: booleano } }),
        atencionActual: { ...objeto({ evaluadaEn: { type: "string", format: "date-time" }, dias: permiteBorrar(semana) },
          ["evaluadaEn", "dias"]), description: "Semana vigente. Null indica horario no informado o no legible. "
            + "Siete días sin intervalos indican cierre explícito." } },
        [...base.schemas.M02Ficha.required!, "atencionActual"]),
    },
  };
}
