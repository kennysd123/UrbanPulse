# Contrato exacto de bootstrap R4 · Backend First

Aplicable a A1–A4 bajo DF-A01–DF-A10 y las decisiones R4. Los puertos pertenecen a Aplicación. Los nombres de tipos de este documento son normativos para los intercambios; dentro del carril se pueden reutilizar tipos compatibles. A4 inyecta una sola implementación de canonización al componer. Los dobles se contrastan con la [referencia común](canon-v2-referencia.md) y sus [vectores](canon-v2-vectores.json) (copia portátil candidata en `backend/test/fixtures/canon-v2-vectores.json`, sin materializar aún). Los tipos de scope se construyen fuera de Dominio; no se intercambian conexiones SQLite en los contratos de Aplicación.

```ts
export type Id = string;
export type Sha256 = string;
export type MsUtc = number;
export type Centimos = number;
export type FechaCivil = string;
export type Revision = number;
export type Modo = "total" | "adelanto" | "eleccion";
export type Opcion = "total" | "adelanto";
export type Adelanto = Readonly<{ tipo: "fijo" | "porcentaje_pb"; valor: number }>;
export type Actor = Readonly<{ id: Id; rol: "cliente" | "propietario" | "administrador" }>;
export type Vigencia = Readonly<{ desdeMs: MsUtc; hastaMs: MsUtc | null }>;
export type Franja = Readonly<{
  tipo: "diurna" | "nocturna"; inicioHora: string; finHora: string;
  cruceMedianoche: boolean; tarifaCentimos: Centimos;
}>;
export type PoliticaPut = Readonly<{
  revisionEsperada: Revision | null; vigenteDesde: string; modalidadPago: Modo;
  adelanto: Adelanto | null; franjas: readonly Franja[];
}>;
export type ConfiguracionPut = Readonly<{
  revisionEsperada: Revision | null; vigenteDesde: string; modalidadPago: Modo | null;
  adelanto: Adelanto | null; franjas: readonly Franja[] | null;
}>;
export type Revisiones = Readonly<{
  titular: string; politica: Revision; configuracion: Revision | null;
  espacio: Revision; malla: Sha256;
}>;
export type Titularidad = Readonly<{ propietarioId: Id; revisionTitular: string }>;
export type Evidencia = Readonly<{
  productor: string; revision: string; huella: Sha256; estado: "cubierto" | "excluido";
  desdeMs: MsUtc; hastaMs: MsUtc;
}>;
export type Bloque = Readonly<{
  clave: string; inicioMs: MsUtc; finMs: MsUtc; revisionMalla: Revision;
  franja: "diurna" | "nocturna"; tarifaCentimos: Centimos;
}>;
export type Seleccion = Readonly<{
  establecimientoId: Id; recursoId: Id; clavesDeBloque: readonly string[];
}>;
export type ConsultaCondiciones = Readonly<{
  recursoId: Id; fecha: FechaCivil; clavesDeBloque: readonly string[]; opcion?: Opcion;
}>;
export type Oferta = Readonly<{
  establecimientoId: Id; recursoId: Id; propietarioId: Id; revisiones: Revisiones;
  huellaComposicion: Sha256; evidencias: readonly Evidencia[]; bloques: readonly Bloque[];
  unidades: readonly Id[]; moneda: "PEN"; modalidad: Modo; adelanto: Adelanto | null;
  totalCentimos: Centimos; adelantoCentimos: Centimos | null;
}>;
export type Condiciones =
  | Readonly<{ cobertura: "Libre"; oferta: Oferta; condicionesVersion: Sha256;
      opcionEfectiva: Opcion | null; requeridoCentimos: Centimos | null }>
  | Readonly<{ cobertura: "No disponible" | "Por verificar"; recursoId: Id }>;
export type InicioHttp = Readonly<Seleccion & { condicionesVersion: Sha256; opcion?: Opcion }>;
export type Sujeto = Readonly<{ autoridad: "M05"; procesoId: Id }>;
export type Instantanea = Readonly<Omit<Oferta, "modalidad" | "adelanto"> & {
  procesoId: Id; clienteId: Id; retencionId: Id; condicionesVersion: Sha256;
  inicioUsoMs: MsUtc; finUsoMs: MsUtc; adquiridaEnMs: MsUtc; venceEnMs: MsUtc;
  modoPago: Modo; opcionEfectiva: Opcion; requeridoCentimos: Centimos;
}>;
export type InstantaneaSellada = Readonly<Instantanea & { huella: Sha256 }>;
export type CanonFijacion = Readonly<{
  version: 2; perfil: "https"; claveInterna: Sha256; huellaInstantanea: Sha256;
}>;
export type EntradaFijacion = Readonly<{ sujeto: Sujeto; canon: CanonFijacion }>;
export type Referencia = Readonly<{
  obligacionId: Id; operacionId: Id;
  receptor: Readonly<{ receptorId: Id; propietarioId: Id }>;
  estado: "pendiente_de_aplicacion";
}>;
export type Operacion = Readonly<{
  procesoId: Id; retencionId: Id; obligacionId: Id; operacionId: Id;
  estado: "retenida" | "expirada"; estadoObligacion: "pendiente";
  adquiridaEn: string; venceEn: string; moneda: "PEN";
  totalCentimos: Centimos; adelantoCentimos: Centimos | null; modalidadPago: Modo;
  opcion: Opcion; requeridoCentimos: Centimos; condicionesVersion: Sha256;
  clavesDeBloque: readonly string[];
  desglose: readonly Readonly<{ claveDeBloque: string; franja: Bloque["franja"]; tarifaCentimos: Centimos }>[];
}>;
export type ErrorInicio =
  | "ENTRADA_INVALIDA" | "SESION_REQUERIDA" | "ROL_NO_PERMITIDO" | "NO_ENCONTRADO"
  | "SELECCION_INCOMPATIBLE" | "REVISION_COMERCIAL_DESACTUALIZADA" | "COBERTURA_INSUFICIENTE"
  | "CLAVE_IDEMPOTENTE_INCONGRUENTE" | "RETENCION_ACTIVA_EXISTENTE" | "LIMITE_INICIOS_EXCEDIDO"
  | "CONTENCION_TEMPORAL" | "RESULTADO_INCIERTO";
export type Resultado<T> = Readonly<{ ok: true; valor: T }> |
  Readonly<{ ok: false; error: ErrorInicio; retryAfterSegundos?: number }>;
declare const corteBrand: unique symbol;
declare const escrituraBrand: unique symbol;
export type Corte = Readonly<{ [corteBrand]: true }>;
export type Escritura = Corte & Readonly<{ [escrituraBrand]: true }>;
export interface LecturaTitularM02 {
  titular(corte: Corte, establecimientoId: Id): Titularidad | null;
}
export interface FuenteCondicionesCF02 {
  consultar(corte: Corte, entrada: ConsultaCondiciones): Resultado<Condiciones>;
  reevaluar(scope: Escritura, seleccion: Seleccion, opcion?: Opcion): Resultado<Condiciones>;
}
export interface LecturaRetencionesM05 {
  leer(corte: Corte, consulta: Readonly<{ establecimientoId: Id; unidades: readonly Id[];
    inicioMs: MsUtc; finMs: MsUtc; ahoraMs: MsUtc }>): Readonly<{
    evidencia: readonly Evidencia[];
    retenciones: readonly Readonly<{ retencionId: Id; unidades: readonly Id[];
      inicioMs: MsUtc; finMs: MsUtc; venceMs: MsUtc }>[];
  }>;
}
export interface LectorProvisionalM05 {
  leerProvisional(scope: Escritura, sujeto: Sujeto): InstantaneaSellada | null;
}
export interface ObligacionInicioM08 {
  fijarEnInicio(scope: Escritura, entrada: EntradaFijacion): Referencia;
  recuperarPorSujeto(corte: Corte, sujeto: Sujeto): Referencia | null;
}
export interface OperacionesM05 {
  iniciar(actor: Actor, claveHttp: string, entrada: InicioHttp):
    Resultado<Readonly<{ replay: boolean; operacion: Operacion }>>;
  consultar(actor: Actor, procesoId: Id): Resultado<Operacion>;
}
export type Canon = Readonly<{ bytes: Uint8Array; sha256: Sha256 }>;
export interface CanonGrasV2 {
  canonHttp(entrada: InicioHttp): Canon;
  canonCondiciones(entrada: Oferta): Canon;
  canonInstantanea(entrada: Instantanea): Canon;
  canonClaveInterna(entrada: Readonly<{ perfil: "https"; procesoId: Id }>): Canon;
  canonFijacion(entrada: Readonly<{ perfil: "https"; actorId: Id; procesoId: Id;
    claveInterna: Sha256; huellaInstantanea: Sha256 }>): Canon;
}
```

## Decisiones de interoperabilidad R4

- **Bloques, cota de 24 y precedencia de replay (D2, D3):** Los IDs de bloque usan `g1.<recursoId>.<AAAA-MM-DD>.<HH>`. Tanto `FuenteCondicionesCF02.consultar`/`reevaluar` como `OperacionesM05.iniciar` exigen `1..24` bloques consecutivos del mismo recurso, `inicioMs > ahoraMs` y fecha civil Lima en `[hoy, hoy+29]` para nuevas adquisiciones; cualquier bloque pasado o fuera de horizonte devuelve `SELECCION_INCOMPATIBLE` sin oferta `Libre`. En `POST /operaciones-gras` rige la precedencia: (1) transporte/seguridad, (2) validación estructural imprescindible del DTO base (`clavesDeBloque` no vacío y único), (3) autenticación y revalidación M01, (4) resolución idempotente autorizada (devolviendo `200` sin revalidar la cota comercial de 24 bloques), y (5) validación comercial de nuevas adquisiciones (`1..24` bloques). `GET /operaciones-gras/{procesoId}` preserva operaciones históricas sin cota.
- **Revisiones por bloque (D4 mínima):** `Revisiones.politica` y `Revisiones.configuracion` representan las revisiones M02 y M03 aplicables al **último bloque** de la selección (`rÚlt`), manteniendo intactos los tipos y el canon v2. Cada bloque se tarifa con la revisión vigente en su `inicioMs` sin prorrateo; modalidad y par de adelanto deben ser idénticos en toda la selección (`compatible = idéntico`). Condicionado a acreditar 8 garantías en Verify modular A1 y 6 garantías en Verify integrado A4; de fallar alguna, registrar `BLOQUEO-R4-D4-CANON`.
- **Revalidación M01 por petición (BLQ-A4-01):** El tipo público `Actor` permanece intacto sin token ni huella. En la composición HTTP/A4 se mantiene un vínculo privado por petición (`WeakMap<Actor, string>`) con la huella SHA-256 de la sesión autenticada, nunca expuesta en DTOs ni logs. La fábrica operativa A4 exige el revalidador M01 (no opcional en arranque), reutiliza `consultarPrincipalPorHuella(db, huella, ahoraMs)` sobre la conexión y reloj del `Corte`/`Escritura`, y falla de forma segura ante contexto ausente o `Actor` copiado, bloqueando replay y consulta antes de acceder a idempotencia o lectura de operación.
- **Transacción única y protección de compromisos vivos (D6 opción 1):** Sin puerto adicional en Incremento A; la protección se sostiene en `I1–I5` y caducidad de 600 s. A4 construye y revoca el `Corte`/`Escritura` en una sola conexión/transacción, M08 jamás abre otra transacción y el replay HTTP compara el DTO congelado sin recalcular.
- **Inventarios:** El techo exclusivo autorizado para A1/A2/A3 es **19/11/8** rutas (38 máximas); el inventario efectivo entregado y recibido por A4 es **19/11/4** (34 archivos, sin requerir ampliar A3). A4 difunde una sola referencia de canonización y posee la composición. Si el aislamiento de capas exige un archivo de producto adicional, coordinar la ruta antes de escribirlo.

[Registro histórico R3](../approval.md) · [Diferencias R3 → R4](revision-r4-candidata.md) · [Inventario definitivo](inventario-por-agente.md)
