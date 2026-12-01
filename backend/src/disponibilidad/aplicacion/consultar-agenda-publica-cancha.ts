import {
  evaluarDiaPublicoCancha, proyectarMotivos, type PuertoLecturaPublicaCancha,
} from "./consultar-disponibilidad-publica-cancha.js";

export async function consultarAgendaPublicaCancha(
  recursoId: string,
  fecha: string,
  puerto: PuertoLecturaPublicaCancha,
) {
  const dia = await evaluarDiaPublicoCancha(recursoId, fecha, puerto);
  if (dia.tipo !== "consultada") return dia;
  const { agenda } = dia;
  if (!agenda) return { tipo: "fallo-tecnico" } as const;

  const bloques = dia.dato.bloques.map(({ extremos, resultado }) => {
    if (resultado.tipo === "no-determinable") {
      return { ...extremos, estado: "indeterminado", motivos: proyectarMotivos(resultado.motivos) } as const;
    }
    if (resultado.tipo === "compatible-segun-evidencia") return { ...extremos, estado: "libre" } as const;
    const clases = "fundamentos" in resultado ? resultado.fundamentos.map(agenda.atribuir) : [];
    const [primera] = clases;
    if (primera && clases.every(clase => clase === primera)) return { ...extremos, estado: primera };
    return { ...extremos, estado: "impedido", motivo: "uso-incompatible" } as const;
  });

  return { tipo: "consultada", dato: { ...dia.dato, consultadaEn: agenda.consultadaEn, bloques } } as const;
}
