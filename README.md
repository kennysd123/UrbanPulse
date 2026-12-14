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

## Ejecución local oficial (Windows PowerShell)

UrbanPulse se ejecuta con **un único backend** (`backend/src/main.ts` inicia el proceso y `backend/src/app.ts` compone todos los módulos HTTP y una sola documentación OpenAPI/Swagger) y **una única raíz de frontend** (`frontend/src/app/main.tsx` + `App.tsx`), servida por Vite con un proxy HTTPS de lista blanca hacia el backend. Todo se controla desde la raíz del repositorio con `npm run …`.

### Requisitos

- Windows 10/11 con **Windows PowerShell 5.1** (incluido en Windows).
- **Node.js 24** (versión de referencia `24.22.3`; se acepta cualquier `24.x`, con aviso si no es la de referencia) y **npm 11**. Si Node 24 no está en el `PATH`, indique su carpeta en la clave `node` de la configuración.
- **OpenSSL** (`openssl.exe` en el `PATH`) solo para generar los certificados locales la primera vez.
- Puertos locales libres: `5643` (API) y `5388` (web), configurables.

### Instalación y certificados

```powershell
git clone https://github.com/kennysd123/UrbanPulse.git
Set-Location UrbanPulse
npm run instalar        # npm ci en backend y frontend
npm run certificados    # verifica la CA local y el certificado de localhost; si no existen, los genera
```

Los certificados se guardan **fuera del repositorio** (por defecto en `../_runtime/UrbanPulse/tls-desarrollo`), con la clave privada restringida al usuario actual. `npm run certificados` no instala nada en el almacén de confianza. Para que el navegador confíe en la CA local debe instalarse explícitamente, solo en el almacén del usuario y con su huella SHA-256 exacta: `powershell -File scripts/certificados-desarrollo.ps1 -Instalar -HuellaSha256 <huella> -Directorio <carpeta>`. Si ya existe una CA local de desarrollo de UrbanPulse confiada en la máquina, basta con apuntar `tls` a su carpeta: no hace falta generar ni instalar otra. Ninguna operación desactiva la validación TLS.

### Configuración

La configuración por defecto funciona sin archivo. Para cambiarla, copie `urbanpulse.config.example.json` como `urbanpulse.local.json` (ignorado por Git) o indique otro archivo con la variable `URBANPULSE_CONFIG`. `npm run configuracion` muestra la configuración efectiva.

| Clave | Por defecto | Significado |
|---|---|---|
| `entorno` | `demostracion` | `demostracion` (datos sintéticos y proveedor de pagos simulado) o `desarrollo` (pagos deshabilitados, sin siembra). |
| `puertoApi` / `puertoWeb` | `5643` / `5388` | Puertos HTTPS del backend y de la web. |
| `runtime` | `../_runtime/UrbanPulse/<entorno>` | Carpeta de datos de ejecución: base SQLite, registros y estado de procesos. Debe estar fuera del repositorio. |
| `tls` | `../_runtime/UrbanPulse/tls-desarrollo` | Carpeta con la CA y el certificado local. Debe estar fuera del repositorio. |
| `node` | `null` | Carpeta de una instalación de Node 24 si no está en el `PATH`. |
| `registroClientes` | `false` | Permite el autorregistro de clientes desde la web. |
| `swagger` | `true` | Publica Swagger UI en `/docs`. |
| `sesionMinutos` | `60` | Vigencia de la sesión. |
| `mapasModo` | `deshabilitado` | [ADR-016](Doc/01-analisis-de-sistema/adr/ADR-016-cartografia-establecimientos.md). Usar `real` para Geoapify o `simulado` solo en pruebas de desarrollo con multimedia local y base sintética. |
| `mapasArchivo` | `null` | Ruta externa al archivo con una línea VITE_GEOAPIFY_API_KEY. La clave es visible en el navegador y debe restringirse. |
| `mapasCaptura` | `false` | Permite seleccionar un punto sobre el mapa habilitado. El titular debe confirmarlo. |
| `multimedia` | `local` | Almacén de fotografías (ADR-015): `local` (en `<runtime>/multimedia`), `r2` (Cloudflare R2, bucket privado; el backend entrega las imágenes) o `deshabilitado`. |
| `multimediaDirectorio` | `null` | Carpeta del almacén `local` si no se usa `<runtime>/multimedia`. Fuera del repositorio. |
| `multimediaArchivoR2` | `null` | Con `r2`: **ruta** de un archivo privado fuera del repositorio con las credenciales. El lanzador no muestra sus valores; nunca copie credenciales en la configuración. |
| `multimediaPrefijo` | `null` | Prefijo de las claves de objeto (por defecto `urbanpulse/<entorno>`). Use uno distinto por runtime cuando varios comparten bucket. |

Las rutas relativas se resuelven desde la raíz del repositorio; no hay rutas absolutas obligatorias. Las claves desconocidas se rechazan. La configuración no admite secretos: el entorno `sandbox` y el futuro `produccion` no se pueden iniciar desde estos comandos (el backend rechaza `produccion` mientras no esté habilitado).

| Entorno (backend) | Pagos | Uso |
|---|---|---|
| `desarrollo` | deshabilitados | Desarrollo local sin datos sembrados. |
| `demostracion` | proveedor simulado de demostración | Demo local con datos sintéticos. Nunca contacta proveedores externos. |
| `pruebas` | deshabilitados | Suites automatizadas. |
| `sandbox` | sandbox del proveedor | Reservado a la validación R2B; requiere credenciales fuera del repositorio. No se usa desde `npm run dev`. |
| `produccion` | — | No habilitado. **Los pagos reales permanecen deshabilitados.** |

### Comandos

| Comando | Qué hace |
|---|---|
| `npm run dev` | Comprueba Node, dependencias, certificados y puertos; impide un segundo arranque; compila el backend; en `demostracion` siembra **solo si la base está vacía**; arranca API y web, espera a que respondan por HTTPS y muestra las URLs. Se detiene con **Enter** o **Ctrl+C** en esa consola, o con `npm run stop` desde otra. |
| `npm run stop` | Detiene solo los procesos registrados por el lanzador (verifica PID, hora de inicio y línea de órdenes), con cierre ordenado del backend; comprueba que los puertos quedan libres. Repetirlo es seguro. Nunca toca la base de datos. |
| `npm run status` | Muestra procesos, puertos, sondas HTTPS, base de datos y URLs: `EN EJECUCION`, `PARCIAL` o `DETENIDO`. |
| `npm run build` | Compila el backend y el frontend (comprobación de tipos y paquete de producción de Vite). |
| `npm run configuracion` | Muestra la configuración efectiva (sin valores secretos). |
| `npm run aprovisionar -- <correo> [administrador\|propietario]` | Da de alta una cuenta administradora o propietaria en la base existente del entorno, con la contraseña por entrada oculta (no queda en argumentos, variables ni historial). Requiere una base ya creada por `npm run dev`. |
| `npm test` | Ejecuta las suites automatizadas (backend, M05-B, M08, fronteras, UX02, CF01, M08 frontend, A5.2, Incremento B, ADM01, ADM01-E y paginación de disponibilidad; las fotografías usan almacenes aislados, nunca R2) y muestra un resumen. M08 necesita la huella CF01 previa: se toma de `URBANPULSE_CF01_HUELLA_PREVIA` (64 hex) o, si no existe, se deriva como en CI compilando el commit de referencia `CF01_REFERENCE_SHA` de `.github/workflows/ci.yml`. Si no puede obtenerse, M08 se informa como omitida; `npm test -- --estricto` convierte la omisión en fallo. |

### URLs (configuración por defecto)

- Web: `https://127.0.0.1:5388/`
- API: `https://127.0.0.1:5643/`
- Swagger UI: `https://127.0.0.1:5643/docs` · OpenAPI: `https://127.0.0.1:5643/openapi.json`

### Cuentas sintéticas de la demostración

Solo existen en una base de `demostracion` sembrada por el lanzador; son datos de prueba, no credenciales reales:

| Rol | Correo | Contraseña |
|---|---|---|
| Propietario | `propietario@urbanpulse.test` | `DemoUrbanPulse2026!` |
| Cliente | `cliente@urbanpulse.test` | `DemoUrbanPulse2026!` |
| Administrador | `administrador@urbanpulse.test` | `DemoUrbanPulse2026!` |

Con `registroClientes: true` se pueden registrar más clientes desde la web.

### Preservación de datos

- La base SQLite vive en `<runtime>/urbanpulse.sqlite`, fuera del repositorio, y **nunca se versiona**. La versión de esquema vigente es la 10.
- Si `runtime` apunta a una base de una versión anterior, el backend la **migra al arrancar**, después de una copia consistente (`VACUUM INTO`) junto a la base. Para no migrar una base personal, apunte `runtime` a otra carpeta.
- Las fotografías viven en el almacén configurado y sus metadatos en la base: copie o restaure siempre ambos juntos y con el mismo prefijo.
- `npm run dev` no reinicia ni borra la base: si ya existe, se conserva con todas sus Reservas y solo se vuelve a emitir la acreditación sintética del proveedor de demostración.
- `npm run stop` cierra el backend de forma ordenada (cierra la base antes de terminar). Para copiar la base, hágalo con el sistema detenido.
- Para empezar de cero, detenga el sistema y use otra carpeta `runtime`; los comandos no borran datos.

### Pruebas extremo a extremo

Con el sistema en marcha (`<ca.pem>` es la CA local de la carpeta `tls`):

```powershell
node scripts/e2e/e2e-composicion-oficial.mjs <ca.pem> https://127.0.0.1:5388 https://127.0.0.1:5643
node scripts/e2e/e2e-api-ux02.mjs <ca.pem> https://127.0.0.1:5388   # requiere una base recién sembrada
```

El primero admite `--persistencia <archivo.json>` (con `URBANPULSE_E2E_SALIDA` en la primera ejecución) para comprobar tras un reinicio que las Reservas siguen confirmadas.

### Estructura del repositorio

| Ruta | Función |
|---|---|
| `backend/src/main.ts`, `app.ts`, `configuracion.ts` | Backend oficial: proceso, composición modular (una sola OpenAPI/Swagger) y configuración. |
| `backend/src/<módulo>/` | Módulos funcionales (`usuarios`, `establecimientos`, `recursos`, `disponibilidad`, `reservas`, `pagos`, `solicitudes`) con sus capas. `piloto/` contiene infraestructura compartida en uso (base SQLite v8, coordinadores y composición HTTPS de pagos), no código de prueba. |
| `backend/test`, `test-m05b`, `test-m08` | Suites del backend que ejecuta `npm test`. `test-runtime/` prueba la persistencia de la demo pública y requiere compilar antes `tsconfig.demo-publica.json`. |
| `frontend/src/app/main.tsx` + `App.tsx` | Raíz oficial del frontend; `src/modules/` y `src/shared/` contienen los módulos y piezas comunes. |
| `scripts/` | `urbanpulse.ps1` (comandos `npm run …`), `demo-pagos.ps1` (supervisor interno de procesos), `tareas.mjs` (build/test), `certificados-desarrollo.ps1`, `e2e/` y las herramientas SDD (`start-session`, `sync-context`, `new-handoff`, `check-sdd`). |
| `.github/` | CI (backend, frontend, OpenSpec, auditorías y secretos). |
| `Dockerfile`, `fly.toml` | Candidato de despliegue de la demo pública de solo lectura (`app-demo-publica.ts`); no se usa en la ejecución local. |

### Puntos de entrada no oficiales que se conservan

No son la forma de ejecutar UrbanPulse y no forman parte de `npm run dev`:

- **Pendientes de integración** (única implementación de esas capacidades; no es código muerto): `backend/src/app-demo.ts` y `app-demo-establecimientos.ts` con `sembrar-entorno-funcional-demo.ts` sirven las solicitudes de evento del Sprint 02 y el piloto de notificaciones de agenda con Socket.IO (ADR-013), descrito abajo. Dependen de `solicitudes/`, de los sembradores `*-demo.ts` de cada módulo, de `socket.io` en el backend y de `socket.io-client` en el frontend, y los cubren las pruebas de `backend/test/solicitudes` y `backend/test/integracion`. `app-demo.ts` también exporta utilidades (`validarRutaSqlite`) que usan esos sembradores.
- **Despliegue**: `backend/src/app-demo-publica.ts` con `backend/src/runtime/`, `backend/src/demo-publica/`, `frontend/src/app/demo-publica.tsx` y `backend/scripts/demo-sqlite*.mjs`: demo pública de solo lectura que construye el `Dockerfile`.
- **Herramienta de operador**: `backend/src/app-acreditaciones-m04.ts`.
- **Herramientas de M08**: `scripts/pagos-entorno.ps1`, `scripts/test-cf01-m08-r1.ps1` (suite M08 de CI) y `scripts/verificar-salida-runner-m08.ps1` (comprueba que ese runner falla ante pruebas fallidas).

### Limitaciones y pendientes

- Solo ejecución local con datos sintéticos; sin despliegue de producción.
- Pagos: solo el proveedor simulado de demostración. Los pagos reales y la integración real con Mercado Pago no están habilitados (ADR-012 propuesta; M08 2.21/2.26 pendientes).
- Siguen abiertos, entre otros: PC-05 (garantía de concurrencia), RF13 (cancelación), B6, DH-UX02-06 y automatización de validaciones de operador. El siguiente incremento es UX03-GEO01 ([backlog](Doc/05-planificacion/02-proyecto-final/BACKLOG-UX03-GEO01.md)).
- El piloto de notificaciones de agenda con Socket.IO (ADR-013) y las solicitudes de evento del Sprint 02 solo están disponibles con su punto de entrada histórico; no forman parte de la composición oficial.

## Piloto histórico de notificaciones de agenda (Sprint 02, Windows PowerShell)

> Histórico: se conserva como referencia del piloto de ADR-013. Usa su propio punto de entrada (`app-demo-establecimientos.js`), HTTP y una base propia; no es la ejecución oficial descrita arriba.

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

## Llegar al establecimiento desde Mis reservas

Abre el detalle y busca **Ubicación de tu reserva**. Se muestran los datos actuales. **Cómo llegar** abre Google Maps por acción expresa con el destino confirmado. **Ver mapa** carga Leaflet y las teselas de Geoapify solo cuando lo solicitas. Puedes copiar la dirección y desplegar las coordenadas para soporte. Si el mapa falla, puedes reintentar o usar el enlace cuando el destino esté verificado.

La identificación de la reserva contiene la ubicación actual, sin instantánea histórica ni indicador de confirmación. El detalle contrasta el establecimiento, distrito, dirección, referencia y coordenadas con la ficha pública. Una propuesta pendiente no sustituye el destino vigente. Si falta publicación o las lecturas no coinciden, se conserva el texto sin sugerir ruta. Consulta de nuevo el detalle tras una corrección aprobada.

En el registro o edición el titular puede ampliar el mapa, marcar la entrada y confirmar. Escape o Cerrar mapa devuelve el foco. Cambiar el punto exige confirmar de nuevo. También se admite GPS voluntario o ajuste manual. Las etiquetas «indefinido» de algunas paradas proceden del mapa del proveedor.

### Configuración local por origen

Con Node.js 24, usa `npm run instalar` para instalar desde los lockfiles. Consulta `npm run configuracion` y `npm run status` antes de `npm run dev`. Para reiniciar, ejecuta `npm run stop`, confirma la detención con `npm run status` y vuelve a iniciar el mismo perfil. Pruebas con `npm test -- --estricto` y compilación con `npm run build`.

Para el perfil oficial usa una clave de navegador propia y restringida. Deja IP vacía, configura Allowed HTTP Referers en `^https://127\.0\.0\.1:5388/$` y tanto Allowed HTTP Origins como CORS response origin en `https://127.0.0.1:5388`. Guarda la variable en el archivo externo `geoapify-official.env`. Solo con la configuración autorizada y verificada usa `mapasArchivo` con su ruta absoluta, `mapasModo` real y `mapasCaptura` true. Sin ella mantén el mapa deshabilitado. Aceptación utiliza su propio origen en 5688. No reutilices la clave entre orígenes ni la mezcles con los secretos privados de R2.
