export type NotificacionAgendaCambiada = Readonly<{
  recursoId: string;
  fechas: readonly string[];
}>;

export interface PuertoNotificacionAgendaPublica {
  notificarCambio(cambio: NotificacionAgendaCambiada): void;
}

export function derivarFechasAgendaPublicaR3(fechaInicio: string): readonly string[] {
  return [fechaInicio];
}
