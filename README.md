# UrbanPulse

## Plataforma de descubrimiento y reserva de entretenimiento urbano

UrbanPulse es una propuesta de plataforma digital orientada a la búsqueda,
consulta de disponibilidad y reserva de establecimientos de entretenimiento
y recreación en Huamanga.

## Contexto

El sistema busca centralizar información y procesos de reserva de negocios
locales como:

- Canchas de gras
- Karaokes
- Salones de eventos
- Recreos

## Modalidades de reserva

UrbanPulse contempla diferentes modalidades:

- Canchas: reserva por bloques horarios.
- Karaoke: reserva de sala y horario.
- Salones de eventos: solicitud, cotización y condiciones aceptadas dentro de UrbanPulse; pago total o adelanto configurado y disponibilidad válida para confirmar.
- Recreos: solicitud de evento sobre un ambiente o espacio definido, con las mismas condiciones conjuntas de confirmación; sin exclusividad presunta del establecimiento o del día.

## Arquitectura

El proyecto se desarrolla utilizando un enfoque de
**Software Design Description (SDD)**.

UrbanPulse conserva **Monolito Modular y Clean Architecture** con cuatro capas oficiales: **Presentación, Aplicación, Dominio e Infraestructura**. Las dependencias de código se orientan al núcleo; Dominio no depende de Infraestructura.

Ocho módulos: Usuarios, Establecimientos, Recursos, Disponibilidad, Reservas, Solicitudes, Servicios y Pagos. Cinco contenedores internos: aplicación web, backend, base relacional, Redis y RabbitMQ. REST conecta web y backend; la base relacional definitiva no tiene motor seleccionado. Redis solo contiene fichas públicas reconstruibles y RabbitMQ transporta sus invalidaciones técnicas, con consumidor interno. Worker independiente: **Preparado arquitectónicamente, no obligatorio inicialmente**; implementación posterior.

El [catálogo de doce ADR](Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) distingue ADR-001–ADR-009 adoptadas, ADR-010/ADR-011 aprobadas conceptualmente y cerradas documentalmente, y ADR-012 propuesta. Las [seis fuentes C1–C4](Doc/04-modelo-c4/01-contexto-c1.md) están disponibles para revisión; los PNG históricos no acreditan el modelo financiero actualizado.

## Sistemas externos

- Proveedor de mapas
- WhatsApp
- Proveedor de pagos electrónicos reales para el propietario receptor, sin redistribución manual de UrbanPulse. Cliente elige total o adelanto configurado. Backend verifica y aplica una sola vez; aprobación aislada no confirma, y consultar disponibilidad no retiene recursos. Mercado Pago Marketplace Split 1:1 es candidato pendiente de validación según [ADR-012](Doc/01-analisis-de-sistema/adr/ADR-012-modelo-pagos-mvp.md).

El propietario autorizado registra posteriormente el saldo completo positivo de su reserva confirmada. Operación, pago aplicado, confirmación, recepción declarada y liquidación del proveedor permanecen separados. RF13 sigue pendiente; integración y producción no están aprobadas. Véase la auditoría del Sprint 01 (antecedente auxiliar local, fuera del repositorio).

## Estado del proyecto

En desarrollo académico para el curso:

**Arquitectura de Software [IS-488]**

## Trabajo con agentes

Consultar la [guía compartida de Spec-Driven Development](SDD.md) y [AGENTS.md](AGENTS.md) antes de iniciar. Este proceso de desarrollo complementa el uso documental de «Software Design Description» descrito arriba. La configuración de herramientas no acredita implementación ni aprobación de funcionalidades.

## Guía reproducible de demostración integrada (Windows PowerShell)

Esta guía permite levantar el piloto integrado (agenda pública **UI-C04**, editor propietario **P12** con `POST RF09-D` y notificaciones en tiempo real vía **Socket.IO** conforme a [ADR-013](Doc/01-analisis-de-sistema/adr/ADR-013-notificaciones-tiempo-real-agenda.md)) desde un clon limpio en **Windows PowerShell**.

### 1. Requisitos e instalación

- **Node.js:** `24.22.3` (probado también con `24.14.0`; `frontend` exige `>= 22.12.0`).
- **npm:** `11.19.1` (probado también con `11.9.0`).

```powershell
git clone https://github.com/kennysd123/UrbanPulse.git
Set-Location UrbanPulse
npm --prefix backend ci
npm --prefix frontend ci
```

### 2. Compilación y base SQLite sintética

```powershell
npx --prefix backend tsc -p backend/tsconfig.json
npm --prefix frontend run build

$sqliteDir = Join-Path $env:TEMP 'UrbanPulse-Demo-TiempoReal'
New-Item -ItemType Directory -Force -Path $sqliteDir | Out-Null
$sqlitePath = Join-Path $sqliteDir 'integrada-rt.sqlite'
if (Test-Path $sqlitePath) { Remove-Item $sqlitePath -Force }
node backend/dist/src/sembrar-entorno-funcional-demo.js $sqlitePath 2026-12-10
```

### 3. Arranque del backend (`30232`) y frontend (`5187`)

En una primera consola PowerShell (backend + Socket.IO):

```powershell
$env:URBANPULSE_SQLITE_PATH = Join-Path $env:TEMP 'UrbanPulse-Demo-TiempoReal\integrada-rt.sqlite'
$env:URBANPULSE_REGISTRO_PRIVADO = '1'
$env:URBANPULSE_AGENDA_CANCHA_R3 = '1'
$env:URBANPULSE_RF09D_PILOTO = '1'
$env:URBANPULSE_AGENDA_TIEMPO_REAL = '1'
$env:URBANPULSE_PUERTO = '30232'
$env:URBANPULSE_WS_ORIGENES = 'http://127.0.0.1:5187,http://localhost:5187'
node backend/dist/src/app-demo-establecimientos.js
```

En una segunda consola PowerShell (frontend con proxy `/api` y `/socket.io`):

```powershell
$env:VITE_API_BASE_URL = '/api'
$env:URBANPULSE_API_ORIGIN = 'http://127.0.0.1:30232'
npm --prefix frontend run preview -- --host 127.0.0.1 --port 5187 --strictPort
```

- **Configuración Socket.IO:** Habilitado solo con `URBANPULSE_AGENDA_TIEMPO_REAL=1` junto con `URBANPULSE_AGENDA_CANCHA_R3=1`. Utiliza `socket.io@4.8.4` en backend y `socket.io-client@4.8.4` en frontend sobre `path: "/socket.io"` con proxy de mismo origen en Vite y validación de `URBANPULSE_WS_ORIGENES`.

### 4. Credenciales temporales (emisión y revocación)

En una consola privada interactiva con la misma ruta `URBANPULSE_SQLITE_PATH` y `URBANPULSE_REGISTRO_PRIVADO=1`:

```powershell
$env:URBANPULSE_SQLITE_PATH = Join-Path $env:TEMP 'UrbanPulse-Demo-TiempoReal\integrada-rt.sqlite'
$env:URBANPULSE_REGISTRO_PRIVADO = '1'
node backend/dist/src/app-demo-establecimientos.js --emitir-credencial propietario
```

Conserve el bearer únicamente en memoria durante la sesión y revóquelo al terminar:

```powershell
node backend/dist/src/app-demo-establecimientos.js --revocar-credencial <CredencialId>
```

### 5. URLs de demostración y verificación en dos pestañas

- **Portal público:** `http://127.0.0.1:5187/`
- **Catálogo:** `http://127.0.0.1:5187/establecimientos`
- **Ficha UI-C03 (Escenario B):** `http://127.0.0.1:5187/establecimientos/demo-est-cancha-01`
- **Agenda pública UI-C04 (Escenario B):** `http://127.0.0.1:5187/establecimientos/demo-est-cancha-01/recursos/demo-rec-cancha-01-a?fecha=2026-12-10`
- **Panel propietario y editor P12:** `http://127.0.0.1:5187/propietario/calendario?establecimiento=demo-est-cancha-01&recurso=demo-rec-cancha-01-a&fecha=2026-12-10` (el editor **P12** permite editar bloques y confirmar revisiones mediante `POST RF09-D`, además de consultar el calendario).
- **Swagger / OpenAPI:** `http://127.0.0.1:30232/docs`, `http://127.0.0.1:30232/openapi.json` y `http://127.0.0.1:5187/api/openapi.json`.

**Verificación en dos pestañas simultáneas:**
1. En la **Pestaña 1**, abra la Agenda pública UI-C04 (`demo-rec-cancha-01-a`, `2026-12-10`) y verifique el indicador `Actualización en tiempo real activa`.
2. En la **Pestaña 2**, autentíquese en `/propietario` con el bearer temporal, abra el **Editor P12** (`demo-rec-cancha-01-a`, `2026-12-10`), modifique un bloque válido y guarde la revisión (`POST RF09-D` → HTTP `201`).
3. Observe que la **Pestaña 1** recibe `agenda.cambiada`, consulta automáticamente `GET R3` y actualiza los bloques visibles sin recargar la página.

### 6. Limitaciones funcionales del piloto

- Datos y evidencias sintéticas en SQLite local (sin persistencia productiva ni pagos reales).
- Socket.IO actúa exclusivamente como canal de invalidación (*at-most-once*, instancia única, sin Outbox transaccional); **REST R3** sigue siendo la fuente autoritativa, apoyado por polling de respaldo de `30 s`.
- **PC-05** (concurrencia de reservas), **RF13** (cancelación), reservas y pagos permanecen abiertos o fuera de alcance.
- La medición local previa (`30/30` mutaciones, `p95 = 266 ms` desde inicio `POST` hasta DOM con `Date.now()`) no acredita rendimiento en producción ni instrumenta directamente el instante `COMMIT` de SQLite.
