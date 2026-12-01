# Design

## Context

Las CLI de R2, R3, RF09-C, RF09-D y solicitudes contextuales crean SQLite independientes. Las de evidencia pública reutilizan identificadores de corte. RF09-D incorpora un selector vigente que comparten sus lectores en el perfil piloto. El frontend cerrado tiene un único destino para su proxy, con rutas para P01–P12, catálogo, R2, R3 y solicitudes autónomas.

## Goals / Non-Goals

**Goals.** Integrar las referencias cerradas y verificar una demo reproducible con un portal, un backend y una SQLite externa.

**Non-Goals.** Cambiar reglas de negocio o DTO, añadir rutas frontend, incorporar el editor P12, publicar ramas o habilitar reservas, pagos o Socket.IO.

## Decisions

### Merge futuro en un worktree independiente

| Referencia | SHA verificado |
| --- | --- |
| Backend, primer padre | `cd95f0e9bdd0800b6941f7534741018873d11cd7` |
| Frontend, segundo padre | `74dd9e6cacf4c7dad3f7af3843413a0f7e6aedb9` |
| Ancestro común publicado | `0690bbd3035717886c7e77b559678465b7e461b6` |

Tras autorización, crear un worktree limpio e independiente y la rama `integration/urbanpulse-expansion-funcional` desde el SHA backend. Confirmar los SHA y la limpieza antes de integrar el SHA frontend con `git merge --no-ff --no-commit <sha-frontend>`. Antes de cualquier commit autorizado, cotejar el árbol previsto de `backend/` con su padre y `frontend/` con el suyo, y verificar la unión de las specs y archivos OpenSpec de ambos. Un conflicto material requiere revisión. Mantener después la siembra integrada como diferencial explícito, con autorización independiente para el commit correspondiente. Propose deja la creación del worktree y las operaciones Git de integración pendientes.

Se comprobó el ancestro común y que las 41 rutas del diferencial backend y las 30 rutas del frontend no se solapan. Es una inspección previa al merge.

### Siembra de una sola SQLite

1. Crear la base externa una sola vez mediante el sembrador base de Establecimientos. Incluir catálogo de cancha, karaoke, salón y recreo, recursos publicables y fichas en borrador representativas. Asignar titulares por el mecanismo demo persistido, con al menos dos propietarios y fichas separadas. Reutilizar `sembrarUnidadesEventoDemo` para salón y recreo. Registrar solicitudes autónomas y contextuales sintéticas con los adaptadores o casos de uso existentes y comprobar sus referencias. Cualquier credencial de preparación se mantiene en memoria y se revoca.
2. Construir un solo corte activo. Reutilizar constructores de filas y validadores de las semillas R3 y RF09-D cuando permitan componer sin reinicializar. Parametrizar las helpers necesarias por recurso, día, corte y fuente para evitar colisiones de identificadores. Crear los selectores vigentes explícitos para las revisiones visibles a los lectores del piloto. Comprobar unicidad, FK y correspondencia de fuente, versión, testigo y concesión. Una siembra que falle se descarta para arranque. La CLI integrada debe rechazar una ruta ya existente. Ninguna CLI de demo independiente se invoca sobre la base que se está construyendo.
3. Mantener escenarios con canchas distintas y sin dependencia espacial mutua. Se propone reutilizar la cancha RF09-D actual para B y usar otra cancha sintética en un establecimiento separado para A. Los identificadores, fechas y roles efectivos se imprimen como catálogo de la siembra, sin bearer. Los ámbitos y vigencias acreditados se fijan por la semilla y solo cubren los hechos de cada escenario.

| Escenario | Evidencia y recorrido |
| --- | --- |
| A · Consulta pública | Reusar la evidencia de R3 para una fecha con bloque libre acreditado, reserva sintética atribuible, restricción operativa atribuible, impedimento genérico y cruce nocturno indeterminado. Conservar las variantes de revisión vacía y sin acreditación. Comprobar R2 con sus resultados y DTO propios. |
| B · Configuración privada | Mantener la titularidad y la revisión vigente única de RF09-D en la fecha editable. Usar el manifiesto de ausencia acreditada del piloto. Verificar GET privado inicial → POST 201 → GET privado posterior → GET público R3, y repetir el POST con la revisión anterior para obtener 409. Conservar la evidencia espacial independiente ausente tras la escritura y la salida pública indeterminada donde corresponda. |

La fuente de compromisos de RF09-D abarca solo la cancha editable y los recursos pertinentes declarados en su manifiesto. Los efectos de A quedan en la evidencia pública de A. No se copian testigos de una revisión anterior para B. El testigo de configuración de la revisión nueva procede de la autoridad aprobada en RF09-D. Los roles y propietarios de la SQLite integrada quedan separados durante las verificaciones.

### Instancias y comandos propuestos

Verificar Node `24.22.3` y npm `11.19.1`, y comprobar ambos puertos antes de iniciar. La inspección actual encontró 5180 y 30218 sin escucha TCP. Mantener 30210, 30211, 30215 y 30216 como instancias independientes.

```powershell
npm --prefix backend ci
npm --prefix frontend ci
node backend/node_modules/typescript/bin/tsc -p backend/tsconfig.json
$env:URBANPULSE_SQLITE_PATH = Join-Path $env:TEMP ("urbanpulse-expansion-" + [guid]::NewGuid() + ".sqlite")
$env:URBANPULSE_REGISTRO_PRIVADO = '1'
$env:URBANPULSE_AGENDA_CANCHA_R3 = '1'
$env:URBANPULSE_RF09D_PILOTO = '1'
$env:URBANPULSE_PUERTO = '30218'
# Ruta propuesta para el futuro sembrador integrado.
node backend/dist/src/sembrar-entorno-funcional-demo.js $env:URBANPULSE_SQLITE_PATH 2026-12-10
node backend/dist/src/app-demo-establecimientos.js
```

Desde la segunda terminal, con la misma raíz:

```powershell
$env:VITE_API_BASE_URL = '/api'
$env:URBANPULSE_API_ORIGIN = 'http://127.0.0.1:30218'
npm --prefix frontend run build
npm --prefix frontend run dev -- --port 5180
```

Swagger y OpenAPI quedan en el backend, y `/api/openapi.json` usa el mismo destino del proxy. Emitir y revocar credenciales temporales desde consola privada contra la misma SQLite. El POST RF09-D y el alta contextual se verifican mediante Swagger o HTTP directo, preservando el frontend cerrado.

### Inventario previsto para Apply

| Ruta | Finalidad prevista |
| --- | --- |
| `backend/src/sembrar-entorno-funcional-demo.ts` | CLI única y composición de fixtures. |
| `backend/src/disponibilidad/infraestructura/sembrar-disponibilidad-cancha-demo.ts` | Reutilizar la composición G7 preservando los escenarios R2 existentes. |
| `backend/src/disponibilidad/infraestructura/sembrar-agenda-publica-cancha-demo.ts` | Reusar la evidencia para la cancha pública dentro del corte común. |
| `backend/src/recursos/infraestructura/sembrar-revision-bloques-piloto-demo.ts` | Reusar el piloto para la cancha editable con su universo y selector propios. |
| `backend/test/integracion/entorno-funcional-demo.test.ts` | Integridad y recorridos sobre la misma SQLite. |
| `backend/tsconfig.json`, `backend/README.md` | Registro de los puntos de entrada y guía reproducible. |

Las rutas son candidatas. El futuro Verify precisará el inventario real. El diferencial de implementación previsto es de backend y documentación. El merge incorpora el frontend cerrado como fuente.

## Risks / Trade-offs

- Las semillas actuales no producen de manera conjunta el universo definido. La composición del corte y el selector único se deben demostrar en Apply. Reusar los fixtures acreditados por ámbito acota el riesgo de introducir disponibilidad favorable sin respaldo.
- La integración verifica la operación RF09-D por HTTP. El frontend cerrado conserva P12 de lectura. Una futura interfaz de edición requiere autorización propia.
- Falta autorización explícita para ejecutar el merge y para Apply del sembrador integrado. Los puertos deben comprobarse nuevamente antes de levantar la demo.
