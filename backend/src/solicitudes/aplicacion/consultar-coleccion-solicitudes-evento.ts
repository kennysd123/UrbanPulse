import type { SolicitudInicialEvento } from "./registrar-solicitud-evento.js";
export type EntradaConsultaColeccionSolicitudesEvento = Readonly<{ limite?: number; desplazamiento?: number }>;
export type ParametrosLecturaColeccion = Readonly<{ limite: number; desplazamiento: number }>;
export type PaginaLeidaSolicitudesEvento = Readonly<{ solicitudes: readonly SolicitudInicialEvento[]; hayMas: boolean }>;
export interface PuertoLecturaColeccionSolicitudesEvento {
  leerPagina(parametros: ParametrosLecturaColeccion): Promise<PaginaLeidaSolicitudesEvento>;
}
export type NavegacionColeccion = ParametrosLecturaColeccion & Readonly<{
  hayMas: boolean; siguienteDesplazamiento: number | null; limiteNavegacionAlcanzado: boolean;
}>;
export type ResultadoConsultaColeccionSolicitudesEvento =
  | Readonly<{ estado: "consultada"; solicitudes: readonly SolicitudInicialEvento[]; navegacion: NavegacionColeccion }>
  | Readonly<{ estado: "parametros-invalidos"; campos: readonly ("limite" | "desplazamiento")[] }>
  | Readonly<{ estado: "lectura-no-acreditada" }>;
export async function consultarColeccionSolicitudesEvento(
  entrada: EntradaConsultaColeccionSolicitudesEvento, lectura: PuertoLecturaColeccionSolicitudesEvento,
): Promise<ResultadoConsultaColeccionSolicitudesEvento> {
  const limite = entrada.limite === undefined ? 20 : entrada.limite;
  const desplazamiento = entrada.desplazamiento === undefined ? 0 : entrada.desplazamiento;
  const campos: ("limite" | "desplazamiento")[] = [];
  if (!Number.isInteger(limite) || limite < 1 || limite > 50) campos.push("limite");
  if (!Number.isInteger(desplazamiento) || desplazamiento < 0 || desplazamiento > 10000) campos.push("desplazamiento");
  if (campos.length) return { estado: "parametros-invalidos", campos };
  try {
    const pagina = await lectura.leerPagina({ limite, desplazamiento });
    const siguiente = desplazamiento + limite;
    return { estado: "consultada", solicitudes: pagina.solicitudes, navegacion: {
      limite, desplazamiento, hayMas: pagina.hayMas,
      siguienteDesplazamiento: pagina.hayMas && siguiente <= 10000 ? siguiente : null,
      limiteNavegacionAlcanzado: pagina.hayMas && siguiente > 10000,
    } };
  } catch { return { estado: "lectura-no-acreditada" }; }
}
