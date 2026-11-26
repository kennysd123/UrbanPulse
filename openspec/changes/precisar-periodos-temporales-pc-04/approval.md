# Revisión del change

- **Estado metodológico** — Propuesta — revisión G5-R1 pendiente de aprobación humana.
- **Change** — `precisar-periodos-temporales-pc-04`.
- **Capability** — `confirmacion-consistente`.
- **Fecha de creación** — 2026-11-11, conforme al [metadato del scaffold](.openspec.yaml).
- **Alcance humano** — El mensaje «URBANPULSE — PC-04 — AUTORIZACIÓN EXPRESA DE EJECUCIÓN G4» autorizó crear estas seis rutas para A-01–A-05, ejecutar Validate estricto y corregir y revalidar dentro de ese alcance si fuese necesario.
- **LB-4** — [Spec principal](../../specs/confirmacion-consistente/spec.md), 15 580 bytes, SHA-256 `f102063b869f8c73f44c9f9a8d873a81d664adb26850aa11517ee4a2f08f2e65`. N01–N10 y S01–S27 identifican la norma base.
- **Procedencia de LB-4** — R2 aprobado y destino exacto aprobado en Pre-Sync. La incorporación histórica fue una creación controlada del destino exacto con autorización propia. [Registro histórico R2](../formalizar-contratos-confirmacion-mvp/approval.md).
- **Revisión de artefactos y aprobación normativa G5** — Pendientes. El permiso G4 acredita la preparación documental.
- **Incorporación G6** — Pendiente de revisión del destino y autorización expresa de la operación.
- **Implementación G7 y aprobación Apply** — Pendientes de decisiones y autorización propia. Verify funcional y pruebas de producto siguen pendientes.
- **Sync, cierre y Archive** — Sin autorización en G4.
- **Git** — Staging, commit, push, merge y PR quedan fuera de la autorización.
- **Pendientes del proyecto** — PC-04 y P04-05 permanecen abiertos. G5/G6 deben examinar la convivencia con la nota histórica de N04. Se conservan las exclusiones de [proposal.md](proposal.md).

## Validación técnica

- Comando `openspec validate precisar-periodos-temporales-pc-04 --type change --strict --no-interactive`.
- OpenSpec — 1.13.1, con telemetría deshabilitada.
- Resultado — **Validación técnica satisfactoria**, código de salida 0.
- Diagnóstico — `Change 'precisar-periodos-temporales-pc-04' is valid`.
- Integridad durante Validate — mismas rutas, tamaños y SHA-256 antes y después de la invocación.
- Alcance de la evidencia — validación estructural del change. La aprobación normativa G5, Verify funcional y las pruebas de producto siguen pendientes.

## Archivos creados y revisión

| Ruta relativa al change | Función |
|---|---|
| `.openspec.yaml` | Metadato generado por OpenSpec. |
| `proposal.md` | Alcance, fuentes y capability existente. |
| `specs/confirmacion-consistente/spec.md` | Delta A-01–A-05 y escenarios candidatos. |
| `design.md` | Semántica, fronteras, modalidades y trazabilidad. |
| `tasks.md` | Actividades pendientes y puertas humanas. |
| `approval.md` | Evidencia de autorización G4, validación técnica y estado de revisión. |

### Huellas de la revisión

| Ruta relativa al change | Bytes | SHA-256 |
|---|---:|---|
| `.openspec.yaml` | 40 | `b8f20def63a86ae4075c5499ff9ed413265d8704692a8493712424dc3f28d8e3` |
| `proposal.md` | 4329 | `1e86faaf426677780dbb1553001031e40c8ceccd3c3bbc0f819e02235b92367d` |
| `specs/confirmacion-consistente/spec.md` | 5942 | `d08f2ac30723c7a0086d3d1f878fd2d2b039618fa68fc4dbdeaa611fbe0f8b09` |
| `design.md` | 11292 | `4a446297893a8d189f67b55713ec1bc0f05439ea864a0a95d36f6bd2a9be2a8c` |
| `tasks.md` | 2894 | `07befbebfe99a971d921d79aa191d7aa62dd847d9a5592fd15bdddeba6131387` |

La huella de este registro se entrega en la conversación después de su última escritura.

## Historial

- 2026-11-11, America/Lima. Autorización específica de ejecución G4 recibida. Se prepararon los artefactos documentales para G5.

## Revisión controlada G5-R1 — 2026-11-11, America/Lima

- **Autorización** — El mandato expreso de ejecución G5-R1 autorizó corregir el delta, `proposal.md`, `design.md` y este registro en O01, O02, O03 y O05. O04 queda para la revisión del destino exacto en G6.
- **Alcance revisado** — A-01 conserva la semántica semiabierta. A-03 distingue invalidez por orden, incompletitud y comparabilidad sin acreditar. A-04 limita el horario parcial a solicitudes iniciales de evento y preserva las selecciones directas. A-05 y EA-08 distinguen consulta preliminar, validez y aceptación correspondiente antes de evaluar si procede confirmar. La propuesta enlaza HU y RF por separado.
- **Validación técnica G5-R1** — OpenSpec 1.13.1, con telemetría deshabilitada. Comando `openspec validate precisar-periodos-temporales-pc-04 --type change --strict --no-interactive`. Código de salida 0. Diagnóstico: `Change 'precisar-periodos-temporales-pc-04' is valid`.
- **Decisión pendiente** — Aprobación humana del texto exacto en G5. Incorporación G6 y ejecución G7 requieren autorizaciones propias. PC-04 y P04-05 permanecen abiertos.

### Huellas de la revisión G5-R1

| Ruta relativa al change | Bytes | SHA-256 |
|---|---:|---|
| `.openspec.yaml` | 40 | `b8f20def63a86ae4075c5499ff9ed413265d8704692a8493712424dc3f28d8e3` |
| `proposal.md` | 4533 | `0fe95601247a052ca04192881cd05e62679864b31d501a0f2bd08a9c47d13499` |
| `specs/confirmacion-consistente/spec.md` | 6855 | `e8a3518c89e6e5310345993f9ab5e47fd4889d8cba27167432b22c7d7e3c5ae7` |
| `design.md` | 11519 | `931c8b575d55cf45632d56218e672c48a33b5046ee2a5556c945db2015d98bc4` |
| `tasks.md` | 2894 | `07befbebfe99a971d921d79aa191d7aa62dd847d9a5592fd15bdddeba6131387` |

La huella final de este registro se entrega en la conversación.

## Decisión humana de aprobación normativa G5 — revisión G5-R1

- **Estado vigente de G5** — Aprobación normativa humana emitida y registrada para el Paquete A temporal mínimo A-01–A-05 y sus diez escenarios del change `precisar-periodos-temporales-pc-04`.
- **Evidencia** — Mensaje del responsable «URBANPULSE — PC-04 — DECISIÓN HUMANA DE APROBACIÓN NORMATIVA G5». El registro se añade por la autorización separada «URBANPULSE — PC-04 — AUTORIZACIÓN EXPRESA PARA REGISTRAR G5».
- **Línea base** — R2 (LB-4), SHA-256 `f102063b869f8c73f44c9f9a8d873a81d664adb26850aa11517ee4a2f08f2e65`. Se preservan N01–N10, S01–S27, las modalidades, las guardas de confirmación y las exclusiones documentadas.
- **G5-O04** — Pendiente de examinar la convivencia con la nota histórica de N04 antes de cualquier incorporación en G6. La edición de N04 carece de autorización.
- **G6** — Incorporación no autorizada. **G7** — Implementación no autorizada. Apply, Sync, Archive y las operaciones Git de escritura carecen de autorización.
- **Pendientes** — PC-04 y P04-05 permanecen abiertos. Las dependencias excluidas conservan sus estados.

### Huellas exactas de G5-R1 aprobadas en G5

| Ruta relativa al change | SHA-256 |
|---|---|
| `specs/confirmacion-consistente/spec.md` | `e8a3518c89e6e5310345993f9ab5e47fd4889d8cba27167432b22c7d7e3c5ae7` |
| `proposal.md` | `0fe95601247a052ca04192881cd05e62679864b31d501a0f2bd08a9c47d13499` |
| `design.md` | `931c8b575d55cf45632d56218e672c48a33b5046ee2a5556c945db2015d98bc4` |
| `tasks.md` | `07befbebfe99a971d921d79aa191d7aa62dd847d9a5592fd15bdddeba6131387` |
| `.openspec.yaml` | `b8f20def63a86ae4075c5499ff9ed413265d8704692a8493712424dc3f28d8e3` |

## Incorporación normativa controlada G6-B — 2026-11-11, America/Lima

- **Decisión humana** — El responsable aprobó normativamente la sustitución exacta de la última oración histórica de N04 y el destino combinado G6-B mediante «URBANPULSE — PC-04 — APROBACIÓN ESPECÍFICA Y AUTORIZACIÓN CONTROLADA G6-B». La misma decisión autorizó expresamente la escritura controlada de la spec principal y, en una cláusula separada, esta adición al registro.
- **Destino incorporado** — [Spec principal de confirmacion-consistente](../../specs/confirmacion-consistente/spec.md). LB-4 inicial: 15 580 bytes, SHA-256 `f102063b869f8c73f44c9f9a8d873a81d664adb26850aa11517ee4a2f08f2e65`. G6-B escrito y verificado: 22 748 bytes, SHA-256 `72b83a905cef291a7fd152ba4280955126cdd73b95ce5b3329c2405943128279`, UTF-8 sin BOM, LF y un único LF final.
- **D1 aprobado y aplicado** — Solo se sustituyó la última oración histórica de N04 por: «Para el alcance temporal mínimo de esta capability, se aplican la semántica de extremos semiabiertos, la referencia funcional común y los criterios de completitud, validez y comparabilidad de los requisitos temporales de esta spec. Permanecen pendientes el alcance de la ocupación efectiva y la liberación física, la compatibilidad de espacios compartidos y el mecanismo de garantía bajo concurrencia. PC-04, P04-05 y PC-05 permanecen abiertos.» Las obligaciones, fuentes y escenarios S08/S09 de N04 se conservan.
- **D2 aprobado y aplicado** — Después de S27 se añadió el contenido literal de los cinco requisitos y diez escenarios de A-01–A-05 del [delta G5-R1](specs/confirmacion-consistente/spec.md), SHA-256 `e8a3518c89e6e5310345993f9ab5e47fd4889d8cba27167432b22c7d7e3c5ae7`. La comparación binaria acreditó que el resto de LB-4 y el contenido añadido coinciden con sus fuentes. Se preservaron el Purpose, los nombres y el orden.
- **Validación e integridad** — `openspec validate confirmacion-consistente --type spec --strict --no-interactive`, OpenSpec 1.13.1, salida 0. Quince requisitos y treinta y siete escenarios con títulos únicos, dos enlaces del destino resueltos y formato verificado. Se cotejaron las cinco huellas G5-R1. Antes de esta adición, la única diferencia del inventario respecto al inicio fue la spec principal. Se conservaron la rama `codex/modelo-reservas-confirmacion-consistente`, HEAD `611e0b0c6ca2c4c15b08820b0bec05a136b01b5f` y el índice SHA-256 `73e4656918783d9051c959242fa6036afd3b31c47f01ddc4e5324796869f80eb`.
- **Estado** — G6-B incorporada y verificada documentalmente. G5-O04 queda tratada exclusivamente respecto de la convivencia textual. PC-04, P04-05 y PC-05 permanecen abiertos. G7, Apply, Archive, implementación, Verify funcional y operaciones Git de escritura siguen fuera de la autorización. No se ejecutó una operación independiente de Sync.
