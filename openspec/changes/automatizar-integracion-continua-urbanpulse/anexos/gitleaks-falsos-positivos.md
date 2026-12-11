# Gitleaks: evidencia de los falsos positivos excluidos

Mandatos: `REPOSITORY-CLEANUP-CI-AUTHORSHIP-01` (detección y exclusión) y `REPOSITORY-CLEANUP-FINAL-RATIFICATION-01` (ratificación condicionada a esta evidencia). Revisión del 2026-12-11 con gitleaks 8.30.1 (`gitleaks git`, regla `generic-api-key`) sobre todo el historial hasta `85892d0`.

Cada fila corresponde a una línea exacta de `.gitleaksignore` (`commit:archivo:regla:línea`). La exclusión es individual: no se desactivó ninguna regla ni se añadieron allowlists, y el mismo valor vuelve a detectarse en cualquier otro commit, archivo o línea.

## Criterios verificados

1. **Token de tarjeta `ff8080814c11e237014c1ff593b57b4d`.** Es el valor de ejemplo del campo `token` en la solicitud `POST https://api.mercadopago.com/v1/payments` de la documentación pública de Mercado Pago: *Checkout API → Recibir pagos con tarjetas guardadas*, sección «4. Crear el pago» (https://www.mercadopago.com.pe/developers/es/docs/checkout-api/cards-and-customers-management/receive-payments-with-saved-cards, consultada el 2026-12-11). En UrbanPulse aparece solo en pruebas con el proveedor simulado y en `EJ_PAGO` de `openapi-preferencias.ts`, que solo se usa como `examples` del documento OpenAPI. No corresponde a ninguna cuenta ni credencial, y un token de tarjeta es de un solo uso.
2. **Valores de `Idempotency-Key`** (`clave-…`, `idem-…`). Son literales escritos a mano en archivos de prueba, como valor de esa cabecera en peticiones a servidores efímeros de prueba. No son secretos, no se derivan de ninguna credencial y no se usan fuera de las pruebas.

## Huellas

| Commit | Archivo | Línea | Tipo | Valor detectado | Origen |
|---|---|---|---|---|---|
| `6981153` | `backend/test-m08/e2e-m05-m08-pagos-simulados.test.ts` | 33 | Prueba | `ff8080814c11e237014c1ff593b57b4d` | Documentación pública de Mercado Pago |
| `6981153` | `backend/test-m08/pagos-api.test.ts` | 12 | Prueba | `ff8080814c11e237014c1ff593b57b4d` | Documentación pública de Mercado Pago |
| `6981153` | `backend/test-m08/checkout-pagos-api.test.ts` | 46 | Prueba | `ff8080814c11e237014c1ff593b57b4d` | Documentación pública de Mercado Pago |
| `6981153` | `frontend/tests/m08-payments.test.ts` | 217 | Prueba | `ff8080814c11e237014c1ff593b57b4d` | Documentación pública de Mercado Pago |
| `6981153` | `backend/src/pagos/presentacion/openapi-preferencias.ts` | 20 | Ejemplo OpenAPI (`examples`) | `ff8080814c11e237014c1ff593b57b4d` | Documentación pública de Mercado Pago |
| `6981153` | `backend/test-m08/pagos-http.test.ts` | 22 | Prueba | `ff8080814c11e237014c1ff593b57b4d` | Documentación pública de Mercado Pago |
| `02bf1ac` | `backend/test/integracion/incremento-b-m05-m08.test.ts` | 572 | Prueba | `clave-inc-b-adelanto-01` | Sintético (literal de prueba) |
| `02bf1ac` | `backend/test/integracion/incremento-b-m05-m08.test.ts` | 1085 | Prueba | `idem-bloq-res-0001` | Sintético (literal de prueba) |
| `435c3b9` | `backend/test/integracion/inicio-comercial-gras-integrado.test.ts` | 431 | Prueba | `clave-integrada-r4-0001` | Sintético (literal de prueba) |
| `435c3b9` | `backend/test/integracion/inicio-comercial-gras-integrado.test.ts` | 464 | Prueba | `clave-integrada-r4-0001` | Sintético (literal de prueba) |
| `435c3b9` | `backend/test/integracion/inicio-comercial-gras-integrado.test.ts` | 481 | Prueba | `clave-integrada-r4-0001` | Sintético (literal de prueba) |
| `435c3b9` | `backend/test/integracion/inicio-comercial-gras-integrado.test.ts` | 541 | Prueba | `clave-integrada-r4-0001` | Sintético (literal de prueba) |
| `435c3b9` | `backend/test/integracion/inicio-comercial-gras-integrado.test.ts` | 771 | Prueba | `clave-64-25-bloques-01` | Sintético (literal de prueba) |
| `435c3b9` | `backend/test/integracion/inicio-comercial-gras-integrado.test.ts` | 784 | Prueba | `clave-64-24-bloques-01` | Sintético (literal de prueba) |
| `435c3b9` | `backend/test/reservas/inicio-operacion-gras.test.ts` | 376 | Prueba | `clave-idempotente-0001` | Sintético (literal de prueba) |
| `435c3b9` | `backend/test/reservas/inicio-operacion-gras.test.ts` | 400 | Prueba | `clave-idempotente-0002` | Sintético (literal de prueba) |
| `435c3b9` | `backend/test/reservas/inicio-operacion-gras.test.ts` | 418 | Prueba | `clave-idempotente-0003` | Sintético (literal de prueba) |
| `435c3b9` | `backend/test/reservas/inicio-operacion-gras.test.ts` | 1112 | Prueba | `clave-r4-24-bloques-01` | Sintético (literal de prueba) |
| `435c3b9` | `backend/test/reservas/inicio-operacion-gras.test.ts` | 1133 | Prueba | `clave-r4-25-bloques-01` | Sintético (literal de prueba) |

## Cómo verificarlo

```powershell
# Contenido exacto de cada huella (commit, archivo, línea):
git show <commit>:<archivo>      # y consultar la línea indicada
# Escaneo completo con las exclusiones (debe terminar con 0 hallazgos):
gitleaks git --log-opts HEAD --redact=100
```

Antes de existir `.gitleaksignore`, ese mismo escaneo sobre el historial hasta `7f5d0e7` informaba exactamente estas 19 huellas: es el antecedente registrado en `approval.md` para `REPOSITORY-CLEANUP-CI-AUTHORSHIP-01`.
