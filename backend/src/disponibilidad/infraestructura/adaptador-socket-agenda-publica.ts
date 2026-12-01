import type { NotificacionAgendaCambiada, PuertoNotificacionAgendaPublica } from "../aplicacion/puerto-notificacion-agenda-publica.js";

export interface EmisorAgendaPublica {
  emitirAgendaCambiada(recursoId: string, fechas: readonly string[]): string;
}

export class AdaptadorSocketAgendaPublica implements PuertoNotificacionAgendaPublica {
  constructor(
    private readonly emisor: EmisorAgendaPublica,
    private readonly registrarFallo: (mensaje: string) => void = (mensaje) => console.error(mensaje),
  ) {}

  notificarCambio(cambio: NotificacionAgendaCambiada): void {
    if (!cambio.fechas.length) return;
    try {
      this.emisor.emitirAgendaCambiada(cambio.recursoId, cambio.fechas);
    } catch {
      this.registrarFallo(`[agenda-tiempo-real] Error al emitir notificación para recurso ${cambio.recursoId}.`);
    }
  }
}
