# Design

## Context

El diseño inicial que sigue corresponde al corte B ya integrado. Para R2B prevalecen las propuestas del anexo de Preferencias sobre los ejemplos HTTP iniciales. El contrato común ratificado mantiene su autoridad.

El repositorio integrado conserva R1/R2A en `backend/src/pagos`, con arnés `backend/test-m08`. La composición HTTPS del inicio Gras usa el participante A3 y el coordinador v6. M05 fija retención, historial y correlación de operación, M08 fija obligación pendiente y receptor local. El Propose de confirmación de M05 mantiene su propia frontera. El contrato común ratifica el alcance modular de los puertos y del DDL. La composición compartida y las rutas futuras conservan sus propias puertas.

## Goals / Non-Goals

**Goals:** reutilizar A3 como única raíz operativa de identidad, portar invariantes financieros existentes a esa raíz y diseñar verificación, conciliación y aplicación única coordinable con M05. Acreditar primero con adaptador aislado.

**Non-Goals:** adaptar PSP real durante este mandato, repetir los ensayos R1–R5, añadir rutas de administración, confirmar reservas, activar devoluciones o extender alcance a otras modalidades, producción o frontend. No se elige versión global ni se adopta ADR-012.

## Decisions

### Correspondencia física

| Elemento | Histórico R1/R2A | A3 v6 y decisión candidata |
| --- | --- | --- |
| Obligación y operación | `m08_obligaciones`, `m08_operaciones` de arnés con campo de sujeto y relación 1:1 | `m08_a_obligaciones` y `m08_a_operaciones`, juntas por obligación y proceso. A3 enlaza cliente, retención/versión/huella M05, receptor/propietario y montos. Leer y extender por FK. Prohibir copiar, regenerar o invocar `GestionPagos.fijar` como puente. |
| Receptor | Referencia histórica de la obligación y vínculo en memoria del arnés R2A | `m08_a_receptores` estable por propietario. Conservar el par de la obligación. La identidad PSP/entorno/versionado futuro tiene alcance propio. El dueño actual no sustituye al histórico. |
| Idempotencia e historial | `m08_idempotencia`, `m08_historial` | `m08_a_idempotencia_inicio` y `m08_a_historial_inicio` son del inicio. Reusar concepto y canon versionado de idempotencia por comando. Añadir registro solo para transiciones nuevas que carezcan de registro durable. |
| Intento, pago externo, evidencia, aplicación y despacho | `m08_intentos`, `m08_pagos_externos`, `m08_evidencias`, `m08_aplicaciones`, `m08_r2a_despachos` y marcador TEMP | A3 no los monta. Implementar futura persistencia dependiente de A3, separada del esquema experimental, reusando semántica de `decidirTransicion`, `GestionPagos`, `ProveedorPagos` y las guardas R2A. |

Adaptar por un repositorio de continuidad y reutilizar el núcleo de validación/dinero y transiciones. R2A prueba una adquisición de despacho persistida antes de la comunicación, consulta después de ambigüedad y deduplicación de evidencias. `AdaptadorExperimental` y el doble R2A siguen confinados. `ReferenciaProveedor/Evidencia.receptorId` requiere separar explícitamente receptor local y sujeto PSP acreditado en el mapeo de R2B, con versión de vínculo congelada y comparación de ambos. No montar la implementación de arnés en los perfiles operativos.

### Estados y límites de transacción

| Eje | Estados candidatos y efecto |
| --- | --- |
| Intento | Preparado → emisión posible durable → pendiente / incierto / rechazado definitivo / aprobado verificado. La respuesta de creación o del navegador es una observación. Solo se acredita con autenticidad, consulta autoritativa, correlación y coincidencia de PEN/importe/receptor/entorno. |
| Conciliación | Sin evidencia concluyente, discrepancia o aprobado sin destino se mantienen recuperables. Repetición equivalente devuelve historial. Una contradicción tardía o referencia cruzada conserva el dato anterior y abre incidencia. Bloquear nuevo efecto y preservar identidad incluso tras revocación. |
| Aplicación | Pendiente → aplicada única con destino de M05 acreditado en la escritura. Un fallo conjunto revierte el efecto acordado. Si el destino falta o la retención vence, la aprobación se conserva sin forzar aplicación/confirmación. La resolución y política de devolución quedan pendientes. |
| Reserva | M05 confirma según disponibilidad y guardas propias con pago requerido efectivamente aplicado. M08 presenta el hecho y no confirma. Saldo de adelanto = total congelado menos aplicado, sin confundirlo con liquidación ni registrar recepción ficticia. |

Planear una transacción corta para adquirir la guarda, liberar antes del I/O del adaptador, y abrir otra para reautorizar, verificar versión, persistir observación y deduplicar. Tras caída entre persistencia y emisión, tratar como incierto y consultar, sin reenvío automático. Nuevo intento solo tras rechazo definitivo acreditado y DF-M08-06, con permiso vigente y sin intento con posible efecto. Respuestas irreconciliables nunca se convierten en rechazo para desbloquear. Aprobación durable se registra antes de cualquier coordinación de aplicación.

La aplicación participa en Tx-C con el scope de escritura auténtico del coordinador existente, la misma conexión SQLite y el reloj lógico del corte. M05 acredita el destino estable SujetoM05 en esa escritura. M05 puede rollback si fallan sus guardas, conservando la observación que ya se comprometió antes. M08 expone hechos y M05 define cuándo convoca, sin importar repositorios entre módulos. El participante no inicia, confirma ni revierte transacciones.

### Persistencia y API

Ver inventario local y contrato de coordinación. Proponer extensión de intentos/despacho, referencias externas, evidencia/incidencias, aplicación e historia bajo A3. Evitar asignar una versión global unilateralmente y registrar la migración y reacreditar escritores, versión y huellas OBS01 solo tras aprobación. Probar v6 en copia SQL saneada y reversión/restauración.

**Primer corte:** interno por puertos, pruebas aisladas y cero rutas nuevas. **Futuro HTTP candidato:**

| Superficie | Contrato candidato |
| --- | --- |
| Cliente autenticado | `POST /api/v1/operaciones-gras/{procesoId}/intentos-pago`, sesión y titularidad del proceso, `Idempotency-Key` y cuerpo cerrado sin importe ni receptor. 201 nueva/200 repetición, p. ej. `{"intentoId":"intento-demo","estado":"pendiente"}`. Opcional URL de checkout solo con proveedor/entorno acreditados. 400 entrada, 401/403 autenticación/rol, 404 neutral, 409 por conflicto, 503 resultado recuperable con misma clave. |
| Cliente autenticado | `GET /api/v1/operaciones-gras/{procesoId}/estado-financiero` devuelve proyección propia, p. ej. `{"obligacionId":"obl-demo","verificacion":"aprobado","aplicacion":"pendiente","moneda":"PEN","requeridoCentimos":2500}`. Sin cobro ni claves, 404 neutral para ajeno o inexistente. |
| Conciliación | Servicio interno autorizado, consulta por el mismo intento. Sin ruta administrativa hasta acordar roles, mínima exposición y operación PC-11. Incidencia privada, trazable e idempotente. |
| Proveedor | `POST /api/v1/notificaciones/mercado-pago` solo si R2B valida el tópico, firma y alcance. Entrada de señal con autenticidad y alta durable deduplicada, 202/204 tras aceptación segura si el contrato admite esos códigos, rechazo de firma inválida y reconsulta independiente. Sin login de cliente ni datos de cuenta en la respuesta. |

Todas las rutas son propuestas y requieren autorización, OpenAPI/Swagger en perfiles pertinentes, paridad y exclusión demo. Conservar contrato de A5.2. Códigos definitivos de contención/avisos y rutas de reconciliación pendientes.

## Risks / Trade-offs

- Un 404 remoto o timeout deja un resultado incierto. Correlación, vendedor y ventana de idempotencia remota requieren SB02/SB07–SB09. No reutilizar una sesión si el PSP no acredita su alcance.
- Actualizar titularidad, revocar acceso o expirar retención después de un pago exige conservar evidencia y evitar confirmar por inferencia. Revisión periódica y accesos históricos pendientes.
- Dos almacenes de obligaciones producen dobles efectos. Las nuevas FK apuntan a A3 y la evidencia experimental permanece aislada con pruebas de fronteras.
- Orden de migración y nuevos escritores pueden invalidar acreditaciones OBS01. Cerrar escrituras afectadas hasta reacreditar y conservar lecturas históricas autorizadas.

## Open Questions

Ratificado para el corte modular en el [contrato común M05/M08](anexos/contrato-comun-m05-m08-r1.md). El corte B ya integra ambos tramos y su composición en v7. Siguen pendientes política de conciliación/devolución, nuevos contratos HTTP y reacreditación de futuras extensiones. R2B requiere variante/país/entorno acreditados y aprobación financiera separada.

## Adenda DH-MP-03 · acreditación por niveles (06-12-2026)

DH-MP-03, aprobada por el responsable para formalización y Apply focalizado (mandato SB02-READINESS-01, aclaración CLARIFICATION-01), resuelve OBS-SB02-01: OAUTH-03 bloqueaba el live_mode ausente que el proveedor devuelve con test_token=true (observado en SB01). La regla original se conserva cuando no hay campaña autorizada.

| Nivel | Qué acredita | Dónde | Por defecto |
| --- | --- | --- | --- |
| 1 · Identidad OAuth | live_mode ausente + campaña autorizada + test_token en canje y renovación + aplicación y usuario embebidos en el token + identidad exacta del propietario + /users/me autenticado (test_user, MPE) + sin contradicciones | `VinculosPreferencias.acreditar`, puerto `PuertoOAuth.perfil` | Cerrado (`campanaIdentidad: null`) |
| 2 · Ambiente financiero condicional | Criterio DH-MP-02 + token TEST- coincidente + /users/me vigente + atestación de preflight de solo lectura y comprador sintético independiente | `PuertoNivelFinanciero` (`AcreditacionFinancieraMp`), comprobado en `CheckoutPreferencias.iniciar` antes de la guarda | Cerrado (`criterioFinanciero: false`, atestación nula) |
| 3 · Operación financiera | Autorización independiente y puertas de creación existentes | Composición (`sandboxConfirmado`, `permitirCreacion`) | Cerrado |

Ningún nivel habilita el siguiente. Se mantiene el rechazo de live_mode=true; null, texto u otro tipo bloquean; false explícito sigue exigiendo su propio criterio y se persiste como «sandbox_explicito», distinto de «identidad_sintetica». El prefijo TEST- no basta: en el nivel 1 no se exige y en el nivel 2 es una condición más. La identidad exacta se configura por propietario y un vendedor no puede figurar para dos propietarios. Una duda remota en /users/me deja el resultado incierto y descarta la credencial. La renovación con un ambiente distinto del fijado suspende con «ambiente_discordante» y conserva la generación vigente.

Persistencia: el CHECK de `m08_mp_vinculos.ambiente` admite `'sandbox_explicito'` y `'identidad_sintetica'`; el repositorio recibe el ambiente y lo devuelve en el vínculo. Configuración: `URBANPULSE_MP_DH_MP_03_IDENTIDAD`, `URBANPULSE_MP_VENDEDORES_SINTETICOS` (`propietario:vendedor,…`; cualquier formato dudoso cierra la campaña) y `URBANPULSE_MP_DH_MP_02_FINANCIERO`, todos cerrados salvo el literal true. La atestación del nivel 2 es una dependencia de composición sin implementación operativa: queda cerrada hasta otra autorización.

## Diseño candidato R2B

La [arquitectura de Preferencias](anexos/arquitectura-preferencias-r2b.md) concreta autoridades, contratos, almacenamiento, seguridad y coordinación SQLite. El [plan SB01–SB12](anexos/sandbox-preferencias-r2b.md) establece los criterios de prueba. Revisión pendiente antes de Apply.


## Adenda DH-PAY · Checkout API Payments (07-12-2026)

DH-PAY-01 a 04 sustituyen el mecanismo financiero por Checkout API Payments (`POST /v1/payments`, `application_fee`, OAuth del vendedor, Card Payment Brick). Preferencias y Orders quedan como alternativas inactivas; DH-MP-04 sigue sin autorizar. `CheckoutPagosApi` comparte registro, avisos, reconsultas (encaminadas por proveedor desde `CheckoutPreferencias`) y Tx-D/Tx-V; la confirmación sigue en `aplicarParaConfirmar` (Tx-C) sin cambios y la retención M05 de 600 s no cambia. Clave de idempotencia = intento persistido en Tx-D; sin reintentos ni clave nueva ante incertidumbre. Rechazo de la creación: solo 400/422 son candidatos (401, 403, 409, 5xx y timeout son inciertos); el intento sigue incierto y `cerrarSinEfecto` lo lleva a `rechazado_verificado` sin referencia de pago únicamente cuando, pasado `margenRechazoMs`, una enumeración completa de la referencia no contiene pagos; un rechazo local (token malformado) no abre intento; un pago observado después abre incidencia. Pago rechazado: `rechazado_verificado` con su pago. Pendiente, desafío o incierto bloquean nuevos intentos. Aprobado tardío: evidencia conservada, `aplicable=false`. Comisión: solicitada, observada (`fee_details`) y distribución efectiva se distinguen; la observada discordante abre incidencia. Persistencia: el delta candidato admite `proveedor IN ('mp-preferencias','mp-payments')` con `CHECK(proveedor = 'mp-preferencias' OR preferencia IS NULL)` y proveedor inmutable; sin versión global. OBS01 requiere reacreditación; la huella vigente consta en la adenda PAYMENTS-HTTP-COMPLETION-01. Detalle y contrato frontend en la [adenda Payments](anexos/adenda-checkout-api-payments-r2b.md).

## Adenda PAYMENTS-HTTP-COMPLETION-01 · clave pública y rutas HTTP (07-12-2026)

`m08_mp_vinculos.clave_publica` (nullable, solo `TEST-` + UUID, única entre vínculos vigentes, inmutable) guarda la `public_key` de la respuesta OAuth del mismo vínculo; ausente, no de prueba o incoherente con una credencial `APP_USR` queda en NULL; la renovación guarda la clave de su propia respuesta (rotación) y nunca hereda ni sustituye otra. Rutas (presentación de M08, sin montaje en rutas demo): `GET …/configuracion-pago`; `POST …/intentos-pago` con el resultado del Brick cuando el pago con tarjeta está compuesto (DH-PAY-01), conservando el contrato inactivo de Preferencias si no lo está; `POST …/intentos-pago/{intentoId}/recuperacion` encaminada por el proveedor del intento; avisos y confirmación sin cambios (`/notificaciones/mercado-pago`, `POST …/confirmacion` de M05). Puerta adicional `URBANPULSE_MP_PAGOS_TARJETA` (cerrada salvo `true`), además de `SANDBOX_CONFIRMED` y `ALLOW_ORDER_CREATION`; sin sección `pagos` y correo del pagador inyectados, las rutas responden 503. URL 3DS entregada solo hacia `hostsDesafio`. Huella candidata v7 + delta: `3e0bb5df80c32553d246b73a1b2c72698eec354674faee0194b625a1643314f6`. Contrato: [contrato HTTP de pago con tarjeta](anexos/contrato-http-pago-tarjeta-r2b.md).

## Adenda FUNCTIONAL-CLOSURE-01 · observabilidad financiera y recorrido E2E simulado (07-12-2026)

Decisión del responsable: priorizar la finalización funcional y mantener Checkout API Payments, OAuth, Card Payment Brick y Split 1:1 como arquitectura financiera principal. Las campañas financieras quedan suspendidas hasta resolver con Mercado Pago el error 2198 («Invalid test user email») observado en SB03P-B; SB03P y SB03P-B conservan sus diarios, referencias e idempotencia.

**Observabilidad.** El módulo hoja `aplicacion/diagnostico-proveedor.ts` define `DiagnosticoProveedor`; el transporte HTTP adjunta el `x-request-id` y `diagnosticoRespuesta` extrae por lista blanca los campos del error. `RechazoSolicitud` y `ErrorProveedor` lo transportan; `registrarRechazo` y `registrarDiagnostico` lo guardan como `diagnosticoMP` en la evidencia del intento, sin DDL ni cambio de huella. La web no lo recibe.

**Proveedor simulado.** `test-m08/proveedor-pagos-simulado.ts` sustituye el puerto `Transporte` del adaptador real de Payments (creación, búsqueda y consulta) con escenarios aprobado, rechazado, pendiente, incierto, rechazo de la solicitud y error de servidor, idempotencia por `X-Idempotency-Key` y resolución tardía. Vive fuera de `src/`, ninguna composición operativa lo importa y sus resultados no acreditan pagos de Mercado Pago.

**Recorrido E2E.** `test-m08/e2e-m05-m08-pagos-simulados.test.ts` compone M05 real (`componerInicioComercialGras`) y M08 real (`componerPreferenciasMp`) sobre el mismo coordinador SQLite v7 + delta, y recorre por HTTP retención → configuración → pago → recuperación → confirmación. Para ello la composición de M05 expone `lectorVigenciaM05` (adición sin cambio de comportamiento). Un pago abierto de Payments deja el intento M08 en `incierto`, por lo que M05 responde `PAGO_INCIERTO` (no `PAGO_EN_PROCESO`) mientras dure.

**Bloqueos de integración.** (1) El delta R2B altera el esquema: sin la migración conjunta (2.22) que reacredite la huella de la instancia piloto, OBS01 declara la base incompatible y no hay confirmación; la prueba E2E simula ese paso en su copia temporal. (2) El agregador HTTPS compartido aún no monta `componerPreferenciasMp`. Detalle en el [anexo de cierre funcional](anexos/cierre-funcional-m08-r2b.md).
