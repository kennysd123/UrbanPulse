import type { AdelantoConfigGras, ModalidadPagoGras } from "../../establecimientos";

export type UX02BloqueEstado =
  | "libre"
  | "reservado"
  | "bloqueado"
  | "no_disponible"
  | "por_verificar";

export type UX02BloqueMotivo = "en_proceso" | "ocupado" | "fuera_de_ventana";

export type UX02BloqueHorarioTarifa = {
  bloqueId: string;
  inicio: { fecha: string; hora: string };
  fin: { fecha: string; hora: string };
  estado: UX02BloqueEstado;
  motivo?: UX02BloqueMotivo;
  franja: "diurna" | "nocturna" | null;
  tarifaCentimos: number | null;
};

export type UX02CondicionesPago = {
  modalidadPago: ModalidadPagoGras;
  adelanto: AdelantoConfigGras | null;
};

export type UX02HorariosTarifas =
  | {
      establecimientoId: string;
      recursoId: string;
      fecha: string;
      referenciaTemporal: "America/Lima";
      consultadaEn: string;
      estadoConfiguracion: "generada";
      moneda: "PEN";
      condicionesPago: UX02CondicionesPago | null;
      bloques: UX02BloqueHorarioTarifa[];
    }
  | {
      establecimientoId: string;
      recursoId: string;
      fecha: string;
      referenciaTemporal: "America/Lima";
      consultadaEn: string;
      estadoConfiguracion: "cerrada";
      moneda: "PEN";
      condicionesPago: UX02CondicionesPago | null;
      bloques: [];
    }
  | {
      establecimientoId: string;
      recursoId: string;
      fecha: string;
      referenciaTemporal: "America/Lima";
      consultadaEn: string;
      estadoConfiguracion: "indeterminada";
      motivoConfiguracion: string;
      moneda: "PEN";
      condicionesPago: UX02CondicionesPago | null;
      bloques: [];
    };
