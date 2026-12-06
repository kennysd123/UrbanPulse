import { ErrorFinanciero, MAXIMO_CENTIMOS, centimosPositivos } from "../dominio/dinero.js";

export type Id = string;
export type Sha256 = string;
export type MsUtc = number;
export type Centimos = number;
export type Revision = number;
export type Modo = "total" | "adelanto" | "eleccion";
export type Opcion = "total" | "adelanto";
export type Adelanto = Readonly<{ tipo: "fijo" | "porcentaje_pb"; valor: number }>;

export type Revisiones = Readonly<{
  titular: string;
  politica: Revision;
  configuracion: Revision | null;
  espacio: Revision;
  malla: Sha256;
}>;

export type Titularidad = Readonly<{ propietarioId: Id; revisionTitular: string }>;

export type Evidencia = Readonly<{
  productor: string;
  revision: string;
  huella: Sha256;
  estado: "cubierto" | "excluido";
  desdeMs: MsUtc;
  hastaMs: MsUtc;
}>;

export type Bloque = Readonly<{
  clave: string;
  inicioMs: MsUtc;
  finMs: MsUtc;
  revisionMalla: Revision;
  franja: "diurna" | "nocturna";
  tarifaCentimos: Centimos;
}>;

export type Seleccion = Readonly<{
  establecimientoId: Id;
  recursoId: Id;
  clavesDeBloque: readonly string[];
}>;

export type Oferta = Readonly<{
  establecimientoId: Id;
  recursoId: Id;
  propietarioId: Id;
  revisiones: Revisiones;
  huellaComposicion: Sha256;
  evidencias: readonly Evidencia[];
  bloques: readonly Bloque[];
  unidades: readonly Id[];
  moneda: "PEN";
  modalidad: Modo;
  adelanto: Adelanto | null;
  totalCentimos: Centimos;
  adelantoCentimos: Centimos | null;
}>;

export type InicioHttp = Readonly<Seleccion & { condicionesVersion: Sha256; opcion?: Opcion }>;
export type Sujeto = Readonly<{ autoridad: "M05"; procesoId: Id }>;

export type Instantanea = Readonly<
  Omit<Oferta, "modalidad" | "adelanto"> & {
    procesoId: Id;
    clienteId: Id;
    retencionId: Id;
    condicionesVersion: Sha256;
    inicioUsoMs: MsUtc;
    finUsoMs: MsUtc;
    adquiridaEnMs: MsUtc;
    venceEnMs: MsUtc;
    modoPago: Modo;
    opcionEfectiva: Opcion;
    requeridoCentimos: Centimos;
  }
>;

export type InstantaneaSellada = Readonly<Instantanea & { huella: Sha256 }>;

export type CanonFijacion = Readonly<{
  version: 2;
  perfil: "https";
  claveInterna: Sha256;
  huellaInstantanea: Sha256;
}>;

export type EntradaFijacion = Readonly<{ sujeto: Sujeto; canon: CanonFijacion }>;

export type Referencia = Readonly<{
  obligacionId: Id;
  operacionId: Id;
  receptor: Readonly<{ receptorId: Id; propietarioId: Id }>;
  estado: "pendiente_de_aplicacion";
}>;

declare const corteBrand: unique symbol;
declare const escrituraBrand: unique symbol;
export type Corte = Readonly<{ [corteBrand]: true }>;
export type Escritura = Corte & Readonly<{ [escrituraBrand]: true }>;

export type Canon = Readonly<{ bytes: Uint8Array; sha256: Sha256 }>;

export interface CanonGrasV2 {
  canonHttp(entrada: InicioHttp): Canon;
  canonCondiciones(entrada: Oferta): Canon;
  canonInstantanea(entrada: Instantanea): Canon;
  canonClaveInterna(entrada: Readonly<{ perfil: "https"; procesoId: Id }>): Canon;
  canonFijacion(
    entrada: Readonly<{
      perfil: "https";
      actorId: Id;
      procesoId: Id;
      claveInterna: Sha256;
      huellaInstantanea: Sha256;
    }>,
  ): Canon;
}

export interface LecturaTitularM02<TCorte = Corte> {
  titular(corte: TCorte, establecimientoId: Id): Titularidad | null;
}

export interface LectorProvisionalM05<TEscritura = Escritura> {
  leerProvisional(scope: TEscritura, sujeto: Sujeto): InstantaneaSellada | null;
}

export interface ObligacionInicioM08<
  TCorte = Corte,
  TEscritura extends TCorte = TCorte & Escritura,
> {
  fijarEnInicio(scope: TEscritura, entrada: EntradaFijacion): Referencia;
  recuperarPorSujeto(corte: TCorte, sujeto: Sujeto): Referencia | null;
}

export type ReceptorPersistido = Readonly<{
  receptorId: Id;
  propietarioId: Id;
  emitidoEnMs: MsUtc;
}>;

export type RegistroIdempotenciaM08 = Readonly<{
  huella: Sha256;
  operacionId: Id;
  obligacionId: Id;
  procesoId: Id;
  receptorId: Id;
  propietarioId: Id;
}>;

export type ObligacionPorSujetoM08 = Readonly<{
  obligacionId: Id;
  operacionId: Id;
  procesoId: Id;
  clienteId: Id;
  huellaInstantanea: Sha256;
  receptor: Readonly<{ receptorId: Id; propietarioId: Id }>;
}>;

export type NuevaObligacionInicioM08 = Readonly<{
  obligacionId: Id;
  operacionId: Id;
  procesoId: Id;
  retencionId: Id;
  condicionesVersion: Sha256;
  huellaInstantanea: Sha256;
  clienteId: Id;
  propietarioId: Id;
  receptorId: Id;
  modoPago: Modo;
  opcion: Opcion;
  totalCentimos: Centimos;
  adelantoCentimos: Centimos | null;
  requeridoCentimos: Centimos;
  fijadaEnMs: MsUtc;
  claveInterna: Sha256;
  huellaFijacion: Sha256;
}>;

export interface RepositorioObligacionInicioGras<
  TCorte = Corte,
  TEscritura extends TCorte = TCorte & Escritura,
> {
  verificarCorte(corte: TCorte): void;
  verificarEscritura(scope: TEscritura): void;
  buscarReceptorPorPropietario(corte: TCorte, propietarioId: Id): ReceptorPersistido | null;
  crearReceptor(scope: TEscritura, receptor: ReceptorPersistido): void;
  buscarIdempotencia(
    corte: TCorte,
    clave: Readonly<{ actorId: Id; claveInterna: Sha256 }>,
  ): RegistroIdempotenciaM08 | null;
  porSujeto(corte: TCorte, sujeto: Sujeto): ObligacionPorSujetoM08 | null;
  recuperarPorSujeto(corte: TCorte, sujeto: Sujeto): Referencia | null;
  guardarObligacionFijada(scope: TEscritura, entrada: NuevaObligacionInicioM08): void;
}

export type GeneradorIdsObligacionInicioM08 = Readonly<{
  nuevoReceptorId(): Id;
  nuevaObligacionId(): Id;
  nuevaOperacionId(): Id;
}>;

export type DependenciasObligacionInicioM08<
  TCorte = Corte,
  TEscritura extends TCorte = TCorte & Escritura,
> = Readonly<{
  repo: RepositorioObligacionInicioGras<TCorte, TEscritura>;
  lectorProvisional: LectorProvisionalM05<TEscritura>;
  lecturaTitular: LecturaTitularM02<TCorte>;
  canon: CanonGrasV2;
  generadorIds: GeneradorIdsObligacionInicioM08;
  ahora: () => MsUtc;
}>;

const SHA256_HEX = /^[0-9a-f]{64}$/;

function textoOpaco(valor: unknown): string {
  if (
    typeof valor !== "string" ||
    valor.length === 0 ||
    valor.length > 200 ||
    valor.trim() !== valor ||
    /[\u0000-\u001f\u007f]/u.test(valor)
  ) {
    throw new ErrorFinanciero("invalido");
  }
  return valor;
}

function sha256Valido(valor: unknown): Sha256 {
  if (typeof valor !== "string" || !SHA256_HEX.test(valor)) {
    throw new ErrorFinanciero("invalido");
  }
  return valor;
}

function validarSujeto(sujeto: unknown): Sujeto {
  if (!sujeto || typeof sujeto !== "object") {
    throw new ErrorFinanciero("invalido");
  }
  const s = sujeto as Partial<Sujeto>;
  if (s.autoridad !== "M05") {
    throw new ErrorFinanciero("invalido");
  }
  return { autoridad: "M05", procesoId: textoOpaco(s.procesoId) };
}

function validarEntradaFijacion(entrada: unknown): EntradaFijacion {
  if (!entrada || typeof entrada !== "object") {
    throw new ErrorFinanciero("invalido");
  }
  const e = entrada as Partial<EntradaFijacion>;
  const sujeto = validarSujeto(e.sujeto);
  if (!e.canon || typeof e.canon !== "object") {
    throw new ErrorFinanciero("invalido");
  }
  const c = e.canon as Partial<CanonFijacion>;
  if (c.version !== 2 || c.perfil !== "https") {
    throw new ErrorFinanciero("invalido");
  }
  return {
    sujeto,
    canon: {
      version: 2,
      perfil: "https",
      claveInterna: sha256Valido(c.claveInterna),
      huellaInstantanea: sha256Valido(c.huellaInstantanea),
    },
  };
}

function validarInstantaneaDfM08(inst: InstantaneaSellada): void {
  if (inst.moneda !== "PEN") {
    throw new ErrorFinanciero("invalido");
  }
  if (
    inst.modoPago !== "total" &&
    inst.modoPago !== "adelanto" &&
    inst.modoPago !== "eleccion"
  ) {
    throw new ErrorFinanciero("invalido");
  }
  if (inst.opcionEfectiva !== "total" && inst.opcionEfectiva !== "adelanto") {
    throw new ErrorFinanciero("invalido");
  }
  const total = centimosPositivos(inst.totalCentimos);
  if (total > BigInt(MAXIMO_CENTIMOS)) {
    throw new ErrorFinanciero("invalido");
  }
  const requerido = centimosPositivos(inst.requeridoCentimos);

  if (inst.modoPago === "total") {
    if (
      inst.adelantoCentimos !== null ||
      inst.opcionEfectiva !== "total" ||
      requerido !== total
    ) {
      throw new ErrorFinanciero("invalido");
    }
    return;
  }

  if (inst.adelantoCentimos === null) {
    throw new ErrorFinanciero("invalido");
  }
  const adelanto = centimosPositivos(inst.adelantoCentimos);
  if (adelanto > total) {
    throw new ErrorFinanciero("invalido");
  }
  if (inst.modoPago === "adelanto" && inst.opcionEfectiva !== "adelanto") {
    throw new ErrorFinanciero("invalido");
  }
  const esperado = inst.opcionEfectiva === "total" ? total : adelanto;
  if (requerido !== esperado) {
    throw new ErrorFinanciero("invalido");
  }
}

function sinHuella(sellada: InstantaneaSellada): Instantanea {
  const { huella: _huella, ...instantanea } = sellada;
  return instantanea;
}

/**
 * Crea la fachada de Aplicación M08 participante del Inicio Comercial Gras.
 * No abre ni confirma transacciones SQLite; participa únicamente sobre el ámbito recibido.
 */
export function crearObligacionInicioM08<
  TCorte = Corte,
  TEscritura extends TCorte = TCorte & Escritura,
>(
  deps: DependenciasObligacionInicioM08<TCorte, TEscritura>,
): ObligacionInicioM08<TCorte, TEscritura> {
  const { repo, lectorProvisional, lecturaTitular, canon, generadorIds, ahora } = deps;

  return {
    fijarEnInicio(scope: TEscritura, entrada: EntradaFijacion): Referencia {
      repo.verificarEscritura(scope);
      const { sujeto, canon: canonEntrada } = validarEntradaFijacion(entrada);

      const claveEsperada = canon.canonClaveInterna({
        perfil: "https",
        procesoId: sujeto.procesoId,
      }).sha256;
      if (claveEsperada !== canonEntrada.claveInterna) {
        throw new ErrorFinanciero("invalido");
      }

      const instantanea = lectorProvisional.leerProvisional(scope, sujeto);
      if (!instantanea) {
        throw new ErrorFinanciero("no_encontrado");
      }
      if (instantanea.procesoId !== sujeto.procesoId) {
        throw new ErrorFinanciero("conflicto");
      }

      const clienteId = textoOpaco(instantanea.clienteId);
      const propietarioId = textoOpaco(instantanea.propietarioId);
      const establecimientoId = textoOpaco(instantanea.establecimientoId);
      textoOpaco(instantanea.recursoId);
      const retencionId = textoOpaco(instantanea.retencionId);
      const condicionesVersion = sha256Valido(instantanea.condicionesVersion);
      const huellaLeida = sha256Valido(instantanea.huella);

      const huellaRecalculada = canon.canonInstantanea(sinHuella(instantanea)).sha256;
      if (huellaRecalculada !== huellaLeida || huellaRecalculada !== canonEntrada.huellaInstantanea) {
        throw new ErrorFinanciero("conflicto");
      }

      validarInstantaneaDfM08(instantanea);

      const titularidad = lecturaTitular.titular(scope, establecimientoId);
      if (!titularidad) {
        throw new ErrorFinanciero("no_encontrado");
      }
      if (
        titularidad.propietarioId !== propietarioId ||
        titularidad.revisionTitular !== instantanea.revisiones.titular
      ) {
        throw new ErrorFinanciero("conflicto");
      }

      const huellaFijacion = canon.canonFijacion({
        perfil: "https",
        actorId: clienteId,
        procesoId: sujeto.procesoId,
        claveInterna: canonEntrada.claveInterna,
        huellaInstantanea: canonEntrada.huellaInstantanea,
      }).sha256;

      const previaIdempotencia = repo.buscarIdempotencia(scope, {
        actorId: clienteId,
        claveInterna: canonEntrada.claveInterna,
      });
      if (previaIdempotencia) {
        if (previaIdempotencia.huella !== huellaFijacion) {
          throw new ErrorFinanciero("conflicto");
        }
        return {
          obligacionId: previaIdempotencia.obligacionId,
          operacionId: previaIdempotencia.operacionId,
          receptor: {
            receptorId: previaIdempotencia.receptorId,
            propietarioId: previaIdempotencia.propietarioId,
          },
          estado: "pendiente_de_aplicacion",
        };
      }

      const previaSujeto = repo.porSujeto(scope, sujeto);
      if (previaSujeto) {
        if (
          previaSujeto.clienteId !== clienteId ||
          previaSujeto.huellaInstantanea !== canonEntrada.huellaInstantanea
        ) {
          throw new ErrorFinanciero("conflicto");
        }
        return {
          obligacionId: previaSujeto.obligacionId,
          operacionId: previaSujeto.operacionId,
          receptor: previaSujeto.receptor,
          estado: "pendiente_de_aplicacion",
        };
      }

      const receptorExistente = repo.buscarReceptorPorPropietario(scope, propietarioId);
      const receptor: ReceptorPersistido = receptorExistente ?? {
        receptorId: textoOpaco(generadorIds.nuevoReceptorId()),
        propietarioId,
        emitidoEnMs: ahora(),
      };
      if (!receptorExistente) {
        repo.crearReceptor(scope, receptor);
      }

      const obligacionId = textoOpaco(generadorIds.nuevaObligacionId());
      const operacionId = textoOpaco(generadorIds.nuevaOperacionId());
      const fijadaEnMs = ahora();
      if (!Number.isSafeInteger(fijadaEnMs) || fijadaEnMs < 0) {
        throw new ErrorFinanciero("invalido");
      }

      repo.guardarObligacionFijada(scope, {
        obligacionId,
        operacionId,
        procesoId: sujeto.procesoId,
        retencionId,
        condicionesVersion,
        huellaInstantanea: canonEntrada.huellaInstantanea,
        clienteId,
        propietarioId,
        receptorId: receptor.receptorId,
        modoPago: instantanea.modoPago,
        opcion: instantanea.opcionEfectiva,
        totalCentimos: instantanea.totalCentimos,
        adelantoCentimos: instantanea.adelantoCentimos,
        requeridoCentimos: instantanea.requeridoCentimos,
        fijadaEnMs,
        claveInterna: canonEntrada.claveInterna,
        huellaFijacion,
      });

      return {
        obligacionId,
        operacionId,
        receptor: {
          receptorId: receptor.receptorId,
          propietarioId: receptor.propietarioId,
        },
        estado: "pendiente_de_aplicacion",
      };
    },

    recuperarPorSujeto(corte: TCorte, sujetoEntrada: Sujeto): Referencia | null {
      repo.verificarCorte(corte);
      const sujeto = validarSujeto(sujetoEntrada);
      return repo.recuperarPorSujeto(corte, sujeto);
    },
  };
}
