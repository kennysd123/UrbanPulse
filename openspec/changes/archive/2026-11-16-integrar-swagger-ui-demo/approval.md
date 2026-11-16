# Revisión del change

- Estado metodológico: En revisión, R1, 2026-11-15 (America/Lima).
- Revisión de artefactos: SHA-256 identificados abajo, base Git ffd3ce8eb616b1523c344e558d8c4273d5425d2a.
- Validación técnica: `openspec validate integrar-swagger-ui-demo --strict --no-interactive`, salida 0, 2026-11-15.
- Aprobación Apply: pendiente sobre R1.
- Evidencia del responsable: solicitud de instalar Swagger UI; aún sin revisión de estos artefactos concretos.
- Verify limpio: pendiente de implementación y pruebas.
- Selección/staging y commit: sin autorización.
- Push/PR: sin autorización separada.
- Sync: pendiente de revisión de destinos.
- Cierre/Archive: pendiente del responsable.

## Revisión R1

| Artefacto | SHA-256 |
|---|---|
| proposal.md | 900022ACEB4373383F739552FADA48AD433116FBF3FE1D77359DAA2C3CDEFE0A |
| design.md | 7AC671FBB8EF8C730C6C280323E50F2C64FB0937E8142BA6A31802A2DF5B1634 |
| tasks.md | CE01BB46834A7C7787CD7098C5E8A3D46DEA4F3DEB9AEAE0A66B2DC5AB4640D6 |
| specs/documentacion-api-demo/spec.md | EFDB1471B9CF55046E7E559E48F9591F773ED805CE4274D9F210D77F702B84E6 |

## Historial

- 2026-11-15: preparada R1 para revisión humana. No se instalaron dependencias ni se modificó código. La validación estructural no acredita implementación ni aprobación. Se preservan los changes preexistentes y las etapas cerradas.

## Aprobación Apply R1 — 2026-11-15

El responsable aprobó explícitamente R1 de integrar-swagger-ui-demo para Apply en este chat, con base ffd3ce8eb616b1523c344e558d8c4273d5425d2a. Antes de implementar se cotejaron los cuatro SHA-256 anteriores: coincidencia exacta. Estado vigente: aprobada para implementación exclusivamente de Swagger UI en la demo.

Condiciones: dependencia exacta y lockfile; HTTP nativo en /docs, /docs/ y /openapi.json; POST y GET existentes con lectura opcional; cuatro capas y contratos preservados; sin cambios de negocio, SQLite ni módulos ajenos; bind 127.0.0.1, recursos permitidos locales; ejemplos y README; pruebas existentes/nuevas, OpenSpec y Verify; informe, URL y comandos. No se autoriza staging, commit, push, PR, Sync ni Archive ni stack definitivo.

Estado inicial adicional respecto de la propuesta: tsconfig modificado y nueve archivos sin seguimiento de colección/demo y sus pruebas. Se preservan, sin incorporarlos al alcance Swagger. Tasks mantendrá sus descripciones R1; solo se actualizarán las casillas al completar y se comprobará su equivalencia normalizada al finalizar.

## Resultado Apply y Verify R1 — 2026-11-15

- Implementación terminada en el alcance aprobado. Ocho tareas completadas. swagger-ui-dist 5.35.0 exacto y dependencia transitiva @scarf/scarf 1.4.0; instalación con scripts deshabilitados. npm audit informó 0 vulnerabilidades.
- Verificación SHA-256 final: proposal, design y spec permanecen idénticos a R1. Tasks cambia exclusivamente ocho casillas; al normalizar [x] a [ ] recupera CE01BB46834A7C7787CD7098C5E8A3D46DEA4F3DEB9AEAE0A66B2DC5AB4640D6. No hay cambio de alcance o contrato aprobado.
- Compilación satisfactoria. Suite completa con TZ=UTC: 215 pruebas, 211 aprobadas, 0 fallos y 4 omitidas por permisos de enlaces simbólicos Windows. Incluye tres pruebas nuevas de documentación. Navegador: Swagger renderizado, POST 201 y GET 200 reales con ejemplo sintético en base aislada fuera del checkout; sin errores/warnings de consola observados.
- Verify: completitud 8/8, corrección 3/3 requisitos y 7/7 escenarios con evidencia HTTP/UI o suite de regresión; coherencia con las cinco decisiones de R1. Sin hallazgos pendientes de implementación en el alcance. Limitaciones de entorno abajo no acreditan casos omitidos.
- OpenSpec validate strict, diff --check, cached --check y whitespace de archivos nuevos correctos; índice sin cambios staged. Hashes de los demás archivos iniciales preservados. tsconfig conserva las nueve entradas preexistentes de colección y añade únicamente la prueba Swagger.
- Limitaciones: Node 24.14.0/npm 11.9.0 activos frente a 24.22.3/11.19.1 declarados; no se cambiaron engines. Primer intento npm falló por caché offline, resuelto con acceso autorizado al registro. Runner bloqueado por spawn EPERM en sandbox, resuelto fuera del sandbox. Primera suite sin TZ tuvo un fallo preexistente que exige UTC, corregido al configurar el entorno de ejecución sin editar dominio/pruebas ajenas. Primera compilación mostró tipos unknown en pruebas nuevas, corregidos antes de la ejecución final. Inspección Get-NetTCPConnection fue denegada; bind comprobado en código, pruebas y servidor HTTP accesible. No se ejecutó un validador OpenAPI externo independiente ni captura exhaustiva de red; Swagger cargó la especificación y recursos locales, con validador remoto desactivado.
- Lista para revisión Git y cierre humano; sin staging, commit, push, PR, Sync o Archive. No aprueba stack definitivo, producción ni pendientes de negocio. Informe de ejecución auxiliar fuera del repositorio; no forma parte del commit.

## Cierre y archivo formal — 2026-11-16

- El responsable aprobó expresamente la ejecución de OpenSpec Archive para el change `integrar-swagger-ui-demo`.
- Precondiciones confirmadas: rama `codex/modelo-reservas-confirmacion-consistente`, HEAD `59ced25659e33612b2591f8cc92eaf45b3326d5b`, índice limpio, 8/8 tareas completadas y verificadas.
- Sincronización realizada: delta spec consolidado en `openspec/specs/documentacion-api-demo/spec.md`, conservando propósito, 3 requisitos normativos y 7 escenarios WHEN/THEN.
- Archivo completado: change trasladado a `openspec/changes/archive/2026-11-16-integrar-swagger-ui-demo/` con sus seis artefactos intactos.
- Estado metodológico final: Concluido y archivado.
