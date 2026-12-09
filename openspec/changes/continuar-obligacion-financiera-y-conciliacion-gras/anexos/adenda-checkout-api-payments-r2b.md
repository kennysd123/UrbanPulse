# Adenda R2B: sustitución del mecanismo financiero por Checkout API Payments

- **Mandato:** PAYMENTS-FUNCTIONAL-EXECUTION-01 (2026-12-07).
- **Estado:** adenda focalizada al change `continuar-obligacion-financiera-y-conciliacion-gras`. Desde PAYMENTS-CONTINUITY-APPLY-01 la normativa vive también en `design.md`, `spec.md` y `tasks.md` (2.17–2.22). No aprueba producción ni ADR-012.

## 1. Decisiones humanas registradas

| ID | Decisión | Alcance |
| --- | --- | --- |
| DH-PAY-01 | Checkout API Payments (`POST /v1/payments`, Split 1:1 con `application_fee`, OAuth del vendedor, MercadoPago.js o Card Payment Brick) | Candidato principal para completar M08. Preferencias y Orders quedan como antecedentes y alternativas inactivas |
| DH-PAY-02 | Adaptación del laboratorio (SB03P), formulario local con SDK oficial, endpoint local protegido, pruebas, adaptador M08 y componentes independientes de la acreditación financiera | Sin ejecución financiera externa desde el backend funcional hasta su acreditación |
| DH-PAY-03 | Pagador: el comprador de prueba ya acreditado (identificador terminado en 8858), con su correo de prueba como `payer.email` | Custodia cifrada local; fuera de registros, documentación y repositorio |
| DH-PAY-04 | Aplicación `7224594212135642` y vínculos OAuth existentes | Sin cambios de panel, sin aplicaciones nuevas ni revinculación innecesaria |

Siguen vigentes DH-MP-01, DH-MP-02 y DH-MP-03. DH-MP-04 (credenciales `APP_USR`, `live_mode=true`) **no** está autorizada.

## 2. Diseño focalizado

### 2.1 Contrato de aplicación (`aplicacion/pagos-api.ts`)

- **`PuertoPagosApi`:** `crear(acceso, solicitud, tarjeta)`, `consultar(acceso, pago)` y `buscar(acceso, referencia)`.
- **`SolicitudPagoApi`:** importe, comisión, referencia, correo del pagador y clave de idempotencia los fija el backend.
- **`TarjetaTokenizada`:** solo el token del SDK, el medio, el emisor y la identificación. Nunca PAN, CVV ni vencimiento.
- **`RechazoSolicitud`:** validación local previa al envío (`local`) o respuesta 400/422 al POST. El remoto solo es candidato: el cierre exige una búsqueda completa sin pagos tras `margenRechazoMs`. 401, 403, 409, 5xx y timeout son inciertos (PAYMENTS-HTTP-COMPLETION-01).
- **`clasificarPagosApi(esperado, pagos)`:**

| Estado | Condición |
| --- | --- |
| `incierto` | Ningún pago observado |
| `verificado` | Un único aprobado, sin otro efecto abierto, cuya comisión observada no contradice la solicitada |
| `rechazado` | Todos los pagos rechazados o cancelados |
| `pendiente` | Un pago abierto |
| `desafio` | Un pago con `pending_challenge` y `three_ds_info` |
| `incidencia` | Pago discordante, duplicado, multiplicidad, efecto adicional posible, estado incompatible o comisión discordante |

**Comisión.** Se distinguen tres niveles: la comisión solicitada, la observada en `fee_details` y la distribución efectiva. `verificado` no declara la distribución efectiva. Que se observe `application_fee` no acredita por sí solo el Split 1:1.

### 2.2 Adaptador (`infraestructura/adaptador-pagos-api-http.ts`)

- **Transporte:** reutiliza el endurecido de R2B (HTTPS, origen fijo, sin redirecciones ni reintentos, límites de tiempo y tamaño, números con su texto fuente). Para ello se exportaron primitivas que ya existían en `adaptador-preferencias-http.ts`.
- **Cuerpo del POST:** `transaction_amount` y `application_fee` con decimales exactos, 1 cuota, `capture=true`, `binary_mode=false` y `three_d_secure_mode=optional`, según la configuración documentada para 3DS en sandbox.
- **Cabeceras:** `X-Idempotency-Key` y el Bearer del vendedor, obtenido por referencia a la bóveda.
- **Errores:** timeout, 5xx, 409, 401 o 403 dejan el resultado incierto, sin reintento. 400 y 422 son `RechazoSolicitud` candidato. Un token con aspecto de PAN o con datos inválidos se rechaza sin enviar nada.
- **Recuperación:** enumeración paginada completa por `external_reference`, que falla si el total es incoherente o hay páginas repetidas. Si `live_mode` no viene, no se considera prueba de sandbox.

### 2.3 Hallazgos de revisión

| Hallazgo | Resolución |
| --- | --- |
| 02: `/recuperacion` sin `SANDBOX_CONFIRMED` | **Corregido.** `HabilitacionPreferencias.consulta` queda ligado a `sandboxConfirmado`. Sin él, la ruta responde 503 `pagos_electronicos_no_habilitados` sin consultar al proveedor. Lo cubre R2B-PRE-01 |
| 03: bloqueo permanente tras un error concluyente | **Corregido para Payments.** Un pago rechazado cierra el intento. Un 400/422 queda «por confirmar» y se cierra (`cerrarSinEfecto`) solo con evidencia de ausencia de efecto: búsqueda completa vacía tras el margen. Ningún otro 4xx prueba ausencia de pago. En Preferencias se mantiene la semántica conservadora |

### 2.4 Clave de idempotencia durable

Se usa como `X-Idempotency-Key` el identificador del intento, persistido en Tx-D antes del POST. Así no hace falta una columna nueva. Ante una respuesta incierta no se genera otra clave: el intento se recupera por búsqueda.

## 3. Servicio integrado (aplicado en PAYMENTS-CONTINUITY-APPLY-01)

Aplicado: delta ampliado a `mp-payments` (no `mp-pagos-api`, nombre autorizado), `CheckoutPagosApi`, `cerrarSinEfecto` en continuidad y encaminamiento de reconsultas y avisos. Pruebas R2B-PAYC-01…06. Huella candidata v7 + delta: `590aa707c1a7298dc839d6f00710459ba9d9affeb061a5c8ae6ee3ded76fc32c`. Normativa en `design.md`, `spec.md` y `tasks.md` (2.17–2.22). Texto original de la propuesta:

1. **Delta candidato `DDL_PREFERENCIAS_MP`.** Ampliar `m08_mp_checkout.proveedor` de `= 'mp-preferencias'` a `IN ('mp-preferencias','mp-pagos-api')`. El delta no tiene versión ni se ha aplicado a ninguna base compartida. Su huella candidata cambiará y la versión global la asigna el custodio.
2. **Servicio `CheckoutPagosApi`.** Hermano de `CheckoutPreferencias`, sobre las mismas Tx-D y Tx-V:
   - `iniciar(actor, identidad, clave, tarjeta)`: guarda durable y luego un único `crear`.
   - `recuperar`: `buscar` y `clasificarPagosApi`.
   - Si el resultado es verificado, `observar` el aprobado (`aprobado_verificado`).
   - Si es rechazado, `observar` el rechazo (`rechazado_verificado`), lo que libera la guarda para otro intento.
   - `RechazoSolicitud` cierra el intento sin efecto.
   - Un pago aprobado tarde, con la retención M05 vencida, se conserva y no se aplica, como en CHK-05.
3. **Confirmación consistente M05–M08:** reutiliza `aplicarParaConfirmar` (Tx-C) sin cambios. La retención M05 de 600 s no se modifica.

## 4. Contrato candidato para el frontend (Antigravity)

> **Sustituido** por el [contrato HTTP de pago con tarjeta](contrato-http-pago-tarjeta-r2b.md) (PAYMENTS-HTTP-COMPLETION-01). Se conserva el texto original como antecedente.

Rutas candidatas, sin montar. El backend determina importe, propietario receptor, comisión y referencia. El frontend nunca recibe secretos ni tokens OAuth.

| Operación | Entrada | Salida |
| --- | --- | --- |
| `GET /api/v1/operaciones-gras/{procesoId}/estado-financiero` (existente) | Sesión del cliente | Total, requerido, retención (`venceEnMs`, `vigente`), intento, incidencia, aplicado y `pagoElectronicoDisponible` |
| `GET …/{procesoId}/configuracion-pago` (nueva; requiere custodiar la `public_key` del vínculo, tarea 2.20) | Sesión | `{ publicKey, importe, moneda: "PEN", locale: "es-PE", maxCuotas: 1, venceEnMs }`. La `publicKey` es la del vendedor receptor, pública por diseño |
| `POST …/{procesoId}/intentos-pago` | `Idempotency-Key` y `{ token, medioPago, emisorId, identificacion: { tipo, numero } }` obtenidos de `onSubmit` del Card Payment Brick | `201 { intentoId, estado, desafio? }` |
| `POST …/intentos-pago/{intentoId}/recuperacion` | Sesión | `{ estado, motivo?, desafio?: { url, creq }, reintentarTrasMs? }`, con `Retry-After` |
| Confirmación de reserva (E1, existente) | Tras `verificado` | Reserva confirmada o motivo |

**Reglas para el frontend:**
1. Solo se usa el Card Payment Brick oficial: ningún formulario propio captura datos de tarjeta.
2. Un único envío por intento. Ante un error de red se reintenta la misma petición con la misma `Idempotency-Key`; nunca con una clave nueva.
3. **`desafio`:** se monta un iframe con un formulario POST a `url` y el campo `creq`; al terminar se llama a `recuperacion`. El emisor da unos 5 minutos.
4. **Estados de `recuperacion`:**
   - `pendiente` o `incierto`: se sigue sondeando, respetando `Retry-After`;
   - `rechazado`: se puede ofrecer un nuevo intento mientras la retención siga vigente;
   - `incidencia`: se muestra «en revisión» y no se ofrece otro pago.
5. **Retención vencida** (`retencion.vigente=false`): no se ofrece pagar. Un pago tardío queda para conciliación.
6. **Errores:**
   - 503 `pagos_electronicos_no_habilitados`: entorno cerrado.
   - 409 `conflicto`: el estado no admite la operación.

## 5. Coordinación con Codex (integración)

Pendiente de la coordinación conjunta. Hay un único escritor por worktree y M08 no asigna versiones de esquema.

### 5.1 Estado entregado (PAYMENTS-HTTP-COMPLETION-01)

- **Delta candidato:** `DDL_VINCULOS_MP`, `DDL_CHECKOUT_MP` y el resto de `migracion-preferencias.ts`. Sin versión global y sin aplicar a bases compartidas. Huella candidata v7 + delta: `3e0bb5df80c32553d246b73a1b2c72698eec354674faee0194b625a1643314f6` (sustituye a `590aa707…`).
- **Cambios respecto al delta anterior:**
  - `m08_mp_vinculos.clave_publica`: nullable; solo `TEST-` + UUID en minúsculas; inmutable en el disparador `mp_vinculo_fijo`;
  - índice único parcial `mp_clave_publica_vigente`;
  - `m08_mp_checkout.proveedor IN (mp-preferencias,mp-payments)` con `CHECK(proveedor = mp-preferencias OR preferencia IS NULL)` y proveedor inmutable.
- **Inventario declarado:**
  - 5 tablas: `m08_mp_vinculos`, `m08_mp_checkout`, `m08_mp_recursos`, `m08_mp_avisos` y `m08_mp_custodia`;
  - índices: `INDICES_PREFERENCIAS_MP` (8);
  - disparadores: `DISPARADORES_PREFERENCIAS_MP` (10).
  La prueba R2B-MIG-01 coteja el inventario.
- **Escritores compartidos:** M08 escribe también `m08_c_intentos`, `m08_c_evidencias`, `m08_c_referencias` y el historial de continuidad.
  - La única transición nueva es `cerrarSinEfecto`, de `incierto` a `rechazado_verificado` sin referencia.
  - M05 no cambia: la confirmación sigue en `aplicarParaConfirmar` (Tx-C) y la retención en 600 s.
- **Composición HTTPS:** `componerPreferenciasMp` devuelve `atender` (rutas de vínculo, operación, OAuth y avisos), `openapi` (`api` + `raiz`), `ciclo` e `iniciarCiclos`. El agregador debe:
  - montar `atender` antes del 404 y fuera de las rutas demo;
  - añadir `openapi` a `/openapi.json`;
  - inyectar la sección `config.pagos` (`descripcion`, `margenRechazoMs`, `hostsDesafio`, `tamanoPagina`, `maxPaginas`, `notificacion`) y `correoPagador` (DH-PAY-03, custodiado por la integración).
- **Puertos modulares:**
  - M01: `autorizarCliente`, `identificarPropietario` y sesión HTTP;
  - M02: `titularidad`;
  - M05: `LectorVigenciaM05`;
  - `Transporte` HTTPS hacia `api.mercadopago.com`, `ClavesCustodia`, `politica`, `reloj` y `nuevoId`.
- **Puertas:** `SANDBOX_CONFIRMED`, `ALLOW_ORDER_CREATION` y `URBANPULSE_MP_PAGOS_TARJETA` (nueva). Todas cerradas salvo con el literal `true`.
- **OBS01:**
  - reacreditar la huella con el delta aplicado por el custodio sobre una copia v7;
  - verificar la restauración y comprobar que los vínculos históricos quedan con `clave_publica` NULL;
  - confirmar la paridad OpenAPI/Swagger y la exclusión de rutas demo.

- Integración SQLite y migración conjunta del delta, con la versión que asigne el custodio.
- Coordinador compartido, HTTPS, Swagger/OpenAPI (montaje de `atender`) y permisos M01/M02.
- Reacreditación de OBS01 y pruebas E2E.

## 6. Evidencia del laboratorio

**SB03P preparado** en `_runtime/MercadoPago-R2B/laboratorio-preferencias`:
- runner `sb03p`;
- página local `/sb03p` con Card Payment Brick, bloqueada para el túnel;
- endpoint `/sb03p/pay`, que exige origen local, confirmación específica, puerta de creación, DH-MP-02, preflight con comprador acreditado y pagador custodiado.

**Pruebas del laboratorio:** 23/23. **Suite M08:** 110/110, con R2B-PAY-01 a 04 y R2B-PRE-01 ampliado.

**El primer POST financiero externo requiere autorización específica.**
