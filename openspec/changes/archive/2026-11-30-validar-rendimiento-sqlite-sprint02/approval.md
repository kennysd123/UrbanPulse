# Revisión del change

- Estado metodológico: Propuesta R1 validada estructuralmente, pendiente de revisión humana.
- Base de revisión: f01f7aa2d6e623bb0a40af1683c5d02e826a8b52.
- Validación técnica: `openspec validate validar-rendimiento-sqlite-sprint02 --strict --no-interactive` completó sin fallos.
- Evidencia del responsable: aprobación de estrategia Fase 01 y autorización para preparar worktree, propuestas y evaluación técnica. Apply pendiente para esta revisión exacta.
- Verify de implementación, staging, commit y publicación: pendientes de autorización según su fase.
- Sync y Archive: sujetos al flujo SDD. Este change omite specs porque su alcance es de herramientas.

## Evidencia de preparación en Fase 02

- `Get-Command k6` no encontró el binario en PATH. WinGet está disponible. La [guía oficial de instalación](https://grafana.com/docs/k6/latest/set-up/install-k6/) está referenciada en el diseño. La ruta de instalación requiere un anfitrión aprobado con acceso al paquete oficial. Su versión se registrará después de instalarlo.
- La demo arrancó desde el SHA base compilado en un temporal con una base nueva mediante el sembrador existente. Se observaron 6 establecimientos y 4 recursos sembrados. `/openapi.json` devolvió HTTP 200 y cinco paths. `/docs`, el filtro de ubicación y la ficha publicada devolvieron HTTP 200. Fue una verificación de arranque y lecturas, sin navegador ni carga.
- k6, perfiles de carga y análisis cuantitativo SQLite quedan para Apply y Tests. La matriz del diseño clasifica únicamente el alcance y la evidencia realmente disponible.

## Huellas SHA-256 de R1

| Artefacto | SHA-256 |
| --- | --- |
| .openspec.yaml | 5ff0ce32e8c6afe52367781760fc0606a097c4a6ec8034a812529e20485ef661 |
| proposal.md | 56a4df0fad9b3a1fcd381d5e5d8ce8a041c05beace3e3c52de776176fa0138b4 |
| design.md | f6148e160e27f8fe3a5ae333a069ae520ca3a0671edc9ac021e1ddafe8a379bc |
| tasks.md | 69f4ce66fa633831ff82313c01648e68402e1c0d1ff490ed8a742cf79b1199cc |

## Apply autorizado — Fase 03

El responsable autorizó Apply para estas huellas R1 después de completar Tests y Verify del change de pruebas. Se cotejaron las cuatro huellas antes del primer cambio de este bloque.

- WinGet identificó GrafanaLabs.k6, editor Grafana Labs, versión 2.4.0. El canal no ofreció instalador de alcance de usuario. Se verificó el SHA-256 del zip portable oficial v2.4.0 y se utilizó su ejecutable en temporal, sin cambiar el PATH global.
- SQLite 3.54.1, journal delete y semilla 20261201. El fixture tiene 10 006 establecimientos y 30 004 recursos. Otra siembra con la misma semilla coincidió en cardinalidad, distribución e identificadores de ficha. Se comprobó rechazo de destinos dentro del checkout y preexistentes. Se registraron planes para diez casos sobre sentencias y parámetros capturados de repositorios de producto, más sus consultas de recursos.
- Se verificó el OpenAPI de cinco rutas y respuestas HTTP 200 para Swagger, catálogo base, catálogo filtrado y ficha. El primer smoke detectó un check incorrecto del envoltorio de ficha. Se corrigió el check de laboratorio conforme al contrato existente y el segundo smoke pasó. La rampa usa datos de lectura sintéticos y controles para detener ambos procesos de laboratorio preservando muestras parciales.

## Tests y Verify — Fase 03

- Smoke aprobado, 30 solicitudes y 60 checks, cero fallos. Rampa supervisada completa, 16 min, código 0, 587 481 solicitudes y 1 174 962 checks aprobados, cero fallos HTTP. Máximo observado y sostenido de 2 000 VU, con 119 muestras a ese nivel que abarcan 118 s dentro de la meseta programada de 120 s.
- Salida global de k6: 611,57 solicitudes/s. Latencias p50/p95/p99: 7,56/475,06/793,46 ms. En la meseta de 2 000 VU: 1 394,29 solicitudes/s y 395,42/735,21/922,84 ms. El análisis por etapa y operación, los datos originales y las 179 muestras de recursos están fuera de Git. No hubo detención de seguridad. Las métricas corresponden a la demo local de lectura, con umbrales de aceptación EQ-01 pendientes.
- SQLite: p50 de la sentencia base 0,161 ms y página con OFFSET 5000 0,361 ms. Los planes capturados usan índices de publicación, categoría o distrito, clave de ficha e índice de recursos según el caso. Los filtros de texto, servicio y ubicación permanecen evaluados por sus funciones existentes. Conexión nueva y 30 corridas de la sentencia preparada distinguen las condiciones de lectura. Redis y RabbitMQ quedan fuera del laboratorio.
- Verify de completitud, comportamiento y coherencia: 7/7 tareas. Los comandos, la matriz EQ-01 a EQ-08 y la guía se contrastaron con evidencias estables. La revisión de Git confirma que tsconfig, pruebas de producto, API REST, SQL de producto y docs de etapas cerradas se conservaron. Evidencia preliminar sobre f01f7aa más el diff local, a repetir sobre el SHA final de entrega. Selección, commit, integración y publicación requieren autorización separada.


## Aceptación técnica humana — Fase 04

- Fecha: 30 de noviembre de 2026, America/Lima.
- Registro: SPRINT02-FASE04-TECHNICAL-ACCEPTANCE-STAGING-01. Dictamen del responsable: **CONFORME CON OBSERVACIONES**.
- Alcance: resultados de Apply, Tests y Verify de R1 y huellas de implementación y evidencias de Fase 03 sobre f01f7aa2d6e623bb0a40af1683c5d02e826a8b52 más el diferencial verificado.
- Trazabilidad: manifiesto externo de Fase 03, SHA-256 ee9ece701b88ac7a551a1d8bb3ac4aae5da8baeccc08c41d88ce3b09cff99114. Las 16 huellas coincidieron antes de incorporar este registro.
- Observación: los resultados son preliminares y deben reproducirse sobre el SHA final integrado. El ensayo EQ-01 corresponde a la demo local. El asunto N04 conserva su tratamiento separado.
- Autorización de Git: selección explícita y staging de las 16 rutas cotejadas de ambos changes. El commit y las operaciones de integración y publicación requieren autorización humana independiente.


## Cierre humano y autorización de Archive

- Fecha: 30 de noviembre de 2026, America/Lima.
- El responsable aprobó el commit de implementación 5f16fb83273b8bdaf2b1e169fccb82b2a878ee42 y autorizó el cierre humano, Archive y commit documental de ambos changes de evidencias.
- Base del cierre: Apply, Tests, Verify y aceptación técnica de R1 registrados en las fases anteriores. Se conserva la trazabilidad al commit de implementación y las huellas originales de la revisión.
- El change declara skip_specs y carece de deltas para Sync. La integración local fue autorizada para integration/catalogo-disponibilidad-r1, condicionada a su estado limpio y disponibilidad. La publicación queda pendiente de autorización.
