# Inventario exacto candidato por carril (R4)

Cada línea identifica una ruta relativa a la raíz. Los nombres nuevos son propuestas para congelar y los archivos existentes se modifican solo si el alcance aprobado lo requiere. Las listas no autorizan cambios hoy. Se distingue expresamente entre:
- **Inventario exclusivo autorizado R3/R4 (techo máximo):** `19` (A1) / `11` (A2) / `8` (A3) = `38` rutas máximas.
- **Inventario efectivo entregado y estado de recepción A4:** `19` (A1) + `11` (A2-R2) + `4` (A3) = **`34` archivos exclusivos entregados**. **A2** y **A3** cuentan con recepción formal aceptada en A4 (`A4-A2-R2-CONTROLLED-RECEPTION-RESULT-01.md` y `A4-A3-M08-CONTROLLED-RECEPTION-RESULT-01.md`). **A1** conserva entrega modular y revisión contractual, pero su recepción definitiva posterior a R4 permanece pendiente. A3 implementó únicamente 4 rutas porque las 4 restantes estaban condicionadas a necesidad comprobada; no constituyen tareas pendientes ni se solicita ampliar A3.
- **Inventario candidato de remediación R4:** focalizado en A1 (dentro de sus 19 rutas), focalizado en A2 (dentro de sus 11 rutas) y sin cambios previstos en A3 (4 rutas efectivas preservadas).
- **Responsables operativos vigentes:** Custodia R4: **Antigravity**; A1: **Claude**; A2: **Antigravity**; A3: **Antigravity** (anteriormente Codex 02); A4 y A5.1: **Antigravity** (anteriormente Codex 01); A5.2: postergada. Se preservan las asignaciones originales como antecedente histórico sin renombrar ramas ni worktrees.

## A1 · exclusivos (19 rutas, sin ampliación)

- `backend/src/establecimientos/aplicacion/politica-comercial-gras.ts`
- `backend/src/establecimientos/dominio/politica-comercial-gras.ts`
- `backend/src/establecimientos/infraestructura/repositorio-politica-comercial-gras-sql.ts`
- `backend/src/establecimientos/infraestructura/migracion-politica-comercial-gras.ts`
- `backend/src/establecimientos/presentacion/http-politica-comercial-gras.ts`
- `backend/src/establecimientos/presentacion/openapi-politica-comercial-gras.ts`
- `backend/src/recursos/aplicacion/configuracion-comercial-gras.ts`
- `backend/src/recursos/dominio/configuracion-comercial-gras.ts`
- `backend/src/recursos/infraestructura/repositorio-configuracion-comercial-gras-sql.ts`
- `backend/src/recursos/infraestructura/migracion-configuracion-comercial-gras.ts`
- `backend/src/recursos/presentacion/http-configuracion-comercial-gras.ts`
- `backend/src/recursos/presentacion/openapi-configuracion-comercial-gras.ts`
- `backend/src/disponibilidad/aplicacion/condiciones-gras-cf02.ts`
- `backend/src/disponibilidad/dominio/resolver-condiciones-gras.ts`
- `backend/src/disponibilidad/presentacion/http-condiciones-gras.ts`
- `backend/src/disponibilidad/presentacion/openapi-condiciones-gras.ts`
- `backend/test/establecimientos/politica-comercial-gras.test.ts`
- `backend/test/recursos/configuracion-comercial-gras.test.ts`
- `backend/test/disponibilidad/condiciones-gras-cf02.test.ts`

*Impacto R4 en A1:* D3 (`d3-df-a02-cf02.patch`), D4 mínima (`condiciones-gras-cf02.ts` y pruebas), D9 (`d9-transporte-413-415.patch`), cota de 24 bloques y actualización de fragmentos OpenAPI tras aprobar R4.

## A2 · exclusivos (11 rutas, sin ampliación)

- `backend/src/reservas/aplicacion/iniciar-operacion-gras.ts`
- `backend/src/reservas/aplicacion/consultar-operacion-gras.ts`
- `backend/src/reservas/aplicacion/puertos-inicio-gras.ts`
- `backend/src/reservas/dominio/seleccion-gras.ts`
- `backend/src/reservas/infraestructura/repositorio-inicio-gras-sql.ts`
- `backend/src/reservas/infraestructura/migracion-padres-inicio-gras.ts`
- `backend/src/reservas/infraestructura/migracion-resultado-inicio-gras.ts`
- `backend/src/reservas/presentacion/http-operaciones-gras.ts`
- `backend/src/reservas/presentacion/openapi-operaciones-gras.ts`
- `backend/test/reservas/inicio-operacion-gras.test.ts`
- `backend/test/reservas/recuperacion-operacion-gras.test.ts`

*Impacto R4 en A2:* Remediación focalizada por la cota de 24 bloques (preservando `OBS-A2-05`, `OBS-A2-06`, 600 s, idempotencia, recuperación histórica y frontera participante) y ajuste futuro de lectura portátil de fixture en coordinación con A4 (`OBS-A4-01`).

## A3 · Antigravity (anteriormente Codex 02) · techo autorizado 8 / efectivo entregado y recibido 4

### Implementados efectivamente y recibidos por A4 (4 rutas)
- `backend/src/pagos/aplicacion/obligacion-inicio-gras.ts`
- `backend/src/pagos/infraestructura/repositorio-obligacion-inicio-sql.ts`
- `backend/src/pagos/infraestructura/migracion-obligacion-inicio.ts`
- `backend/test-m08/obligacion-inicio-gras.test.ts`

### Techo autorizado condicional no requerido (4 rutas, sin deuda ni obligación de crear)
- `backend/src/pagos/aplicacion/puertos.ts`
- `backend/src/pagos/aplicacion/gestion-pagos.ts`
- `backend/test-m08/compatibilidad-cf01.test.ts`
- `backend/test-m08/preservacion.test.ts`

*Impacto R4 en A3:* Sin modificaciones funcionales previstas, condicionado a demostrar las 10 garantías de D4 mínima.

## A4 · Antigravity (anteriormente Codex 01) · compartidos reservados (incluye candidato `OBS-A4-01` y `BLQ-A4-01`)

- `backend/src/app-usuarios.ts`
- `backend/src/usuarios/infraestructura/repositorio-acceso-sql.ts` (reutilización pura `consultarPrincipalPorHuella` para `BLQ-A4-01`)
- `backend/src/piloto/infraestructura/base-https.ts`
- `backend/src/piloto/infraestructura/composicion-inicio-gras.ts`
- `backend/src/disponibilidad/infraestructura/autoridad-piloto-m04.ts`
- `backend/src/disponibilidad/infraestructura/autoridad-cf01.ts`
- `backend/src/disponibilidad/infraestructura/politica-operativa-piloto.ts`
- `backend/src/app-acreditaciones-m04.ts`
- `backend/src/usuarios/presentacion/swagger-usuarios.ts`
- `backend/tsconfig.json`
- `backend/tsconfig.demo-publica.json`
- `backend/test-m08/tsconfig.json`
- `backend/scripts/run-tests.mjs`
- `backend/test/fixtures/canon-v2-vectores.json` (copia portátil candidata `OBS-A4-01`, sin materializar aún)
- `backend/test/integracion/inicio-comercial-gras-https.test.ts`
- `backend/test/integracion/inicio-comercial-gras-concurrencia.test.ts`
- `backend/test/integracion/inicio-comercial-gras-migracion.test.ts`
- `backend/test/integracion/inicio-comercial-gras-openapi.test.ts`
- `frontend/vite.config.ts`
- `frontend/src/app/App.tsx`
- `frontend/src/shared/api/idempotency.ts`
- `frontend/scripts/check-module-boundaries.mjs`
- `frontend/src/modules/disponibilidad/pages/CourtAgendaHttpsPage.tsx`

## A5 · exclusivos condicionados a ratificación (`5.2` postergada)

- `frontend/src/modules/reservas/index.ts`
- `frontend/src/modules/reservas/types/operaciones.https.ts`
- `frontend/src/modules/reservas/api/operaciones.https.api.ts`
- `frontend/src/modules/reservas/pages/ClientReserveStartHttpsPage.tsx`
- `frontend/src/modules/reservas/pages/ClientOperationDetailHttpsPage.tsx`
- `frontend/src/modules/establecimientos/types/politicaComercial.https.ts`
- `frontend/src/modules/establecimientos/api/politicaComercial.https.api.ts`
- `frontend/src/modules/establecimientos/pages/OwnerCommercialPolicyHttpsPage.tsx`
- `frontend/src/modules/recursos/pages/OwnerResourceCommercialHttpsPage.tsx`
- `frontend/tests/a5-comercial-gras.test.ts`

## Artefactos OpenSpec de custodia central

El historial R3 aprobado permanece intacto en [SHA256SUMS-R3-APROBADA.txt](../SHA256SUMS-R3-APROBADA.txt) y [approval.md](../approval.md). El inventario candidato R4 figura en [SHA256SUMS-R4-CANDIDATA.txt](../SHA256SUMS-R4-CANDIDATA.txt).
