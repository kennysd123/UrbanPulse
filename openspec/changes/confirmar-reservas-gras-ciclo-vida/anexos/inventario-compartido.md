# Inventario exclusivo y compartido — Incremento B

Rutas relativas a la raíz del repositorio. «Exclusivo» significa que solo lo modifica Claude (M05). «Compartido» exige coordinación con el titular indicado. Estado tras `INCREMENTO-B-M05-MODULAR-APPLY-VERIFY-01`: ningún archivo versionado fue modificado; todos los archivos del Apply son nuevos y están sin seguimiento.

## Exclusivos de Claude (M05) — creados en el Apply modular

| Ruta | Contenido |
|---|---|
| `backend/src/reservas/dominio/confirmacion-gras.ts` | Guardas puras, motivos, proyección de estado, concordancia, solape semiabierto |
| `backend/src/reservas/aplicacion/puertos-confirmacion-gras.ts` | Identidad A3, `SujetoM05`, puertos M08 consumidos, lectores y autoridad de destino expuestos, puertos propios (AD-01, AD-02) |
| `backend/src/reservas/aplicacion/repositorio-reservas-gras.ts` | Puerto de repositorio de Reservas y evaluaciones |
| `backend/src/reservas/aplicacion/confirmar-reserva-gras.ts` | Caso de uso Tx-C (T1/T2), `AutoridadDestinoM05`, `LectorVigenciaM05`, `LectorEvaluacionesM05` |
| `backend/src/reservas/aplicacion/consultar-reservas-gras.ts` | E2-B, E3, E4 y E5; cursor ligado al ámbito; resumen M08 |
| `backend/src/reservas/aplicacion/lectura-reservas-confirmadas-gras.ts` | Productor de ocupación para CF02/CF01/M04/M03/OBS01 |
| `backend/src/reservas/infraestructura/migracion-reservas-gras.ts` | DDL del tramo M05-B y `aplicarTramoM05B` (no registrado) |
| `backend/src/reservas/infraestructura/repositorio-reservas-gras-sql.ts` | Repositorio SQL sobre el `resolverDb` del coordinador |
| `backend/src/reservas/infraestructura/referencia-opaca-cliente.ts` | Referencia opaca HMAC por establecimiento (DH-B09) |
| `backend/src/reservas/presentacion/http-reservas-gras.ts` | Adaptadores E1, E3, E4, E5 y E2-B |
| `backend/src/reservas/presentacion/openapi-reservas-gras.ts` | Fragmentos OpenAPI E1–E5 |
| `backend/test-m05b/**` | `tsconfig.json` propio, entorno, fixture y dobles M08 de prueba, copia contractual del DDL M08 y suite de 30 casos |

No se modificaron los archivos A de M05 (`iniciar-operacion-gras.ts`, `consultar-operacion-gras.ts`, `puertos-inicio-gras.ts`, `repositorio-inicio-gras-sql.ts`, `http-operaciones-gras.ts`, `openapi-operaciones-gras.ts`). Su sustitución o ampliación se resuelve en la composición: E2-B sustituye la rama GET de A, y CF02 consume `LecturaReservasConfirmadasM05`.

## Compartidos pendientes (no modificados)

| Ruta | Titular / coordinación | Pendiente |
|---|---|---|
| `backend/src/piloto/infraestructura/base-https.ts` | Coordinación (A4) | Registrar v7 conjunta: `DDL_M08_CONTINUIDAD_GRAS` → `MIGRACION_RESERVAS_GRAS`, guarda de huella `i === 6`, `huella_esquema` y `user_version = 7` |
| `backend/src/piloto/infraestructura/coordinador-inicio-gras.ts` | Coordinación (A4) | Listas de tablas e índices esperados del Incremento B; capacidades compartidas con M08 |
| `backend/src/reservas/infraestructura/composicion-inicio-gras.ts` | Coordinación (A4) + Claude | Montar Tx-C con `RepositorioContinuidadGrasSql` (M08) y adaptar AD-01 (revalidación por rol con huella por petición) y AD-02 (CF01 + espacio + OBS01) |
| `backend/src/app-usuarios.ts` / agregador HTTPS | Coordinación (A4/A5.1) | Montar `crearHttpReservasGras` y `crearHttpOperacionGrasB` (en lugar del GET de A); agregar `openapiReservasGras()` y `openapiOperacionGrasB()` y retirar el GET de A del OpenAPI; prueba de paridad (AC-B30) |
| `backend/tsconfig.json` y `scripts/run-tests.mjs` | Coordinación | Incluir `test-m05b` en la regresión global, o mover la suite a `test/` |
| `backend/src/disponibilidad/infraestructura/autoridad-piloto-m04.ts` y `evaluadorObs01PorDefecto` | M04 / OBS01 | Rechazar `excluida` con productor habilitado; nueva acreditación (AC-B15, AC-B26) |
| `backend/src/disponibilidad/aplicacion/condiciones-gras-cf02.ts` | CF02 (A1) | Consumir `LecturaReservasConfirmadasM05` (AC-B13, AC-B23, AC-B24) |
| Escritores CF01, M04 y M03 y desactivación de recursos | Titulares respectivos | Guarda de Reservas y retenciones activas (DH-B06, DH-B07; AC-B25) |
| `backend/src/pagos/**` | **Codex (M08)** | Ya entregado en su worktree; composición de la Tx-C con `AutoridadDestinoM05` y `LectorVigenciaM05` reales |
| `backend/test/integracion/**` | Coordinación | AC-B09, AC-B13 a AC-B15, AC-B23 a AC-B26 y AC-B30 integrados |
| `frontend/**` | Antigravity | No se modifica. Conformidad con el [delta E2](delta-e2-antigravity.md) |
| `openspec/specs/**` | Responsable humano (Sync) | Solo mediante Sync autorizado |

## Fuera de inventario

`openspec/changes/operar-inicio-comercial-reservas-gras/**` (R4, sin modificar), `Doc/**` (etapas cerradas), el checkout custodio y el worktree de Codex `D:\UrbanPulse-Worktrees\Sprint03-M08-Continuidad` (solo leído).
