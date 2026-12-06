# Contrato candidato M05 ↔ M08 — Incremento B (versión Claude, para consolidar)

**Estado:** histórico del Propose, **sustituido** por el [contrato común M05 ↔ M08 R1](contrato-comun-m05-m08-r1.md) (SHA-256 `f1dc0d8c…8d25`), ratificado en `JOINT-CONTRACT-APPLY-VERIFY-AUTHORIZATION-01`. Si difieren, prevalece el contrato común; las adaptaciones M05 constan en [design.md](../design.md#apply-modular--conformidad-con-contrato-comun-m05-m08-r1). Se conserva sin reescribir como antecedente. Las firmas TypeScript son ilustrativas, en la misma notación que `puertos-inicio-gras.ts`, y no aprueban clases, carpetas ni DTO definitivos.

**Autoridades:** M05 (Claude) es titular de Reserva, operación comercial, retención y disponibilidad de su inventario. M08 (Codex) es titular de obligación, intento, evidencia, verificación, aplicación, pendiente, recepción posterior, conciliación y devolución.

## 1. Principios

| # | Principio | Fuente |
|---|---|---|
| P1 | M05 no crea, infiere ni almacena estados financieros propios: solo los **lee** de M08 y conserva la referencia opaca de la aplicación | N05, RF19, encargo |
| P2 | M08 no confirma Reservas ni decide la disponibilidad. Aplica un pago solo cuando M05 se lo solicita en la frontera de confirmación | RF12, encargo |
| P3 | Ninguna transacción SQLite permanece abierta durante llamadas al proveedor: verificación y recuperación ocurren en M08 fuera de la frontera; la frontera de confirmación es solo local | Spec vigente de pagos «Recuperación de despacho incierto»; encargo |
| P4 | No hay ciclos de código: cada consumidor declara el puerto que necesita y los adaptadores se conectan en la composición. Ninguna aplicación importa la de otro módulo | ADR-002, ADR-006 |
| P5 | Ante la incertidumbre se conserva la incertidumbre: sin confirmar, sin un nuevo cobro, sin rechazo ni devolución fingidos | N08, RN-15, PC-08 |
| P6 | Verificar (aprobado) ≠ aplicar ≠ confirmar ≠ liquidar | Documento de estados C/D; RF19 |

## 2. Identidades y correlación

| Identidad | Emisor | Forma | Correlación |
|---|---|---|---|
| `procesoId` | M05 (A) | opaco | Sujeto `{ autoridad: "M05", procesoId }` de toda la cadena |
| `retencionId` | M05 (A) | opaco | 1:1 con el proceso |
| `huellaInstantanea` | M05 (A) | SHA-256 | Fijada en `m08_a_obligaciones.huella_instantanea` (FK compuesta existente) |
| `obligacionId`, `operacionId` | M08 (A) | opacos | 1:1 con el proceso (`m08_a_operaciones`) |
| `receptorId` | M08 (A) | opaco | Histórico de la obligación (I5) |
| `intentoId`, `correlacion` | M08 (B, Codex) | opacos | Cada intento está correlacionado con `operacionId` |
| `aplicacionId` | M08 (B, Codex) | opaco | Única por operación y por pago verificado. M05 la guarda como FK |
| `reservaId` | M05 (B) | opaco | 1:1 con proceso, retención y aplicación |

## 3. Puertos que M05 consume (declarados por M05)

```ts
// reservas/aplicacion/puertos-confirmacion-gras.ts (candidato)
export type SujetoM05 = Readonly<{ autoridad: "M05"; procesoId: Id }>;

/** Proyección de solo lectura del estado financiero del sujeto. Vocabulario propiedad de M08. */
export type SituacionFinancieraM08 =
  | Readonly<{ tipo: "sin_intento"; operacionId: Id }>
  | Readonly<{ tipo: "en_proceso"; operacionId: Id; intentoId: Id }>       // preparado/pendiente
  | Readonly<{ tipo: "incierto"; operacionId: Id; intentoId: Id }>         // timeout o emisión sin respuesta
  | Readonly<{ tipo: "rechazado_verificado"; operacionId: Id; intentoId: Id }>
  | Readonly<{ tipo: "incidencia"; operacionId: Id }>                      // contradicción o duplicado real
  | Readonly<{
      tipo: "aprobado_verificado";
      operacionId: Id; intentoId: Id;
      importeCentimos: Centimos; moneda: "PEN";
      receptorId: Id; huellaInstantanea: Sha256; verificadoEnMs: MsUtc;
    }>
  | Readonly<{
      tipo: "aplicado";
      operacionId: Id; intentoId: Id; aplicacionId: Id;
      importeCentimos: Centimos; moneda: "PEN";
      receptorId: Id; huellaInstantanea: Sha256; destino: SujetoM05;
    }>;

export interface SituacionFinancieraPuertoM08 {
  /** Sin efectos. `null` si no existe obligación para el sujeto (error de integridad para M05). */
  situacion(corte: Corte, sujeto: SujetoM05): SituacionFinancieraM08 | null;
}

export type SolicitudAplicacionConfirmacion = Readonly<{
  sujeto: SujetoM05;
  intentoId: Id;
  huellaInstantanea: Sha256;
  requeridoCentimos: Centimos;
  receptorId: Id;
  moneda: "PEN";
}>;

export type ConstanciaAplicacion = Readonly<{
  aplicacionId: Id; operacionId: Id; intentoId: Id;
  importeCentimos: Centimos; moneda: "PEN"; aplicadaEnMs: MsUtc;
}>;

export type ResultadoAplicacionM08 =
  | Readonly<{ ok: true; constancia: ConstanciaAplicacion; replay: boolean }>
  | Readonly<{ ok: false; motivo: "no_verificado" | "discordante" | "incidencia" | "aplicado_a_otro_destino" }>;

export interface AplicacionConfirmacionPuertoM08 {
  /**
   * Solo dentro de la frontera de confirmación M05 (`Escritura` emitida por el coordinador).
   * M08 revalida sus propias invariantes; no abre ni confirma transacción; no llama al proveedor.
   * Idempotente: la misma solicitud devuelve la misma constancia (`replay: true`).
   */
  aplicarParaConfirmar(scope: Escritura, solicitud: SolicitudAplicacionConfirmacion): ResultadoAplicacionM08;
}

/** Resumen para la consulta RF14 (N09). Calculado por M08. */
export type ResumenFinancieroM08 = Readonly<{
  moneda: "PEN";
  totalCentimos: Centimos;
  requeridoCentimos: Centimos;
  aplicadoCentimos: Centimos | null;
  pendienteCentimos: Centimos | null;       // total − aplicado (N09); null si no hay aplicación
  recepcionPosterior: Readonly<{ estado: "pendiente_de_registro" | "registrado_como_recibido"; importeCentimos?: Centimos; registradaEn?: string }> | null;
}>;

export interface ResumenFinancieroPuertoM08 {
  resumen(corte: Corte, sujeto: SujetoM05): ResumenFinancieroM08 | null;
}
```

## 4. Puertos que M08 consume (declarados por M08; M05 los implementa)

```ts
// Existente (A): LectorProvisionalM05.leerProvisional(scope, sujeto) → InstantaneaSellada | null

/** Nuevo (B), para que M08 decida DH-B03 sin importar la aplicación M05. */
export interface LectorVigenciaM05 {
  vigencia(corte: Corte, sujeto: SujetoM05, ahoraMs: MsUtc):
    Readonly<{ venceEnMs: MsUtc; retenida: boolean; reservaId: Id | null }> | null;
}

/** Nuevo (B), evidencia de no confirmación para la conciliación (N08). */
export interface LectorEvaluacionesM05 {
  evaluaciones(corte: Corte, sujeto: SujetoM05): readonly Readonly<{
    motivo: MotivoNoConfirmacion; evaluadaEnMs: MsUtc; origen: "cliente" | "servicio";
  }>[];
}
```

## 5. Caso de uso M05 de confirmación

```ts
export type MotivoNoConfirmacion =
  | "PAGO_NO_INICIADO" | "PAGO_EN_PROCESO" | "PAGO_INCIERTO" | "PAGO_RECHAZADO"
  | "PAGO_CON_INCIDENCIA" | "PAGO_DISCORDANTE"
  | "RETENCION_EXPIRADA" | "TITULARIDAD_CAMBIADA"
  | "DISPONIBILIDAD_INCOMPATIBLE" | "COBERTURA_INSUFICIENTE";

export type ErrorConfirmacion =
  | "ENTRADA_INVALIDA" | "SESION_REQUERIDA" | "ROL_NO_PERMITIDO" | "NO_ENCONTRADO"
  | "CONFIRMACION_NO_PROCEDENTE" | "CONTENCION_TEMPORAL" | "RESULTADO_INCIERTO";

export type ReservaGras = Readonly<{
  reservaId: Id; procesoId: Id; estado: "confirmada"; confirmadaEn: string;
  aplicacionId: Id;                       // referencia opaca M08; no se expone por HTTP
}>;

export type ResultadoConfirmacion =
  | Readonly<{ ok: true; replay: boolean; reserva: ReservaGras }>
  | Readonly<{ ok: false; error: ErrorConfirmacion; motivo?: MotivoNoConfirmacion; retryAfterSegundos?: number }>;

export interface ConfirmacionReservasGras {
  confirmar(actor: Actor, procesoId: Id, origen: "cliente" | "servicio"): ResultadoConfirmacion;
}
```

**Precondiciones:** actor revalidado por M01; operación comprometida en A (`m05_a_resultados_inicio`); obligación M08 existente.
**Postcondiciones de éxito:** exactamente una Reserva `confirmada`, una aplicación M08 y una evaluación `confirmada`, todas en el mismo commit.
**Postcondiciones de fallo:** cero efectos, salvo una evaluación durable de no confirmación cuando la situación es `aprobado_verificado`.

Correspondencia situación → resultado:

| Situación M08 | Resultado M05 | ¿Evaluación durable? |
|---|---|---|
| `null` | `503 RESULTADO_INCIERTO` (integridad) | No |
| `sin_intento` / `en_proceso` / `incierto` / `rechazado_verificado` / `incidencia` | `409` con `PAGO_NO_INICIADO` / `PAGO_EN_PROCESO` / `PAGO_INCIERTO` / `PAGO_RECHAZADO` / `PAGO_CON_INCIDENCIA` | No |
| `aprobado_verificado` discordante (importe ≠ requerido, receptor, moneda o huella) | `409 PAGO_DISCORDANTE`, sin solicitar aplicación | Sí |
| `aprobado_verificado` con guarda M05 incumplida | `409` con el motivo M05 | Sí |
| `aprobado_verificado` y guardas válidas → `aplicarParaConfirmar` correcto | `201` con la Reserva | `confirmada` |
| `aplicarParaConfirmar` con `ok:false` | rollback total; `409` con el motivo M08 asociado | No (rollback). M08 conserva su propio registro |
| `aplicado` con destino = sujeto y **sin** Reserva | `503 RESULTADO_INCIERTO` e incidencia de integridad. Con DH-B04 opción 1 este estado no debe existir | No |
| Reserva existente | `200` (replay); no se consulta M08 para efectos | No |

## 6. Responsabilidades por escenario

| Escenario | M05 | M08 |
|---|---|---|
| Adelanto vs total | Lee `opcion` y `requeridoCentimos` de la instantánea; no recalcula | Verifica importe = requerido; el pendiente se calcula como total − aplicado |
| Aprobado ≠ aplicado | Solo pide aplicar con todas las guardas válidas | Aplica una sola vez; `aprobado_verificado` sin aplicar se conserva |
| Retención expirada y pago posterior | Hoy deniega con `RETENCION_EXPIRADA` (no terminal) y registra la evaluación | Conserva el aprobado para conciliación; con DH-B03 no despacha nuevos intentos tras `venceEn` |
| Repetición equivalente | `200` con la misma Reserva | `aplicarParaConfirmar` devuelve `replay: true` |
| Repetición divergente | No aplica (sin cuerpo). Un cuerpo no vacío da `400` | Otra solicitud de aplicación al mismo sujeto con otro `intentoId` da `aplicado_a_otro_destino` o conflicto |
| Dos pagos reales distintos para el mismo sujeto | Confirma con el primero aplicable | Conserva el segundo como incidencia o conciliación (N08 S20); nunca lo aplica |
| Respuesta perdida | Repetir `POST` o `GET` de la operación | Recuperación por consulta correlacionada fuera de la transacción |
| Carrera de confirmación (mismo proceso) | `BEGIN IMMEDIATE` serializa; la segunda ve la Reserva | Idempotencia de la aplicación |
| Carrera por unidades (procesos distintos) | Revalida retenciones ajenas, reservas y CF01 | Sin papel |
| Webhook tardío tras la confirmación | Sin efecto en la Reserva | Lo registra como evidencia repetida (P5 o AP2) |
| Cancelación o devolución | **Fuera de alcance** (RF13 pendiente) | Devolución pendiente de política (PC-10); no cancela la Reserva |

## 7. Frontera transaccional compartida

1. **Tx-V (M08, Codex):** registrar la verificación tras consultar al proveedor **fuera** de la transacción y comprometer. Sin escrituras M05.
2. **Tx-C (M05, frontera del coordinador):** todas las lecturas de la tabla de §5, más `aplicarParaConfirmar` y las inserciones M05, en un solo `BEGIN IMMEDIATE … COMMIT`.
3. **Disparador T2 (opcional, DH-B02):** después del commit de Tx-V, la composición invoca `confirmar(servicio, procesoId, "servicio")` en una Tx-C nueva. Si falla, el cliente o un reintento de la composición repiten la operación de forma idempotente.

## 8. Puntos para consolidar con Codex

1. Nombre, forma y tabla piloto de intento, evidencia y aplicación (`m08_a_*` o promoción de R1). M05 necesita una clave única `aplicacion_id` referenciable por FK.
2. Vocabulario exacto de `SituacionFinancieraM08` y el mapeo con `EstadoIntento` de R1.
3. Aceptación de DH-B03 (despacho tras `venceEn`) y de DH-B04 (aplicación dentro de Tx-C).
4. Principal de servicio para T2 y su autorización (`Permiso` "aplicar").
5. Consentimiento para exponer `ResumenFinancieroM08` en la consulta HTTP (DH-B10, CT-03).
6. El delta de `gestion-operativa-pagos` es de autoría M08.
