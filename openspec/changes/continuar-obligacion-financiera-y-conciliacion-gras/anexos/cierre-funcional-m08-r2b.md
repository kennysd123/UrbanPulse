# Cierre funcional M08 R2B: candidato de integración

- **Mandato:** FUNCTIONAL-CLOSURE-01 (2026-12-07).
- **Rama:** `codex/sprint03-m08-r2b-mercadopago`, sobre `02bf1ac` (SQLite v7). Sin staging, commit ni push.
- **Estado:** candidato estable para que Codex lo revise e integre. No aprueba producción, ADR-012 ni pagos reales.

## 1. Tres estados distintos

| Estado | Alcance |
| --- | --- |
| **Implementación funcional completada** | M08 Checkout API Payments: vínculo OAuth con `public_key`, configuración del Brick, creación con `application_fee`, idempotencia, clasificación, recuperación por búsqueda, rechazo 400/422 confirmado por búsqueda, 3DS, aprobado tardío, avisos, diagnóstico saneado del proveedor y aplicación única con la confirmación M05. Acreditado con dobles: suite M08 132/132, con el recorrido E2E M05→M08 (E2E-PAY-01…06) sobre las composiciones reales y un proveedor simulado |
| **Integración conjunta pendiente** | Migración conjunta del delta R2B con reacreditación de huella y OBS01 (2.22). Montaje de `componerPreferenciasMp` en el agregador HTTPS compartido con M01/M02/M05 reales (2.25). Implementación del Brick en la web (Antigravity). Paridad OpenAPI/Swagger del agregado |
| **Acreditación financiera externa pendiente** | Ningún pago sandbox creado: SB03P (HTTP 400, causa no conservada) y SB03P-B (HTTP 400, causa 2198 «Invalid test user email») cerrados sin pago. Campañas suspendidas hasta resolver 2198 con Mercado Pago (2.26). Split 1:1 efectivo, liquidación, devoluciones y producción sin evidencia |

## 2. Archivos del candidato

### Producción (`backend/src`)

| Archivo | Cambio |
| --- | --- |
| `pagos/aplicacion/diagnostico-proveedor.ts` | Nuevo. Tipo `DiagnosticoProveedor` y `diagnosticoDe`, módulo hoja sin dependencias |
| `pagos/aplicacion/pagos-api.ts`, `preferencias.ts`, `checkout-pagos-api.ts`, `vinculos-preferencias.ts` | Contrato Payments, registro de diagnósticos y servicio `CheckoutPagosApi` |
| `pagos/aplicacion/continuidad-gras.ts` (modificado) | `cerrarSinEfecto` y exclusión del puerto histórico para Preferencias |
| `pagos/infraestructura/adaptador-pagos-api-http.ts`, `adaptador-preferencias-http.ts` | Adaptadores HTTP endurecidos; `x-request-id` y diagnóstico por lista blanca |
| `pagos/infraestructura/composicion-preferencias.ts`, `custodia-preferencias.ts`, `migracion-preferencias.ts`, `repositorio-preferencias.ts`, `seguridad-preferencias.ts` | Composición con puertas cerradas por defecto, custodia cifrada, delta candidato y repositorio |
| `pagos/infraestructura/repositorio-continuidad-gras-sql.ts` (modificado) | `cerrarSinEfecto` |
| `pagos/presentacion/` | Rutas HTTP y OpenAPI de vínculo, configuración, intentos, recuperación y avisos |
| `reservas/infraestructura/composicion-inicio-gras.ts` (modificado) | Solo expone `lectorVigenciaM05`, que la composición M08 recibe como `m05`. Sin cambio de comportamiento |

### Pruebas (`backend/test-m08`)

- Arneses: `arnes-preferencias.ts`, `arnes-composicion.ts`.
- **Proveedor simulado exclusivo de pruebas:** `proveedor-pagos-simulado.ts`.
- Suites: `pagos-api`, `checkout-pagos-api`, `pagos-http`, `preferencias-*` y `preservacion` (modificada).
- **E2E:** `e2e-m05-m08-pagos-simulados.test.ts`.

## 3. Proveedor simulado

- **Puerto:** sustituye `Transporte`, el puerto HTTP del adaptador real, de modo que el adaptador, la custodia, el registro y la continuidad se ejecutan sin cambios.
- **Escenarios:** `aprobado`, `rechazado`, `pendiente`, `incierto` (pago creado y respuesta perdida), `rechazo_solicitud` (400 con `cause[]` y `x-request-id`) y `error_servidor`; además, la resolución tardía con `resolver(referencia, estado)`.
- **Idempotencia del proveedor:** la misma `X-Idempotency-Key` devuelve el mismo pago.
- **Aislamiento:** vive en `test-m08/`, fuera de `src/` y del inventario de `tsconfig.json`. Ninguna composición operativa lo importa y nunca abre red. Las puertas solo se abren en la prueba.
- **Límite:** sus resultados no son pagos de Mercado Pago ni acreditan comisiones, Split o liquidación.

| Prueba | Verifica |
| --- | --- |
| E2E-PAY-01 | Aprobado: importes, comisión y pagador fijados por el backend; repetición sin segundo POST; dos confirmaciones concurrentes producen una reserva y una aplicación; resumen financiero; acceso ajeno neutral |
| E2E-PAY-02 | Rechazado: 409 `PAGO_RECHAZADO`; nuevo intento con otra clave aprobado y confirmado |
| E2E-PAY-03 | Pendiente: bloquea la confirmación y otro pago; la resolución posterior se recupera y confirma |
| E2E-PAY-04 | Incierto: sin reintento; la búsqueda recupera el aprobado; un solo POST y un solo pago |
| E2E-PAY-05 | Rechazo de la solicitud (400): incierto hasta la búsqueda vacía tras el margen; diagnóstico solo en evidencia |
| E2E-PAY-06 | Pago tardío: aprobado tras vencer la retención, `aplicable: false`, 409 `RETENCION_EXPIRADA`, sin reserva ni aplicación; el aprobado se conserva para conciliación |

## 4. Contratos

- **HTTP para la web:** [contrato de pago con tarjeta](contrato-http-pago-tarjeta-r2b.md), con las aclaraciones de §7 comprobadas en el E2E. Es un candidato estable sujeto a la conformidad de Antigravity.
- **M05/M08:** [contrato común R1](contrato-comun-m05-m08-r1.md), sin cambios.
- **Composición:** `componerPreferenciasMp` recibe el coordinador A3, `lectorVigenciaM05`, la revalidación M01, la titularidad M02, el transporte, las claves de custodia, la configuración, las puertas y el correo del pagador.

## 5. Bloqueos concretos

1. **Huella de esquema tras el delta (2.22).** El delta R2B cambia el esquema; si la migración conjunta no reacredita la huella de `disponibilidad_instancia`, `AutoridadPilotoM04` declara la base incompatible y no hay OBS01 ni confirmación. El E2E simula ese paso solo en su copia temporal. Responsable: el custodio SQLite, en la integración conjunta.
2. **Montaje en el agregador (2.25).** El agregador HTTPS compartido aún no compone M08 Payments. Requiere la revalidación M01 real (sesión y rol), la titularidad M02, `lectorVigenciaM05` y el coordinador de M05, la custodia y los secretos fuera del repositorio, y las puertas cerradas.
3. **Error 2198 (2.26).** La corrección del `payer.email` para Payments API no está documentada. Hay una consulta a soporte preparada con el `x-request-id` `1674a5a5-70da-49b7-a994-cf2207097d4f`. Esto no bloquea la integración funcional, solo la acreditación externa.
4. **Script M08.** `scripts/test-cf01-m08-r1.ps1` devolvió código de salida 0 con pruebas fallidas durante este trabajo. Hay que revisar el resultado TAP, no solo el código de salida.
