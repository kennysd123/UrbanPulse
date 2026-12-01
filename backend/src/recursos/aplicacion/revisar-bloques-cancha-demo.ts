import { interpretarFechaPublica } from "../../disponibilidad/aplicacion/consultar-disponibilidad-publica-cancha.js";
import { validarLecturaBloquesCancha } from "../../disponibilidad/aplicacion/consultar-bloques-configurados-cancha.js";
import { evaluarPeriodo, type ExtremoCompleto } from "../../disponibilidad/dominio/periodo-temporal.js";
import { REFERENCIA_FUNCIONAL } from "../../disponibilidad/dominio/referencia-temporal.js";
import { identificadorValido, type UnidadTrabajoRecursosPropios } from "./gestionar-recursos-propios-demo.js";
import { MODALIDAD_POR_CATEGORIA } from "../dominio/recurso-privado-demo.js";

export type PuntoCivil = Readonly<{ fecha: string; minuto: number }>;
export type IntervaloBloque = Readonly<{ inicio: PuntoCivil; fin: PuntoCivil }>;
export type DenegacionPiloto = "solapamiento_configuracion" | "compromiso_pertinente" | "cobertura_insuficiente" | "fuente_incoherente";
export interface PuertoRevisionBloquesPiloto {
  evaluar(recurso: string, fecha: string, revision: string, anteriores: readonly IntervaloBloque[],
    propuestos: readonly IntervaloBloque[]): DenegacionPiloto | undefined;
  guardar(recurso: string, fecha: string, revision: string, bloques: readonly IntervaloBloque[]): string;
}

export function compararPuntos(a: PuntoCivil, b: PuntoCivil): number {
  return a.fecha === b.fecha ? a.minuto - b.minuto : a.fecha < b.fecha ? -1 : 1;
}

export function cruzan(a: IntervaloBloque, b: IntervaloBloque): boolean {
  return compararPuntos(a.inicio, b.fin) < 0 && compararPuntos(b.inicio, a.fin) < 0;
}

function civil({ fecha, hora }: ExtremoCompleto): PuntoCivil {
  return {
    fecha: [String(fecha.anio).padStart(4, "0"), String(fecha.mes).padStart(2, "0"),
      String(fecha.dia).padStart(2, "0")].join("-"),
    minuto: hora.hora * 60 + hora.minuto,
  };
}

function registro(valor: unknown, campos: readonly string[]): valor is Record<string, unknown> {
  return !!valor && typeof valor === "object" && !Array.isArray(valor) &&
    Object.keys(valor).length === campos.length && campos.every(campo => Object.hasOwn(valor, campo));
}

function extremo(valor: unknown): ExtremoCompleto | undefined {
  if (!registro(valor, ["fecha", "hora"]) || typeof valor.fecha !== "string" ||
      typeof valor.hora !== "string" || !/^[0-9]{2}:[0-9]{2}$/.test(valor.hora)) return;
  const fecha = interpretarFechaPublica(valor.fecha);
  const [hora, minuto] = valor.hora.split(":").map(Number);
  if (fecha) return { fecha, hora: { hora, minuto } };
}

function interpretar(cuerpo: unknown) {
  if (!registro(cuerpo, ["fecha", "revisionEsperada", "bloques"]) ||
      typeof cuerpo.fecha !== "string" || typeof cuerpo.revisionEsperada !== "string" ||
      !cuerpo.revisionEsperada.trim() || !Array.isArray(cuerpo.bloques) || !cuerpo.bloques.length) return;
  const fecha = interpretarFechaPublica(cuerpo.fecha);
  if (!fecha) return;
  const bloques: IntervaloBloque[] = [];
  const exactos = new Set<string>();
  for (const bloque of cuerpo.bloques) {
    if (!registro(bloque, ["inicio", "fin"])) return;
    const periodo = evaluarPeriodo({ inicio: extremo(bloque.inicio), fin: extremo(bloque.fin),
      referencia: { estado: "acreditada", zona: REFERENCIA_FUNCIONAL } });
    if (periodo.estado !== "valido") return;
    const inicio = civil(periodo.periodo.inicio);
    const fin = civil(periodo.periodo.fin);
    if (inicio.fecha !== cuerpo.fecha) return;
    const clave = JSON.stringify([inicio, fin]);
    if (exactos.has(clave)) return;
    exactos.add(clave);
    bloques.push({ inicio, fin });
  }
  bloques.sort((a, b) => compararPuntos(a.inicio, b.inicio) || compararPuntos(a.fin, b.fin));
  return { fecha, fechaIso: cuerpo.fecha, revision: cuerpo.revisionEsperada, bloques };
}

export class RevisarBloquesCanchaDemo {
  constructor(private readonly trabajo: UnidadTrabajoRecursosPropios, private readonly piloto: PuertoRevisionBloquesPiloto) {}

  ejecutar(credencial: string | undefined, establecimientoId: string, recursoId: string, cuerpo: unknown) {
    let persistiendo = false;
    try {
      return this.trabajo.ejecutar(true, ctx => {
        const acceso = ctx.identidad.resolverPrincipal(credencial);
        if (acceso.estado === "credencial-invalida") return { estado: "sin-credencial" } as const;
        if (acceso.estado === "fallo-tecnico") return { estado: "lectura_no_acreditada" } as const;
        if (!acceso.principal.roles.includes("propietario")) return { estado: "prohibida" } as const;
        const solicitud = interpretar(cuerpo);
        if (!solicitud || !identificadorValido(establecimientoId) || !identificadorValido(recursoId)) {
          return { estado: "entrada-invalida" } as const;
        }
        const sitio = ctx.buscarEstablecimientoPropio(establecimientoId, acceso.principal.usuarioId);
        const cancha = sitio && ctx.buscar(establecimientoId, recursoId);
        if (!sitio || !cancha) return { estado: "no-encontrado" } as const;
        if (sitio.estado !== "publicado" || sitio.categoria !== "cancha" || !cancha.activo ||
            cancha.modalidad !== MODALIDAD_POR_CATEGORIA.cancha) return { estado: "recurso_no_elegible" } as const;

        const entrada = { recursoId, fecha: solicitud.fecha };
        const vigente = validarLecturaBloquesCancha(entrada, ctx.leerBloquesCancha(entrada));
        if (vigente.tipo === "fallo-tecnico") return { estado: "lectura_no_acreditada" } as const;
        if (vigente.tipo !== "configuracion-registrada") return { estado: "revision_no_determinable" } as const;
        if (solicitud.revision !== vigente.revision) return { estado: "revision_desactualizada" } as const;
        const anteriores = vigente.bloques.map(b => ({ inicio: civil(b.inicio), fin: civil(b.fin) }))
          .sort((a, b) => compararPuntos(a.inicio, b.inicio) || compararPuntos(a.fin, b.fin));
        const base = { establecimientoId, recursoId, fecha: solicitud.fechaIso, referenciaTemporal: REFERENCIA_FUNCIONAL };
        if (JSON.stringify(anteriores) === JSON.stringify(solicitud.bloques)) {
          return { estado: "guardada", dato: { ...base, revisionConfiguracion: vigente.revision, cambioAplicado: false } } as const;
        }
        if (solicitud.bloques.some((b, i, lista) => i > 0 && cruzan(lista[i - 1], b))) {
          return { estado: "solapamiento_configuracion" } as const;
        }
        const denegada = this.piloto.evaluar(recursoId, solicitud.fechaIso, vigente.revision, anteriores, solicitud.bloques);
        if (denegada) return { estado: denegada };
        persistiendo = true;
        const nueva = this.piloto.guardar(recursoId, solicitud.fechaIso, vigente.revision, solicitud.bloques);
        return { estado: "guardada", dato: { ...base, revisionConfiguracion: nueva, cambioAplicado: true } } as const;
      });
    } catch {
      return { estado: persistiendo ? "escritura_no_confirmada" : "lectura_no_acreditada" } as const;
    }
  }
}
