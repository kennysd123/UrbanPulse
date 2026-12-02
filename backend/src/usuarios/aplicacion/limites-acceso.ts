export interface LimitesAcceso {
  ventanaMs: number;
  porRed: number;
  porCorreo: number;
  global: number;
  simultaneas: number;
}

export class LimitadorAcceso {
  private inicioVentana: number;
  private total = 0;
  private activas = 0;
  private readonly redes = new Map<string, number>();
  private readonly correos = new Map<string, number>();

  constructor(private readonly limites: LimitesAcceso, private readonly ahora: () => number = Date.now) {
    for (const valor of Object.values(limites)) {
      if (!Number.isSafeInteger(valor) || valor <= 0) throw new Error("Límite de acceso inválido");
    }
    this.inicioVentana = ahora();
  }

  admitir(red: string, correo: string): { liberar: () => void } | { reintentarEn: number } {
    const ahora = this.ahora();
    if (ahora - this.inicioVentana >= this.limites.ventanaMs) {
      this.inicioVentana = ahora;
      this.total = 0;
      this.redes.clear();
      this.correos.clear();
    }
    const usosRed = this.redes.get(red) ?? 0;
    const usosCorreo = this.correos.get(correo) ?? 0;
    if (this.total >= this.limites.global || usosRed >= this.limites.porRed
      || usosCorreo >= this.limites.porCorreo) {
      return { reintentarEn: Math.max(1, Math.ceil((this.inicioVentana + this.limites.ventanaMs - ahora) / 1000)) };
    }
    if (this.activas >= this.limites.simultaneas) return { reintentarEn: 1 };

    this.total++;
    this.activas++;
    this.redes.set(red, usosRed + 1);
    this.correos.set(correo, usosCorreo + 1);
    return { liberar: () => { this.activas--; } };
  }
}
