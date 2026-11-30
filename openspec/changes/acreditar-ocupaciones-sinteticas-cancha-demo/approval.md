# Revisión del change

- Estado metodológico: **`Lista para revisión Git — Apply y Verify completados (pendiente de revisión y aprobación técnica humana)`** (`Apply` + `Verify` ejecutados bajo `URBANPULSE — G7-F13-APPLY-AND-VERIFY-01` y `URBANPULSE — G7-F13-APPLY-HEAD-RECONCILIATION-02` sobre `HEAD` `4d28f575fa9edb925d91d8b137c172fabee67c18`, preservando byte a byte `.openspec.yaml`, `proposal.md`, `spec.md` y `design.md` de `Propose R3`; **`staging`, `commit`, `push`, `PR`, `Sync`, `Archive` y `G7-F14` permanecen sin autorización**)
- Revisión de artefactos: **Aprobada documentalmente sobre las huellas SHA-256 de `Propose R3`** (originada en `HEAD` `b3a6035ed1bba9d732ff069ad65ecb1814542c5c` y reconciliada sobre su descendiente integrado `4d28f575fa9edb925d91d8b137c172fabee67c18`; registros y tablas históricas `Propose R1`, `Propose R2`, `Propose R2 + registro BLQ-2` y `Propose R3` preservados íntegros abajo)
- Validación técnica: `openspec validate "acreditar-ocupaciones-sinteticas-cancha-demo" --strict --no-interactive` (`valid`), `openspec validate --all --strict --no-interactive` (`Totals: 11 passed, 0 failed`), `./scripts/check-sdd.ps1` conforme y `tsc -p tsconfig.json` con `0` errores, 27/11/2026 `America/Lima`
- Decisión humana sobre `BLQ-G7-F13-P2-01` (`URBANPULSE — G7-F13-BLQ2-DECISION-AND-MICRO-PROPOSE-01`, 27/11/2026):
  - **Seleccionada en diseño:** **`BLQ-2`** (validación puntual de incoherencia de corte y contradicciones de respaldo de ocupaciones dentro del evaluador de Dominio).
  - **Rechazada:** **`BLQ-1`** (se rechaza degradar globalmente `paquete.coherencia` y se rechaza cualquier excepción que adelante indiscriminadamente incoherencias de ocupación a la Etapa 2).
  - **Motivos de precedencia `D5`:** `BLQ-1` alteraba la precedencia normativa en cinco de los diez casos combinados —pisando Etapa 6 (`seleccion-desactualizada`), Etapa 9 (`entrada-invalida: seleccion-no-corresponde-al-bloque`) y Etapa 5 (`configuracion-desconocida`), y ocultando `evidencia-contradictoria` en Etapa 10—, mientras que evitarlo desde SQLite duplicaría reglas de Dominio en Infraestructura (`ADR-002`). `BLQ-2` preserva 10/10 casos en Dominio.
  - **Alcance exacto de la excepción limitada a `DH-G7-F13-01`:** únicamente se autoriza proponer un helper interno puro en `backend/src/disponibilidad/dominio/evaluar-disponibilidad-cancha.ts` y pruebas dirigidas en `backend/test/disponibilidad/dominio/evaluar-disponibilidad-cancha.test.ts` para proteger las Etapas 8 y 10 y los retornos concluyentes dependientes de ellas (`bloque-no-configurado` y `uso-incompatible`), manteniendo intactos los contratos de Dominio y Aplicación, G7-F10, G7-F11 y G7-F12.
  - **Prerrequisito completado y archivado:** dicha modificación (`BLQ-2 R2/R3`, incluida la opción A de `D5` en Etapa 8) fue completada, cerrada con aprobación humana, sincronizada en `bef2b80eba30058de820cae8f8f90f666335e4ef` y archivada formalmente en `b3a6035ed1bba9d732ff069ad65ecb1814542c5c` bajo [validar-corte-ocupaciones-evaluador-cancha](../archive/2026-11-27-validar-corte-ocupaciones-evaluador-cancha/approval.md). **Posteriormente, `Propose R3` fue aprobada documentalmente y `Apply` + `Verify` (junto con su remediación puntual `G7-F13-INDEPENDENT-AUDIT-REMEDIATION-01`) fueron autorizados y ejecutados de forma independiente; el resultado permanece sujeto a aceptación técnica humana.**
- Aprobación Apply: **Autorizada por el responsable** mediante `URBANPULSE — G7-F13-APPLY-AND-VERIFY-01` y `URBANPULSE — G7-F13-APPLY-HEAD-RECONCILIATION-02` (27/11/2026, sobre `HEAD` `4d28f575fa9edb925d91d8b137c172fabee67c18`; `9/9` tareas completadas y verificadas en [tasks.md](tasks.md); **aprobación técnica del resultado pendiente de revisión humana**)
- Evidencia del responsable:
  - `URBANPULSE — G7-F13-PROPOSE-R1-01` (27/11/2026): autorizó `Propose R1` con `DH-G7-F13-01`, `DH-G7-F13-02` y `DH-G7-F13-03`.
  - `URBANPULSE — G7-F13-PROPOSE-R2-CORRECTION-01` (27/11/2026): autorizó exclusivamente la revisión documental `Propose R2` sin aprobar `BLQ-1`, `BLQ-2` ni `Apply`.
  - `URBANPULSE — G7-F13-BLQ2-DECISION-AND-MICRO-PROPOSE-01` (27/11/2026): seleccionó `BLQ-2`, rechazó `BLQ-1`, acotó la excepción a `DH-G7-F13-01` y ordenó crear solo en `Propose` el micro-change previo `validar-corte-ocupaciones-evaluador-cancha`, sin autorizar `Apply` ni cambios de código.
  - `URBANPULSE — G7-F13-PROPOSE-R3-DOCUMENT-UPDATE-01` (27/11/2026): tras el archivo formal de `BLQ-2` (`b3a6035ed1bba9d732ff069ad65ecb1814542c5c`) y la auditoría `G7-F13-POST-BLQ2-READINESS-RESULT-01`, autorizó actualizar exclusivamente la documentación activa de `G7-F13` a `Propose R3`, manteniendo prohibidos `Apply`, `staging`, `commit`, `push`, `Sync`, `Archive` y `G7-F14`.
  - `URBANPULSE — G7-F13-PROPOSE-R3-HUMAN-APPROVAL-01` (27/11/2026): aprobó documentalmente `Propose R3` sobre sus cuatro huellas SHA-256 y `.openspec.yaml` como línea base para un futuro `Apply`, manteniendo `Apply` pendiente de autorización independiente y las `9` tareas en `[ ]`.
  - `URBANPULSE — G7-F13-APPLY-AND-VERIFY-01` + `URBANPULSE — G7-F13-APPLY-HEAD-RECONCILIATION-02` (27/11/2026): autorizó independientemente `Apply` + `Verify` de las `9` tareas de `G7-F13` sobre el `HEAD` integrado `4d28f575fa9edb925d91d8b137c172fabee67c18` (ancestro `b3a6035ed1bba9d732ff069ad65ecb1814542c5c` verificado), sin autorizar `staging`, `commit`, `push`, `PR`, `Sync`, `Archive` ni `G7-F14`.
- Verify limpio: **Conforme (`0` CRITICAL, `0` WARNING, `0` SUGGESTION)** — `9/9` tareas, `5/5` requisitos `SHALL`, `15/15` escenarios normativos y `6/6` condiciones técnicas de `design.md` §3.4 verificados en `TZ=UTC` (`99/99` subpruebas en suite G7-F13; `628/628` en Disponibilidad; `135/135` en Establecimientos; `967` aprobadas, `0` fallos y `4` omitidas por symlinks en Windows sobre las `25` suites compiladas del backend)
- Selección/staging y commit: sin autorización
- Push/PR: sin autorización separada
- Sync: pendiente de revisión de destinos
- Cierre/Archive: pendiente del responsable

## Huellas vigentes (`Propose R3` — aprobadas documentalmente; `Apply` pendiente de autorización independiente)

| Artefacto (`Propose R3`) | SHA-256 |
|---|---|
| `proposal.md` | `40775bb587d60f9f20b58aee87601b7593fe0e1388d1b79c77948576fbeb3bbb` |
| `specs/acreditacion-sintetica-ocupaciones-cancha/spec.md` | `4e412793617ed6f932ecb5836f1283dfb03519af3a98b6dad20de75bf2b853b8` |
| `design.md` | `f1d887a7a463afed81d2dfb481b43c487684d1c5b824731ef7311c33e5706855` |
| `tasks.md` | `ae3b974f59a5bc078f149b149e98bb7a81552bd6e57f2ba59517d6929279bc50` |
| `.openspec.yaml` *(inalterado)* | `d80b853b48e4aa975645172ad7ef5fa151e0123233d254d536f1f288336f6023` |

## Registro histórico preservado (`Propose R2 + registro BLQ-2` — pendiente de cierre del micro-change previo y aprobación de Apply)

| Artefacto (`Propose R2 + BLQ-2`) | SHA-256 |
|---|---|
| `proposal.md` | `590906d868460bd2f68158a2c9683d24a8c9ccb9d6b44ed73b7ee2aec0ffdd33` |
| `specs/acreditacion-sintetica-ocupaciones-cancha/spec.md` | `f40d98003e23c133eed19fdef1e13ac242a2e0e16b4733cfb2df895abe8f1867` |
| `design.md` | `24d6dc1e0aeaf9229450f249be0ad0cfb3aa696482e1746ad2c0507389a204d3` |
| `tasks.md` | `15d06ecc185592fc62378cbcf15a446092b99b14204c297be1c3868a46c61042` |

## Registro histórico preservado (`Propose R2` inicial)

| Artefacto (`Propose R2`) | SHA-256 |
|---|---|
| `proposal.md` | `fc41ba852a8810ed8615139cae582ec66ad90b5d5d260de217b3bdb32798f26c` |
| `specs/acreditacion-sintetica-ocupaciones-cancha/spec.md` | `f40d98003e23c133eed19fdef1e13ac242a2e0e16b4733cfb2df895abe8f1867` |
| `design.md` | `1bff4dbcaa5a9bc6d165209b46115047a2a1bd2d5abb62b3e65e53a5df4c9c66` |
| `tasks.md` | `15d06ecc185592fc62378cbcf15a446092b99b14204c297be1c3868a46c61042` |

## Registro histórico preservado (`Propose R1`)

| Artefacto (`Propose R1`) | SHA-256 |
|---|---|
| `proposal.md` | `5fe2d2f52ac52db4c92fde8e7b92410def133965ab912edbee38e87f41ebdf8d` |
| `specs/acreditacion-sintetica-ocupaciones-cancha/spec.md` | `2d432156585c3fd06a3e1a306a84dba11cdb02eee3db1d6822bd568b8e6bae06` |
| `design.md` | `4cf7db4090f943058e32d76ca0af4c813ea6062eeea4be1c5a158a3cb8f92874` |
| `tasks.md` | `728e122e181c7e5c66a22d8fcf691a2347cb5f5dbfdd2261535929d83765afc8` |

## Historial

- 27/11/2026 (`America/Lima`): Creación del scaffold oficial `openspec/changes/acreditar-ocupaciones-sinteticas-cancha-demo/` y redacción de `Propose R1` bajo mandato `URBANPULSE — G7-F13-PROPOSE-R1-01`, incorporando `DH-G7-F13-01` (repositorio y capability aditivos sin tocar G7-F9 a G7-F12), `DH-G7-F13-02` (cobertura parcial acotada a faltantes de delimitación desconocida) y `DH-G7-F13-03` (guardas previas completas antes de acreditar cobertura `completa` o `no-aplicable`). Se deja explícitamente documentado y detenido para decisión humana el bloqueo representacional `BLQ-G7-F13-P2-01`. Todas las `9` tareas (`1.1–1.3`, `2.1–2.4`, `3.1–3.2`) permanecen sin marcar (`[ ]`).
- 27/11/2026 (`America/Lima`): Revisión documental `Propose R2` bajo mandato `URBANPULSE — G7-F13-PROPOSE-R2-CORRECTION-01` (`.openspec.yaml` intacto en `d80b853b48e4aa975645172ad7ef5fa151e0123233d254d536f1f288336f6023`): desglose verificable `(a)–(d)` en `spec.md`, columnas propias de respaldo exterior en `demo_contenedor_ocupaciones_sinteticas_cancha`, matriz de diez casos mixtos para `BLQ-G7-F13-P2-01` y endurecimiento `P1–P4`.
- 27/11/2026 (`America/Lima`): Registro documental de la decisión humana `BLQ-2` bajo mandato `URBANPULSE — G7-F13-BLQ2-DECISION-AND-MICRO-PROPOSE-01`. Se actualizan únicamente `proposal.md`, `design.md` y este `approval.md` (conservando byte a byte `.openspec.yaml`, `specs/acreditacion-sintetica-ocupaciones-cancha/spec.md` y `tasks.md` con sus `9` tareas en `[ ]`) para dejar constancia de la aprobación en diseño de `BLQ-2`, el rechazo de `BLQ-1`, la excepción limitada a `DH-G7-F13-01` y la dependencia bloqueante respecto del nuevo micro-change [validar-corte-ocupaciones-evaluador-cancha](../archive/2026-11-27-validar-corte-ocupaciones-evaluador-cancha/approval.md) previo a cualquier `Apply` de G7-F13.

## Propose R3 — conciliación documental posterior a BLQ-2

- **Mandato y `HEAD` de referencia:** `URBANPULSE — G7-F13-PROPOSE-R3-DOCUMENT-UPDATE-01` (27/11/2026, `America/Lima`) sobre `HEAD` `b3a6035ed1bba9d732ff069ad65ecb1814542c5c` (rama `codex/modelo-reservas-confirmacion-consistente`).
- **Cierre y archivo del prerrequisito `BLQ-2`:** el micro-change previo [validar-corte-ocupaciones-evaluador-cancha](../archive/2026-11-27-validar-corte-ocupaciones-evaluador-cancha/approval.md) quedó implementado y verificado (`5d812aad4419a6660aa52d44b9a03ee65dd63d62`), cerrado con aprobación humana (`6edda707d6388e12f25243e4bc682bb41c390fe7`), sincronizado en `D4`/`D5` de [evaluacion-interna-disponibilidad-cancha](../../specs/evaluacion-interna-disponibilidad-cancha/spec.md) (`bef2b80eba30058de820cae8f8f90f666335e4ef`) y archivado formalmente (`b3a6035ed1bba9d732ff069ad65ecb1814542c5c`).
- **Resumen de correcciones normativas y documentales `R2 → R3` (`H-02`, `H-03` y `H-04`):**
  1. En [spec.md](specs/acreditacion-sintetica-ocupaciones-cancha/spec.md) (`H-02`): cierre de las referencias abiertas a `BLQ-G7-F13-P2-01` en los Requisitos 1 y 5 y sustitución en el Escenario 15 de la suspensión previa a `Apply` de las variantes `(b)` por los resultados concretos bajo `BLQ-2 R3` (incluida la opción A de `D5` en Etapa 8 y la prioridad `evidencia-contradictoria > vision-no-coherente` en Etapas 8 y 10), conservando intactos los `5` requisitos y los Escenarios `1–14`.
  2. En [proposal.md](proposal.md) y [design.md](design.md) (`H-03`): actualización del estado de `BLQ-2` a completado/sincronizado/archivado, corrección de los `13` enlaces relativos hacia `../archive/2026-11-27-validar-corte-ocupaciones-evaluador-cancha/...`, ajuste de las `3` referencias de línea desplazadas en `evaluar-disponibilidad-cancha.ts` (`1791 -> 2012`, `#L1807-L1853 -> #L2021-L2068`, `1743/1749 -> 1964/1970`), incorporación de la opción A de `D5` en Etapa 8 y adición de la sección `3.4` con los seis criterios técnicos verificables para el futuro `Apply`, preservando intactas las cuatro tablas SQLite aditivas y la matriz histórica `4.2`.
  3. En [tasks.md](tasks.md) (`H-04`): actualización exclusiva del párrafo inicial y de las tareas `1.1`, `1.3` y `2.3 (a)` a `BLQ-2 R3` (exigiendo en `2.3 (a)` cobertura automatizada desde SQLite de las cuatro combinaciones de inventario de bloques insuficiente/acreditado frente a ocupaciones fuera de corte/contradictorias en Etapa 8), manteniendo las `9/9` tareas en `[ ]`.
  4. En este `approval.md` (`H-04`): corrección de los `2` enlaces activos a la ruta archivada y ajuste exclusivo del destino Markdown (sin alterar el texto histórico) en el tercer asiento de `## Historial` (`../validar-corte-ocupaciones-evaluador-cancha/approval.md -> ../archive/2026-11-27-validar-corte-ocupaciones-evaluador-cancha/approval.md`), conservando literalmente todas las tablas y asientos de `R1`, `R2` y `R2 + BLQ-2`.
- **Huellas SHA-256 de `Propose R3` y `.openspec.yaml`:**
  - `proposal.md`: `40775bb587d60f9f20b58aee87601b7593fe0e1388d1b79c77948576fbeb3bbb`
  - `specs/acreditacion-sintetica-ocupaciones-cancha/spec.md`: `4e412793617ed6f932ecb5836f1283dfb03519af3a98b6dad20de75bf2b853b8`
  - `design.md`: `f1d887a7a463afed81d2dfb481b43c487684d1c5b824731ef7311c33e5706855`
  - `tasks.md`: `ae3b974f59a5bc078f149b149e98bb7a81552bd6e57f2ba59517d6929279bc50`
  - `.openspec.yaml`: `d80b853b48e4aa975645172ad7ef5fa151e0123233d254d536f1f288336f6023` *(inalterada)*
- **Estado y puerta vigente:** **`Pendiente de revisión y aprobación humana de R3`**. Queda expresamente prohibido ejecutar `Apply`, implementación SQLite, `staging`, `commit`, `push`, `Sync`, `Archive` o `G7-F14` sin autorizaciones humanas explícitas e independientes.


## Aprobación humana de Propose R3 — G7-F13

- **Mandato:** `G7-F13-PROPOSE-R3-HUMAN-APPROVAL-01` (`URBANPULSE — G7-F13-PROPOSE-R3-HUMAN-APPROVAL-01`).
- **Fecha de aprobación:** `27/11/2026`, `America/Lima` (sobre `HEAD` `b3a6035ed1bba9d732ff069ad65ecb1814542c5c`, rama `codex/modelo-reservas-confirmacion-consistente`, donde la huella previa de este `approval.md` era `48010e6fe0b566b459fa3cb65453db12b9e79ff450eb56216c8ae31c3e79d2a2`).
- **Huellas SHA-256 aprobadas documentalmente como línea base:**
  - [proposal.md](proposal.md): `40775bb587d60f9f20b58aee87601b7593fe0e1388d1b79c77948576fbeb3bbb`
  - [spec.md](specs/acreditacion-sintetica-ocupaciones-cancha/spec.md): `4e412793617ed6f932ecb5836f1283dfb03519af3a98b6dad20de75bf2b853b8`
  - [design.md](design.md): `f1d887a7a463afed81d2dfb481b43c487684d1c5b824731ef7311c33e5706855`
  - [tasks.md](tasks.md): `ae3b974f59a5bc078f149b149e98bb7a81552bd6e57f2ba59517d6929279bc50`
  - [.openspec.yaml](.openspec.yaml) *(inalterada)*: `d80b853b48e4aa975645172ad7ef5fa151e0123233d254d536f1f288336f6023`
- **Confirmación del prerrequisito `BLQ-2 R3`:** se confirma formalmente que el micro-change previo [validar-corte-ocupaciones-evaluador-cancha](../archive/2026-11-27-validar-corte-ocupaciones-evaluador-cancha/approval.md) (`BLQ-2 R3`, incluida la opción A de `D5` en Etapa 8) fue cerrado con aprobación humana (`6edda707d6388e12f25243e4bc682bb41c390fe7`), sincronizado en [evaluacion-interna-disponibilidad-cancha](../../specs/evaluacion-interna-disponibilidad-cancha/spec.md) (`bef2b80eba30058de820cae8f8f90f666335e4ef`) y archivado formalmente (`b3a6035ed1bba9d732ff069ad65ecb1814542c5c`).
- **Aceptación de la especificación normativa:** queda aceptada [spec.md](specs/acreditacion-sintetica-ocupaciones-cancha/spec.md) con sus **`5` requisitos normativos `SHALL` y sus `15` escenarios `WHEN`/`THEN`** (incluyendo el Escenario 15 cerrado bajo `BLQ-2 R3`, la separación entre Dominio e Infraestructura y la prohibición de emitir `compatible-segun-evidencia`).
- **Reconocimiento del diseño técnico y condiciones verificables:** quedan reconocidas como línea base arquitectónica en [design.md](design.md) las **cuatro tablas SQLite aditivas propuestas** (`demo_concesiones_ocupacion_sinteticas_cancha`, `demo_contenedor_ocupaciones_sinteticas_cancha`, `demo_coberturas_ocupacion_sinteticas_cancha` y `demo_efectos_ocupacion_sinteticas_cancha`), la lectura conjunta en una única instantánea transaccional `BEGIN DEFERRED ... ROLLBACK` y las **seis condiciones técnicas verificables** registradas en `design.md` §3.4 (`elementosIds` concordantes con universo/inventario/efectos, `clase_respaldo_exterior` concordante con el inventario respaldado, preservación de efectos `'conocida'` y sus concesiones, integridad referencial y colisiones globales aun con `PRAGMA foreign_keys = OFF`, ámbitos `D-1`/`D`/`D+1`, e invariante `espacial: desconocida (no-inicializada)`).
- **Estado de tareas:** las **nueve tareas (`0/9`)** de [tasks.md](tasks.md) permanecen íntegramente en estado pendiente (`[ ]`).
- **Estado metodológico vigente:** **`Propose R3 aprobada; Apply pendiente de autorización independiente`**. Esta aprobación documental no autoriza ejecutar `Apply`, implementar código, crear tablas SQLite, modificar tareas, preparar `staging`, crear commits, hacer `push`, `Sync`, `Archive` ni iniciar `G7-F14`.


## Ejecución de Apply y Verify — G7-F13 (Reconciliación HEAD `4d28f575fa9edb925d91d8b137c172fabee67c18`)

- **Mandatos ejecutados:** `URBANPULSE — G7-F13-APPLY-AND-VERIFY-01` y `URBANPULSE — G7-F13-APPLY-HEAD-RECONCILIATION-02` (`27/11/2026`, `America/Lima`).
- **Rama y genealogía Git verificadas:** rama `codex/modelo-reservas-confirmacion-consistente`, `HEAD` `4d28f575fa9edb925d91d8b137c172fabee67c18` (`[ahead 6]`), confirmando a `b3a6035ed1bba9d732ff069ad65ecb1814542c5c` (`docs(openspec): archivar BLQ-2`) como primer padre directo del merge de integración junto con `ba723d9b101898b3bfc0e33f282714fb94f48880` (`feat(establecimientos): filtrar catálogo público por ubicación`). El diferencial integrado (`15` rutas, `+513 / -38`) tiene intersección nula con `disponibilidad`, `esquema-establecimientos-sql.ts`, `tsconfig.json`, `openspec/specs/` y el archivo de `BLQ-2`.

### Huellas SHA-256 iniciales y finales de artefactos y archivos autorizados

| Ruta | Rol | SHA-256 inicial | SHA-256 final | Estado |
|---|---|---|---|---|
| [.openspec.yaml](.openspec.yaml) | Metadatos change *(inmutable)* | `d80b853b48e4aa975645172ad7ef5fa151e0123233d254d536f1f288336f6023` | `d80b853b48e4aa975645172ad7ef5fa151e0123233d254d536f1f288336f6023` | Preservado byte a byte |
| [proposal.md](proposal.md) | Propuesta R3 *(inmutable)* | `40775bb587d60f9f20b58aee87601b7593fe0e1388d1b79c77948576fbeb3bbb` | `40775bb587d60f9f20b58aee87601b7593fe0e1388d1b79c77948576fbeb3bbb` | Preservado byte a byte |
| [spec.md](specs/acreditacion-sintetica-ocupaciones-cancha/spec.md) | Delta normativo R3 *(inmutable)* | `4e412793617ed6f932ecb5836f1283dfb03519af3a98b6dad20de75bf2b853b8` | `4e412793617ed6f932ecb5836f1283dfb03519af3a98b6dad20de75bf2b853b8` | Preservado byte a byte |
| [design.md](design.md) | Diseño técnico R3 *(inmutable)* | `f1d887a7a463afed81d2dfb481b43c487684d1c5b824731ef7311c33e5706855` | `f1d887a7a463afed81d2dfb481b43c487684d1c5b824731ef7311c33e5706855` | Preservado byte a byte |
| [tasks.md](tasks.md) | Seguimiento de tareas (`0/9 -> 9/9`) | `ae3b974f59a5bc078f149b149e98bb7a81552bd6e57f2ba59517d6929279bc50` | `a637844d69f36df111a38f0eb7f0008614c7c51d251ee0eca61657d1f95d5fde` | `9/9` tareas marcadas `[x]` |
| [repositorio-ocupaciones-sinteticas-cancha-sql.ts](../../../backend/src/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.ts) | Infraestructura aditiva *(nuevo)* | *(inexistente)* | `d8a36e9d9cbe041baeb26197295d620c62a3fb5992ac9ac9b14f130fcaaef668` | Creado (`103779` B, `LF`) |
| [repositorio-ocupaciones-sinteticas-cancha-sql.test.ts](../../../backend/test/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.test.ts) | Suite automatizada SQLite *(nuevo)* | *(inexistente)* | `6605aee896c2ef3c4679795a422d685b224e8d6ece5bb054622e67880252321b` | Creado (`97520` B, `LF`) |
| [tsconfig.json](../../../backend/tsconfig.json) | Compilación backend *(modificado)* | `23b7c87385bc36fb214dcbf59d7a98b7809cd1354a360ff9ca376895a00e1780` | `a466391ccc02047cb1127995de8475d2e59540d5670824961cb687aacc91b6e7` | `+2` entradas en `files` |

*(Huella previa de este `approval.md` al iniciar `Apply`: `e278cd19e7aa0c273c9d6a1880a1495f14b602109bcb54a225ce1160549c4f20`).*

### Matriz de las nueve tareas aprobadas y sus evidencias

| Tarea | Estado | Evidencia de implementación y verificación |
|---|---|---|
| `1.1` | `[x]` | `DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO` en [repositorio-ocupaciones-sinteticas-cancha-sql.ts](../../../backend/src/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.ts) (`4` tablas aditivas y `3` índices con `CHECK`, `UNIQUE` y `ON DELETE RESTRICT`); verificado en prueba `1.1 / 2.1` de [repositorio-ocupaciones-sinteticas-cancha-sql.test.ts](../../../backend/test/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.test.ts). |
| `1.2` | `[x]` | `RepositorioOcupacionesSinteticasCanchaSql` implementando `PuertoEvidenciasDisponibilidadCancha` con instantánea única `BEGIN DEFERRED ... ROLLBACK` en cuatro fases, vía opcional `puertoBloquesExterno` degradada a `coherencia: "no-acreditada"` e invariantes `naturaleza: "sintetica"` y `espacial: { estado: "desconocida", causa: "no-inicializada" }` sin emitir jamás `compatible-segun-evidencia`. |
| `1.3` | `[x]` | Guardas deterministas `P1` (`DH-G7-F13-03`), validación global de disjunción de IDs y claves foráneas aun con `PRAGMA foreign_keys = OFF`, JSON en dos niveles, cobertura `parcial` con `delimitacion: { estado: "desconocida" }` (`DH-G7-F13-02`), matriz `P2` con `BLQ-2 R3` (`D4`/`D5` opción A) y temporalidad `P4` (`D-1`, `D -> D+1`, `D+1`) sin filtrar por `inicio_fecha = fecha_consulta`. |
| `2.1` | `[x]` | Pruebas de restricciones DDL, `ON DELETE RESTRICT`, control positivo con `5` coberturas vacías acreditadas (Escenario 1) y variantes separadas `(a)`, `(b)`, `(b.2)`, `(c)` y `(d)` (Escenario 4). |
| `2.2` | `[x]` | Pruebas de `bloque-no-configurado` frente a `5` bloqueos en Etapa 8 (Escenario 5), `uso-incompatible` legítimo (Escenario 7), `9` variantes de bloqueo en Etapa 11 por cobertura/contenedor insuficiente (Escenario 6), efecto sin autoridad / coexistencia con `desconocida` en ambos órdenes (Escenario 8) y efectos en `cancha-2` (Escenario 9). |
| `2.3` | `[x]` | Pruebas de desfases de corte, matriz completa de `10` casos mixtos de `design.md` §4.2 y `4` combinaciones de Etapa 8 bajo `D5` opción A (Escenario 15); `16` variantes de contradicciones/duplicados en Etapas 8 y 10 y `13` variantes de corrupción estructural/`foreign_keys = OFF`/colisiones/`2025-02-29` (Escenarios 13 y 14); adyacencias, medianoche `D-1`/`D`/`D+1` y truncamiento `D 23:59` (Escenarios 10, 11 y 12). |
| `2.4` | `[x]` | Pruebas con dos conexiones `DatabaseSync` sobre archivos SQLite temporales aislados: `WAL`, `DELETE` (`SQLITE_BUSY`), `PRAGMA query_only = ON` + `total_changes()`, `3` causas de vía externa opcional y errores de `BEGIN DEFERRED`, lectura intermedia y `ROLLBACK` (Escenarios 2 y 3). |
| `3.1` | `[x]` | Registro exclusivo de los `2` archivos nuevos en [tsconfig.json](../../../backend/tsconfig.json), compilación `tsc -p tsconfig.json` sin errores (`exit 0`) y ejecución en `TZ=UTC` de G7-F13, Disponibilidad, Establecimientos y Backend completo con `0` regresiones. |
| `3.2` | `[x]` | `Verify` limpio (`0` hallazgos), `openspec validate --all --strict --no-interactive` (`11/11`), `./scripts/check-sdd.ps1` conforme, `git diff --check` y `git diff --cached --check` con `exit 0`, decisiones `PC-04`, `P04-05`, `PC-05`, `PC-11`, `RF13` y `ADR-012` abiertas, e índice Git vacío (`0`). |

### Resultados de compilación TypeScript, pruebas en `TZ=UTC`, OpenSpec y Verify

- **Entorno ejecutado:** Node `v24.14.0`, Windows 10, `TZ=UTC`, `./node_modules/.bin/tsc -p tsconfig.json` con `exit 0` (`0` errores).
- **Comparación directa antes vs. después de implementar (mismo runner `node --test --test-isolation=none` en `TZ=UTC`):**
  - **Línea base previa medida sobre `HEAD` `4d28f575` (`24` suites compiladas):** `872` pruebas reportadas (`868` aprobadas, `0` fallidas, `4` omitidas preexistentes por permisos de enlaces simbólicos en Windows en `repositorio-solicitudes-evento-sql.test.ts`, `0` no ejecutadas); `disponibilidad` (`7` suites): `529` aprobadas, `0` fallidas, `0` omitidas. *(El conteo histórico de `1.210` aprobadas + `4` omitidas consignado en la integración de Codex corresponde a Node `24.22.3` contabilizando hojas/bloques anidados).*
  - **Suite nueva `G7-F13` (`repositorio-ocupaciones-sinteticas-cancha-sql.test.js`):** **`99` pruebas ejecutadas, `99` aprobadas, `0` fallidas, `0` omitidas, `0` no ejecutadas**.
  - **Suite completa de `disponibilidad` (`8` suites compiladas, incluidas G7-F9 `H5.4`, `BLQ-2 R3`, G7-F10, G7-F11, G7-F12 y G7-F13):** **`628` aprobadas (`529 + 99`), `0` fallidas, `0` omitidas**.
  - **Suite completa de `establecimientos` (`6` suites compiladas, incluido el filtro público de ubicación R1):** **`135` aprobadas, `0` fallidas, `0` omitidas**.
  - **Suite completa del `backend` (`25` suites compiladas):** **`971` pruebas definidas (`967` aprobadas = `868 + 99`, `0` fallidas, `4` omitidas por symlinks en Windows conservadas como omitidas y no contabilizadas como aprobadas; `1.050` líneas `ok` no omitidas + `4` `# SKIP` en reporte TAP)**.
- **OpenSpec y `Verify`:**
  - `openspec validate "acreditar-ocupaciones-sinteticas-cancha-demo" --strict --no-interactive`: `Change 'acreditar-ocupaciones-sinteticas-cancha-demo' is valid`.
  - `openspec validate --all --strict --no-interactive`: `Totals: 11 passed, 0 failed (11 items)`.
  - `./scripts/check-sdd.ps1`: conforme (`exit 0`).
  - **Scorecard `Verify`:** `Completeness` `9/9` tareas y `5/5` requisitos; `Correctness` `5/5` requisitos y `15/15` escenarios con evidencia trazable en pruebas automatizadas SQLite; `Coherence` `100 %` alineado con `design.md` (incluidas las `6` condiciones de `§3.4` y `ADR-002`), con **`0` CRITICAL, `0` WARNING y `0` SUGGESTION**.

### Restricciones, riesgos restantes y puerta humana vigente

- **Alcance confinado:** integración estrictamente interna y sintética (`demo_*_sinteticas_cancha`, `naturaleza: "sintetica"`, `espacial: desconocida (no-inicializada)`). No añade endpoints HTTP, no modifica OpenAPI/Swagger, no altera el evaluador de Dominio ni acredita reservas, restricciones operativas reales, concurrencia productiva ni pagos.
- **Asuntos contractuales y de negocio abiertos:** permanecen abiertos **`PC-04`**, **`P04-05`**, **`PC-05`**, **`PC-11`**, **`RF13`** (pendiente) y **`ADR-012`** (propuesta).
- **Estado de aprobación técnica:** **`Apply y Verify completados; pendiente de revisión y aprobación humana del resultado técnico`**. Quedan sin autorización `git add` (`staging`), `git commit`, `git push`, Pull Request, `Sync`, `Archive` e inicio de `G7-F14`.


## Remediación de auditoría técnica independiente — G7-F13 (`G7-F13-INDEPENDENT-AUDIT-REMEDIATION-01`)

- **Informe de referencia y mandato:** tras la auditoría técnica independiente `G7-F13-INDEPENDENT-TECHNICAL-AUDIT-RESULT-01` (veredicto `CONFORME CON OBSERVACIONES`: `0` `CRITICAL`, `0` `HIGH`, `3` `MEDIUM` `F-01`–`F-03` y `3` `LOW` `F-04`–`F-06`), el responsable emitió `URBANPULSE — G7-F13-INDEPENDENT-AUDIT-REMEDIATION-01` (`29/11/2026`, `America/Lima`) sobre el mismo `HEAD` `4d28f575fa9edb925d91d8b137c172fabee67c18` (rama `codex/modelo-reservas-confirmacion-consistente`; huella previa de este `approval.md`: `789ad965222912cf6275ff6808b23162615bed957ecc6b8ae6d36c62cc0e34d4`).
- **Hallazgos corregidos y tratamiento aplicado:**
  - **`F-01` (`MEDIUM` — corregido):** en [repositorio-ocupaciones-sinteticas-cancha-sql.ts](../../../backend/src/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.ts), la guarda de vigencia del contenedor exterior sustituida por `contienePeriodo(metaInv.vigenciaValida, metaInv.ambitoValido)` (conservando `contienePeriodo(cont.ambito.periodoValido, periodoSeleccionadoValido)` y `contienePeriodo(cont.ambito.periodoValido, metaInv.ambitoValido)`). Probado con contenedor extendido a `D+1` (`uso-incompatible` y `bloque-no-configurado`) y control negativo de vigencia truncada (`570`).
  - **`F-02` (`MEDIUM` — corregido):** recolección global de `referenciasConflicto` de todos los contenedores `'contradictoria'` antes de las ramas de coberturas duplicadas o múltiples contenedores, validando tanto colisión contra `idsReferencias`/`idsEvidencias` como prefijos internos reservados `ev:` y `ref:`. Probado en las `4` combinaciones exigidas (`2` corruptas -> `contrato-de-evidencia-invalido`; `2` semánticas válidas -> `evidencia-contradictoria`).
  - **`F-03` (`MEDIUM` — corregido):** ejecución de `validarInstantaneaEstructuralmente(entrada, instantanea)` en `obtenerConPuertoExterno` inmediatamente después de `capturarInstantanea`, retornando `CONTRATO_INVALIDO` ante colisión de `hecho_id`, referencia huérfana con `PRAGMA foreign_keys = OFF` o JSON inválido, y conservando `coherencia: "no-acreditada"` (`revisiones-incompatibles`) y `espacial: desconocida (no-inicializada)` en el caso válido.
  - **`F-04` (`LOW` — corregido):** alineación exclusiva del párrafo introductorio de [tasks.md](tasks.md), de la línea `11` y del formato `- **Alcance confinado:**` en este `approval.md`, preservando íntegros los registros e historiales previos y byte a byte `proposal.md`, `spec.md`, `design.md` y `.openspec.yaml`.
  - **`F-05` (`LOW` — cubierto con pruebas dirigidas sin alterar contratos):** separación en Escenario 6 de recurso ajeno (`cancha-2`, mismo emisor) frente a emisor ajeno (`emisor-ajeno`, mismo recurso) en el contenedor exterior, y adición de prueba `Escenario 3 (c.2)` inyectando fallo directo de `ROLLBACK` mediante `Proxy` sobre `DatabaseSync` (conservando `antesDeRollback`).
  - **`F-06` (`LOW` — frontera técnica aceptada):** se mantiene sin cambios ni consultas adicionales la validación gregoriana acotada a las filas leídas de `(recursoId, fecha)` conforme al Escenario 14a de [spec.md](specs/acreditacion-sintetica-ocupaciones-cancha/spec.md).
- **Verificación posterior en `TZ=UTC`, sondas adversariales y `Verify`:**
  - Sondas independientes repetidas tras recompilar (`tsc -p tsconfig.json`, `exit 0`): `PROBE_P1` ocupado -> `impedido ("uso-incompatible")`, `PROBE_P1` ausente -> `impedido ("bloque-no-configurado")`, `PROBE_P2` -> `fallo-tecnico ("contrato-de-evidencia-invalido")`, `PROBE_P3_REAL` -> `fallo-tecnico ("contrato-de-evidencia-invalido")`.
  - Suite `G7-F13`: **`105/105` aprobadas** (`0` fallidas, `0` omitidas; `+6` pruebas dirigidas respecto de las `99` previas).
  - Suite `disponibilidad` (`8` suites): **`634/634` aprobadas** en conteo TAP raíz (`976/976` en conteo `spec` con subtests/suites), `0` fallidas, `0` omitidas.
  - Suite `establecimientos` (`6` suites): **`135/135` aprobadas**, `0` fallidas, `0` omitidas.
  - Suite completa `backend` (`25` suites): **`973` aprobadas, `0` fallidas y `4` omitidas** preexistentes por symlinks en Windows en conteo TAP (`1315` aprobadas y `4` omitidas en conteo `spec`).
  - `openspec validate "acreditar-ocupaciones-sinteticas-cancha-demo" --strict --no-interactive` (`valid`), `openspec validate --all --strict --no-interactive` (`11 passed, 0 failed`), `./scripts/check-sdd.ps1` conforme, `git diff --check` y `git diff --cached --check` con `exit 0`, y `Verify` limpio sobre los `5` requisitos, `15` escenarios y `6` condiciones de `design.md` §3.4 (`0` CRITICAL, `0` WARNING, `0` SUGGESTION).

### Huellas SHA-256 tras la remediación `G7-F13-INDEPENDENT-AUDIT-REMEDIATION-01`

| Ruta | SHA-256 previo a remediación | SHA-256 posterior a remediación | Estado |
|---|---|---|---|
| [.openspec.yaml](.openspec.yaml) | `d80b853b48e4aa975645172ad7ef5fa151e0123233d254d536f1f288336f6023` | `d80b853b48e4aa975645172ad7ef5fa151e0123233d254d536f1f288336f6023` | Inmutable (`Propose R3`) |
| [proposal.md](proposal.md) | `40775bb587d60f9f20b58aee87601b7593fe0e1388d1b79c77948576fbeb3bbb` | `40775bb587d60f9f20b58aee87601b7593fe0e1388d1b79c77948576fbeb3bbb` | Inmutable (`Propose R3`) |
| [spec.md](specs/acreditacion-sintetica-ocupaciones-cancha/spec.md) | `4e412793617ed6f932ecb5836f1283dfb03519af3a98b6dad20de75bf2b853b8` | `4e412793617ed6f932ecb5836f1283dfb03519af3a98b6dad20de75bf2b853b8` | Inmutable (`Propose R3`) |
| [design.md](design.md) | `f1d887a7a463afed81d2dfb481b43c487684d1c5b824731ef7311c33e5706855` | `f1d887a7a463afed81d2dfb481b43c487684d1c5b824731ef7311c33e5706855` | Inmutable (`Propose R3`) |
| [tsconfig.json](../../../backend/tsconfig.json) | `a466391ccc02047cb1127995de8475d2e59540d5670824961cb687aacc91b6e7` | `a466391ccc02047cb1127995de8475d2e59540d5670824961cb687aacc91b6e7` | Inalterado en remediación |
| [repositorio-ocupaciones-sinteticas-cancha-sql.ts](../../../backend/src/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.ts) | `d8a36e9d9cbe041baeb26197295d620c62a3fb5992ac9ac9b14f130fcaaef668` | `64cb2716dd2f7250481bd4106696a3701d0a177694984798fd69ae3b539b6051` | Remediado (`F-01`, `F-02`, `F-03`) |
| [repositorio-ocupaciones-sinteticas-cancha-sql.test.ts](../../../backend/test/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.test.ts) | `6605aee896c2ef3c4679795a422d685b224e8d6ece5bb054622e67880252321b` | `d016ce2ab8a260eb365594498f4d38bc9ad5e813081101287ccaf4d5bb660e9c` | Remediado (`105/105` pruebas) |
| [tasks.md](tasks.md) | `a637844d69f36df111a38f0eb7f0008614c7c51d251ee0eca61657d1f95d5fde` | `9a00b94a3855e690f82ce134b6653f7254e57717837dd7ebf242b974e566b83f` | Remediado (`F-04`, `9/9` `[x]`) |

- **Puerta vigente:** remediación técnica y documental completada y verificada; **pendiente de aceptación técnica humana**. Permanecen sin autorización `staging` (`git add`), `git commit`, `git push`, Pull Request, `Sync`, `Archive` e inicio de `G7-F14`.

## Aceptación técnica humana — G7-F13 (`G7-F13-HUMAN-TECHNICAL-ACCEPTANCE-01`)

- **Identificador del mandato:** `G7-F13-HUMAN-TECHNICAL-ACCEPTANCE-01`
- **Fecha de aceptación:** `2026-11-30` (`America/Lima`)
- **Estado:** **`Aceptación técnica humana registrada`**
- **Rama y commits de referencia:**
  - Rama: `codex/modelo-reservas-confirmacion-consistente`
  - Commit técnico auditado (`G7-F13`): `91bcebef1b6161fa36188439432e76581de64ebc` (`91bcebef`)
  - Segundo padre del merge (catálogo R1): `f01f7aa2d6e623bb0a40af1683c5d02e826a8b52`
  - Commit de integración (`HEAD` vigente): `c8604c334ed2baf2b94e7e04ec241ea3ac58588f` (`c8604c3`)
- **Auditorías y verificaciones de respaldo:**
  - `G7-F13-POST-REMEDIATION-AUDIT-RESULT-01` (`CONFORME` — `APTO PARA AUTORIZAR STAGING`)
  - `G7-F13-PRE-STAGING-RECONCILIATION-RESULT-01` (`LISTO PARA SOLICITAR AUTORIZACIÓN DE STAGING`)
  - `G7-F13-CONTROLLED-STAGING-RESULT-01` (`STAGING CONFORME — LISTO PARA REVISIÓN HUMANA PREVIA AL COMMIT`)
  - `G7-F13-TECHNICAL-COMMIT-RESULT-01` (commit local `91bcebef` sobre `4d28f575`)
  - `G7-F13-CONTROLLED-MERGE-RESULT-01` (`MERGE CONFORME — LISTO PARA REVISIÓN HUMANA`)
- **Alcance exacto de la aceptación:** se limita exclusivamente a la implementación sintética SQLite de `G7-F13` ([repositorio-ocupaciones-sinteticas-cancha-sql.ts](../../../backend/src/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.ts), [repositorio-ocupaciones-sinteticas-cancha-sql.test.ts](../../../backend/test/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.test.ts), registro en [tsconfig.json](../../../backend/tsconfig.json)) y sus contratos aprobados en `Propose R3` (`9/9` tareas completadas).
- **Limitaciones de evidencia espacial sintética:** la implementación opera exclusivamente sobre tablas sintéticas `demo_*_sinteticas_cancha` con `naturaleza: "sintetica"` y estado `espacial: desconocida (no-inicializada)`; no acredita reservas reales, concurrencia productiva, restricciones operativas reales, endpoints HTTP ni despliegue.
- **Decisiones abiertas sin resolver:** permanecen abiertas **`PC-04`**, **`P04-05`**, **`PC-05`**, **`PC-11`**, **`RF13`** y **`ADR-012`**.
- **Puerta vigente y operaciones sin autorización:** esta aceptación técnica no autoriza `Sync`, `Archive`, `git push`, Pull Request, despliegue ni `Apply` de ningún otro change (incluido `consultar-disponibilidad-publica-cancha-demo`). Cualquier staging, commit o cierre posterior requiere autorización humana independiente.
