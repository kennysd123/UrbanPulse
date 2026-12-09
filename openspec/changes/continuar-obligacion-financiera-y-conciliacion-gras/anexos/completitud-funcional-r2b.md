# R2B · Completitud funcional modular

Registro técnico de FUNCTIONAL-COMPLETION-01 (06-12-2026, America/Lima) sobre la [arquitectura de Preferencias](arquitectura-preferencias-r2b.md) y el [plan de acreditación](sandbox-preferencias-r2b.md). Este anexo no aprueba nada, no marca tareas ni habilita operaciones externas. Las puertas siguen así: `SANDBOX_CONFIRMED=false`, `ALLOW_ORDER_CREATION=false` y `criterioAmbienteAprobado=false`. SB01 está parcial y SB02–SB12 siguen pendientes.

## 1. Quinta tabla: custodia OAuth durable

**Justificación.** El almacén en memoria perdía `state` y `verifier` en cada reinicio. Tampoco garantizaba el consumo único entre conexiones, y la bóveda en memoria no custodiaba credenciales delegadas. `m08_mp_custodia` resuelve las tres cosas en una sola tabla con dos clases de fila:

- **`verificador`:** es la autorización pendiente. Guarda el hash SHA-256 del `state`, el actor, el receptor, el propietario, la aplicación, la redirección exacta y el vencimiento. El verifier PKCE se guarda cifrado.
- **`credencial`:** el material delegado `{acceso, renovacion}` de un vínculo, cifrado.

Reglas de la tabla:

- **Sin secretos en claro.** Se cifra con AES-256-GCM, con nonce de 96 bits. Los datos asociados (`ref|clase|versión`) atan cada texto cifrado a su fila. La clave es externa y versionada; el formato es `URBANPULSE_MP_CUSTODIA_CLAVES=v:base64[,v:base64]` más la versión actual.
- **Fuera de la base.** El secreto de la aplicación y la clave de firma de avisos tampoco se guardan aquí; llegan por configuración externa.
- **Consumo de un solo uso.** Se lee y se marca `consumido` dentro de la misma escritura IMMEDIATE.
- **Descartar.** Borra nonce y cifrado y conserva la fila como rastro no secreto.
- **Disparadores.** Impiden borrar filas, reescribir el cifrado, alterar los metadatos fijados y reutilizar un consumo.
- **Integridad.** Una FK compuesta ata receptor y propietario a `m08_a_receptores`.

**Recuperación.** El ciclo de depuración descarta:

- verifiers consumidos, vencidos o huérfanos;
- credenciales que ya no respaldan un vínculo `activo`, `renovando` o `suspendido`.

Una gracia configurable (5 min por defecto) protege las operaciones en vuelo.

**Rotación.** Leer con versiones anteriores ya está soportado. El recifrado de filas históricas queda pendiente.

## 2. Componentes

| Capa | Archivo | Responsabilidad |
| --- | --- | --- |
| Aplicación | `aplicacion/vinculos-preferencias.ts` | Iniciar, completar, consultar y revocar el vínculo del propietario autenticado. También renovación anticipada, recuperación de renovaciones huérfanas y descarte de credenciales sustituidas o revocadas. Un 429 en la renovación devuelve el vínculo a activo; cualquier otra duda lo suspende. |
| Aplicación | `aplicacion/preferencias.ts` | `PlanificadorReconsultas` (backoff exponencial con jitter, pausa global por Retry-After), ciclo `reconsultar`, consulta financiera `estado` e `identidadDe`. |
| Presentación | `presentacion/http-preferencias.ts` | Siete operaciones REST, callback OAuth y avisos. Sin montar. |
| Presentación | `presentacion/openapi-preferencias.ts` | Contrato OpenAPI agregable (`api` bajo `/api/v1` y `raiz`). |
| Infraestructura | `infraestructura/custodia-preferencias.ts` | Bóveda y almacén durables sobre `m08_mp_custodia`. |
| Infraestructura | `infraestructura/composicion-preferencias.ts` | Raíz modular. Recibe M01, M02 y M05 como puertos. Puertas cerradas por defecto, ciclo sin solapamiento y la misma pausa de proveedor para servicio y cliente. |
| Infraestructura | `infraestructura/adaptador-preferencias-http.ts` | `transporteFetch`: solo HTTPS a origen fijo, sin redirecciones, con límite de bytes. También Retry-After/429/503 y secreto de aplicación externo. |

## 3. Contratos REST (no montados)

Todas las respuestas llevan `Cache-Control: no-store`, `X-Content-Type-Options: nosniff` y `Referrer-Policy: no-referrer`. Los comandos con cookie exigen `Origin` exacto y van sin cuerpo. Un recurso ajeno o inexistente responde 404 neutral. Las puertas cerradas responden 503 con `Retry-After`.

| Operación | Ruta | Actor | Respuesta |
| --- | --- | --- | --- |
| Estado del vínculo | `GET /api/v1/propietarios/me/vinculo-mercado-pago` | Propietario titular | 200 `{estado: sin_vinculo\|activo\|renovando\|suspendido, version, venceEnMs, cuenta}` |
| Vincular | `POST …/vinculo-mercado-pago/autorizaciones` | Propietario titular | 201 `{urlAutorizacion, venceEnMs}`; 409 si ya hay un vínculo vigente |
| Revocar | `DELETE …/vinculo-mercado-pago` | Propietario titular | 204, idempotente |
| Callback OAuth | `GET /oauth/mercadopago/callback?state&code` | Sesión del propietario | 303 a `retornoVinculo?vinculo=habilitado\|rechazado\|bloqueado\|incierto\|no_habilitado&motivo=…` |
| Iniciar checkout | `POST /api/v1/operaciones-gras/{procesoId}/intentos-pago` + `Idempotency-Key` | Cliente titular | 201 `{intentoId}` + `Location` de recuperación |
| Recuperar / salida | `POST …/intentos-pago/{intentoId}/recuperacion` | Cliente titular | 200 `{estado: incierto\|incidencia\|verificado\|sin_salida\|disponible, urlPago?, motivo?, reintentarTrasMs?}` |
| Consulta financiera | `GET /api/v1/operaciones-gras/{procesoId}/estado-financiero` | Cliente titular | 200: retención, `pagoElectronicoDisponible`, intento, incidencia y aplicación |
| Avisos | `POST /notificaciones/mercado-pago?data.id` | Proveedor (x-signature) | 200 `{recibido: nuevo\|duplicado\|contradictorio}`; 401 sin rastro durable |

## 4. Contrato para el frontend (Antigravity, sin implementar aquí)

**Panel del propietario**

1. Consultar el estado.
2. Con `sin_vinculo`, el botón «Vincular Mercado Pago» llama a `POST autorizaciones` y navega a `urlAutorizacion` con `window.location.assign`.
3. La página de retorno interpreta `vinculo` y `motivo`. `suspendido` explica que hace falta revocar y volver a vincular.
   Motivos añadidos por DH-MP-03 (adenda, 06-12-2026):

   | `vinculo` | `motivo` | Mensaje orientativo |
   | --- | --- | --- |
   | `bloqueado` | `identidad_no_acreditada` | La autorización no se hizo como cuenta de prueba. |
   | `bloqueado` | `identidad_no_verificable` | No se pudo verificar la cuenta vinculada. |
   | `rechazado` | `identidad_contradictoria` | La cuenta no coincide con la autorizada. |
   | `rechazado` | `identidad_no_autorizada` | Esta cuenta no está habilitada para el propietario. |
   | `rechazado` | `identidad_no_sintetica` | Solo se admiten cuentas de prueba de Perú. |
   | `incierto` | `identidad_incierta` | No se pudo confirmar la cuenta; reintentar más tarde. |
   | `bloqueado` | `ambiente_discordante` | Renovación inconsistente; el vínculo queda suspendido. |

   Iniciar checkout sobre un vínculo de identidad sintética sin ambiente financiero acreditado responde 503 `no_disponible`, sin intento.
4. «Desvincular» llama a `DELETE`, previa confirmación.

**Operación del cliente**

1. `GET estado-financiero`. Con `pagoElectronicoDisponible=true` y sin intento abierto, se muestra «Pagar con Mercado Pago».
2. Generar una `Idempotency-Key` por proceso y guardarla en `sessionStorage` para los reintentos.
3. `POST intentos-pago`, luego `POST recuperacion`. Solo con `estado=disponible` se navega a `urlPago`.
4. Al volver de `back_urls`, sondear `recuperacion` respetando `Retry-After`/`reintentarTrasMs` hasta llegar a `verificado`.
5. Luego invocar la confirmación E1 existente. Verificado no es confirmado.

**Mensajes por estado**

| Estado | Mensaje |
| --- | --- |
| `incierto` | Verificando con Mercado Pago. |
| `sin_salida` | Hay un pago en curso: no iniciar otro. |
| `incidencia` | El pago queda en revisión: no volver a pagar. |

Nunca ofrecer un segundo pago si existe un intento no rechazado.

## 5. Delta SQLite candidato definitivo

`DDL_PREFERENCIAS_MP` contiene:

| Objeto | Cantidad | Nombres |
| --- | --- | --- |
| Tablas STRICT | 5 | `m08_mp_vinculos`, `m08_mp_checkout`, `m08_mp_recursos`, `m08_mp_avisos`, `m08_mp_custodia` |
| Índices | 7 | — |
| Disparadores | 10 | — |

Se aplica después de las tablas de continuidad de v7, en una sola transacción, sin alterar objetos v7. Se ensayó en una copia v7 con rollback, reapertura y restauración.

| Huella candidata (Node 24.22.3, 06-12-2026) | Valor |
| --- | --- |
| `huellaEsquema` v7 | `87e811d1…160a6d` |
| v7 + delta | `6fefe69c…348d49` (DH-MP-03; antes `ad27d0e6…101965`) |
| `huellaComposicionPiloto` de este árbol | `22e0466e…c7c5db` (no vigente tras DH-MP-03; se reemite en la integración conjunta) |

La huella de composición cambiará con la integración conjunta. No se asigna versión.

## 6. Inventario para la integración conjunta única

1. **`piloto/infraestructura/base-https.ts`.** Registrar el delta como migración de versión asignada por el custodio. Actualizar la identidad `huella_esquema` y las tablas esperadas.
2. **`reservas/infraestructura/composicion-inicio-gras.ts`.** Invocar `componerPreferenciasMp` con estos puertos:
   - el mismo coordinador;
   - `confirmacionBundle.lectorVigencia`;
   - `revalidacionM01Rol` con `cliente` y con `propietario`. La revalidación debe usar los roles del principal, no `actor.rol`, que prioriza cliente;
   - lectura M02 de titularidad vigente (nuevo puerto de lectura);
   - actor de servicio;
   - `leerToken` y `autenticarSesionCliente`;
   - `transporteFetch()`;
   - `clavesCustodiaDesdeTexto` desde el entorno;
   - `puertasDesdeEntorno(process.env)`.
3. **Agregador HTTPS.** Montar `atender`. No hay colisión con E1/E2-B, que usan expresiones exactas. Activar `iniciarCiclos(60000)` solo con `SANDBOX_CONFIRMED=true`.
4. **OpenAPI/Swagger.** Agregar `openapi.api` y `openapi.raiz`. Ajustar las huellas R1-18 de `test-m08/preservacion.test.ts` y la aserción «sin /intentos» de `test/integracion/incremento-b-m05-m08.test.ts` si se monta en ese perfil.
5. **`test-m08/preservacion.test.ts`.** Admitir `infraestructura/composicion-preferencias.ts` en la lista de la composición A4.
6. **Reacreditar OBS01.** Reemitir la autoridad M04 con la nueva huella de composición. Ejecutar el runner auténtico `scripts/test-cf01-m08-r1.ps1` con la huella CF01 previa externa.
7. **Verify integrado y commit**, con las autorizaciones separadas que correspondan.

**M01 · Incorporación de propietarios.** No requiere cambios de esquema. El receptor M08 se crea al primer vínculo. Aprovisionar propietarios sigue igual.
