# Diseño de EQ-01 y análisis SQLite

## Context

El [escenario EQ-01](../../../../Doc/01-analisis-de-sistema/08-escenarios-atributos-calidad.md#eq-01--rendimiento) requiere latencia y errores. Carga y umbrales siguen pendientes de validación. El [backend demo](../../../../backend/src/app-demo-establecimientos.ts) escucha en loopback y consume SQLite síncrono. El [repositorio del catálogo](../../../../backend/src/establecimientos/infraestructura/repositorio-catalogo-establecimientos-sql.ts) aplica filtros parametrizados antes de paginar y lee recursos por lote. La demo y el ensayo usan datos sintéticos.

## Goals / Non-Goals

Reproducir la demo y un ensayo de lectura en laboratorio. Vincular cada resultado al commit, datos, versiones y procedimiento. El análisis conserva SQL, índices, reglas, arquitectura, Swagger y el alcance de las integraciones del producto.

## Decisions

### Preparación y demo

En Windows comprobar `Get-Command k6` y `k6 version`. Con autorización del entorno, usar `winget install k6 --source winget` o el binario de una versión publicada por Grafana. Registrar la versión instalada y abrir una terminal nueva si se actualiza el PATH. El proceso de carga corre en la misma máquina por el enlace loopback de la demo. [Instalación oficial](https://grafana.com/docs/k6/latest/set-up/install-k6/).

La secuencia siguiente se basa en scripts y módulos que ya existen. En PowerShell, desde la raíz, instalar y compilar antes de abrir Swagger:

```powershell
npm --prefix backend ci --ignore-scripts
Push-Location backend
node node_modules/typescript/bin/tsc -p tsconfig.json
$env:URBANPULSE_SQLITE_PATH = Join-Path ([IO.Path]::GetTempPath()) ("urbanpulse-demo-" + [guid]::NewGuid() + ".db")
$env:URBANPULSE_PUERTO = '3000'
node --input-type=module -e 'import { SembradorDatosSinteticos } from "./dist/src/establecimientos/infraestructura/sembrador-datos-sinteticos.js"; console.log(new SembradorDatosSinteticos().sembrarRutaNueva(process.env.URBANPULSE_SQLITE_PATH));'
node dist/src/app-demo-establecimientos.js
Pop-Location
```

Abrir `http://127.0.0.1:3000/docs`. Probar el catálogo por ubicación, ficha de `demo-est-cancha-01`, POST con identificador nuevo y GET individual y de colección. El perfil k6 principal empleará una segunda base ampliada con el generador de laboratorio propuesto y preservará la base de la demostración.

### k6 y conservación de evidencias

- Smoke de 1 VU, 30 s, con respuestas esperadas y datos conocidos. Perfil de carga `ramping-vus` con rampas de 60 s hacia 50, 200, 500, 1 000 y 2 000 VU, mesetas de 120 s y descenso de 60 s. Objetivo experimental de laboratorio. Usar un segundo de pausa por iteración como parámetro inicial reproducible.
- Mezcla propuesta y parametrizable: 40 % catálogo sin filtros, 40 % catálogo filtrado y 20 % ficha publicada. Selección determinista por iteración, etiquetas de operación de cardinalidad baja, checks de estado y forma de respuesta, IDs de ficha tomados del conjunto de datos. Conservar versión, SHA, SO, equipo, semillas, filas, proporciones, VU planificados y reales, tiempo y causa de detención.
- Capturar p50/p95/p99 y RPS por operación y meseta, errores y códigos, timeouts, checks, CPU y memoria del generador y servidor. El perfil mezcla tráfico en un único escenario; el reporte por escalón se deriva de marcas temporales y fases. Detener ante saturación que impida una medición fiable, falta de disco o errores sostenidos y registrar la causa y el mayor escalón sostenido. Son condiciones operativas de laboratorio, con umbrales EQ aún pendientes. Disponibilidad pública se añade a un perfil independiente únicamente con endpoint aprobado y desplegado en el SHA ensayado.
- Tras Apply, en otra terminal desde la raíz: `k6 run -e BASE_URL=http://127.0.0.1:3000 -e PROFILE=smoke backend/performance/eq01.k6.js`. Repetir con `-e PROFILE=ramp --out "json=$rutaMuestras"`, con `$rutaMuestras` absoluta y externa al checkout, y conservar la salida estándar. El script y sus opciones quedan por implementar. [Ejecutor](https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/ramping-vus/) · [Salida JSON](https://grafana.com/docs/k6/latest/results-output/real-time/json/).

### SQLite y caché

Generar en archivo nuevo un conjunto determinista, inicialmente 10 000 fichas con tres recursos por ficha y distribución declarada de estados, distrito, categoría y textos, más el conjunto mínimo para smoke. Guardar manifiesto de semilla, cardinalidad y distribución real. El script usará los DDL de la demo, fixtures de laboratorio y la conexión local. Para las funciones SQL registradas por el repositorio, preparar sentencias en una conexión que ejercite el repositorio real antes de capturar planes, o utilizar la misma preparación en la herramienta de laboratorio; comparar SQL y parámetros con el origen.

Capturar `sqlite_version()`, `journal_mode` e índices presentes. Ejecutar `EXPLAIN QUERY PLAN` para catálogo base, categoría/distrito, texto, servicio, ubicación, páginas inicial y profunda, ficha y recursos por lote. Conservar SQL, parámetros y texto de planes, observando `SCAN`, `SEARCH` y ordenamientos temporales. Medir tiempos SQL en serie con primera lectura y repetidas, y contrastar con HTTP del mismo conjunto. Primera lectura significa primera lectura de esa conexión o proceso, con caché del SO potencialmente activa. Dejar cualquier experimento con índices alternativos en copias aisladas. [EXPLAIN QUERY PLAN](https://sqlite.org/eqp.html).

El calentamiento observado en SQLite o el SO afecta páginas y lecturas locales. Redis cache-aside de ADR-010 describe fichas públicas reconstruibles, con la persistencia relacional como fuente de verdad. ADR-011 reserva RabbitMQ a invalidaciones técnicas de esas fichas. La demo carece de esas integraciones. Su evaluación futura necesitaría tasas hit/miss, latencia y evidencia de invalidación; estos escenarios no almacenan reservas o disponibilidad en caché.

### Matriz de evidencia

| Escenario | Evidencia disponible en la base | Próximo resultado comprobable |
|---|---|---|
| EQ-01 Rendimiento | **Indirecta:** SQL, índices y pruebas HTTP funcionales. | **Pendiente directa:** k6 y SQLite según este diseño. Disponibilidad pública fuera de la base. |
| EQ-02 Disponibilidad | **Indirecta:** respuestas HTTP y tratamiento de errores. | **Pendiente:** continuidad y recuperación bajo un protocolo aprobado. AC02 carece de DA explícito. |
| EQ-03 Consistencia | **Indirecta:** reglas temporales y evaluación sintética interna. | **Fuera del alcance implementado:** confirmación concurrente. PC-05 y N04 delimitan la garantía. |
| EQ-04 Seguridad | **Directa de alcance parcial:** contrato público y proyección de establecimientos publicados comprobables en pruebas. | **Fuera del alcance implementado:** rol y titularidad operativos. PC-11/RF08 pendientes. |
| EQ-05 Mantenibilidad | **Indirecta:** capas, puertos y pruebas por módulo. | **Pendiente:** ejercicio de cambio y su impacto. |
| EQ-06 Extensibilidad | **Indirecta:** contratos y separación de modalidades. | **Pendiente:** ejercicio de extensión y regresión. |
| EQ-07 Usabilidad | **Indirecta:** Swagger UI ofrece el recorrido técnico. | **Pendiente:** sesión con usuarios para el flujo previsto. AC07 carece de DA explícito. |
| EQ-08 Interoperabilidad | **Directa de alcance parcial:** pruebas HTTP/OpenAPI. | **Fuera del alcance implementado:** sustitución y fallos de integraciones externas ausentes. |

Las clasificaciones aplican al escenario o a la porción indicada. Ninguna asociación nueva de HU, RF, AC o DA se deduce de este plan.

## Risks / Trade-offs

- El generador y la demo compiten por CPU, memoria y red local. Registrar sus consumos por separado y acotar las conclusiones al laboratorio.
- Consultas con filtros síncronos, profundidad de página y cardinalidad pueden dominar el coste. Mantener parámetros y perfiles explícitos, sin extrapolar a producción.
- La carga puede detenerse antes del objetivo. Conservar la serie y el máximo observado; el objetivo no es un resultado.
