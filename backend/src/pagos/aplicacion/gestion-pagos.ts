import { ErrorFinanciero, fijarImportes, pendienteTrasAplicar, type Opcion } from "../dominio/dinero.js";
import { decidirTransicion, terminal, type Aplicacion, type Evidencia, type Intento,
  type Obligacion, type Sujeto } from "../dominio/pago.js";
import type {
  AutoridadesPagos, ClaveComando, ConsultaProveedor, Permiso, Principal, ProveedorPagos,
  RepositorioPagos, ResultadoComando, ResultadoEvidencia, ResultadoFijacion,
} from "./puertos.js";

const ROLES: Record<Permiso, readonly Principal["rol"][]> = {
  fijar: ["cliente"], intentar: ["cliente"], consultar: ["cliente", "propietario"],
  acreditar: ["servicio"], aplicar: ["servicio"],
};

function texto(valor: string): string {
  if (typeof valor !== "string" || valor.length === 0 || valor.length > 200 ||
      valor.trim() !== valor || /[\u0000-\u001f\u007f]/u.test(valor)) {
    throw new ErrorFinanciero("invalido");
  }
  return valor;
}

function validarSujeto(sujeto: Sujeto): Sujeto {
  if (sujeto.autoridad !== "M05" && sujeto.autoridad !== "M06") throw new ErrorFinanciero("invalido");
  return { autoridad: sujeto.autoridad, procesoId: texto(sujeto.procesoId) };
}

export class GestionPagos<Credencial> {
  constructor(
    private readonly repo: RepositorioPagos,
    private readonly autoridades: AutoridadesPagos<Credencial>,
    private readonly nuevoId: () => string,
    private readonly ahora: () => number,
    private readonly sha256: (entrada: string) => string,
  ) {}

  fijar(credencial: Credencial, clave: string, entrada: Sujeto, versionEsperada: string,
    opcion: Opcion): ResultadoFijacion {
    const sujeto = validarSujeto(entrada);
    return this.repo.escritura(() => {
      const previo = this.repo.porSujeto(sujeto);
      const actor = this.autorizar(credencial, "fijar", sujeto, previo?.obligacion);
      return this.ejecutar(actor, "fijar", clave,
        [sujeto.autoridad, sujeto.procesoId, texto(versionEsperada), opcion], () => {
          if (previo) throw new ErrorFinanciero("conflicto");
          const contexto = this.autoridades.condiciones(sujeto);
          if (!contexto || contexto.clienteId !== actor.id || !contexto.politica) {
            throw new ErrorFinanciero("no_encontrado");
          }
          if (contexto.version !== versionEsperada) throw new ErrorFinanciero("conflicto");
          const evento = contexto.modalidad === "salon" || contexto.modalidad === "recreo";
          const directa = contexto.modalidad === "gras" || contexto.modalidad === "karaoke";
          if ((!evento && !directa) || evento !== (sujeto.autoridad === "M06") ||
              (evento && !contexto.aceptacionInterna)) throw new ErrorFinanciero("invalido");

          const obligacion: Obligacion = {
            id: this.nuevoId(), sujeto, modalidad: contexto.modalidad, clienteId: actor.id,
            propietarioId: texto(contexto.propietarioId), receptorId: texto(contexto.receptorId),
            recursoId: texto(contexto.recursoId), version: contexto.version,
            ...fijarImportes(contexto.moneda, contexto.totalCentimos, contexto.politica, opcion),
          };
          const operacion = { id: this.nuevoId(), obligacionId: obligacion.id };
          this.repo.fijar({ operacion, obligacion });
          this.historial(actor, operacion.id, "obligacion_fijada");
          return { operacion, obligacion };
        });
    });
  }

  abrirIntento(credencial: Credencial, clave: string, operacionId: string): Intento {
    return this.repo.escritura(() => {
      const { obligacion } = this.operacion(operacionId);
      const actor = this.autorizar(credencial, "intentar", obligacion.sujeto, obligacion);
      return this.ejecutar(actor, "intentar", clave, [operacionId], () => {
        const ultimo = this.repo.ultimoIntento(operacionId);
        if ((ultimo && ultimo.estado !== "rechazado_verificado") || this.repo.tieneIncidencia(operacionId)) {
          throw new ErrorFinanciero("conflicto");
        }
        const intento: Intento = {
          id: this.nuevoId(), operacionId, correlacion: this.nuevoId(), estado: "preparado",
        };
        this.repo.crearIntento(intento);
        this.historial(actor, operacionId, "intento_abierto", null, intento);
        return intento;
      });
    });
  }

  consultar(credencial: Credencial, operacionId: string) {
    return this.repo.lectura(() => {
      const datos = this.operacion(operacionId);
      const { obligacion } = datos;
      this.autorizar(credencial, "consultar", obligacion.sujeto, obligacion);
      const intento = this.repo.ultimoIntento(operacionId);
      const aplicada = this.repo.aplicacion(operacionId);
      return {
        ...datos,
        intento: intento && { id: intento.id, estado: intento.estado },
        aplicacion: aplicada && { id: aplicada.id, importeCentimos: aplicada.importeCentimos },
        estadoObligacion: aplicada ? "satisfecha_para_confirmar" : "pendiente_de_aplicacion",
        saldoPendienteCentimos: aplicada
          ? pendienteTrasAplicar(obligacion.totalCentimos, aplicada.importeCentimos) : null,
      };
    });
  }

  // La credencial de servicio y el puerto se conectan en composición interna.
  // R1 no llama a iniciar ni ofrece entrada pública para evidencia.
  async recuperar(credencial: Credencial, clave: string, intentoId: string,
    proveedor: Pick<ProveedorPagos, "consultar">): Promise<ResultadoEvidencia> {
    const datos = this.repo.lectura(() => {
      const intento = this.intento(intentoId);
      const { obligacion } = this.operacion(intento.operacionId);
      const actor = this.autorizar(credencial, "acreditar", obligacion.sujeto, obligacion);
      const repeticion = this.leerRepeticion<ResultadoEvidencia>(
        { principal: actor, comando: "recuperar", clave: texto(clave) }, this.huella([intento.id]));
      return { intento, obligacion, repeticion, actor };
    });
    if (datos.repeticion) return datos.repeticion;

    const { intento, obligacion } = datos;
    const observado = await proveedor.consultar({
      intentoId, operacionId: intento.operacionId, correlacion: intento.correlacion,
      receptorId: obligacion.receptorId, importeCentimos: obligacion.requeridoCentimos,
      moneda: obligacion.moneda,
    });

    return this.repo.escritura(() => {
      const actor = this.autorizar(credencial, "acreditar", obligacion.sujeto, obligacion);
      if (actor.id !== datos.actor.id) throw new ErrorFinanciero("no_encontrado");
      return this.ejecutar(actor, "recuperar", clave, [intento.id],
        () => this.registrarObservacion(actor, this.intento(intentoId), obligacion, observado));
    });
  }

  acreditar(credencial: Credencial, clave: string, intentoId: string,
    resultado: ConsultaProveedor): ResultadoEvidencia {
    return this.repo.escritura(() => {
      const intento = this.intento(intentoId);
      const { obligacion } = this.operacion(intento.operacionId);
      const actor = this.autorizar(credencial, "acreditar", obligacion.sujeto, obligacion);
      const datos = resultado.tipo === "acreditado" ? camposEvidencia(resultado.evidencia) : [];
      return this.ejecutar(actor, "acreditar", clave, [intentoId, resultado.tipo, ...datos],
        () => this.registrarObservacion(actor, intento, obligacion, resultado));
    });
  }

  aplicar(credencial: Credencial, clave: string, intentoId: string, destinoId: string): Aplicacion {
    return this.repo.escritura(() => {
      const intento = this.intento(intentoId);
      const { obligacion } = this.operacion(intento.operacionId);
      const actor = this.autorizar(credencial, "aplicar", obligacion.sujeto, obligacion);
      texto(destinoId);
      if (!this.autoridades.acreditaDestino(obligacion.sujeto, destinoId)) {
        throw new ErrorFinanciero("no_encontrado");
      }
      return this.ejecutar(actor, "aplicar", clave, [intentoId, destinoId], () => {
        const aplicada = this.repo.aplicacion(intento.operacionId);
        if (aplicada) {
          if (aplicada.intentoId !== intentoId || aplicada.destinoId !== destinoId) {
            throw new ErrorFinanciero("conflicto");
          }
          return aplicada;
        }
        if (intento.estado !== "aprobado_verificado") throw new ErrorFinanciero("no_verificado");
        if (this.repo.tieneIncidencia(intento.operacionId)) throw new ErrorFinanciero("conflicto");
        const aplicacion = {
          id: this.nuevoId(), obligacionId: obligacion.id, operacionId: intento.operacionId,
          intentoId, destinoId, importeCentimos: obligacion.requeridoCentimos,
        };
        this.repo.aplicar(aplicacion);
        this.historial(actor, intento.operacionId, "pago_aplicado", intento, intento);
        return aplicacion;
      });
    });
  }

  private registrarObservacion(actor: Principal, intento: Intento, obligacion: Obligacion,
    observado: ConsultaProveedor): ResultadoEvidencia {
    if (observado.tipo === "acreditado") {
      return this.registrarEvidencia(actor, intento, obligacion, observado.evidencia);
    }
    if (observado.tipo !== "incierto" && observado.tipo !== "indisponible") {
      throw new ErrorFinanciero("no_verificado");
    }
    if (terminal(intento.estado)) return { estado: intento.estado, incidencia: false };
    return this.registrarEstado(actor, intento, "incierto", observado.tipo);
  }

  private registrarEvidencia(actor: Principal, intento: Intento, obligacion: Obligacion,
    evidencia: Evidencia): ResultadoEvidencia {
    texto(evidencia.proveedor);
    texto(evidencia.entorno);
    texto(evidencia.pagoId);
    if (evidencia.eventoId !== null) texto(evidencia.eventoId);
    if (evidencia.operacionId !== intento.operacionId || evidencia.correlacion !== intento.correlacion ||
        evidencia.receptorId !== obligacion.receptorId || evidencia.moneda !== obligacion.moneda ||
        evidencia.importeCentimos !== obligacion.requeridoCentimos ||
        !["pendiente", "aprobado_verificado", "rechazado_verificado"].includes(evidencia.estado)) {
      throw new ErrorFinanciero("no_verificado");
    }
    const huella = this.huella(camposEvidencia(evidencia));
    const anterior = this.repo.evidenciaDeEvento(evidencia);
    if (anterior) {
      if (anterior.huella !== huella) throw new ErrorFinanciero("conflicto");
      return anterior.resultado;
    }

    // Un segundo pago sobre el mismo intento o una referencia de otro intento
    // queda trazable como incidencia, sin reasignar la referencia original.
    let resultado: ResultadoEvidencia;
    if (!this.repo.vincularPago(intento, evidencia)) {
      resultado = { estado: intento.estado, incidencia: true };
      this.historial(actor, intento.operacionId, "referencia_externa_en_conflicto", intento, intento);
    } else {
      resultado = this.registrarEstado(actor, intento, evidencia.estado, "evidencia_acreditada");
    }
    this.repo.registrarEvidencia(intento, evidencia, huella, resultado);
    return resultado;
  }

  private registrarEstado(actor: Principal, intento: Intento,
    observado: Intento["estado"], causa: string): ResultadoEvidencia {
    const decision = decidirTransicion(intento.estado, observado);
    const estado = decision === "actualizar" ? observado : intento.estado;
    if (decision === "actualizar") this.repo.cambiarIntento(intento.id, estado);
    this.historial(actor, intento.operacionId,
      decision === "incidencia" ? "observacion_tardia_incompatible" : causa, intento, { ...intento, estado });
    return { estado, incidencia: decision === "incidencia" };
  }

  private autorizar(credencial: Credencial, accion: Permiso, sujeto: Sujeto,
    obligacion?: Obligacion): Principal {
    const actor = this.autoridades.identificar(credencial);
    if (!actor || !ROLES[accion].includes(actor.rol) ||
        (actor.rol === "cliente" && obligacion && actor.id !== obligacion.clienteId) ||
        (actor.rol === "propietario" && actor.id !== obligacion?.propietarioId) ||
        !this.autoridades.permite(actor, accion, sujeto, obligacion)) {
      throw new ErrorFinanciero("no_encontrado");
    }
    return actor;
  }

  private operacion(id: string): ResultadoFijacion {
    const datos = this.repo.porOperacion(texto(id));
    if (!datos) throw new ErrorFinanciero("no_encontrado");
    return datos;
  }

  private intento(id: string): Intento {
    const intento = this.repo.intento(texto(id));
    if (!intento) throw new ErrorFinanciero("no_encontrado");
    return intento;
  }

  private ejecutar<T extends ResultadoComando>(principal: Principal, comando: string, clave: string,
    entrada: readonly unknown[], efecto: () => T): T {
    const registro = { principal, comando, clave: texto(clave) };
    const huella = this.huella(entrada);
    const repeticion = this.leerRepeticion<T>(registro, huella);
    if (repeticion) return repeticion;
    const resultado = efecto();
    this.repo.registrarComando(registro, { huella, resultado });
    return resultado;
  }

  private leerRepeticion<T extends ResultadoComando>(registro: ClaveComando, huella: string): T | null {
    const anterior = this.repo.repeticion(registro);
    if (!anterior) return null;
    if (anterior.huella !== huella) throw new ErrorFinanciero("conflicto");
    // El nombre del comando forma parte de la clave y determina su único tipo de resultado.
    return anterior.resultado as T;
  }

  private huella(entrada: readonly unknown[]): string {
    return this.sha256(JSON.stringify([1, ...entrada]));
  }

  private historial(actor: Principal, operacionId: string, causa: string,
    anterior: Intento | null = null, siguiente: Intento | null = null): void {
    this.repo.registrarHistorial({
      operacionId, intentoId: siguiente?.id ?? anterior?.id ?? null, actor,
      momento: this.ahora(), causa, anterior: anterior?.estado ?? null, siguiente: siguiente?.estado ?? null,
    });
  }
}

function camposEvidencia(e: Evidencia): readonly unknown[] {
  return [e.proveedor, e.entorno, e.receptorId, e.eventoId, e.pagoId, e.operacionId,
    e.correlacion, e.estado, e.importeCentimos, e.moneda];
}
