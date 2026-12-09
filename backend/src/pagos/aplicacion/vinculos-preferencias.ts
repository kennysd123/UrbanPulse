import { ErrorFinanciero } from "../dominio/dinero.js";
import type { Corte, Escritura } from "./obligacion-inicio-gras.js";
import type { AmbitoContinuidad } from "./continuidad-gras.js";
import type { AmbienteVinculo, Vinculo } from "./preferencias.js";

// Clasificación del ambiente hecha por Infraestructura a partir de la respuesta del canje.
// sandbox_explicito exige live_mode=false booleano. Ausencia, null u otro tipo nunca prueban sandbox.
export type AmbienteObservado = "sandbox_explicito" | "produccion" | "ausente" | "invalido";
// Estructura del token observada por Infraestructura (nunca el token). TEST- no es evidencia suficiente por sí solo.
export type EstructuraToken = Readonly<{ tipo: "TEST" | "APP_USR" | "otro"; app: string | null; usuario: string | null }>;
export type CredencialObservada = Readonly<{ secretoRef: string; vendedor: string; venceMs: number;
  alcances: readonly string[]; ambiente: AmbienteObservado; pruebaSolicitada: boolean; estructura: EstructuraToken;
  clavePublica?: string | null }>;

// La public_key solo se custodia si es de prueba y no contradice la credencial (DH-MP-04 no autorizada).
// Ausente o incoherente: null; el pago con tarjeta queda no disponible para ese vínculo.
export function clavePublicaCoherente(c: CredencialObservada): string | null {
  const k = c.clavePublica ?? null;
  return k !== null && k.startsWith("TEST-") && c.estructura.tipo !== "APP_USR" ? k : null;
}
// Perfil autenticado (/users/me) de la credencial delegada.
export type PerfilObservado = Readonly<{ id: string; sitio: string; pruebas: boolean }>;
export type AutorizacionPendiente = Readonly<{ estadoHash: string; actor: string; receptor: string;
  propietario: string; app: string; redirectUri: string; verificadorRef: string; vence: number;
  proposito: "vinculo-mp" }>;

export interface PuertoOAuth {
  // Genera state y verifier aleatorios, custodia el verifier y devuelve solo su referencia.
  preparar(): Readonly<{ estado: string; estadoHash: string; verificadorRef: string; desafio: string }>;
  hashEstado(estado: string): string;
  urlAutorizacion(p: Readonly<{ app: string; estado: string; desafio: string; redirectUri: string; prueba: boolean }>): string;
  canjear(p: Readonly<{ codigo: string; verificadorRef: string; redirectUri: string; prueba: boolean }>,
    ahora: number): Promise<CredencialObservada>;
  renovar(p: Readonly<{ secretoRef: string; prueba: boolean }>, ahora: number): Promise<CredencialObservada>;
  // Consulta autenticada de identidad con la credencial custodiada (DH-MP-03 nivel 1).
  perfil(secretoRef: string): Promise<PerfilObservado>;
  descartar(referencia: string): void;
}
// Custodia durable: la autorización sobrevive a reinicios hasta su vencimiento. El consumo es de un
// solo uso dentro de la escritura: dos callbacks concurrentes nunca obtienen la misma autorización.
export interface AlmacenAutorizaciones {
  emitir(scope: Escritura, a: AutorizacionPendiente): void;
  consumir(scope: Escritura, estadoHash: string, ahora: number): AutorizacionPendiente | null;
}
export interface RegistroVinculos {
  vincular(scope: Escritura, v: Omit<Vinculo, "version">, extra: Readonly<{ alcances: string; creado: number }>,
    anterior?: number): Vinculo;
  cambiar(scope: Escritura, v: Vinculo, estado: "activo" | "renovando" | "revocado" | "suspendido"): void;
  vigente(corte: Corte, receptor: string): (Vinculo & Readonly<{ estado: string }>) | null;
  receptorDe(corte: Corte, propietario: string): string | null;
  // Receptor M08 del propietario. Se crea al primer vínculo si aún no existe ninguna operación.
  asegurarReceptor(scope: Escritura, propietario: string, nuevo: string, ahora: number): string;
  porVencer(corte: Corte, hasta: number, limite: number): readonly Vinculo[];
  enRenovacion(corte: Corte, limite: number): readonly Vinculo[];
}
// Identificación del propietario autenticado (M01 rol vigente y M02 titularidad), sin receptor.
export type IdentificarPropietario<A> = (corte: Corte, actor: A) => string | null;
export type EstadoVinculo = Readonly<{ estado: "sin_vinculo" | "activo" | "renovando" | "suspendido";
  version: number | null; venceEnMs: number | null; cuenta: string | null }>;
// Lectura de titularidad provista por la composición (M01/M02). M08 no modifica roles.
export type AutorizarPropietario<A> = (corte: Corte, actor: A, receptor: string) => Readonly<{ actorId: string; propietario: string }> | null;

export type ConfiguracionVinculos = Readonly<{
  app: string; redirectUri: string; integradorId: string; alcancesRequeridos: readonly string[];
  ttlEstadoMs: number; prueba: true;
  // Criterio para live_mode=false explícito: cerrado por defecto.
  criterioAmbienteAprobado: boolean;
  // DH-MP-03 nivel 1: campaña sandbox autorizada. Con live_mode ausente admite solo la identidad
  // sintética exacta fijada por propietario. null o ausente: cerrado (por defecto).
  campanaIdentidad?: CampanaIdentidad | null;
}>;
export type CampanaIdentidad = Readonly<{ vendedores: Readonly<Record<string, string>>; sitio: "MPE" }>;

export type ResultadoVinculo =
  | Readonly<{ resultado: "habilitado"; version: number }>
  | Readonly<{ resultado: "rechazado" | "bloqueado" | "incierto"; motivo: string }>;

export class VinculosPreferencias<A> {
  // Renovaciones en curso en esta instancia (monolito de instancia única, ADR-001).
  private readonly enCurso = new Set<string>();

  constructor(private readonly tx: AmbitoContinuidad, private readonly registro: RegistroVinculos,
    private readonly almacen: AlmacenAutorizaciones, private readonly oauth: PuertoOAuth,
    private readonly propietario: AutorizarPropietario<A>, private readonly config: ConfiguracionVinculos,
    private readonly opciones: Readonly<{ identificar?: IdentificarPropietario<A>; nuevoReceptor?: () => string }> = {}) {
    if (!config.app || !/^https:\/\//.test(config.redirectUri) || !config.integradorId ||
        !Number.isSafeInteger(config.ttlEstadoMs) || config.ttlEstadoMs <= 0 || config.prueba !== true) {
      throw new ErrorFinanciero("invalido");
    }
  }

  // State, verifier cifrado y autorización se custodian en la misma escritura.
  iniciar(actor: A, receptor: string): Readonly<{ url: string; vence: number }> {
    return this.tx.enEscritura((scope, ahora) => this.emitir(scope, ahora, actor, receptor));
  }

  private emitir(scope: Escritura, ahora: number, actor: A, receptor: string) {
    const titular = this.propietario(scope, actor, receptor);
    if (!titular) throw new ErrorFinanciero("no_encontrado");
    if (this.registro.vigente(scope, receptor)) throw new ErrorFinanciero("conflicto");
    const p = this.oauth.preparar();
    const vence = ahora + this.config.ttlEstadoMs;
    this.almacen.emitir(scope, { estadoHash: p.estadoHash, actor: titular.actorId, receptor,
      propietario: titular.propietario, app: this.config.app, redirectUri: this.config.redirectUri,
      verificadorRef: p.verificadorRef, vence, proposito: "vinculo-mp" });
    return { url: this.oauth.urlAutorizacion({ app: this.config.app, estado: p.estado, desafio: p.desafio,
      redirectUri: this.config.redirectUri, prueba: this.config.prueba }), vence };
  }

  private identificar(corte: Corte, actor: A): string {
    const propietario = this.opciones.identificar?.(corte, actor);
    if (!propietario) throw new ErrorFinanciero("no_encontrado");
    return propietario;
  }

  // Variante del propietario autenticado: resuelve o crea su receptor M08 en la misma escritura.
  iniciarPropio(actor: A): Readonly<{ url: string; vence: number }> {
    const nuevo = this.opciones.nuevoReceptor;
    if (!nuevo) throw new ErrorFinanciero("indisponible");
    return this.tx.enEscritura((scope, ahora) => {
      const receptor = this.registro.asegurarReceptor(scope, this.identificar(scope, actor), nuevo(), ahora);
      return this.emitir(scope, ahora, actor, receptor);
    });
  }

  estadoPropio(actor: A): EstadoVinculo {
    return this.tx.enLectura(corte => {
      const receptor = this.registro.receptorDe(corte, this.identificar(corte, actor));
      if (receptor && !this.propietario(corte, actor, receptor)) throw new ErrorFinanciero("no_encontrado");
      const v = receptor ? this.registro.vigente(corte, receptor) : null;
      if (!v) return { estado: "sin_vinculo", version: null, venceEnMs: null, cuenta: null };
      return { estado: v.estado as EstadoVinculo["estado"], version: v.version, venceEnMs: v.vence,
        cuenta: "…" + v.vendedor.slice(-4) };
    });
  }

  revocarPropio(actor: A): void {
    const receptor = this.tx.enLectura(corte => this.registro.receptorDe(corte, this.identificar(corte, actor)));
    if (receptor) this.revocar(actor, receptor);
  }

  // El state se consume antes de cualquier otra comprobación: un fallo obliga a nuevo consentimiento.
  async completar(actor: A, entrada: Readonly<{ estado: string; codigo: string; redirectUri: string }>):
      Promise<ResultadoVinculo> {
    const previo = this.tx.enEscritura((corte, ahora) => {
      const a = this.almacen.consumir(corte, this.oauth.hashEstado(entrada.estado), ahora);
      if (!a) return { motivo: "estado_invalido" } as const;
      const fallo = (motivo: string) => { this.oauth.descartar(a.verificadorRef); return { motivo } as const; };
      // Igualdad exacta de cadenas: sin normalizar barra final, mayúsculas ni parámetros.
      if (entrada.redirectUri !== this.config.redirectUri || a.redirectUri !== this.config.redirectUri) {
        return fallo("redirect_discordante");
      }
      if (!(ahora < a.vence) || a.app !== this.config.app || a.proposito !== "vinculo-mp") return fallo("estado_invalido");
      const titular = this.propietario(corte, actor, a.receptor);
      if (!titular || titular.actorId !== a.actor || titular.propietario !== a.propietario) return fallo("estado_invalido");
      if (!/^[A-Za-z0-9\-_.]{1,512}$/.test(entrada.codigo)) return fallo("codigo_invalido");
      return { a } as const;
    });
    if ("motivo" in previo) return { resultado: "rechazado", motivo: previo.motivo };
    const a = previo.a;

    let cred: CredencialObservada;
    try {
      cred = await this.oauth.canjear({ codigo: entrada.codigo, verificadorRef: a.verificadorRef,
        redirectUri: a.redirectUri, prueba: this.config.prueba }, this.tx.enLectura((_c, ahora) => ahora));
    } catch {
      return { resultado: "incierto", motivo: "canje_incierto" };
    } finally {
      this.oauth.descartar(a.verificadorRef);
    }
    const evaluacion = await this.acreditar(cred, a.propietario, null, null);
    if ("falla" in evaluacion) {
      this.oauth.descartar(cred.secretoRef);
      return evaluacion.falla;
    }
    const ambiente = evaluacion.ambiente;
    try {
      const v = this.tx.enEscritura((scope, ahora) => {
        const titular = this.propietario(scope, actor, a.receptor);
        if (!titular || titular.actorId !== a.actor || titular.propietario !== a.propietario) {
          throw new ErrorFinanciero("no_encontrado");
        }
        if (!(cred.venceMs > ahora) || this.registro.vigente(scope, a.receptor)) throw new ErrorFinanciero("conflicto");
        return this.registro.vincular(scope, { receptor: a.receptor, propietario: a.propietario, app: a.app,
          vendedor: cred.vendedor, secretoRef: cred.secretoRef, vence: cred.venceMs, ambiente,
          clavePublica: clavePublicaCoherente(cred) },
        { alcances: [...cred.alcances].sort().join(" "), creado: ahora });
      });
      return { resultado: "habilitado", version: v.version };
    } catch {
      this.oauth.descartar(cred.secretoRef);
      return { resultado: "rechazado", motivo: "vinculo_no_registrado" };
    }
  }

  // OAUTH-03 con adenda DH-MP-03. live_mode=true se rechaza siempre; null, texto u otro tipo bloquean.
  // false explícito exige el criterio de ambiente. Ausente solo se admite en el nivel 1 (identidad
  // sintética) con campaña autorizada, test_token, aplicación, identidad exacta y /users/me conformes.
  // El ambiente del vínculo no cambia entre generaciones: una discrepancia suspende.
  private async acreditar(cred: CredencialObservada, propietario: string, vendedorEsperado: string | null,
      ambientePrevio: AmbienteVinculo | null): Promise<Readonly<{ falla: ResultadoVinculo }> | Readonly<{ ambiente: AmbienteVinculo }>> {
    const falla = (resultado: "rechazado" | "bloqueado" | "incierto", motivo: string) => ({ falla: { resultado, motivo } });
    if (cred.ambiente === "produccion") return falla("rechazado", "ambiente_produccion");
    const campana = this.config.campanaIdentidad ?? null;
    let ambiente: AmbienteVinculo;
    if (cred.ambiente === "sandbox_explicito") {
      if (!this.config.criterioAmbienteAprobado) return falla("bloqueado", "criterio_ambiente_pendiente");
      ambiente = "sandbox_explicito";
    } else if (cred.ambiente === "ausente" && campana !== null) {
      ambiente = "identidad_sintetica";
    } else return falla("bloqueado", "ambiente_no_acreditado");
    if (ambientePrevio !== null && ambientePrevio !== ambiente) return falla("bloqueado", "ambiente_discordante");
    if (!cred.vendedor || cred.vendedor === this.config.integradorId) return falla("rechazado", "colision_roles");
    if (vendedorEsperado !== null && cred.vendedor !== vendedorEsperado) return falla("rechazado", "sujeto_discordante");
    if (this.config.alcancesRequeridos.some(x => !cred.alcances.includes(x))) return falla("rechazado", "alcance_insuficiente");
    if (ambiente === "identidad_sintetica") {
      if (!cred.pruebaSolicitada) return falla("bloqueado", "identidad_no_acreditada");
      const e = cred.estructura;
      if (e.app === null || e.usuario === null) return falla("bloqueado", "identidad_no_verificable");
      if (e.app !== this.config.app || e.usuario !== cred.vendedor) return falla("rechazado", "identidad_contradictoria");
      // Identidad exacta autorizada para el propietario: rechaza cuentas reales, desconocidas o cruzadas.
      if (campana!.vendedores[propietario] !== cred.vendedor) return falla("rechazado", "identidad_no_autorizada");
      let perfil: PerfilObservado;
      try { perfil = await this.oauth.perfil(cred.secretoRef); }
      catch { return falla("incierto", "identidad_incierta"); }
      if (perfil.id !== cred.vendedor) return falla("rechazado", "identidad_contradictoria");
      if (!perfil.pruebas || perfil.sitio !== campana!.sitio) return falla("rechazado", "identidad_no_sintetica");
    }
    return { ambiente };
  }

  // Exclusión por vínculo mediante la transición activo→renovando. Cualquier duda suspende el uso.
  async renovar(receptor: string): Promise<ResultadoVinculo> {
    if (this.enCurso.has(receptor)) return { resultado: "bloqueado", motivo: "renovacion_en_curso" };
    this.enCurso.add(receptor);
    try { return await this.renovarExclusivo(receptor); }
    finally { this.enCurso.delete(receptor); }
  }

  private async renovarExclusivo(receptor: string): Promise<ResultadoVinculo> {
    const v = this.tx.enEscritura((scope) => {
      const actual = this.registro.vigente(scope, receptor);
      if (!actual || actual.estado !== "activo") throw new ErrorFinanciero("conflicto");
      this.registro.cambiar(scope, actual, "renovando");
      return actual;
    });
    const suspender = (motivo: string): ResultadoVinculo => {
      // Una revocación concurrente ya dejó el vínculo en estado terminal: se conserva.
      try { this.tx.enEscritura(scope => this.registro.cambiar(scope, v, "suspendido")); } catch { /* terminal */ }
      return { resultado: "bloqueado", motivo };
    };
    let cred: CredencialObservada;
    try { cred = await this.oauth.renovar({ secretoRef: v.secretoRef, prueba: this.config.prueba },
      this.tx.enLectura((_c, ahora) => ahora)); }
    catch (e) {
      // Solo un 429 prueba que el proveedor no procesó el refresh: el vínculo vuelve a activo.
      // Cualquier otra duda (503, timeout, red, formato) suspende el uso.
      if (e && typeof e === "object" && (e as { motivo?: unknown }).motivo === "limite" &&
          (e as { estado?: unknown }).estado === 429) {
        try { this.tx.enEscritura(scope => this.registro.cambiar(scope, v, "activo")); }
        catch { return { resultado: "bloqueado", motivo: "renovacion_incierta" }; }
        return { resultado: "bloqueado", motivo: "renovacion_aplazada" };
      }
      return suspender("renovacion_incierta");
    }
    const evaluacion = await this.acreditar(cred, v.propietario, v.vendedor, v.ambiente ?? "sandbox_explicito");
    if ("falla" in evaluacion) {
      this.oauth.descartar(cred.secretoRef);
      return suspender("motivo" in evaluacion.falla ? evaluacion.falla.motivo : "renovacion_rechazada");
    }
    try {
      const nuevo = this.tx.enEscritura((scope, ahora) => {
        if (!(cred.venceMs > ahora)) throw new ErrorFinanciero("conflicto");
        return this.registro.vincular(scope, { receptor, propietario: v.propietario, app: v.app, vendedor: v.vendedor,
          secretoRef: cred.secretoRef, vence: cred.venceMs, ambiente: evaluacion.ambiente,
          clavePublica: clavePublicaCoherente(cred) }, { alcances: [...cred.alcances].sort().join(" "), creado: ahora },
        v.version);
      });
      // La generación sustituida ya no da acceso: su material delegado se descarta.
      this.oauth.descartar(v.secretoRef);
      return { resultado: "habilitado", version: nuevo.version };
    } catch {
      this.oauth.descartar(cred.secretoRef);
      return suspender("renovacion_no_registrada");
    }
  }

  // Revocación local: suspende emisión y conserva el historial. La desvinculación remota es aparte.
  revocar(actor: A, receptor: string): void {
    const revocado = this.tx.enEscritura(scope => {
      if (!this.propietario(scope, actor, receptor)) throw new ErrorFinanciero("no_encontrado");
      const actual = this.registro.vigente(scope, receptor);
      if (actual) this.registro.cambiar(scope, actual, "revocado");
      return actual;
    });
    // Tras confirmar la revocación: una caída aquí la recupera la depuración de la custodia.
    if (revocado) this.oauth.descartar(revocado.secretoRef);
  }

  // Renovación anticipada de vínculos activos próximos a vencer. Cada uno conserva su exclusión.
  async renovarProximos(margenMs: number, limite = 10): Promise<ResultadoVinculo[]> {
    const lote = this.tx.enLectura((corte, ahora) => this.registro.porVencer(corte, ahora + margenMs, limite));
    const resultados: ResultadoVinculo[] = [];
    for (const v of lote) resultados.push(await this.renovar(v.receptor));
    return resultados;
  }

  // Tras un reinicio, un vínculo en renovación sin proceso vivo pudo perder el material nuevo. No se
  // reintenta con el anterior, que el proveedor pudo invalidar: se suspende y exige nuevo consentimiento.
  recuperarRenovaciones(limite = 50): number {
    return this.tx.enEscritura(scope => {
      let suspendidos = 0;
      for (const v of this.registro.enRenovacion(scope, limite)) {
        if (this.enCurso.has(v.receptor)) continue;
        this.registro.cambiar(scope, v, "suspendido");
        suspendidos++;
      }
      return suspendidos;
    });
  }
}
