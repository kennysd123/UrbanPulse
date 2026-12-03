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
