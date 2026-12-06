# URBANPULSE — SPRINT03 — INCREMENTO B — CONTRATO-COMUN-M05-M08-R1

## 1. Ratificación y alcance

Autorización humana:

`JOINT-CONTRACT-APPLY-VERIFY-AUTHORIZATION-01`

Changes coordinados:

- M05: `confirmar-reservas-gras-ciclo-vida`
- M08: `continuar-obligacion-financiera-y-conciliacion-gras`

Base común:

- HEAD: `b463f047dc302be75b9aac85acbf4f8d0ea84af0`
- Tree: `2607c7634e639be4887edbe6549fb59ff50b4201`
- SQLite operativa: v6.
- SQLite v7: reservada condicionalmente para integración conjunta.

Este contrato consolida las decisiones humanas y los contratos candidatos de ambos agentes.

No constituye autorización de composición operativa, publicación Git ni operaciones financieras externas.

## 2. Decisiones humanas ratificadas

- DH-B01: prohibir la confirmación después del vencimiento. Conservar el aprobado para conciliación.
- DH-B02: admitir disparador del cliente y servicio interno autorizado, utilizando el mismo caso de uso.
- DH-B03: prohibir nuevos despachos tras el vencimiento.
- DH-B04: aplicación financiera y confirmación atómicas.
- DH-B05: reutilizar unidades de la retención.
- DH-B06: proteger retenciones activas frente a escritores incompatibles.
- DH-B07: proteger reservas confirmadas mediante rechazo 409, sin cancelarlas.
- DH-B08: reservar v7 conjuntamente, condicionada a compatibilidad y DDL definitivo.
- DH-B09: referencia opaca del cliente para el propietario.
- DH-B10: resumen financiero autorizado por puerto M08.
- DH-B11: evaluación durable por proceso y motivo.
- DH-B12: aceptar estados propuestos sin cerrar PC-05.

Actualizar únicamente los artefactos propios afectados por estas decisiones. No repetir Propose.

## 3. Autoridades

M05 es autoridad de:

- Operación comercial.
- Retención y vigencia.
- Reserva.
- Confirmación.
- Ocupación de reservas.
- Elegibilidad del destino.
- Evaluaciones de no confirmación.

M08 es autoridad de:

- Obligación.
- Receptor financiero.
- Operación financiera.
- Intento.
- Evidencia.
- Verificación.
- Aplicación.
- Pendiente contractual.
- Conciliación.

M05 no infiere ni crea hechos financieros.

M08 no confirma reservas ni determina disponibilidad física.

La composición conecta los puertos. No se admiten imports circulares entre aplicaciones.

## 4. Identidad común

Conservar la identidad A3 original.

```ts
type IdentidadA3 = Readonly<{
  procesoId: string;
  retencionId: string;
  obligacionId: string;
  operacionId: string;
}>;

type SujetoM05 = Readonly<{
  autoridad: "M05";
  procesoId: string;
}>;

type ContextoFinancieroFijado = IdentidadA3 & Readonly<{
  receptorId: string;
  propietarioId: string;
  moneda: "PEN";
  totalCentimos: number;
  requeridoCentimos: number;
  opcion: "total" | "adelanto";
  condicionesVersion: string;
  huellaInstantanea: string;
}>;
```

Los tipos anteriores describen el contrato semántico común.

Reutilizar los aliases, validadores y tipos nominales existentes del repositorio.

No crear una nueva raíz de identidad financiera.

`condicionesVersion` y `huellaInstantanea` son conceptos distintos. No intercambiarlos ni asumir que sus valores coinciden.

Los importes deben cumplir las reglas de dinero exacto vigentes. No utilizar cálculos de punto flotante.

## 5. Situación financiera

M08 conserva separados los ejes de verificación, aplicación e incidencia.

Vocabulario común de verificación:

- `sin_evidencia`
- `pendiente`
- `incierto`
- `rechazado_definitivo`
- `aprobado_verificado`

Aplicación:

- `pendiente`
- `aplicada`

Incidencia:

- Presencia o ausencia de una discrepancia que impida una nueva aplicación.

M08 es propietario de la representación interna.

Para consumo M05 se utilizará una proyección discriminada:

- `sin_intento`
- `en_proceso`
- `incierto`
- `rechazado_verificado`
- `incidencia`
- `aprobado_verificado`
- `aplicado`

La proyección `aprobado_verificado` contiene identidad A3, intento, importe acreditado, moneda, receptor, huella de instantánea e instante de verificación.

La proyección `aplicado` añade aplicación y destino.

La incidencia no borra hechos previamente acreditados. Una contradicción posterior no desconfirma automáticamente una reserva.

No equiparar respuesta del navegador, aprobación externa, verificación, aplicación, confirmación ni liquidación.

## 6. Scopes y frontera compartida

Reutilizar los mecanismos auténticos `Corte` y `Escritura` del coordinador existente.

Todo participante deberá comprobar:

- Scope emitido por el coordinador autorizado.
- Vigencia de la capacidad.
- Conexión SQLite correspondiente.
- Transacción activa cuando se exige escritura.
- Instante lógico común.
- Ausencia de reutilización del scope fuera de su ciclo de vida.

No admitir objetos estructuralmente equivalentes fabricados por el llamador.

No abrir transacciones independientes dentro de participantes.

No crear un segundo coordinador global.

## 7. Puertos comunes

Cada consumidor declara los puertos que necesita. La composición adapta las interfaces sin duplicar las autoridades.

### Lectura financiera

```ts
interface SituacionFinancieraPuertoM08 {
  situacion(
    corte: Corte,
    sujeto: SujetoM05
  ): SituacionFinancieraM08 | null;
}
```

`SituacionFinancieraM08` representa la proyección discriminada del apartado 5.

### Aplicación financiera

```ts
type SolicitudAplicacionConfirmacion = Readonly<{
  identidad: IdentidadA3;
  intentoId: string;
  destino: SujetoM05;
  huellaInstantanea: string;
  requeridoCentimos: number;
  receptorId: string;
  moneda: "PEN";
}>;

type ConstanciaAplicacion = Readonly<{
  aplicacionId: string;
  operacionId: string;
  intentoId: string;
  destino: SujetoM05;
  importeCentimos: number;
  moneda: "PEN";
  aplicadaEnMs: number;
}>;

type ResultadoAplicacionM08 =
  | Readonly<{
      ok: true;
      constancia: ConstanciaAplicacion;
      replay: boolean;
    }>
  | Readonly<{
      ok: false;
      motivo:
        | "no_verificado"
        | "discordante"
        | "incidencia"
        | "destino_no_acreditado"
        | "aplicado_a_otro_destino";
    }>;

interface AplicacionConfirmacionPuertoM08 {
  aplicarParaConfirmar(
    scope: Escritura,
    solicitud: SolicitudAplicacionConfirmacion
  ): ResultadoAplicacionM08;
}
```

M08 revalida sus propias invariantes.

La aplicación es participante de Tx-C: no abre, confirma ni revierte autónomamente la transacción.

### Autoridad de destino

```ts
interface AutoridadDestinoM05 {
  acreditaDestino(
    scope: Escritura,
    identidad: IdentidadA3,
    destino: SujetoM05
  ): boolean;
}
```

El destino estable es el sujeto M05 identificado por `procesoId`, no una reserva nueva arbitraria.

La acreditación exige correspondencia exacta de identidades y guardas M05 en la escritura actual.

No acreditar destinos mediante booleanos aportados por clientes, dobles operativos o lecturas obsoletas.

### Resumen financiero

```ts
type ResumenFinancieroM08 = Readonly<{
  moneda: "PEN";
  totalCentimos: number;
  requeridoCentimos: number;
  aplicadoCentimos: number | null;
  pendienteCentimos: number | null;
  recepcionPosterior: null;
}>;

interface ResumenFinancieroPuertoM08 {
  resumen(
    corte: Corte,
    sujeto: SujetoM05
  ): ResumenFinancieroM08 | null;
}
```

El pendiente contractual se calcula en M08 como total congelado menos aplicado.

La recepción posterior queda sin registrar en este incremento. No crear efectos RF20.

### Lectores M05

Reutilizar `LectorProvisionalM05` existente.

```ts
interface LectorVigenciaM05 {
  vigencia(
    corte: Corte,
    sujeto: SujetoM05,
    ahoraMs: number
  ): Readonly<{
    venceEnMs: number;
    retenida: boolean;
    reservaId: string | null;
  }> | null;
}

interface LectorEvaluacionesM05 {
  evaluaciones(
    corte: Corte,
    sujeto: SujetoM05
  ): readonly Readonly<{
    motivo: string;
    evaluadaEnMs: number;
    origen: "cliente" | "servicio";
  }>[];
}
```

El instante aportado debe corresponder al reloj del corte auténtico.

Los nombres y estructuras anteriores son la frontera semántica ratificada. Las adaptaciones imprescindibles a tipos existentes deben conservar todas las garantías, documentarse y acordarse antes de modificar unilateralmente el contrato.

## 8. Flujo transaccional

### Tx-D — Guarda durable de despacho

M08:

1. Autoriza el sujeto.
2. Revalida la retención.
3. Comprueba que no exista un intento con posible efecto.
4. Persiste la guarda de despacho.
5. Compromete.

Las comunicaciones con el proveedor ocurren después del commit y fuera de SQLite.

Ante incertidumbre, consultar el mismo intento. No redisparar por timeout o respuesta perdida.

### Tx-V — Verificación financiera

M08:

1. Obtiene observación autoritativa fuera de SQLite.
2. Reautoriza y correlaciona contexto.
3. Verifica importe, receptor, moneda, entorno e identidad.
4. Persiste evidencia y situación.
5. Compromete.

No modifica reservas.

### Tx-C — Confirmación consistente

M05 controla el caso de uso mediante el coordinador compartido:

1. Revalidar actor y autorización.
2. Localizar operación propia.
3. Si existe Reserva, recuperar idempotentemente.
4. Evaluar vigencia.
5. Evaluar titularidad.
6. Evaluar disponibilidad física y cobertura.
7. Consultar situación financiera autorizada.
8. Exigir aprobación verificada concordante.
9. Acreditar destino.
10. Invocar aplicación participante M08.
11. Persistir Reserva y evaluación de éxito.
12. Comprometer conjuntamente.

Si una guarda de negocio no permite confirmar, obtener la situación financiera autorizada necesaria para registrar una evaluación de no confirmación cuando corresponda.

Las guardas incumplidas no deben impedir conservar evidencia N08.

Fallo técnico antes del commit:

- Cero aplicaciones nuevas.
- Cero reservas nuevas.
- Cero efectos parciales.
- Evidencia Tx-V previamente comprometida preservada.

## 9. Vencimiento

La retención es válida únicamente cuando:

`ahoraMs < venceEnMs`

Al alcanzar el instante exacto de vencimiento:

- No confirmar.
- No iniciar nuevos despachos.
- No renovar retención.
- No crear una nueva reserva por inferencia.

Los intentos financieros ya en vuelo pueden resolverse mediante recuperación y conciliación.

Si existe aprobación verificada tardía:

- Preservar la evidencia.
- Mantener aplicación pendiente.
- Registrar evaluación `RETENCION_EXPIRADA` cuando corresponda.
- No efectuar devolución automática.
- No generar otro cobro.

Una reserva previamente confirmada conserva su estado aunque la retención original haya expirado.

## 10. Idempotencia y concurrencia

M05:

- Máximo una Reserva por proceso.
- Máximo una Reserva por retención.
- Máximo una Reserva por aplicación.
- Confirmación equivalente: misma Reserva.
- Replay después de reinicio: sin nuevos efectos.

M08:

- Máximo una aplicación por obligación original.
- Exclusión de aplicación repetida del mismo pago.
- Correlación con intento e identidad A3.
- Replay equivalente: misma aplicación.
- Contenido divergente: conflicto.
- Aprobación incierta: sin nuevo despacho.

La unicidad debe sustentarse mediante persistencia y restricciones, no exclusivamente mediante comprobaciones en memoria.

## 11. Disparadores

T1: cliente autorizado mediante el endpoint futuro de confirmación.

T2: servicio interno autorizado por la composición después de Tx-V.

Ambos utilizan el mismo caso de uso M05.

T2:

- No fabrica una sesión M01.
- No suplanta al cliente.
- Requiere principal de servicio auténtico y acotado.
- Conserva correlación y trazabilidad.
- Ejecuta una Tx-C nueva.
- No se habilita operativamente hasta acreditar su autorización.

M08 no invoca directamente la aplicación M05.

## 12. Estados M05

Operación:

- `retenida`
- `expirada`
- `confirmada`

Reserva:

- `confirmada`

Precedencia:

1. Reserva existente: `confirmada`.
2. Sin Reserva y retención vigente: `retenida`.
3. Sin Reserva y retención vencida: `expirada`.

La ocupación de la Reserva no expira a los 600 segundos.

Cancelación, finalización, reapertura y devolución permanecen fuera de alcance.

## 13. Persistencia coordinada

Tramo M08 candidato:

- `m08_c_intentos`
- `m08_c_referencias`
- `m08_c_evidencias`
- `m08_c_aplicaciones`
- `m08_c_comandos`
- `m08_c_historial`

Tramo M05 candidato:

- `m05_b_reservas_gras`
- `m05_b_evaluaciones_confirmacion`

Reutilizar `m05_a_retencion_unidades`.

Congelar como nombre contractual de aplicación:

`m08_c_aplicaciones`

La tabla debe ofrecer una clave única compuesta referenciable:

`(aplicacion_id, operacion_id)`

M05 incorpora FK hacia esa identidad.

Exigir adicionalmente correspondencia exacta con proceso, retención y obligación A3 mediante las claves y guardas necesarias.

No crear ciclos de FK entre Reserva y aplicación. El destino financiero referencia el sujeto M05 preexistente, permitiendo escribir M08 antes de insertar Reserva.

DDL definitivo:

- STRICT donde corresponda.
- FK e índices explícitos.
- Restricciones de unicidad.
- Inmutabilidad histórica.
- Sin duplicar tablas A3.

Orden reservado:

1. Tramo M08.
2. Tramo M05.
3. Registro de migración conjunta v7 por integración.

La numeración reservada no autoriza modificar el registro global en los Apply modulares.

## 14. Disponibilidad y OBS01

Las reservas confirmadas constituyen impedimentos durables por unidades físicas e intervalo semiabierto.

Proteger:

- Reservas confirmadas.
- Retenciones activas.
- Unidades compartidas.
- Horarios y mallas.
- Ocupaciones CF01.
- Cambios espaciales.
- Desactivación y cambios de titularidad incompatibles.

Cuando no exista cobertura acreditada, denegar conservadoramente el efecto que la requiera.

Rechazar cambios incompatibles sin cancelar compromisos.

La composición con productor real de confirmaciones invalida la exclusión heredada de reservas comerciales confirmadas.

La nueva acreditación OBS01 debe cubrir esquema, versión, escritores, composición, inventario, ámbito y vigencia.

No utilizar dobles como fuentes operativas.

## 15. HTTP y OpenAPI

Operaciones M05 futuras:

- POST `/api/v1/operaciones-gras/{procesoId}/confirmacion`
- GET `/api/v1/operaciones-gras/{procesoId}` — ampliada
- GET `/api/v1/reservas-gras`
- GET `/api/v1/reservas-gras/{reservaId}`
- GET `/api/v1/establecimientos/{establecimientoId}/reservas-gras`

Confirmación sin cuerpo, idempotente por proceso:

- 201: creación.
- 200: replay.
- 409: no procede.
- 503: contención o incertidumbre recuperable.
- 404: neutral para recurso ajeno o inexistente.

Conservar precedencia de validación, seguridad y encabezados del contrato vigente.

GET de operación incorpora estado `confirmada` y `reservaId` de acuerdo con el DTO definitivo.

No exponer detalles financieros internos ni credenciales.

La proyección M08 se consume mediante puerto autorizado.

Primer corte M08: cero rutas financieras nuevas.

Documentar las operaciones M05 mediante fragmentos OpenAPI durante su implementación modular y verificar paridad en la composición posterior.

## 16. Mercado Pago

Proveedor prioritario: Mercado Pago Perú.

- R2B condicionado.
- SB01 parcial.
- SB02–SB12 pendientes.
- ALLOW_ORDER_CREATION=false.
- ADR-012 propuesta.
- RF13 pendiente.

No ejecutar OAuth nuevo, órdenes, cobros, liquidaciones ni devoluciones.

No montar adaptadores simulados en perfiles operativos.

## 17. Criterio de conformidad previa

Ambos agentes deberán:

1. Incorporar este contrato a su expediente local.
2. Cotejar sus firmas contra la base real.
3. Actualizar exclusivamente artefactos afectados.
4. Registrar decisiones humanas.
5. Calcular SHA-256 del mismo documento común en UTF-8/LF.
6. Resolver diferencias imprescindibles antes de implementar la frontera afectada.
7. Congelar el DDL compartido de referencia.

Si aparece una incompatibilidad material, bloquear únicamente la parte afectada y continuar las tareas independientes autorizadas.

No repetir Propose ni auditorías generales.

## 18. Restricciones

Autorizado: Apply y Verify modular.

No autorizado:

- Integración operativa conjunta.
- Modificación unilateral de archivos compartidos.
- Registro global SQLite v7.
- Staging.
- Commit.
- Merge.
- Sync.
- Archive.
- Push.
- Reservas públicas reales.
- Cobros reales.
- Devoluciones.
- Operaciones externas Mercado Pago.

FIN DEL CONTRATO COMÚN.