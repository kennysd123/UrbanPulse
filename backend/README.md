# API de demostración — Swagger UI

## Pruebas reproducibles y cobertura

Desde la raíz del repositorio, con las versiones Node y npm declaradas en `package.json`:

```powershell
npm --prefix backend ci --ignore-scripts
npm --prefix backend test
npm --prefix backend run coverage
npm --prefix backend run coverage:native
```

Cada comando compila con mapas de fuente en un directorio nuevo dentro de `backend/dist`, coteja los archivos TypeScript de prueba con los emitidos y ejecuta `node:test` con `TZ=UTC` y aislamiento por proceso. Ejecuta hasta dos archivos en paralelo para reducir la presión sobre las pruebas HTTP locales. Devuelve el código de salida del runner y emite TAP. La compilación de pruebas es independiente de la compilación para levantar la demo.

Puede fijarse `URBANPULSE_EVIDENCE_DIR` a una carpeta absoluta fuera del checkout. Por defecto se usa `UrbanPulse-Sprint02` dentro del temporal del sistema. Cada corrida imprime la ruta y guarda su manifiesto `run.json`. Para conservar el TAP y el resumen de texto, capture la consola sin sobrescribir salidas de otras corridas.

- `coverage` genera `index.html`, `lcov.info` y un resumen de texto. Los rangos medidos se remapean a `src/**/*.ts`; el denominador incluye los módulos de producto compilados que no se ejecutaron.
- `coverage:native` genera TAP y LCOV sobre JavaScript compilado. Su alcance se limita a la cobertura recopilada por Node y no es directamente comparable con el denominador de c8.
- Las cuatro pruebas de enlaces simbólicos pueden omitirse en Windows si el entorno no permite crearlos. El TAP registra cada omisión. Para ejercerlas use un entorno que permita symlinks y repetir los mismos comandos.

## Laboratorio EQ-01 y SQLite

Use Node y npm según el manifiesto y k6 2.4.0. En Windows, el paquete de WinGet es `GrafanaLabs.k6`; también se puede usar el binario portable del [release oficial](https://github.com/grafana/k6/releases/tag/v2.4.0) tras verificar su integridad. Compruebe `k6 version` antes de iniciar.

### Preparar datos y levantar Swagger

Ejecute en PowerShell desde la raíz. Use una carpeta externa y un archivo SQLite nuevo:

```powershell
npm --prefix backend ci --ignore-scripts
Push-Location backend
node node_modules/typescript/bin/tsc -p tsconfig.json
Pop-Location

$laboratorio = Join-Path ([IO.Path]::GetTempPath()) ('urbanpulse-eq01-' + [guid]::NewGuid())
New-Item -ItemType Directory $laboratorio | Out-Null
$env:URBANPULSE_SQLITE_PATH = Join-Path $laboratorio 'eq01.sqlite'
$env:URBANPULSE_PUERTO = '39893'
node backend/performance/sqlite-eq01.mjs $env:URBANPULSE_SQLITE_PATH 20261201 |
  Set-Content (Join-Path $laboratorio 'sqlite-eq01.json') -Encoding utf8
node backend/dist/src/app-demo-establecimientos.js
```

Abra `http://127.0.0.1:39893/docs`. Consulte el catálogo con `ubicacion=parque sintético`, abra la ficha de `demo-est-cancha-01` y registre una solicitud con un ID nuevo. Compruebe el 201, el GET individual y el GET de colección. Use una base separada para practicar escrituras antes de medir. La colección y las fichas del ensayo solo usan GET.

### Smoke, rampa y evidencia

En otra terminal, sustituya `$laboratorio` por la ruta que contiene el manifiesto:

```powershell
$db = Get-Content (Join-Path $laboratorio 'sqlite-eq01.json') -Raw | ConvertFrom-Json
$env:EQ01_FICHA_IDS = $db.fichaIds -join ','
$env:K6_NO_USAGE_REPORT = 'true'
$base = 'http://127.0.0.1:39893'
k6 run -e "BASE_URL=$base" -e PROFILE=smoke backend/performance/eq01.k6.js
# Continuar solo si smoke pasó y se puede observar el equipo.
$muestras = Join-Path $laboratorio 'ramp-samples.json'
k6 run -e "BASE_URL=$base" -e PROFILE=ramp --out "json=$muestras" backend/performance/eq01.k6.js
```

El perfil de 30 segundos valida código y forma de respuesta. La rampa usa 50, 200, 500, 1 000 y 2 000 VU, con 60 s de subida y 120 s de meseta por nivel, más 60 s de descenso. La mezcla 40/40/20 usa catálogo base, catálogo filtrado y ficha. El script acepta únicamente loopback y detiene la rampa por una tasa acumulada de fallos HTTP de 10 % o más tras 45 s. Para la corrida académica se supervisan, además, CPU, memoria libre y disco del anfitrión. Guarde salida, muestras parciales y motivo de detención si se alcanza un límite. VU observados y capacidad validada son estados distintos. Los umbrales de EQ-01 siguen pendientes de revisión.

El manifiesto SQLite registra la semilla, la cardinalidad, la distribución, la versión, los índices, los parámetros SQL, los planes `EXPLAIN QUERY PLAN` y los tiempos de la primera lectura y 30 repeticiones. La primera lectura abre una conexión nueva, aunque el SO puede mantener páginas en memoria. ADR-010 y ADR-011 describen Redis para fichas públicas reconstruibles y RabbitMQ para sus invalidaciones. Su validación requerirá un entorno que los implemente.

### Matriz de evidencia EQ

| EQ | Evidencia para esta demo | Pendiente o fuera del alcance |
| --- | --- | --- |
| EQ-01 Rendimiento | Directa para las lecturas medidas, mediante el manifiesto SQLite y la ejecución local de k6. | Consulta pública de disponibilidad y umbrales de aceptación. |
| EQ-02 Disponibilidad | Indirecta a partir de regresiones HTTP y manejo de fallos. | Continuidad y recuperación bajo protocolo aprobado. |
| EQ-03 Consistencia | Indirecta mediante reglas temporales y evaluación interna sintética. | Confirmación concurrente, sujeta a PC-05 y N04. |
| EQ-04 Seguridad | Directa parcial para proyección pública acotada. | Identidad, rol y titularidad de gestión por propietario. |
| EQ-05 Mantenibilidad | Indirecta mediante capas, puertos y regresiones. | Ejercicio de cambio y evaluación de impacto. |
| EQ-06 Extensibilidad | Indirecta mediante contratos y separación de modalidades. | Ejercicio de extensión y regresión. |
| EQ-07 Usabilidad | Indirecta mediante el recorrido de Swagger. | Validación con usuarios del recorrido de producto. |
| EQ-08 Interoperabilidad | Directa parcial para correspondencia HTTP y OpenAPI. | Sustitución y fallos de servicios externos. |

Conserve SHA y huellas del código ensayado con los resultados. Una ejecución sobre el árbol de trabajo da evidencia preliminar. Repita los comandos sobre el SHA final de entrega.

Desde PowerShell en esta carpeta, con las versiones Node/npm declaradas en `package.json`:

```powershell
npm ci --ignore-scripts
npx tsc -p tsconfig.json
$env:URBANPULSE_SQLITE_PATH = Join-Path $env:TEMP 'urbanpulse-demo-swagger.db'
$env:URBANPULSE_PUERTO = '3000'
node dist/src/app-demo.js
```

La ruta SQLite debe ser absoluta, con directorio padre existente y fuera de todo el checkout. Puede apuntar a una base local de demostración ya existente. El servidor imprime la ruta usada; no cambie su configuración si necesita conservar esa misma base entre sesiones. Detener con Ctrl+C.

Abrir [Swagger UI](http://127.0.0.1:3000/docs) (también `/docs/`). La especificación está en [OpenAPI JSON](http://127.0.0.1:3000/openapi.json). Si cambia `URBANPULSE_PUERTO`, use ese puerto en las URLs. Se escucha exclusivamente en `127.0.0.1`.

## Probar los endpoints

1. Expandir POST `/api/v1/solicitudes-evento`, pulsar **Try it out**, seleccionar un ejemplo y asignar un `solicitudId` nuevo. Pulsar **Execute**. El 201 registra datos reales en la base local; repetir el identificador produce 409.
2. Expandir GET `/api/v1/solicitudes-evento/{solicitudId}`, pulsar **Try it out**, introducir ese identificador y **Execute**. Debe responder 200; un identificador inexistente responde 404.

Los ejemplos incluyen fechas y horas civiles como objetos, con una variante sin horario. Registrar una solicitud no confirma una reserva ni procesa pagos. La documentación describe únicamente los contratos existentes de esta demo; no acredita el stack definitivo ni nuevas funcionalidades de UrbanPulse. El GET solo aparece cuando el servidor recibe un puerto de lectura; `app-demo.ts` configura ambos puertos.

Swagger UI usa `swagger-ui-dist` 5.35.0 con JS/CSS servidos localmente; no necesita CDN ni validador remoto durante su uso. La instalación inicial requiere acceso a npm o una caché completa. El servidor solo expone los recursos documentales permitidos.

## Colección paginada G7-F5

Después de compilar, para iniciar la instancia con colección use, en lugar del punto de entrada histórico:

```powershell
node dist/src/app-demo-coleccion.js
```

Utiliza las mismas variables `URBANPULSE_SQLITE_PATH` y `URBANPULSE_PUERTO`. Use exclusivamente una base de demostración externa al checkout y datos sintéticos. No hay autenticación ni autorización real: `clienteId` y `unidadId` no acreditan titularidad. Ambos servidores escuchan únicamente en `127.0.0.1`; use puertos distintos si los ejecuta simultáneamente.

| Punto de entrada | Operaciones disponibles | Documentación |
|---|---|---|
| `app-demo.js` | POST y GET individual históricos | `/docs`, `/docs/` y `/openapi.json` |
| `app-demo-coleccion.js` | Las anteriores y GET `/api/v1/demo/solicitudes-evento` | Mismos recursos Swagger, con la colección incluida |
| `app-demo-establecimientos.js` | Las anteriores, GET `/api/v1/demo/establecimientos` y GET `/api/v1/demo/establecimientos/{id}` | Mismos recursos Swagger, con catálogo y ficha de establecimientos incluidos |

En `/docs`, abra **Consultar una colección paginada de solicitudes iniciales**, pulse **Try it out**, indique `limite` y `desplazamiento` y pulse **Execute**. La petición utiliza el mismo origen y puerto. También puede consultar `/api/v1/demo/solicitudes-evento?limite=20&desplazamiento=0` directamente.

`limite` tiene valor predeterminado 20 y rango 1–50; `desplazamiento`, 0 y rango 0–10000. Ambos son opcionales y admiten únicamente decimales canónicos sin repetición. El orden es técnico por identificador (`COLLATE BINARY ASC`), no por fecha. No hay instantánea entre páginas: las inserciones pueden desplazar el recorrido. `hayMas` describe la lectura realizada; `limiteNavegacionAlcanzado` distingue el tope operativo del fin de colección. Los datos horarios ausentes no se completan.

La colección usa `Cache-Control: no-store`, no admite cuerpo y no confirma reservas, pagos ni disponibilidad. El GET de colección histórico `/api/v1/solicitudes-evento` conserva 405 y `Allow: POST`. La especificación se genera desde una única implementación compartida, según las operaciones disponibles en cada instancia.

## Catálogo y Ficha de Establecimientos G7-F6

Para iniciar la instancia completa con catálogo público y ficha detallada de establecimientos:

```powershell
node dist/src/app-demo-establecimientos.js
```

En Swagger UI (`/docs`), se habilitan los endpoints:
- `GET /api/v1/demo/establecimientos`: Catálogo paginado con filtros opcionales de `categoria` (`cancha`, `karaoke`, `salon`, `recreo`) y `distrito` de demostración (`ayacucho`, `san_juan_bautista`, `carmen_alto`, `jesus_nazareno`, `quinua`, `andres_avelino_caceres`). Solo proyecta establecimientos publicados, con orden `establecimiento_id COLLATE BINARY ASC` y selección determinista de `tarifaDesde`.
- `GET /api/v1/demo/establecimientos/{establecimientoId}`: Ficha detallada con las ocho categorías informativas D1 y recursos asociados activos (`activo = 1`). Responde `404 Not Found` de forma neutral ante establecimientos inexistentes, en borrador o retirados.

Ambos endpoints rechazan cuerpos declarados (`400 Bad Request`), admiten únicamente `GET` y devuelven `405 Method Not Allowed` con cabecera `Allow: GET` sin cuerpo ante solicitudes `HEAD`. Las tarifas son referenciales en céntimos enteros (PEN) y los horarios comerciales no constituyen disponibilidad de turnos reservables.

## Registro privado de establecimientos en la demo

Use una base sintética externa al checkout y active la variante privada en dos consolas locales.

```powershell
$env:URBANPULSE_SQLITE_PATH = Join-Path $env:TEMP 'urbanpulse-registro-demo.sqlite'
$env:URBANPULSE_REGISTRO_PRIVADO = '1'
node dist/src/app-demo-establecimientos.js
```

En la segunda consola privada, con las mismas variables y desde `backend`, ejecute
`node dist/src/app-demo-establecimientos.js --emitir-credencial propietario`. La emisión
requiere una consola interactiva sin redirección y entrega el valor temporal una sola vez.
En `http://127.0.0.1:3000/docs`, use **Authorize** e introduzca el valor del bearer. En
`POST /api/v1/propietario/establecimientos`, seleccione **Try it out** y ejecute el ejemplo
válido para obtener `201` con el borrador confirmado. El ejemplo de campo protegido
devuelve `400`. Tras retirar **Authorize**, el mismo POST devuelve `401`. El perfil
`cliente` emitido por el mismo comando permite comprobar `403`.

Con la misma autorización, ejecute `GET /api/v1/propietario/establecimientos` en Swagger.
Devuelve `200` con `establecimientos` y `navegacion`. Puede indicar `limite` (1–50, predeterminado 20)
y `desplazamiento` (0–10000, predeterminado 0). Si hay otra página disponible, use
`siguienteDesplazamiento`. El borrador aparece en la colección del propietario y queda
fuera de `GET /api/v1/demo/establecimientos`.

Para consultar el mismo borrador, abra `GET /api/v1/propietario/establecimientos/{establecimientoId}`
en Swagger, copie el identificador de la colección y ejecute con la misma autorización.
La ficha devuelve `200` con la proyección del alta. Otro propietario recibe `404`,
igual que al consultar un identificador fuera de su colección de borradores.

Para editar un borrador propio, use `PATCH /api/v1/propietario/establecimientos/{establecimientoId}`
con `application/json`. Por ejemplo, `{"nombrePublico":"Cancha Norte","ubicacion":{"referencia":null}}`
cambia el nombre y elimina la referencia. Los campos omitidos se conservan. Puede
eliminar descripción, referencia o el par de coordenadas con `null`. Una actualización
de coordenadas debe incluir latitud y longitud. La respuesta `200` devuelve la ficha
confirmada, que puede volver a consultar con GET.

La consola privada y el navegador local mantienen la credencial fuera de archivos,
registros y capturas. El comando
`node dist/src/app-demo-establecimientos.js --revocar-credencial <CredencialId>`
usa el identificador mostrado al emitir. Retire **Authorize** y revoque las credenciales al
concluir. La variante pública conserva sus rutas y la visibilidad de publicados.

## Verificaciones

```powershell
npx tsc -p tsconfig.json
$env:TZ = 'UTC'
$pruebas = Get-ChildItem dist/test -Recurse -Filter '*.test.js' | Select-Object -ExpandProperty FullName
node --test $pruebas
```

Las pruebas documentales usan SQLite en memoria y un puerto local asignado automáticamente. No utilizan su base de demostración. La suite temporal preexistente exige `TZ=UTC` en el proceso de pruebas; esto no cambia la referencia funcional America/Lima del dominio.

## Búsqueda textual G7-F7

El catálogo admite `q` opcional: `/api/v1/demo/establecimientos?q=sal%C3%B3n&categoria=salon&distrito=ayacucho`.
Busca una subcadena literal en nombre o descripción públicos y combina los filtros con AND. Sin `q` conserva G7-F6. No busca disponibilidad, servicios, precios ni recursos.

Se normaliza NFC, se recortan extremos y se exigen 1–100 puntos de código Unicode antes de convertir a minúsculas y normalizar nuevamente NFC. Conserva espacios interiores, tildes y ñ: `SALÓN` coincide con `salón`, pero `salon` no; `Ñ` coincide con `ñ`, pero no con `n`. No es comparación lingüística universal ni case folding completo. Emoji suplementarios cuentan por puntos de código, no por grafemas.

`%` y `_` son literales. En URL, `%20` y `+` representan espacio; `%2B`, un signo más; `%26`, ampersand. Se decodifica una sola vez: `%2525` busca el texto `%25`. Vacío, controles C0/C1, U+2028/U+2029, sustitutos aislados, duplicados y codificación inválida producen 400. ZWJ y selectores de variación se conservan.

La búsqueda se ejecuta antes de paginar, conserva orden BINARY por ID y obtiene recursos por lotes solo para la página final. Cero coincidencias produce 200 con colección vacía; un fallo de lectura produce 503. Se conservan cabeceras y restricciones HTTP, incluidos HEAD 405 sin cuerpo y la precedencia de 400 para peticiones con cuerpo declarado.

Swagger compartido documenta `q` únicamente en instancias con catálogo. No hay cambios de esquema ni dependencias: la función SQLite `urbanpulse_catalogo_contiene` se registra por conexión desde Node. La comparación síncrona puede recorrer múltiples filas; no acredita rendimiento de producción ni instantánea entre páginas. PC-04, P04-05, PC-05 y PC-11 siguen abiertos; ADR-012 sigue propuesta.


## Filtro informativo por servicio G7-F8

El catálogo admite `servicio` opcional, por ejemplo `?servicio=estacionamiento&categoria=cancha&distrito=ayacucho`. Busca una subcadena literal en cada string público de `servicios`, sin concatenar elementos, y combina con `q`, categoría y distrito mediante AND. `q` conserva su búsqueda exclusiva en nombre y descripción. Sin `servicio` se conserva G7-F7.

La validación rechaza controles y sustitutos aislados antes de aplicar NFC y recorte exterior; exige 1–100 puntos de código antes de minúsculas Unicode y NFC nuevamente. Conserva tildes, ñ, emoji, ZWJ y espacios interiores. La expansión posterior a minúsculas no se limita nuevamente. Decodificación única: `+` es espacio, `%2B` es `+`, `%25` es `%`, `%2525` es `%25` y `%26` es `&`. Duplicados, vacío y codificación inválida producen 400, sin reflejar valores del cliente.

`piscina` coincide con `Piscina` y `Sin piscina`; `estacionamiento` con `Estacionamiento privado`; `wifi` no coincide con `Wi-Fi`; `["pis", "cina"]` no coincide con `piscina`. No hay sinónimos ni certificación de servicios, contratación, disponibilidad o inclusión en cotización.

La función SQLite `urbanpulse_catalogo_servicio_contiene` valida todo el arreglo antes de buscar: JSON inválido, raíz distinta de arreglo o elementos no string propagan 503 `lectura_no_acreditada`. Listas vacías, repetidos y strings vacíos son legítimos. La corrupción detectada no se convierte en ausencia de coincidencias; no se auditan filas que la consulta no evalúa. El registro es perezoso e independiente por conexión y admite reintento tras fallo.

El filtro se aplica antes de LIMIT/OFFSET, conserva orden BINARY, límite + 1, navegación y recursos por lotes solo para la página final. No añade esquema ni dependencias. El trabajo síncrono por fila y el parseo no acreditan rendimiento productivo. Node local verificado: 24.14.0; versión declarada: 24.22.3. PC-04, P04-05, PC-05 y PC-11 permanecen abiertos; RF13 pendiente y ADR-012 propuesta.

## Filtro de ubicación

En Swagger UI de `app-demo-establecimientos.js`, abra el GET del catálogo y elija **Try it out**. Escriba `parque sintético` en `ubicacion`, cambie el ejemplo precargado de `q` a `cancha` y pulse **Execute**. Con los datos sintéticos sembrados y los demás valores de ejemplo, la respuesta incluye `demo-est-cancha-01`. Para probar solo ubicación y distrito por HTTP, use `GET /api/v1/demo/establecimientos?ubicacion=parque%20sint%C3%A9tico&distrito=ayacucho`. Para buscar por dirección, use `ubicacion=Demostraci%C3%B3n`.

`ubicacion` es opcional. Busca una subcadena literal en la dirección civil o la referencia pública, y combina los demás filtros mediante AND antes de paginar. Admite de 1 a 100 puntos de código después de normalizar a NFC y recortar los extremos. Ignora diferencias de mayúsculas y conserva tildes, ñ y espacios interiores. `%` y `_` son literales. Al decodificar la consulta una sola vez, `+` representa un espacio y `%2B` un signo más.

Sin coincidencias, devuelve 200 con una colección vacía. `?ubicacion=`, `?ubicacion=a&ubicacion=b` y `?ubicacion=%C3` devuelven 400 `parametros_invalidos`. Los metadatos y ejemplos están en `/openapi.json`. La búsqueda solo usa información pública de ubicación.

## Evaluador Interno de Disponibilidad de Cancha G7-F9

Implementación del evaluador interno sintético de disponibilidad de recursos deportivos (modalidad cancha) según las revisiones R1, R2, R3 y R4 del change `definir-evaluador-interno-disponibilidad-cancha`.

### Arquitectura y módulos

Ubicado bajo `backend/src/disponibilidad/`:
- **Dominio** (`dominio/`):
  - `contrato-evaluacion-cancha.ts`: Contratos de Dominio para entrada, paquete de evidencias sintéticas (concesiones, universos, hechos tipados, afirmaciones referenciadas, coberturas de inventario con respaldo explícito, evidencia espacial con `alcanceRef` y huellas disjuntas B4, visión coherente D4) y resultado puro según precedencia D5.
  - `evaluar-disponibilidad-cancha.ts`: Función pura y determinista `evaluarDisponibilidadCancha` sin I/O, sin estado mutable y sin dependencias externas, implementando la precedencia de evaluación D5 (pasos 1 a 13).
- **Aplicación** (`aplicacion/`):
  - `puerto-evidencias-disponibilidad-cancha.ts`: Puerto compuesto `PuertoEvidenciasDisponibilidadCancha` mediante el que el caso de uso adquiere una sola vez el paquete de evidencias. El evaluador comprueba la coherencia con las evidencias y el manifiesto de corte suministrados. Este alcance sintético carece de integración operativa y no acredita una transacción atómica de base de datos ni garantiza un snapshot concurrente.
  - `consultar-disponibilidad-cancha.ts`: El caso de uso `consultarDisponibilidadCancha` valida la entrada y realiza una sola adquisición mediante el puerto. Aplica guardas estructurales a la respuesta antes de preparar los períodos y delegar en Dominio. Las pruebas verifican `FalloTecnico` para las variantes de estructura inválida cubiertas y distinguen esos fallos de la evidencia legible insuficiente o contradictoria.

### Pruebas

Pruebas unitarias de Dominio y Aplicación en `backend/test/disponibilidad/`:
- `test/disponibilidad/dominio/evaluar-disponibilidad-cancha.test.ts`: Cubre los requisitos D1 a D6 y las precisiones normativas B1 (acreditaciones y corte), B2 (pertinencia de faltantes), B3 (respaldo explícito de inventarios) y B4 (independencia espacial mediante asignaciones y `alcanceRef`).
- `test/disponibilidad/aplicacion/consultar-disponibilidad-cancha.test.ts`: Valida adquisición única, tratamiento de excepciones y fallos del puerto, y rechazo estructural runtime.

### Límites del evaluador interno

El evaluador puro opera en memoria sobre el paquete que recibe. La consulta pública de la demo obtiene los datos sintéticos de SQLite y usa el mismo evaluador para cada bloque. PC-05, PC-11, RF13 y ADR-012 siguen pendientes.

## Demostración de disponibilidad pública de cancha

Desde `backend`, compile y siembre una base sintética nueva fuera del repositorio. La ruta de demostración de este ejemplo se genera para cada ejecución.

```powershell
node node_modules/typescript/bin/tsc -p tsconfig.json
$env:URBANPULSE_SQLITE_PATH = Join-Path $env:TEMP ("urbanpulse-disponibilidad-" + [guid]::NewGuid() + ".sqlite")
$env:URBANPULSE_PUERTO = '3000'
node dist/src/disponibilidad/infraestructura/sembrar-disponibilidad-cancha-demo.js $env:URBANPULSE_SQLITE_PATH
node dist/src/app-demo-establecimientos.js
```

En [Swagger UI](http://127.0.0.1:3000/docs), abra **Disponibilidad de cancha**, pulse **Try it out** y ejecute `GET /api/v1/demo/canchas/{recursoId}/disponibilidad?fecha=YYYY-MM-DD`. Use `demo-rec-cancha-01-a` y consulte estas fechas en `America/Lima`.

| Fecha | Respuesta de la base sembrada |
| --- | --- |
| `2028-02-29` | Configuración acreditada. El bloque 09:00–10:00 tiene una restricción sintética incompatible. Los bloques 07:00–09:00 y 23:00–01:00 tienen evidencia espacial insuficiente. El último lleva el día siguiente en `fin.fecha`. |
| `2028-03-01` | Configuración acreditada con cero bloques. |
| `2028-03-02` | Configuración indeterminada y lista vacía, con `motivosNoDeterminable`. |

Una consulta correcta devuelve 200 y `Cache-Control: no-store`. Un recurso inexistente, inactivo o no publicado devuelve 404. Fecha, ruta o modalidad inválidas devuelven 400. El contrato en `/openapi.json` incluye también 405, 500 y 503. La demo SQLite puede acreditar impedimentos, y los casos sin evidencia espacial suficiente conservan el dictamen indeterminado. La respuesta declara `garantiaReserva: false` y `retencionCreada: false`.

En desarrollo web use URLs relativas bajo `/api` y configure el proxy de mismo origen hacia `http://127.0.0.1:3000`. Swagger y la API se sirven desde el mismo origen. Si ese puerto ya está en uso, configure otro puerto en el backend y el mismo destino en el proxy.

## Agenda pública de cancha R3

Desde `backend`, instale con `npm ci` y ejecute el perfil local R3 con una SQLite nueva fuera del repositorio. Elija una fecha civil gregoriana que admita el día anterior y los dos posteriores. Cada ejecución de la siembra requiere una ruta nueva.

```powershell
node node_modules/typescript/bin/tsc -p tsconfig.json
$env:URBANPULSE_SQLITE_PATH = Join-Path $env:TEMP ("urbanpulse-agenda-r3-" + [guid]::NewGuid() + ".sqlite")
$env:URBANPULSE_AGENDA_CANCHA_R3 = '1'
$env:URBANPULSE_PUERTO = '30211'
node dist/src/disponibilidad/infraestructura/sembrar-agenda-publica-cancha-demo.js $env:URBANPULSE_SQLITE_PATH 2026-12-10
node dist/src/app-demo-establecimientos.js
```

En [Swagger UI](http://127.0.0.1:30211/docs), abra **Disponibilidad de cancha → Consultar la agenda pública sintética de una cancha por fecha** y use `demo-rec-cancha-01-a` de la ficha `demo-est-cancha-01`. [OpenAPI JSON](http://127.0.0.1:30211/openapi.json) describe el mismo contrato. Configure `URBANPULSE_API_ORIGIN=http://127.0.0.1:30211` en el proxy local de mismo origen y solicite `/api/v1/demo/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD`.

| Fecha e intervalo civil en America/Lima | Configuración o estado público |
| --- | --- |
| 10 dic. 2026, 00:00–00:30 | `impedido` por un compromiso externo sintético que comienza la noche anterior |
| 10 dic., 07:00–09:00 | `libre` según los testigos sintéticos espaciales y temporales de la consulta |
| 10 dic., 09:00–10:00 | `reservado` por un testigo de reserva sintética |
| 10 dic., 10:00–11:30 | `bloqueado` por un testigo de restricción operativa sintética |
| 10 dic., 11:30–12:30 | `impedido`, con `motivo: "uso-incompatible"` |
| 10 dic., 23:00 → 11 dic., 01:00 | `indeterminado`, con `motivos: ["evidencia-espacial-insuficiente"]` |
| 11 dic. 2026 | `acreditada`, revisión `r1`, lista vacía |
| 12 dic. 2026 | `no-determinable`, lista vacía y `motivosNoDeterminable` |

Use `estadoConfiguracion` para decidir cómo mostrar una lista vacía. Cada bloque trae `inicio` y `fin` con fecha y hora civil completas. Los intervalos incluyen el inicio y excluyen el fin. `consultadaEn` identifica en UTC el instante de la consulta, mientras que los horarios de los bloques se muestran en America/Lima. Cada GET abre una instantánea nueva y devuelve `Cache-Control: no-store`. Vuelva a consultar al cambiar de fecha o cancha y al actualizar manualmente. Descarte respuestas de selecciones anteriores.

El contrato conserva los errores de la familia R2 con JSON `{error,mensaje}`, incluido 404 neutral para canchas no públicas y 503 ante fallo de lectura. Conserve el dato de la agenda separado de cualquier inicio de reserva. La consulta devuelve `naturalezaEvidencia: "sintetica"`, `garantiaReserva: false` y `retencionCreada: false`. Las reservas y restricciones de la siembra son testigos de demo. Para reproducir exactamente los ejemplos históricos R2, utilice su siembra propia.

## Piloto RF09-D de revisiones de bloques

Desde `backend`, con las dependencias del lockfile instaladas, siembre una SQLite externa nueva para cada escenario. Elija una fecha civil que admita el día anterior y los dos días siguientes. Este perfil requiere los perfiles privado y R3 de la demo.

```powershell
node node_modules/typescript/bin/tsc -p tsconfig.json
$env:URBANPULSE_SQLITE_PATH = Join-Path $env:TEMP ("urbanpulse-rf09d-" + [guid]::NewGuid() + ".sqlite")
$env:URBANPULSE_REGISTRO_PRIVADO = '1'
$env:URBANPULSE_AGENDA_CANCHA_R3 = '1'
$env:URBANPULSE_RF09D_PILOTO = '1'
$env:URBANPULSE_PUERTO = '30216'
node dist/src/recursos/infraestructura/sembrar-revision-bloques-piloto-demo.js $env:URBANPULSE_SQLITE_PATH 2026-12-10 ausencia
node dist/src/app-demo-establecimientos.js
```

Los escenarios son `ausencia`, `temporal`, `referencia`, `espacial`, `insuficiente`, `incoherente` y `fallo`. El fixture habilita una cobertura sintética temporalmente acotada a siete días desde la siembra y a los recursos, intervalos y hechos de su manifiesto. Para otro escenario utilice una base nueva y otro puerto.

En una segunda consola privada e interactiva, desde `backend`, configure el mismo `URBANPULSE_SQLITE_PATH` y `URBANPULSE_REGISTRO_PRIVADO=1`. Emita el bearer con `node dist/src/app-demo-establecimientos.js --emitir-credencial propietario`. Úselo en **Authorize** y revoque con `--revocar-credencial <id>` al terminar. Mantenga el bearer en memoria y fuera de logs, capturas y archivos.

En [Swagger](http://127.0.0.1:30216/docs), abra **Configuración temporal**. Para `demo-est-cancha-01`, `demo-rec-cancha-01-a` y `2026-12-10`, obtenga primero el GET privado de bloques. Envíe al POST `/api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/revisiones-bloques` la revisión leída como `revisionEsperada` y el conjunto completo de bloques. El ejemplo de OpenAPI conserva 00:00–00:30 y 23:00–01:00 del día siguiente, y alarga el bloque 19:00–20:00 hasta 20:30. Un 201 registra la revisión. Relea el GET privado y la [agenda pública](http://127.0.0.1:30216/api/v1/demo/canchas/demo-rec-cancha-01-a/agenda?fecha=2026-12-10). R3 acredita la configuración nueva y mantiene los bloques indeterminados cuando la evidencia espacial es insuficiente. Un POST idéntico con la revisión nueva devuelve 200 sin escritura. Repetir la revisión anterior devuelve 409 `revision_desactualizada`.

Para P12, conserve el borrador ante 409 y recargue el GET privado para revisar la versión actual. Los demás escenarios producen errores sin cambiar la selección vigente. Los compromisos son sintéticos. La escritura se limita a configuración de cancha y conserva la separación respecto a disponibilidad, reservas, pagos y notificaciones.

## Solicitudes contextuales y bandeja del propietario

Desde `backend`, levante esta demo con su propia SQLite externa y un puerto distinto de disponibilidad R2.

```powershell
node node_modules/typescript/bin/tsc -p tsconfig.json
$env:URBANPULSE_SQLITE_PATH = Join-Path $env:TEMP ("urbanpulse-panel-" + [guid]::NewGuid() + ".sqlite")
$env:URBANPULSE_REGISTRO_PRIVADO = '1'
$env:URBANPULSE_PUERTO = '30204'
node dist/src/solicitudes/infraestructura/sembrar-solicitudes-contextuales-demo.js $env:URBANPULSE_SQLITE_PATH
node dist/src/app-demo-establecimientos.js
```

Las fichas `demo-est-salon-01` y `demo-est-recreo-01` ofrecen `demo-rec-salon-01-a` y `demo-rec-recreo-01-a`, respectivamente. El sembrado deja un vínculo de titularidad registrado por el operador local para esos establecimientos.

En una segunda consola local privada e interactiva, configure la misma ruta SQLite y `URBANPULSE_REGISTRO_PRIVADO=1`. Emita un bearer temporal según el rol.

```powershell
node dist/src/app-demo-establecimientos.js --emitir-credencial cliente
node dist/src/app-demo-establecimientos.js --emitir-credencial propietario
```

El valor se muestra una sola vez. En [Swagger](http://127.0.0.1:30204/docs) use **Authorize** con el esquema **bearerSolicitudesDemo** y la credencial del rol que va a usar. Envíe el ejemplo de POST `/api/v1/demo/solicitudes-evento/contextuales` con un ID nuevo, sustituya la credencial por la del propietario y ejecute GET `/api/v1/propietario/solicitudes-evento`. El alta devuelve 201 y la bandeja devuelve 200 con las solicitudes de los establecimientos del titular. Mantenga las credenciales en memoria y fuera de comandos, capturas, archivos y logs. Al terminar, quite la autorización en Swagger y ejecute `node dist/src/app-demo-establecimientos.js --revocar-credencial <CredencialId>` para cada ID emitido.

El alta usa el recurso publicado seleccionado de la ficha y datos del evento. La modalidad y el cliente se determinan en el backend. El formulario autónomo con `ambiente-demo` conserva sus endpoints. La bandeja incluye solo solicitudes contextuales iniciales. El contrato está en [OpenAPI](http://127.0.0.1:30204/openapi.json). Para desarrollo web, conserve `VITE_API_BASE_URL=/api` y configure el proxy hacia `URBANPULSE_API_ORIGIN=http://127.0.0.1:30204`.

## Inventario privado de recursos RF09-A

Use los comandos de sembrado y arranque de la sección anterior con una SQLite externa nueva y `URBANPULSE_PUERTO=30205`. La base sembrada ofrece, entre los establecimientos del titular de demo, `demo-est-salon-01` y `demo-est-recreo-01`. Emita la credencial temporal de propietario desde una consola privada e interactiva sobre esa misma base y autorícela en Swagger con `bearerPropietarioDemo`.

En [Swagger de RF09-A](http://127.0.0.1:30205/docs), use el grupo **Recursos del propietario**. Para un establecimiento propio, ejecute GET y POST sobre `/api/v1/propietario/establecimientos/{establecimientoId}/recursos`. Consulte y edite un recurso con GET y PATCH sobre el detalle. El alta devuelve `201` con la ruta del detalle en `Location`.

`{"nombre":"Ambiente auxiliar","capacidadReferencial":12}` crea un recurso inactivo. El backend asigna el ID y deriva la modalidad de la categoría de la ficha. El listado incluye recursos activos e inactivos y admite `limite` y `desplazamiento`. En PATCH, `{"capacidadReferencial":null}` limpia la capacidad. `tarifaReferencial:null` limpia la tarifa y un objeto completo la reemplaza. Los campos omitidos se conservan. Identidad, titularidad, modalidad, actividad y vínculo con el establecimiento quedan protegidos.

Los establecimientos retirados permiten lectura privada y rechazan escrituras con `409`. Los recursos nuevos permanecen fuera de fichas y operaciones públicas. Si se editan datos referenciales de un recurso público, su ficha refleja la modificación y las solicitudes existentes conservan la asociación. El contrato completo está en [OpenAPI](http://127.0.0.1:30205/openapi.json). Use `URBANPULSE_API_ORIGIN=http://127.0.0.1:30205` para el proxy local.

## Actividad de recursos RF09-B

Para levantar una demo independiente, repita el sembrado y arranque de solicitudes contextuales con una SQLite externa nueva y `URBANPULSE_PUERTO=30206`. Use [Swagger](http://127.0.0.1:30206/docs), [OpenAPI](http://127.0.0.1:30206/openapi.json) y `URBANPULSE_API_ORIGIN=http://127.0.0.1:30206` para el proxy local. Emita una credencial temporal de propietario en una consola privada e interactiva con la misma SQLite y use **Authorize** con `bearerPropietarioDemo`.

Sobre el detalle privado de un recurso propio, envíe `POST …/{recursoId}/activar` o `POST …/{recursoId}/desactivar` sin cuerpo ni query. Cree un recurso inactivo de prueba en `demo-est-salon-01` con el alta de RF09-A y conserve el ID devuelto. Activarlo devuelve `200` con `{recurso, cambioAplicado: true}` y `recurso.activo: true`. Repetir la activación o desactivar un recurso ya inactivo devuelve `200` con `cambioAplicado: false`. Desactivar el salón activo sembrado `demo-rec-salon-01-a` devuelve `409 compromisos_no_acreditados`, incluso si no tiene solicitudes registradas.

Ambas acciones requieren titularidad, pertenencia y modalidad compatible. Un establecimiento retirado o una modalidad incompatible devuelve `409`. Activar conserva la publicación de la ficha. Una ficha publicada incorpora el recurso según los filtros vigentes y una ficha en borrador permanece privada. Se conservan las asociaciones, solicitudes y evidencias existentes. La activación no acredita disponibilidad, retención, confirmación ni pago. El PATCH referencial sigue rechazando el campo `activo`.

## Calendario privado de solo lectura RF09-C

Desde `backend`, levante la demo en una SQLite externa nueva. Este sembrado registra horarios y bloques sintéticos de prueba. La disponibilidad pública sigue indeterminada cuando faltan testigos.

```powershell
node node_modules/typescript/bin/tsc -p tsconfig.json
$env:URBANPULSE_SQLITE_PATH = Join-Path $env:TEMP ("urbanpulse-rf09-c-" + [guid]::NewGuid() + ".sqlite")
$env:URBANPULSE_REGISTRO_PRIVADO = '1'
$env:URBANPULSE_PUERTO = '30207'
node dist/src/recursos/infraestructura/sembrar-configuracion-temporal-demo.js $env:URBANPULSE_SQLITE_PATH
node dist/src/app-demo-establecimientos.js
```

Emita una credencial temporal de propietario desde una consola privada e interactiva con la misma SQLite, según el procedimiento de solicitudes contextuales. En [Swagger](http://127.0.0.1:30207/docs), use **Authorize** con `bearerPropietarioDemo` y abra **Configuración temporal del propietario**. Para el proxy local, configure `URBANPULSE_API_ORIGIN=http://127.0.0.1:30207`. El contrato está en [OpenAPI](http://127.0.0.1:30207/openapi.json).

- `GET /api/v1/propietario/establecimientos/{establecimientoId}/horarios-atencion` devuelve los horarios comerciales informados. Use `demo-est-cancha-01`.
- `GET /api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/bloques?fecha=YYYY-MM-DD` consulta por fecha civil de inicio en America/Lima. Use `demo-rec-cancha-01-a` del mismo establecimiento.

| Fecha de inicio | Resultado |
| --- | --- |
| `2028-02-29` | Registrada con bloques, incluido 23:00–01:00 con fin el 1 de marzo. |
| `2028-03-01` | Registrada vacía. |
| `2028-03-02` | Indeterminada por ausencia de revisión. |
| `2028-03-03` | Indeterminada por revisiones múltiples. |

La lectura propia incluye fichas en borrador, publicadas o retiradas y canchas activas o inactivas. Un par ajeno o cruzado devuelve `404`, una modalidad incompatible devuelve `409` y una lectura fallida devuelve `503`. Una revisión registrada describe configuración y la consulta pública aplica su propia acreditación. El calendario consulta cada fecha de inicio pertinente para mostrar arrastres de otros días.

## Demo funcional integrada

Desde la raíz, con Node 24.22.3 y npm 11.19.1:

```powershell
npm --prefix backend ci
npm --prefix frontend ci
node backend/node_modules/typescript/bin/tsc -p backend/tsconfig.json
$env:URBANPULSE_SQLITE_PATH = Join-Path $env:TEMP ("urbanpulse-expansion-" + [guid]::NewGuid() + ".sqlite")
node backend/dist/src/sembrar-entorno-funcional-demo.js $env:URBANPULSE_SQLITE_PATH 2026-12-10
$env:URBANPULSE_REGISTRO_PRIVADO = '1'
$env:URBANPULSE_AGENDA_CANCHA_R3 = '1'
$env:URBANPULSE_RF09D_PILOTO = '1'
$env:URBANPULSE_PUERTO = '30218'
node backend/dist/src/app-demo-establecimientos.js
```

La fecha base civil se puede cambiar al sembrar. Si la siembra falla, use una ruta nueva para el siguiente intento. La CLI rechaza rutas existentes. Para repetir una demostración tras cambiar la revisión de B, prepare una SQLite nueva.

En otra consola desde la raíz:

```powershell
$env:VITE_API_BASE_URL = '/api'
$env:URBANPULSE_API_ORIGIN = 'http://127.0.0.1:30218'
npm --prefix frontend run build
npm --prefix frontend run preview -- --port 5180
```

- [Portal](http://127.0.0.1:5180/) y [catálogo](http://127.0.0.1:5180/establecimientos).
- [Agenda A](http://127.0.0.1:5180/establecimientos/demo-est-cancha-integracion-a/recursos/demo-rec-cancha-integracion-a?fecha=2026-12-10). Los cinco estados se observan el 10 de diciembre. El bloque de las 23:00 termina el 11 de diciembre a la 01:00. El 11 hay revisión acreditada vacía y el 12 la configuración es indeterminada.
- [Agenda B](http://127.0.0.1:5180/establecimientos/demo-est-cancha-01/recursos/demo-rec-cancha-01-a?fecha=2026-12-10) y [calendario privado de B](http://127.0.0.1:5180/propietario/calendario?establecimiento=demo-est-cancha-01&recurso=demo-rec-cancha-01-a&fecha=2026-12-10). B parte de `r1`. La guarda de compromisos del piloto tiene vigencia de siete días desde la siembra. La evidencia espacial de B queda indeterminada después de la escritura.
- [Swagger](http://127.0.0.1:30218/docs), [OpenAPI directo](http://127.0.0.1:30218/openapi.json) y [OpenAPI por el proxy](http://127.0.0.1:5180/api/openapi.json).

En una consola privada e interactiva configure la misma `URBANPULSE_SQLITE_PATH` y `URBANPULSE_REGISTRO_PRIVADO=1`. Emita con `node backend/dist/src/app-demo-establecimientos.js --emitir-credencial propietario`. El propietario de la consola puede consultar B, el borrador `demo-est-borrador-01` y el salón. Quite la sesión del navegador y revoque mediante `node backend/dist/src/app-demo-establecimientos.js --revocar-credencial <id>`. Para el alta contextual emita con el rol `cliente` y revoque del mismo modo. Mantenga el bearer en memoria.

RF09-D y el alta contextual se prueban contra Swagger, por HTTP directo o desde el **editor web P12** (cuando está habilitado en el frontend integrado, además de su vista de lectura). Para el recorrido RF09-D use una SQLite de verificación separada y el [ejemplo OpenAPI](http://127.0.0.1:30218/openapi.json) de la operación `registrarRevisionBloquesCanchaDemo`. Relea RF09-C y R3 tras el 201 y vuelva a enviar la revisión anterior para observar 409 `revision_desactualizada`.

## Piloto integrado en tiempo real (ADR-013, frontend `5187` → backend `30232`)

Para ejecutar la demostración integrada con Socket.IO (`agenda.cambiada` post-commit de RF09-D), editor **P12** y agenda **UI-C04** en una SQLite sintética aislada sin alterar los entornos `30218`, `30221` ni `30222`:

```powershell
$env:URBANPULSE_SQLITE_PATH = Join-Path $env:TEMP 'UrbanPulse-Demo-TiempoReal\integrada-rt.sqlite'
$env:URBANPULSE_REGISTRO_PRIVADO = '1'
$env:URBANPULSE_AGENDA_CANCHA_R3 = '1'
$env:URBANPULSE_RF09D_PILOTO = '1'
$env:URBANPULSE_AGENDA_TIEMPO_REAL = '1'
$env:URBANPULSE_PUERTO = '30232'
$env:URBANPULSE_WS_ORIGENES = 'http://127.0.0.1:5187,http://localhost:5187'
node backend/dist/src/sembrar-entorno-funcional-demo.js $env:URBANPULSE_SQLITE_PATH 2026-12-10
node backend/dist/src/app-demo-establecimientos.js
```

En otra consola para el frontend:

```powershell
$env:VITE_API_BASE_URL = '/api'
$env:URBANPULSE_API_ORIGIN = 'http://127.0.0.1:30232'
npm --prefix frontend run preview -- --host 127.0.0.1 --port 5187 --strictPort
```

- Canal Socket.IO: `path: "/socket.io"` (mismo origen vía proxy Vite en `5187`, o directo en `http://127.0.0.1:30232`).
- Eventos cliente → servidor (con ACK obligatorio): `agenda.suscribir` y `agenda.desuscribir` con `{ "recursoId": "..." }`.
- Evento servidor → cliente (post-commit): `agenda.cambiada` con `{ "eventoId": "...", "recursoId": "...", "fechas": ["YYYY-MM-DD"] }`.
- Cuando `URBANPULSE_AGENDA_TIEMPO_REAL` no vale `'1'`, el servidor preserva íntegramente el comportamiento REST anterior. Véase también la guía completa en [README.md](../README.md#guía-reproducible-de-demostración-integrada-windows-powershell).

## Piloto HTTPS de Usuarios (Sprint 03)

El punto de entrada separado `dist/src/app-usuarios.js` escucha en `127.0.0.1`. Compilar desde `backend` con la versión de TypeScript del proyecto. Configurar una base SQLite exclusiva para Usuarios y un certificado TLS local cuyo nombre o IP corresponda al origen. El proceso y el cliente deben validar la configuración y el certificado. Conservar la base y la clave TLS en un directorio restringido a las cuentas operativas autorizadas.

| Variable | Valor |
|---|---|
| `URBANPULSE_USUARIOS_SQLITE` | Ruta absoluta de una base exclusiva del piloto, con directorio padre existente |
| `URBANPULSE_USUARIOS_TLS_CLAVE`, `URBANPULSE_USUARIOS_TLS_CERT` | Rutas a los PEM de la instancia |
| `URBANPULSE_USUARIOS_ORIGEN` | Origen HTTPS exacto permitido para escrituras, por ejemplo `https://127.0.0.1:3443` |
| `URBANPULSE_USUARIOS_PUERTO` | `3443` por defecto |
| `URBANPULSE_USUARIOS_REGISTRO`, `URBANPULSE_USUARIOS_DOCS` | `0` por defecto. `1` habilita respectivamente registro de cliente y documentación para la instancia controlada |
| `URBANPULSE_USUARIOS_SESION_MIN` | Vencimiento absoluto en minutos, `60` por defecto |
| `URBANPULSE_USUARIOS_VENTANA_SEG` | Ventana fija de `60` s |
| `URBANPULSE_USUARIOS_LIMITE_RED`, `URBANPULSE_USUARIOS_LIMITE_CORREO`, `URBANPULSE_USUARIOS_LIMITE_GLOBAL` | `20`, `5` y `120` intentos admitidos por ventana |
| `URBANPULSE_USUARIOS_DERIVACIONES` | `2` derivaciones simultáneas por defecto, máximo configurable de `4` |

Ejecutar `node dist/src/app-usuarios.js` desde `backend`. En la instancia controlada con documentación habilitada, abrir `https://127.0.0.1:3443/docs` o consultar `/openapi.json`. Swagger usa la cookie gestionada por el navegador al iniciar, consultar y cerrar sesión. Seleccionar un certificado confiable para el cliente de prueba. El test HTTPS automatizado genera su propio certificado efímero y requiere `openssl` en PATH.

Para crear una cuenta privilegiada, el operador con acceso al directorio protegido ejecuta `node dist/src/app-usuarios.js --aprovisionar propietario correo@example.test` o usa `administrador` como rol. El invocador autorizado suministra la contraseña UTF-8 exacta por entrada estándar privada no interactiva, sin salto de línea agregado, parámetros de consola ni eco. La operación registra la cuenta efectiva del sistema, el rol y la fecha. Una cuenta existente conserva su rol y credencial.

En el piloto controlado, registro, inicio de sesión y aprovisionamiento admiten de 8 a 128 puntos de código Unicode inclusive. La contraseña se procesa íntegra. Las cuentas y sesiones existentes no requieren migración. Antes de la apertura pública se revisará el mínimo, especialmente mientras no exista MFA. PC-11 sigue abierto y el autorregistro está deshabilitado por defecto.

SQLite aplica la migración `user_version=1` en transacción y rechaza bases ajenas al piloto. El limitador usa la IP de conexión directa y el correo normalizado. Su alcance es un proceso y sus contadores se reinician al reiniciar Node. Un proxy agrupa las conexiones bajo su IP. La autenticación usa scrypt v1 según el diseño R1. El correo es declarado. Verificación de correo, cambio o recuperación de contraseña y MFA quedan fuera del piloto. La apertura del autorregistro en Internet requiere decisión de publicación.
