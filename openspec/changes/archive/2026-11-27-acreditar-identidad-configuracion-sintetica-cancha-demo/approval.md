# Revisión del change

- Estado metodológico: Lista para revisión Git — Endurecimiento y staging autorizados (`G7-F12-HARDEN-AND-STAGING-01`)
- Revisión de artefactos: R2 + precisiones P1/P2 con `tasks.md` marcado 7/7 (huellas finales abajo sobre HEAD `c800436650cfb336bb8ee2b4b4b54278b7b35d41`)
- Validación técnica: `openspec validate "acreditar-identidad-configuracion-sintetica-cancha-demo" --strict --no-interactive`, 26/11/2026 America/Lima — `Change 'acreditar-identidad-configuracion-sintetica-cancha-demo' is valid`
- Aprobación Apply: otorgada mediante `URBANPULSE — G7-F12-APPROVE-R2-AND-APPLY-01`
- Evidencia del responsable: `URBANPULSE — G7-F12-APPROVE-R2-AND-APPLY-01` aprobó Apply/Verify y `URBANPULSE — G7-F12-HARDEN-AND-STAGING-01` (26/11/2026) autorizó el endurecimiento transaccional y el staging selectivo de las nueve rutas de G7-F12 sin commit, push, Sync ni Archive
- Verify limpio: conforme (`G7-F12-HARDEN-AND-STAGING-01`: 7/7 tareas completadas, TypeScript 5.9.3 sin errores, 7/7 en suite nueva G7-F12, 493/493 en `disponibilidad` y 825/829 en backend completo con 0 fallos y 4 omitidas por enlaces simbólicos en Windows)
- Selección/staging y commit: staging selectivo autorizado para los nueve archivos de G7-F12 (`G7-F12-HARDEN-AND-STAGING-01`); commit sin autorización
- Push/PR: sin autorización separada
- Sync: pendiente de revisión de destinos
- Cierre/Archive: pendiente del responsable

| Artefacto (R2 + P1/P2 finales) | SHA-256 |
|---|---|
| `proposal.md` | `678f4d9b5a1cca114f94759ad1a4a7eb22bed48be71da5837de49aab090fd893` |
| `specs/acreditacion-sintetica-identidad-configuracion-cancha/spec.md` | `70b0410015458fbe78c2310e009ae6bb2b89b1b8b8facd110c4041f50f1d2800` |
| `design.md` | `cfe96e00b68bd48498ce6d7a29083a9c9ab52cdd8abde03303c1b05779d4f83e` |
| `tasks.md` | `35236b23ae296b28263bd9f19a12b030e7b2b2bdaf1228a8e0075c1333726114` |

## Historial

- 26/11/2026 (`America/Lima`): Definición R1 creada bajo mandato `URBANPULSE — G7-F12-PROPOSE-01`. Huellas R1: `proposal.md` `3b3c937c99ca8676b60f071aab5ed2f4a79058d1e03a0f2914cad1eaa9275bc3`, `spec.md` `3ed1a82e49b6371a2afb381911477a387f5aa077c73e458627797df75edeb079`, `design.md` `67cb70b559fd6c3b30e84f84b5e6ea5833265ac87cc38849c77191ce4e4dfaaa`, `tasks.md` `7a9975b1aea8540ff5d4673d18c7f08d3ee9e4c13853342babe656a4d589373b`.
- 26/11/2026 (`America/Lima`): Revisión R2 aplicada bajo mandato `URBANPULSE — G7-F12-PROPOSE-R2-CORRECTION-01`. Huellas R2 previas a P1/P2: `proposal.md` `772b41228a50c0b69678b71127262244bef014743bb07ad332752d19fd1e59b9`, `spec.md` `d3d86f43359ec94560b7ca9c64d37d79e8f1a03b55428cc076b0619bb6850e85`, `design.md` `9a89aa8e8dbf13f3da80fb8ff29b93295a6c9c3425352fca764aae8eb25c6a2e`, `tasks.md` `34e02e3c8558b8bb704ac24704d1872fcc0e6278780832af84aaeda44f1ac4d2`.
- 26/11/2026 (`America/Lima`): Precisiones P1 y P2 aplicadas y las siete tareas ejecutadas bajo mandato `URBANPULSE — G7-F12-APPROVE-R2-AND-APPLY-01` (con precisión SQL de `SELECT total_changes()` para el contador de conexión).

## Resultado técnico G7-F12-APPLY-RESULT-01

Compilación con TypeScript 5.9.3 (`node node_modules/typescript/bin/tsc -p tsconfig.json`) sin errores y ejecución con `TZ=UTC` y `node --test --test-isolation=none` (Node 24.14.0 en Windows):

| Corrida | Evaluadas | Aprobadas | Fallidas | Omitidas |
|---|---:|---:|---:|---:|
| Suite nueva G7-F12 (`repositorio-evidencias-sinteticas-cancha-sql.test.ts`) | 6 | 6 | 0 | 0 |
| Regresiones de `disponibilidad` (incluye G7-F9, G7-F10, G7-F11 y G7-F12) | 492 | 492 | 0 | 0 |
| Backend completo (24 archivos de prueba) | 828 | 824 | 0 | 4 |

Las 4 omisiones en Windows corresponden a las pruebas históricas de enlaces simbólicos de `app-demo` (`SeCreateSymbolicLinkPrivilege`).

### Matriz de tareas y Verify de escenarios

| Tarea / Escenario | Evidencia ejecutada |
|---|---|
| `1.1` DDL sintético de 5 tablas, FKs `ON DELETE RESTRICT`, `CHECK` e índice único parcial de corte activo | `DDL_ACREDITACION_SINTETICA_CANCHA_DEMO` y prueba `2.1 DDL sintético...` |
| `1.2` `RepositorioEvidenciasSinteticasCanchaSql` con instantánea `BEGIN DEFERRED ... ROLLBACK` y degradación P1 en vía externa | Implementado en `repositorio-evidencias-sinteticas-cancha-sql.ts` sin tocar G7-F9, G7-F10 ni G7-F11 |
| `2.1` Etapas 4 (`fuera-de-alcance`), 6 (`seleccion-desactualizada`), 9 (`seleccion-no-corresponde-al-bloque`) y 10 (`cobertura-de-ocupaciones-insuficiente`) + cruce de medianoche | Prueba `2.1 alcanza legítimamente Etapas 4, 6, 9 y 10...` comprobando estado y motivo exactos |
| `2.2` Distinción de cobertura (P2: Etapa 6 vs Etapa 8 en revisión vacía parcial; `completa` sin `habilita_inventario_bloques`), `>1` revisiones, cortes retirados/incompletos, concesiones de otro recurso/retiradas, desfase de corte, vigencias inválidas y corrupción/FK huérfana/colisión de IDs/fecha no gregoriana | Tres pruebas `2.2 ...` comprobando motivos exactos y `fallo-tecnico` (`contrato-de-evidencia-invalido`) |
| `2.3` Dos conexiones `DatabaseSync` reales en `WAL` y `DELETE` (`SQLITE_BUSY`), tres causas de degradación P1 en vía externa y cero escrituras (`query_only = ON` y `total_changes()`) | Prueba `2.3 aísla la instantánea en WAL y bloquea escrituras en DELETE...` |
| `3.1` y `3.2` Compilación TypeScript, regresiones, validación estricta OpenSpec y preservación de fronteras y pendientes | Compilación limpia, 824/828 PASS, `openspec validate --all --strict --no-interactive` conforme y `git diff --check` limpio |


## Endurecimiento transaccional G7-F12-HARDEN-AND-STAGING-01

- 26/11/2026 (`America/Lima`): En `capturarInstantanea` (`repositorio-evidencias-sinteticas-cancha-sql.ts`), se restringió el `catch` silencioso de `ROLLBACK` exclusivamente al camino donde ya existía excepción previa de lectura (`huboErrorLectura = true`), exigiendo que `ROLLBACK` se complete sin error cuando las lecturas del `try` terminaron con éxito; de este modo, cualquier fallo de cierre transaccional o ruptura prematura de la transacción propaga excepción y devuelve `fallo-tecnico` (`lectura-fallida`), impidiendo emitir evidencia acreditada. `BEGIN DEFERRED` permanece fuera del `try` para no revertir transacciones ajenas.
- Añadida prueba determinista en `repositorio-evidencias-sinteticas-cancha-sql.test.ts` cubriendo: (1) fallo de `BEGIN DEFERRED` con transacción ajena preexistente preservada intacta, (2) error intermedio tras fijar instantánea con liberación de bloqueo `SHARED` y reutilización posterior entre dos conexiones reales, y (3) fallo de `ROLLBACK` tras lecturas exitosas (por ruptura prematura en SQLite real y por fallo directo de cierre). Corridas finales en UTC: G7-F12 `7/7` PASS, `disponibilidad` `493/493` PASS, backend `825/829` PASS (`0` FAIL, `4` SKIP).


## Cierre humano G7-F12-HUMAN-CLOSURE-AND-COMMIT-01

- **Mandato, fecha efectiva y commit técnico aprobado:** `G7-F12-HUMAN-CLOSURE-AND-COMMIT-01`, 26/11/2026 (`America/Lima`), sobre el commit técnico `e7e5cbb7da3ac7a17f37b8ec7c6237d3d07407e9`.
- **Alcance aprobado:** Limitado exclusivamente a las cinco tablas sintéticas aditivas (`DDL_ACREDITACION_SINTETICA_CANCHA_DEMO`) y `RepositorioEvidenciasSinteticasCanchaSql` dentro del entorno `naturaleza: "sintetica"` de demostración local.
- **Coherencia y endurecimiento verificados:** Lectura SQLite coherente en instantánea `BEGIN DEFERRED ... ROLLBACK`, validaciones de concesiones, cortes, vigencias, cobertura de bloques y revisiones (incluida la degradación obligatoria P1 en vía externa y la precedencia P2), y endurecimiento de apertura, lectura intermedia y cierre transaccional (`ROLLBACK`).
- **Verificación técnica aceptada:** 7/7 tareas completadas y Verify conforme. Compilación TypeScript 5.9.3 sin errores; suite G7-F12: `7/7` PASS; regresiones de `disponibilidad`: `493/493` PASS; backend completo en Windows (`TZ=UTC`): `825` PASS, `0` FAIL, `4` SKIP (enlaces simbólicos).
- **Fronteras y contratos preservados:** Contratos, implementaciones y specs principales de G7-F9, G7-F10, G7-F11 y `confirmacion-consistente` conservados intactos.
- **Límites del alcance:** No existe persistencia de ocupaciones, restricciones operativas ni relaciones espaciales (`espacial` y `ocupaciones` permanecen `desconocida: no-inicializada`), por lo que resulta imposible afirmar disponibilidad real ni emitir `impedido` o `compatible-segun-evidencia` con este repositorio.
- **Decisiones y operaciones pendientes:** **PC-04**, **P04-05**, **PC-05**, **PC-11**, **RF13** y **ADR-012** continúan pendientes sin resolverse por suposición. `Sync`, `Archive` y `git push` permanecen sin autorización.
