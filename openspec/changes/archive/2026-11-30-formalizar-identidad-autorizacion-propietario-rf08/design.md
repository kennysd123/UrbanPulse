# Diseño R2 — Identidad y autorización del propietario

## Context

La base contiene Node HTTP, TypeScript y `node:sqlite` para la demo. `app-demo-establecimientos.ts` compone la ficha y el catálogo públicos. Ambos filtran por estado publicado. El DDL distingue borrador, publicado y retirado y carece de titularidad. Los identificadores sintéticos de Solicitudes carecen de autoridad de identidad. El Sync y el Archive del catálogo por ubicación forman parte de la base. Véase la [trazabilidad](proposal.md).

## Goals / Non-Goals

Acreditar la frontera de Usuarios, la titularidad y el permiso por operación de Establecimientos mediante datos sintéticos, integración interna y un servidor exclusivo de la suite. Se preservan las cuatro capas, el Monolito Modular y los contratos públicos. El incremento posterior de gestión empezará por registro privado en borrador. CRUD, publicación, retirada, ciclo de estados, receptor financiero, credenciales de producción y gestión de cuentas tienen revisiones independientes. RF15 conserva su ámbito y PC-11 permanece abierto.

## Decisions

### D1. Credenciales opacas de demo

R2 selecciona bearer opaco revocable para una demo con una autoridad local. Las sesiones con cookies agregan un flujo de login y controles de sesión y CSRF. JWT requiere administrar firma, claves y frescura de roles y revocación. OpenID Connect añade una dependencia de proveedor útil para evaluar federación en otro alcance. Bearer opaco permite comprobar la revocación y los roles en cada solicitud con el repositorio local.

| Control | Decisión de diseño | Evidencia futura |
| --- | --- | --- |
| Generación | 32 bytes por credencial de un generador criptográficamente seguro. Representación opaca canónica base64url sin relleno. | Verificar tamaño y formato decodificado. Los fixtures generan credenciales sin valores fijos reutilizables. |
| Huella y persistencia | Guardar únicamente SHA-256 de los 32 bytes y los metadatos necesarios para asociar cuenta, emisión, vencimiento y revocación. Índice único sobre huella. | Inspeccionar la base y los diagnósticos. |
| Emisión y entrega | El operador habilitado invoca internamente Usuarios. El destinatario corresponde a una identidad sintética existente y habilitada verificada para la emisión. Entregar el valor original una vez en memoria al consumidor autorizado de la demo después de persistir con éxito. | Verificar elegibilidad, ausencia de emisión en denegaciones y ausencia de interfaces HTTP de registro, emisión o renovación. |
| Vigencia y revocación | Duración positiva configurable, inicialmente 60 minutos. Caduca con `ahora >= vencimiento`. La revocación confirmada se aplica a toda nueva solicitud. | Reloj controlado antes, en y después del vencimiento, y una solicitud nueva tras revocar. |
| Valores malformados y duplicados | En HTTP aceptar una única credencial bearer con valor canónico. Rechazar cabeceras múltiples, valores malformados o con representación no canónica antes de consultar persistencia. Si la emisión colisiona con una huella, la restricción única conserva la fila existente. La emisión falla de forma genérica y no entrega el valor. Una nueva emisión interna exige generar un valor nuevo. | Probar cabecera inválida y colisión inducida, con cero efectos sobre la cuenta o credencial existente. |
| Errores y diagnóstico | Un fallo de repositorio se distingue de una credencial inválida, impide la operación y da un error genérico de servicio. Respuestas, diagnósticos, logs, errores, ejemplos y archivos del repositorio excluyen el token, la huella, la cabecera de autenticación y contenido privado. | Probar denegaciones y fallos con captura de salidas saneadas. |

La composición de prueba entrega la credencial únicamente al consumidor en memoria. El operador local es una identidad de operación interna configurada por el responsable para el entorno sintético. La función operativa es independiente de los roles HTTP. Las referencias técnicas de generación, huella y acceso a SQLite corresponden a [Node 24.22.3, Crypto](https://github.com/nodejs/node/blob/v24.22.3/doc/api/crypto.md) y [Node 24.22.3, SQLite](https://github.com/nodejs/node/blob/v24.22.3/doc/api/sqlite.md).

### D2. Principal y roles efectivos

Presentación extrae la credencial y delega su acreditación a la frontera pública de Usuarios. Usuarios resuelve en cada nueva solicitud credencial, habilitación de cuenta y roles efectivos. Emite un principal interno inmutable con `usuarioId` estable y roles del estado leído, limitado a la solicitud. El principal excluye la credencial. Usuarios también acredita elegibilidad de un destinatario por una referencia interna validada en el puerto público. Los roles son cliente, propietario y administrador.

Aplicación de Establecimientos recibe el principal acreditado, coordina la verificación del permiso por operación y consulta evidencia de vínculo en su repositorio. Las reglas de decisión se expresan sin depender de HTTP ni SQLite. Infraestructura implementa sus propios repositorios. Presentación traduce resultados y mantiene proyecciones privadas separadas de las públicas. Identificadores de propietario, roles, titularidades y privilegios declarados por el cliente carecen de autoridad. Establecimientos consume el puerto de Usuarios y Usuarios desconoce la implementación de Establecimientos. Ningún módulo consulta tablas privadas de otro.

### D3. Asignación inicial de titularidad

Solo el operador local designado por el responsable puede invocar la asignación inicial interna de Establecimientos. El diseño excluye una ruta HTTP para esta operación. La autoridad procede de la composición interna aprobada para la demo. El operador registra una evidencia explícita que identifica establecimiento y titular, referencia de evidencia, origen, autor y fecha. El autor se acredita por el contexto interno del operador. Una referencia aislada o contradictoria carece de evidencia suficiente. Usuarios acredita que el destinatario existe, está habilitado y tiene el rol propietario mediante su puerto público.

Establecimientos conserva como fuente de verdad un vínculo por establecimiento. Un propietario puede administrar varios establecimientos. Ante evidencia insuficiente, contradicción, falta de establecimiento, destinatario inelegible o vínculo previo, la asignación termina sin insertar ni reemplazar el vínculo. La asignación excluye transferencia, delegación, reclamación y titularidad compartida. El contacto, el identificador de un catálogo, la semilla pública o una configuración de disponibilidad carecen de valor probatorio para asignar. Un legado sin vínculo verificable conserva su visibilidad pública conforme a sus datos de publicación y queda fuera de la gestión privada.

### D4. Precedencia de autorización

Para operaciones privadas reconocidas, tanto los controles internos como su mapeo HTTP de prueba distinguen estos resultados.

| Orden | Control | Resultado |
| --- | --- | --- |
| 1 | Credencial y cuenta | `401` genérico con `WWW-Authenticate: Bearer` ante ausencia o credencial inválida. |
| 2 | Rol y permiso específico de operación | `403` antes de consultar el recurso. |
| 3 | Interpretación del identificador de recurso, cuando la operación lo requiere | `400` genérico si es ininterpretable, antes de consultar. |
| 4 | Existencia y titularidad del recurso | `404` uniforme para ajeno, ausente o sin titular verificable. Igual estado, cuerpo y cabeceras funcionales. Las variaciones técnicas como la hora de la respuesta carecen de datos atribuibles al recurso. |
| 5 | Validación del contenido de la operación autorizada | `400` genérico por contenido fuera de contrato sin reflejar valores. |
| 6 | Ejecución | Operación y proyección permitidas sobre el recurso propio. |

Las entradas admitidas se definen por operación. Rol, titular, propietario receptor, estado de publicación, credenciales y metadatos internos quedan fuera de los campos de cambio de la futura operación privada. Rechazar campos, parámetros y cabeceras de identidad fuera del contrato en el paso aplicable. El rol propietario por sí solo resulta insuficiente. Ante fallo técnico de identidad, autorización o titularidad, la operación se bloquea y la respuesta de prueba es un `503` genérico. El `503` evita equiparar una indisponibilidad con una credencial inválida o una fila fuera de alcance. Ninguna denegación realiza escrituras ni emite efectos de caché, mensajería o catálogo.

### D5. Atomicidad de titularidad

**Coordinación.** Aplicación de Establecimientos controla el alcance de la unidad de trabajo y solicita su ejecución mediante un contrato interno independiente del motor. La composición aislada aporta la misma conexión `DatabaseSync` a los adaptadores de Usuarios y Establecimientos participantes. El ejecutor transaccional vive en Infraestructura de Establecimientos, inicia `BEGIN IMMEDIATE` y es el único responsable de confirmar o revertir. Los puertos de elegibilidad y titularidad se vinculan a la unidad de trabajo en la composición, sin pasar conexiones SQL por los contratos públicos. Usuarios consulta solo sus tablas por su puerto público y conserva la autoridad sobre la cuenta y sus roles. Establecimientos consulta y escribe solo sus datos. Los participantes son síncronos dentro del límite, sin abrir transacciones anidadas ni confirmar por su cuenta. Si los puertos no pueden participar en esa misma unidad, la asignación falla sin escribir.

**Asignación.** Dentro de la unidad, comprobar existencia del establecimiento, evidencia de vínculo y elegibilidad actual del destinatario, luego insertar con restricción única. Confirmar únicamente si todas las condiciones se mantienen. La transacción compartida evita una brecha entre acreditar elegibilidad e insertar el vínculo de demo.

**P03.** Abrir dos conexiones independientes al mismo SQLite temporal de archivo. A obtiene una autorización preliminar y B altera la evidencia exclusivamente en el fixture y confirma. A invoca el control candidato. Dentro de su límite de escritura vuelve a acreditar la titularidad del mismo establecimiento y principal antes del efecto sobre la tabla auxiliar. Comparar contenido persistido para acreditar cero efectos ante evidencia obsoleta, exactamente una escritura en el control positivo y cero efectos confirmados tras un fallo inducido después de preparar el efecto. Bajo contención devolver fallo genérico sin efecto. Todo intento posterior comienza una nueva unidad y vuelve a comprobar la evidencia. La tabla auxiliar y la alteración del vínculo existen solo en las pruebas.

El resultado acredita el control de titularidad de demo. Una futura mutación de negocio deberá integrarse con ese límite y aportar su propia evidencia. La revocación posterior de credenciales o roles rige nuevas solicitudes. La protección de solicitudes en curso frente a revocación concurrente y los canales temporales de divulgación quedan para evaluación productiva. [Aislamiento de SQLite](https://www.sqlite.org/isolation.html)

### D6. Persistencia de la demo

R2 selecciona `node:sqlite` para la demo aislada. Los identificadores de cuenta son estables. El repositorio de Usuarios usa claves únicas de cuenta, rol por cuenta y huella de credencial, con claves foráneas locales para las últimas dos relaciones. En Establecimientos, el vínculo tiene clave primaria del establecimiento, FK local al establecimiento e identificador de titular opaco. La integridad entre módulos se verifica por el puerto de Usuarios en la asignación transaccional y con inhabilitación lógica de cuentas sintéticas. La ausencia de vínculo representa falta de acreditación. Habilitar y comprobar `PRAGMA foreign_keys` en cada conexión antes de iniciar transacciones y fallar de forma segura si la comprobación no se cumple. Las sentencias usan parámetros.

El DDL aditivo se aloja en los repositorios nuevos del inventario. Los fixtures reutilizan el esquema público existente cuando corresponde. El contrato modular queda independiente del motor. El uso de `node:sqlite` se limita a SQLite temporal y datos sintéticos. El motor productivo permanece abierto. [Claves foráneas en SQLite](https://www.sqlite.org/foreignkeys.html)

### D7. HTTP exclusivo de la suite

El adaptador de verificación se aloja en el archivo de prueba indicado en el inventario. Usa `127.0.0.1` y un puerto efímero, espera el inicio de la escucha, formula solicitudes HTTP reales con datos sintéticos y cierra el servidor y recursos en limpieza incluso ante fallo. Prueba precedencia, denegaciones y ausencia de efectos. Se mantiene fuera de toda composición operativa y de OpenAPI existente.

O01 conserva para el futuro incremento la documentación del método, ruta, autenticación por operación, parámetros, cuerpos, respuestas y ejemplos saneados. Su acreditación requiere correspondencia con HTTP real del endpoint aprobado y prueba interactiva desde Swagger UI. Las pruebas aisladas de R2 no acreditan O01. Catálogo y ficha mantienen filtros, navegación, formatos y condición de publicación. D3 de fichas públicas y RF15 siguen siendo referencias para coordinar publicación y retirada cuando se propongan.

### Inventario candidato de Apply

| Acción | Ruta desde la raíz del worktree |
| --- | --- |
| Crear | `backend/src/usuarios/aplicacion/puerto-identidad.ts` |
| Crear | `backend/src/usuarios/aplicacion/servicio-identidad-demo.ts` |
| Crear | `backend/src/usuarios/infraestructura/repositorio-identidad-demo-sql.ts` |
| Crear | `backend/src/establecimientos/aplicacion/autorizacion-propietario.ts` |
| Crear | `backend/src/establecimientos/infraestructura/repositorio-titularidad-demo-sql.ts` |
| Crear | `backend/test/usuarios/infraestructura/identidad-demo-sql.test.ts` |
| Crear | `backend/test/establecimientos/infraestructura/titularidad-demo-sql.test.ts` |
| Crear | `backend/test/establecimientos/presentacion/autorizacion-propietario-http.test.ts` |
| Modificar | `backend/tsconfig.json`, solo tres entradas de prueba en `files`. El compilador incluye el código por las importaciones transitivas. |
| Seguimiento | [tasks.md](tasks.md) y [approval.md](approval.md), evidencia y estado durante un Apply autorizado. |

Cualquier ruta adicional indispensable requiere justificar su necesidad y obtener autorización de alcance antes de editarla. La composición `app-demo-establecimientos.ts` y `servidor-demo-solicitudes-http.ts`, `openapi-demo.ts`, ambos README, los DDL existentes de Establecimientos, el sembrador público, los contratos públicos preexistentes y las pruebas de correspondencia actuales son superficies compartidas protegidas durante este Apply candidato.

**Reconciliación propuesta.** La lectura pasiva del checkout de Antigravity mostró que G7-F13 añadió a `files` `src/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.ts` y `test/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.test.ts`. En el futuro Apply de RF08, añadir solo las tres entradas RF08 sobre la base aprobada. En una integración autorizada, comparar base e inventarios de las dos entregas y conservar las dos entradas G7-F13 y las tres RF08, una vez cada una y junto a todas las entradas previas. Comprobar que cada ruta corresponde a un archivo de la integración y que la compilación y ambas suites se ejecutan. La coordinación actual es de solo lectura y no incorpora G7-F13 ni el fast-forward documental pendiente.

## Risks / Trade-offs

| Riesgo | Control y límite |
| --- | --- |
| Copia de la credencial o exposición a un proceso local | Emisión efímera, expiración y revocación. Loopback reduce exposición de red. Seguridad productiva, TLS, abuso y custodia de identidades reales quedan abiertos. |
| Enumeración o datos manipulados | Orden de controles, `404` uniforme y entrada permitida por operación. El contrato de prueba cubre respuestas y efectos. Queda pendiente medir canales temporales. |
| Corrupción, fallo o contención | Restricciones referenciales, error genérico y reversión. Los reintentos reacreditan la evidencia. SQLite síncrono limita concurrencia y rendimiento. |
| Autorización obsoleta | Revalidar titularidad dentro del límite de escritura. Las garantías frente a revocación de credenciales o roles de solicitudes ya iniciadas se evaluarán por separado. |
| Desfase documental o de compilación | Reconciliar únicamente en una integración autorizada. Las vistas C4 y documentos normativos conservan su nivel de aprobación. |

## Migration Plan

Usar exclusivamente datos e identificadores sintéticos en una base nueva y temporal de la suite. Inicializar los esquemas aditivos aprobados en los archivos nuevos y reutilizar fixtures de base donde corresponda. La limpieza cierra conexiones y servidor y retira la base temporal. Migraciones o mutaciones de datos reales, DDL existentes y rutas operativas tienen revisión independiente.

## Entorno reproducible del futuro Apply

1. Obtener la [distribución oficial de Node 24.22.3](https://nodejs.org/en/blog/release/v24.22.3#shasums) para la arquitectura local. Verificar procedencia y SHA-256 del paquete frente al manifiesto oficial. Usar su npm 11.19.1, incluido según el [índice oficial](https://nodejs.org/dist/index.json), y comprobar ambas versiones con los ejecutables de esa distribución. Mantener la preparación aislada del entorno global.
2. Preparar una copia de pruebas de la base aprobada con `backend/`, `Doc/` y raíz Git detectable. Para un exportado temporal, un marcador `.git` local permite al backend detectar la raíz. Usar una salida `dist` limpia y conservar una huella inicial de `package-lock.json`.
3. Desde `backend`, ejecutar `npm ci --ignore-scripts --no-audit --no-fund`, con `--offline` si está completa la caché. Ejecutar `node node_modules/typescript/bin/tsc -p tsconfig.json`. Fijar `TZ=UTC` y ejecutar `node --test --test-reporter=tap` con el listado ordenado de todos los `dist/test/**/*.test.js`. Conservar salidas, códigos de retorno y omisiones. Comprobar la huella final del lockfile y usar el mismo entorno para la regresión de Apply. [npm ci](https://github.com/npm/cli/blob/v11.19.1/docs/lib/content/commands/npm-ci.md)

## Open Questions

Apply requiere la aprobación explícita de las huellas R2 y del inventario aquí delimitado. Los requisitos de producción, el motor definitivo, el contrato REST de gestión, la matriz completa de transiciones y el resto de PC-11 permanecen abiertos.
