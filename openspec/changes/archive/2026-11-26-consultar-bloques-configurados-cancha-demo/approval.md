# Revisión del change

- Estado metodológico: Apply autorizado y ejecutado. Verify conforme en el alcance probado.
- Revisión de artefactos: G7-F10-DEFINE-01 sobre `d5a34883377b9d451d84f4f92d2030e722a91871`, huellas a continuación.
- Validación técnica: `openspec validate consultar-bloques-configurados-cancha-demo --strict --no-interactive`, conforme el 26/11/2026, America/Lima.
- Aprobación Apply: otorgada para la revisión G7-F10-DEFINE-01.
- Evidencia del responsable: G7-F10-DEFINE-01 autorizó la definición y G7-F10-APPROVE-AND-APPLY-01 aprobó la revisión y autorizó Apply y Verify.
- Verify: conforme según el resultado técnico G7-F10-APPLY-RESULT-01.
- Selección/staging, commit y push/PR: sin autorización.
- Sync y cierre/Archive: pendientes de autorizaciones posteriores.

| Artefacto | SHA-256 |
|---|---|
| `proposal.md` | `298cc5a61a8c68188b9a93a5f1f0242916a71a93e1e4a6350dae61b0816bbf59` |
| `specs/consulta-interna-bloques-configurados-cancha/spec.md` | `09b20880e14c592bee5607b994bd2750cdf71ea0264e3451c09a7ec26a976a9e` |
| `design.md` | `cf704695c30abacf7a705c463c29de4cbcd07d6b6a4064d01ba6d30a70d338a1` |
| `tasks.md` | `c0da84c95466ff7ac4b2f09ba021a66a52810fae0aa139c23fa7ff5798ff2a78` |

## Historial

- 26/11/2026. Se preparó la propuesta, spec delta, diseño y tareas. La validación comprueba estructura. Las decisiones de diseño quedan para revisión humana.

- 26/11/2026. El responsable aprobó la revisión G7-F10-DEFINE-01 de la tabla de huellas y autorizó Apply para las seis tareas mediante G7-F10-APPROVE-AND-APPLY-01. Se cotejaron las cuatro huellas, la rama, el HEAD, el índice vacío, el árbol rastreado limpio y los 19 archivos preexistentes sin seguimiento. OpenSpec estricto fue conforme antes de Apply. La autorización cubre implementación, pruebas y Verify. Staging, commit, push, Sync, Archive y despliegue quedan fuera de la autorización.

- 26/11/2026. Apply y Verify completados. Las seis tareas quedaron marcadas. Proposal, design y spec delta conservan sus huellas. El contenido de tasks conserva su huella al restituir los seis marcadores de progreso.

## Resultado técnico G7-F10-APPLY-RESULT-01

Compilación con TypeScript 5.9.3 mediante `node node_modules/typescript/bin/tsc -p tsconfig.json` en ambos entornos. Las pruebas se ejecutaron con `TZ=UTC` y `node --test --test-isolation=none` para que la reutilización de fixtures de G7-F9 cargue cada prueba una vez. La suite general incluye las corridas dirigidas.

| Corrida | Windows, Node 24.14.0 / npm 11.9.0 | WSL, Node 24.22.3 / npm 11.19.1 |
|---|---:|---:|
| G7-F10, dos archivos | 26 aprobadas, 0 omitidas | 26 aprobadas, 0 omitidas |
| Núcleo temporal y precondición de evento | 57 aprobadas, 0 omitidas | 57 aprobadas, 0 omitidas |
| G7-F9 | 442 aprobadas, 0 omitidas | 442 aprobadas, 0 omitidas |
| Demo, 16 archivos | 285 aprobadas, 4 omitidas | 289 aprobadas, 0 omitidas |
| Backend completo, 22 archivos | 810 aprobadas, 4 omitidas | 814 aprobadas, 0 omitidas |

Las corridas finales tuvieron cero fallos. Las cuatro omisiones de Windows corresponden a enlaces simbólicos de Solicitudes. Pasaron en la corrida aislada de WSL con las versiones declaradas, sin que ello acredite equivalencia de plataformas. La primera corrida de demo en WSL falló en la suite histórica de rutas con una copia sin `Doc/`. La repetición incluyó ese directorio en una copia temporal nueva. El código y las pruebas históricas se conservaron.

### Verify de escenarios

| Escenario de la spec | Prueba que lo acredita |
|---|---|
| Entrada inválida | Aplicación comprueba que las tres variantes omiten el puerto. |
| Identidad y modalidad | Aplicación y SQLite distinguen recurso ausente, búsqueda exacta y karaoke fuera del alcance. |
| Configuración registrada de una cancha inactiva | SQLite conserva el estado y devuelve la revisión con su bloque. |
| Configuración ausente y registrada vacía | Aplicación y SQLite distinguen cero cabeceras de una cabecera sin detalle. |
| Dos revisiones registradas | Aplicación comprueba que no lee el detalle. SQLite cubre una cabecera vacía, IDs iguales entre revisiones y un detalle corrupto. |
| Bloques exactos junto a medianoche | SQLite comprueba extremos completos, adyacencia, duraciones variables y aislamiento por recurso y fecha. |
| Empate de inicio | SQLite verifica comparación binaria del ID y conserva el solapamiento. |
| Configuración inconsistente | Aplicación verifica duplicados y extremos inválidos sin lista parcial. SQLite comprueba la fecha final no gregoriana. |
| Fuente inaccesible | Aplicación cubre fallo devuelto y excepción. SQLite cubre esquema sin preparar. |
| Encabezado inválido | Aplicación cubre identidad ajena, revisión vacía, fecha ajena y duplicación de cabeceras. |
| Horario comercial sin revisión | SQLite devuelve ausencia con `query_only` habilitado y sin cambios de filas. |

Los 11 escenarios quedaron cubiertos. Aplicación importa solo el núcleo temporal y la referencia funcional. Infraestructura implementa el puerto propio y ejecuta un único SELECT parametrizado. El DDL activa las claves foráneas al preparar la conexión, fuera de la lectura. G7-F9 conserva su evaluador y su puerto sintético. Se verificaron OpenSpec estricto, el diferencial y el índice. PC-04, P04-05, PC-05 y PC-11 siguen abiertos, RF13 pendiente y ADR-012 propuesta. L1–L6 conservan su alcance.

## Cierre humano G7-F10-HUMAN-CLOSURE-01

- **Mandato y fecha efectiva.** El responsable de UrbanPulse aprobó el resultado técnico y autorizó registrar el cierre mediante G7-F10-HUMAN-CLOSURE-01, con fecha efectiva 26/11/2026, America/Lima.
- **Revisión cerrada.** Commit técnico `a9a85d8c247a093a40caa724f0f15bd8bda678a2`, verificado en G7-F10-TECHNICAL-COMMIT-01. La decisión se limita a la consulta interna de bloques configurados de cancha por recurso y fecha civil en SQLite de demostración. Quedan fuera la disponibilidad operativa, las reservas reales, los pagos, la selección de revisión vigente, la concurrencia productiva y el despliegue.
- **Evidencia aceptada.** G7-F10-APPLY-RESULT-01 registra Apply y Verify conformes, 6/6 tareas completadas y 11/11 escenarios cubiertos. TypeScript 5.9.3 compiló en ambos entornos. Las dos suites nuevas registraron 26 aprobadas por entorno. La suite general registró 814 aprobadas y 0 omitidas en WSL, y 810 aprobadas y 4 omitidas en Windows nativo, con 0 fallos en ambas corridas finales. OpenSpec estricto confirmó la estructura del change.
- **L1 y L2.** Las cuatro omisiones de enlaces simbólicos de Solicitudes en Windows pasaron en WSL. Las versiones declaradas Node 24.22.3 y npm 11.19.1 se verificaron en WSL. Windows usó Node 24.14.0 y npm 11.9.0. La evidencia se circunscribe a cada entorno.
- **L3 y L4.** Las afirmaciones del README de G7-F9 se limitan a las guardas y variantes verificadas. La aceptación de trazabilidad de G7-F9 conserva su alcance normativo mínimo y local.
- **L5 y L6.** El evaluador de G7-F9 sigue siendo exclusivamente sintético en memoria. El alcance de la evidencia se limita a los escenarios y variantes ejecutados.
- **Pendientes y operaciones posteriores.** PC-04, P04-05, PC-05 y PC-11 permanecen abiertos, RF13 pendiente y ADR-012 propuesta. Este asiento registra el cierre humano dentro del alcance aprobado. Sync y Archive siguen sin autorización, al igual que staging, commit de este asiento, push y despliegue.
