# Revisión del change

- Estado metodológico: R2 aprobada por el responsable. H01 corregido y Verify consolidado conforme.
- Revisión de artefactos: R2, base `f01f7aa2d6e623bb0a40af1683c5d02e826a8b52`.
- Evidencia del responsable: autorizó preparar y validar Propose R2 con las decisiones D1–D7 y el inventario candidato. El responsable aprobó R2 y autorizó Apply condicionado el 2026-11-29, America/Lima.
- Aprobación Apply: autorización condicionada concedida sobre las cinco huellas R2, D1–D7 y el inventario delimitado. Puertas documental y de entorno acreditadas.
- Verify limpio: acreditado para el alcance R2 con compilación, regresión y revisión de fronteras e inventario.
- Selección/staging y commit: autorización explícita condicionada del 2026-11-30 para las quince rutas RF08 y un único commit local. Los criterios técnicos se acreditaron en la remediación H01.
- Push/PR: sin autorización separada.
- Sync: pendiente de revisión de destinos y autorización.
- Cierre/Archive: pendiente del responsable.

## Huellas SHA-256 de R2

| Artefacto sujeto a aprobación | SHA-256 |
| --- | --- |
| `.openspec.yaml` | `8b9ca21166cdd3c46632a2940df3f168401ed9ca6c4739046c69727cb80aad68` |
| `proposal.md` | `35fce96d2680e99f7ce0890669b070c6f3fac4fd5c5e833ebff371bfa328aa54` |
| `design.md` | `f65a8c28dbd65ac27e51d02f6f5f688cf69b08d759d25def76bbfb9464955403` |
| `specs/identidad-autorizacion-propietario-rf08/spec.md` | `7fefef89c5b5a22af3628319c87635425eecbf9c3d5ff33279e855a5a0ef78b0` |
| `tasks.md` | `c814e17e57d1d21a7dd895502650bfe520d655014006ebf5266ae2788bd6caa6` |

El metadato `.openspec.yaml` conserva los bytes y la huella de R1. Las otras cuatro huellas de planificación corresponden a contenido R2 actualizado. Este registro se mantiene fuera de su propia tabla de huellas. El diferencial completo se entrega por separado con el expediente de revisión.

## Validación de R2

El 2026-11-29, America/Lima, `openspec validate formalizar-identidad-autorizacion-propietario-rf08 --strict --no-interactive` validó el change. `openspec validate --all --strict --no-interactive` validó 10 elementos con 0 fallos. El aviso informativo N04 continúa fuera de alcance. `./scripts/check-sdd.ps1` fue conforme. Se verificó el inventario candidato con ocho rutas nuevas disponibles, tres entradas de prueba nuevas y tres archivos existentes para el futuro Apply. El expediente contiene seis requisitos y catorce escenarios con once tareas pendientes. O01 requiere el futuro incremento que habilite los endpoints privados y su prueba interactiva.

## Estado del entorno durante Propose R2

La distribución oficial Node 24.22.3 incluye npm 11.19.1. El PATH local resuelve Node 24.14.0 y npm 11.9.0. El Node 24.22.3 localizado en el runtime de Codex tiene firma de su empaquetador y una huella distinta de la del binario oficial Windows x64. La revisión no encontró npm 11.19.1 local ni un paquete oficial completo cuya integridad pudiera cotejarse. Queda pendiente ejecutar la línea base con el par distribuido oficialmente tras verificar el paquete y las versiones según [el diseño](design.md#entorno-reproducible-del-futuro-apply). La referencia de 1210 aprobadas, 0 fallos y 4 omisiones es la medición histórica de R1. Esta revisión conservó los manifiestos y el lockfile y no ejecutó pruebas de producto.

## Historial

- 2026-11-29, America/Lima. Se cotejaron los bytes de R1 con sus cinco huellas antes de editar. La aceptación técnica de R1 permitió autorizar solo Propose R2. Se precisaron credenciales, rol efectivo, vínculo, precedencia, atomicidad, SQLite efectivo de demo y HTTP exclusivo de la suite. La autorización de implementación sigue pendiente.

## Puertas previas de Apply

- Integridad documental. Coinciden las cinco huellas R2 de la tabla con los artefactos y la autorización humana. Worktree y rama autorizados en SHA base indicado. Se comprobaron seis requisitos, catorce escenarios, once tareas inicialmente pendientes y las ocho rutas nuevas del inventario.
- Entorno oficial. ZIP Windows x64 de nodejs.org, SHA-256 verificado contra las sumas de la publicación oficial: e612af99f626ab415ea225af6bce5c971feb448cb5cae250bb1c3fa50c5f7d9f. La extracción aislada ejecutó Node 24.22.3 y su npm 11.19.1. La sesión conservó el PATH global. [Publicación oficial](https://nodejs.org/en/blog/release/v24.22.3#shasums)
- Línea base previa. Exportación de backend y Doc desde el SHA autorizado, marcador Git de prueba y compilación limpia. Con TZ=UTC, npm ci --ignore-scripts --offline --no-audit --no-fund, tsc y node --test --test-reporter=tap en 24 archivos: 1214 pruebas, 1210 aprobadas, 0 fallos, 4 omisiones de enlaces simbólicos en Windows. Lockfile sin cambios, SHA-256 `589a3f77c2ede1112b769fc1d478eadaaac1918119c3ce011b6999f223d4d170`.

## Apply y Verify de R2

El 2026-11-29, America/Lima, Apply y Verify se completaron dentro del inventario aprobado. La copia de comprobación se creó desde el SHA base y recibió solo los nueve archivos de backend autorizados. Sus huellas se cotejaron con el worktree. El ejecutable Windows x64 extraído del ZIP oficial también coincidió con su suma publicada, `86fc4785327db5f5c7558dc6156c543b433c313e813a222e088086222ab4afa6`. Se usaron Node 24.22.3 y npm 11.19.1 de la distribución verificada, TZ=UTC, lockfile vigente y un directorio de compilación limpio. La compilación TypeScript fue conforme.

| Ejecución | Archivos | Aprobadas | Fallidas | Omitidas |
| --- | ---: | ---: | ---: | ---: |
| Línea base | 24 | 1210 | 0 | 4 |
| RF08 | 3 | 16 | 0 | 0 |
| Backend completo | 27 | 1226 | 0 | 4 |
| Establecimientos | 8 | 145 | 0 | 0 |
| Disponibilidad | 7 | 871 | 0 | 0 |
| Reservas | 1 | 47 | 0 | 0 |
| OpenAPI y HTTP | 5 | 48 | 0 | 4 |

Las regresiones se solapan con la suite completa. Las cuatro omisiones son los casos preexistentes de enlaces simbólicos en Windows. El backend completo suma 1230 pruebas, 16 más que la línea base. npm ci se ejecutó con caché y sin scripts. La huella SHA-256 del lockfile se mantuvo en `589a3f77c2ede1112b769fc1d478eadaaac1918119c3ce011b6999f223d4d170`.

### Evidencia de escenarios

- Identidad. [identidad-demo-sql.test.ts](../../../backend/test/usuarios/infraestructura/identidad-demo-sql.test.ts), 6 casos.
- Titularidad. [titularidad-demo-sql.test.ts](../../../backend/test/establecimientos/infraestructura/titularidad-demo-sql.test.ts), 4 casos.
- HTTP. [autorizacion-propietario-http.test.ts](../../../backend/test/establecimientos/presentacion/autorizacion-propietario-http.test.ts), 6 casos.

| ID | Suite y caso | Esperado | Observado y efectos |
| --- | --- | --- | --- |
| I01 | HTTP · ausencia | 401 con Bearer | 401 y desafío, 0 lecturas de titularidad y 0 efectos. |
| I02 | HTTP · variantes 401 e Identidad · formato, vigencia y fallo | Mismo 401 para inválidas, sin leer ante malformada | 401 para malformada, desconocida, duplicada, vencida, revocada y cuenta deshabilitada. Con tabla de credenciales ausente, malformada conserva inválida y canónica produce fallo técnico. 0 efectos. |
| I03 | HTTP · rol retirado e Identidad · vigencia y roles | 403 en solicitud nueva | 403 tras retirar el rol con credencial vigente. 0 lecturas de titularidad y 0 efectos. |
| A01 | HTTP · orden del 403 | 403 antes de ID, contenido y recurso | Cliente, administrador y propietario sin permiso de operación reciben 403. 0 lecturas y 0 efectos. |
| A02 | HTTP · proyección de dos propios | 200 con proyección autorizada | Dos 200 con solo identificador y nombre. Las lecturas no produjeron efectos. |
| A03 | HTTP · 404 uniforme e ID ininterpretable | Igualdad de estado, cuerpo y cabeceras funcionales | Ajeno, ausente y legado devolvieron el mismo 404 aun con cuerpo inválido. ID ininterpretable devolvió 400 antes de leer. 0 efectos. |
| T01 | Titularidad · asignación de dos establecimientos | Un vínculo trazable por recurso, sin modificar proyección pública | Dos vínculos confirmados con evidencia, origen, autor y fecha. Filas públicas idénticas y legado sin vínculo. |
| T02 | Titularidad · segunda asignación, elegibilidad y conexión | Denegar y preservar vínculos | No se insertaron vínculos por evidencia inválida, operador ajeno, destinatario inelegible, conexión distinta o FK desactivada. La segunda asignación conservó el vínculo previo. |
| P01 | HTTP · ID manipulado | 400 después de autorización, sin reflejo ni escritura | 400 para propietario en consulta, cabecera o cuerpo. 0 efectos y datos de negocio intactos. |
| P02 | HTTP · roles, privilegios y titularidad manipulados | Denegar campos y ausencia de ruta de asignación | 400 para elevación y reasignación, 404 para la ruta inexistente. Roles, vínculos y establecimientos intactos. Control válido escribió una sola fila auxiliar. |
| P03 | Titularidad · dos conexiones y contención | 0 ante evidencia obsoleta, 1 en positivo, rollback y revalidación | 0 en rechazo inicial, 1 en control positivo, la cuenta quedó en 1 tras fallo inducido y tras contención. El reintento reevaluó y denegó. |
| S01 | HTTP · catálogo y ficha existentes | Visibilidad y filtro públicos preservados | Catálogo filtrado devolvió propio publicado y legado publicado. Borrador y retirado no fueron accesibles por ficha. Sin metadatos del vínculo o roles. |
| S02 | HTTP · captura de respuestas y diagnósticos e Identidad · persistencia | Sin divulgación y 503 genérico ante fallo | 200, 401 y 503 capturados sin token, huella, cabecera Authorization ni dato privado. Fallos de identidad y titularidad dieron 503 y 0 efectos. El valor original no quedó persistido. |

O01 permanece diferido al incremento con endpoints privados expresamente autorizados, correspondencia HTTP y prueba interactiva Swagger UI. Se verificó que la composición, Swagger y OpenAPI operativos conservan sus rutas y que el servidor RF08 vive solo en la suite, en `127.0.0.1` y puerto efímero.

### Revisión de seguridad y de alcance

- Las credenciales del fixture nacen de 32 bytes aleatorios y usan base64url canónica. La emisión entrega el valor solo tras confirmar la escritura de la huella. Se verificaron el límite de vigencia y la vigencia configurable, los fallos técnicos, el rechazo de huella repetida sin sustituir la anterior y el rechazo preconsulta de formatos no canónicos. La autorización de asignación y emisión requiere la autoridad interna implantada por la composición de prueba.
- Usuarios consulta exclusivamente sus tablas. Establecimientos obtiene elegibilidad por el puerto público dentro de la unidad de trabajo de titularidad. Se verificaron claves foráneas por conexión y el cierre seguro ante una conexión distinta. El efecto candidato opera solo sobre tablas auxiliares de la suite.
- OpenSpec estricto individual y global conformes, con 10 aprobados y 0 fallos en global. N04 es el aviso informativo preexistente. check-sdd y git diff --check conformes. Verify cotejó seis requisitos, trece escenarios aplicables, O01 diferido, once tareas, decisiones D1–D7, inventario, fronteras y la aprobación vinculada a las huellas originales R2.
- `tasks.md` registra los once cumplimientos. Su mutación se limita a los indicadores de seguimiento aprobados. Los otros cuatro artefactos con huella normativa R2 se preservaron byte a byte. El historial conserva las cinco huellas aprobadas, incluida la de `tasks.md` antes del seguimiento de Apply.
- El inventario real es de ocho archivos de backend nuevos, `backend/tsconfig.json` con solo tres entradas nuevas, y los registros `tasks.md` y `approval.md`. Las dos entradas G7-F13 quedan para una reconciliación futura descrita en el diseño. El índice permanece vacío y los otros worktrees quedaron fuera de intervención.
- La revocación se verifica en solicitudes nuevas. Solicitudes ya iniciadas, canales temporales, TLS, custodia productiva y escalabilidad permanecen pendientes. PC-11 sigue abierto y RF08 sigue parcialmente desarrollado.

## Remediación H01 y Verify consolidado

El 2026-11-30, America/Lima, el responsable aceptó la auditoría independiente y autorizó remediar H01, ejecutar Verify y preparar un único commit local condicionado a los resultados. Se conserva el inventario de quince rutas y la integridad de los artefactos normativos y de las once marcas de seguimiento. Se preservan las evidencias de R1 y del Apply original de R2.

- Si falla ROLLBACK, el repositorio de titularidad cierra la instancia DatabaseSync compartida y devuelve un fallo técnico saneado. El cierre invalida la conexión para ambos módulos y revierte la transacción pendiente. El rollback ordinario conserva la conexión sana.
- X05 reproducida como prueba de regresión con fallo de ROLLBACK inyectado tras una escritura auxiliar. Se verificaron el cierre efectivo, la inutilización de una sentencia COMMIT ya preparada, cero filas auxiliares desde una segunda conexión, la denegación de consultas y escrituras posteriores en la conexión afectada y el funcionamiento normal de ambos módulos en una conexión independiente.
- Una segunda prueba acreditó un fallo real de COMMIT con FK diferida. Verificó cero filas confirmadas, rollback y reutilización de la conexión sana. La prueba P03 existente conserva la cobertura de rollback ordinario y contención.
- Compilación TypeScript y Verify consolidado con Node 24.22.3, npm 11.19.1 y TZ=UTC, en una copia temporal con el lockfile vigente. RF08 obtuvo 18 aprobadas, 0 fallos, 0 omisiones. El backend obtuvo 1228 aprobadas, 0 fallos y las 4 omisiones preexistentes de Windows. Los dos casos nuevos explican la diferencia frente a las 1226 aprobadas de la referencia.
- Validación estricta individual y global de OpenSpec conformes. La global obtuvo 10 aprobados y 0 fallos con el aviso histórico N04 fuera de alcance. check-sdd.ps1 y git diff --check conformes.
- H01 resuelto. H02 requiere un puerto de escritura vinculado a la unidad de trabajo antes de introducir una mutación real de RF08. O-AUD01 queda aceptado como límite de la demo sintética. O01 sigue diferido y PC-11 abierto. RF08 permanece parcialmente desarrollado.

## Registro histórico de R1

- Estado metodológico: Propuesta validada técnicamente, pendiente de revisión humana.
- Revisión de artefactos: R1, base `f01f7aa2d6e623bb0a40af1683c5d02e826a8b52`.
- Validación técnica: `openspec validate formalizar-identidad-autorizacion-propietario-rf08 --strict --no-interactive` válida, `openspec validate --all --strict --no-interactive` con 10 aprobados y 0 fallos, y `./scripts/check-sdd.ps1` conforme. El aviso informativo N04 existe desde la base y queda fuera del alcance.
- Aprobación Apply: pendiente sobre estas huellas y las decisiones de [diseño](design.md).
- Evidencia del responsable: autorización de Propose y del entorno independiente. Aprobación de implementación pendiente.
- Verify limpio: acreditado para el alcance R2 con compilación, regresión y revisión de fronteras e inventario.
- Selección/staging y commit: sin autorización.
- Push/PR: sin autorización separada.
- Sync: pendiente de revisión de destinos y autorización.
- Cierre/Archive: pendiente del responsable.

### Huellas SHA-256 de R1

| Artefacto sujeto a aprobación | SHA-256 |
| --- | --- |
| `.openspec.yaml` | `8b9ca21166cdd3c46632a2940df3f168401ed9ca6c4739046c69727cb80aad68` |
| `design.md` | `8df6973b281a79ea37c85bd8f1ae75808ef601cff5eb2f15d0ecb9b8e1040731` |
| `proposal.md` | `ece16773a85115f24f03ff7a66a0859f4afa266f99553f148cfe7c40ed6deb08` |
| `tasks.md` | `89e0d745cffa906cc4243f0326aea06b338cb81b9e5a9fd455254f1403d3ee97` |
| `specs/identidad-autorizacion-propietario-rf08/spec.md` | `0ccdacd945bc62c1fa7d139f56d431eff8e5eddca6762939367755666e657333` |

Este registro documenta las huellas de los artefactos planificados y conserva el historial de aprobación.

### Línea base de pruebas

Backend y Doc exportados del SHA autorizado a un temporal, con marcador `.git` local para la detección de raíz. Dependencias del lockfile instaladas desde caché con `npm ci --ignore-scripts --offline --no-audit --no-fund`, compilación con `node node_modules/typescript/bin/tsc -p tsconfig.json` y ejecución de los 24 archivos compilados con `TZ=UTC` y `node --test --test-reporter=tap`. Resultado final de Node, 1214 pruebas, 1210 aprobadas, 0 fallidas, 4 omitidas por permisos de enlaces simbólicos en Windows. Node 24.14.0 y npm 11.9.0 locales difieren de 24.22.3 y 11.19.1 declarados, con aviso EBADENGINE. El primer intento sufrió bloqueo de subprocesos (EPERM). Los reintentos intermedios exigieron la raíz y el directorio Doc que espera la suite. El resultado final corresponde a la exportación corregida, separada del worktree de Antigravity. Las cifras históricas de G7-F13 describen otro alcance y runner, y quedan fuera de esta medición.

### Historial

- 2026-11-29, America/Lima. Se preparó R1 en `codex/rf08-gestion-establecimientos`. Se verificó que la base conserva el Sync y el Archive de catálogo. Se revisaron las superficies compartidas de Antigravity. El change contiene 6 requisitos y 14 escenarios, con 11 tareas pendientes. La validación estructural no acredita implementación ni ejecución de sus escenarios nuevos.
