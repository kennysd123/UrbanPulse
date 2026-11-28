import type { DatabaseSync } from "node:sqlite";
import { crearClaveBusquedaCatalogo } from "../aplicacion/consultar-catalogo-establecimientos.js";
import type {
  PaginaLeidaEstablecimientos,
  ParametrosConsultaCatalogo,
  PuertoLecturaCatalogoEstablecimientos,
} from "../aplicacion/consultar-catalogo-establecimientos.js";
import type { PuertoLecturaRecursosPublicos } from "../aplicacion/puerto-lectura-recursos-publicos.js";
import type {
  CategoriaEstablecimiento,
  DistritoDemoHuamanga,
  EstablecimientoResumenDto,
  RecursoInformativoDto,
  TarifaReferencialDto,
} from "../dominio/establecimiento.js";

type FilaCatalogoSqlite = {
  establecimiento_id: string;
  nombre_publico: string;
  categoria: string;
  descripcion_publica: string | null;
  distrito: string;
  direccion_civil: string;
  referencia_ubicacion: string | null;
  latitud: number | null;
  longitud: number | null;
  servicios_json: string;
  tarifas_json: string;
};

const conexionesConBusqueda = new WeakSet<DatabaseSync>();

function registrarBusqueda(db: DatabaseSync): void {
  if (conexionesConBusqueda.has(db)) return;
  db.function("urbanpulse_catalogo_contiene", { deterministic: true }, (texto, textoOpcional, clave) => {
    if (typeof texto !== "string" ||
        (textoOpcional !== null && typeof textoOpcional !== "string") || typeof clave !== "string") {
      throw new TypeError("Tipos inesperados en búsqueda de catálogo");
    }
    return crearClaveBusquedaCatalogo(texto).includes(clave) ||
      (textoOpcional !== null && crearClaveBusquedaCatalogo(textoOpcional).includes(clave)) ? 1 : 0;
  });
  conexionesConBusqueda.add(db);
}

const conexionesConBusquedaServicio = new WeakSet<DatabaseSync>();

function parsearArrayStrings(jsonStr: string): readonly string[] {
  const parsed = JSON.parse(jsonStr);
  if (!Array.isArray(parsed) || !parsed.every((item) => typeof item === "string")) {
    throw new Error("Estructura JSON inválida en servicios_json");
  }
  return parsed;
}

function registrarBusquedaServicio(db: DatabaseSync): void {
  if (conexionesConBusquedaServicio.has(db)) return;
  db.function("urbanpulse_catalogo_servicio_contiene", { deterministic: true }, (json, clave) => {
    if (typeof json !== "string" || typeof clave !== "string") {
      throw new TypeError("Tipos inesperados en búsqueda de servicios");
    }
    // Validar el arreglo completo antes de aceptar cualquier coincidencia.
    const servicios = parsearArrayStrings(json);
    return servicios.some(servicio => crearClaveBusquedaCatalogo(servicio).includes(clave)) ? 1 : 0;
  });
  conexionesConBusquedaServicio.add(db);
}

export class RepositorioCatalogoEstablecimientosSql
  implements PuertoLecturaCatalogoEstablecimientos
{
  constructor(
    private readonly db: DatabaseSync,
    private readonly puertoRecursos: PuertoLecturaRecursosPublicos,
  ) {}

  async leerPagina(
    parametros: ParametrosConsultaCatalogo,
  ): Promise<PaginaLeidaEstablecimientos> {
    const { limite, desplazamiento, categoria, distrito, q, servicio, ubicacion } = parametros;

    const condicionesWhere: string[] = ["estado_publicacion = 'publicado'"];
    const valoresParams: (string | number)[] = [];

    if (categoria !== undefined) {
      condicionesWhere.push("categoria = ?");
      valoresParams.push(categoria);
    }

    if (distrito !== undefined) {
      condicionesWhere.push("distrito = ?");
      valoresParams.push(distrito);
    }

    if (q !== undefined) {
      registrarBusqueda(this.db);
      condicionesWhere.push("urbanpulse_catalogo_contiene(nombre_publico, descripcion_publica, ?) = 1");
      valoresParams.push(q);
    }

    if (servicio !== undefined) {
      registrarBusquedaServicio(this.db);
      condicionesWhere.push("urbanpulse_catalogo_servicio_contiene(servicios_json, ?) = 1");
      valoresParams.push(servicio);
    }

    if (ubicacion !== undefined) {
      registrarBusqueda(this.db);
      condicionesWhere.push("urbanpulse_catalogo_contiene(direccion_civil, referencia_ubicacion, ?) = 1");
      valoresParams.push(ubicacion);
    }

    valoresParams.push(limite + 1);
    valoresParams.push(desplazamiento);

    const sql = `
      SELECT establecimiento_id, nombre_publico, categoria, descripcion_publica,
             distrito, direccion_civil, referencia_ubicacion, latitud, longitud,
             servicios_json, tarifas_json
      FROM demo_establecimientos
      WHERE ${condicionesWhere.join(" AND ")}
      ORDER BY establecimiento_id COLLATE BINARY ASC
      LIMIT ? OFFSET ?
    `;

    const filas = this.db.prepare(sql).all(...valoresParams) as FilaCatalogoSqlite[];
    const hayMas = filas.length > limite;
    const filasPagina = filas.slice(0, limite);

    const ids = filasPagina.map((f) => f.establecimiento_id);
    const mapaRecursos = await this.puertoRecursos.obtenerRecursosPublicosPorEstablecimientos(ids);

    const establecimientos: EstablecimientoResumenDto[] = filasPagina.map((fila) => {
      const servicios = parsearArrayStrings(fila.servicios_json);
      const tarifasEstablecimiento = this.parsearTarifas(fila.tarifas_json);
      const recursos = mapaRecursos.get(fila.establecimiento_id) ?? [];

      const tarifaDesde = this.seleccionarTarifaDesde(
        fila.categoria as CategoriaEstablecimiento,
        tarifasEstablecimiento,
        recursos,
      );

      return {
        establecimientoId: fila.establecimiento_id,
        nombrePublico: fila.nombre_publico,
        categoria: fila.categoria as CategoriaEstablecimiento,
        ...(fila.descripcion_publica ? { descripcionPublica: fila.descripcion_publica } : {}),
        ubicacion: {
          distrito: fila.distrito as DistritoDemoHuamanga,
          direccionCivil: fila.direccion_civil,
          ...(fila.referencia_ubicacion ? { referencia: fila.referencia_ubicacion } : {}),
          ...(fila.latitud !== null && fila.longitud !== null
            ? { coordenadas: { latitud: fila.latitud, longitud: fila.longitud } }
            : {}),
        },
        servicios,
        ...(tarifaDesde ? { tarifaDesde } : {}),
      };
    });

    return { establecimientos, hayMas };
  }

  private seleccionarTarifaDesde(
    categoria: CategoriaEstablecimiento,
    tarifasEstablecimiento: readonly TarifaReferencialDto[],
    recursos: readonly RecursoInformativoDto[],
  ): TarifaReferencialDto | undefined {
    const candidatas: TarifaReferencialDto[] = [...tarifasEstablecimiento];

    for (const recurso of recursos) {
      if (recurso.tarifaReferencial) {
        candidatas.push(recurso.tarifaReferencial);
      }
    }

    if (candidatas.length === 0) {
      return undefined;
    }

    // Prioridad por modalidad para no comparar unidades incompatibles silenciosamente
    let preferidas: TarifaReferencialDto[] = [];
    if (categoria === "cancha" || categoria === "karaoke") {
      preferidas = candidatas.filter((t) => t.criterio === "por_hora");
    } else if (categoria === "salon" || categoria === "recreo") {
      preferidas = candidatas.filter((t) => t.criterio === "por_evento");
      if (preferidas.length === 0) {
        preferidas = candidatas.filter((t) => t.criterio === "por_persona");
      }
    }

    const conjunto = preferidas.length > 0 ? preferidas : candidatas;

    // Orden determinista estricto
    conjunto.sort((a, b) => {
      if (a.montoCentimos !== b.montoCentimos) {
        return a.montoCentimos - b.montoCentimos;
      }
      if (a.criterio !== b.criterio) {
        return a.criterio.localeCompare(b.criterio);
      }
      return a.concepto.localeCompare(b.concepto);
    });

    return conjunto[0];
  }

  private parsearTarifas(jsonStr: string): readonly TarifaReferencialDto[] {
    const parsed = JSON.parse(jsonStr);
    if (!Array.isArray(parsed)) {
      throw new Error("Estructura JSON inválida en tarifas_json");
    }
    for (const t of parsed) {
      if (
        typeof t !== "object" ||
        t === null ||
        typeof t.concepto !== "string" ||
        typeof t.montoCentimos !== "number" ||
        !Number.isInteger(t.montoCentimos) ||
        t.montoCentimos < 0 ||
        t.moneda !== "PEN" ||
        !["por_hora", "por_evento", "por_persona"].includes(t.criterio)
      ) {
        throw new Error("Elemento de tarifa inválido en tarifas_json");
      }
    }
    return parsed as readonly TarifaReferencialDto[];
  }
}
