# UrbanPulse Web · Sprint 02

Aplicación de demostración de UrbanPulse en Huamanga. La web consulta el catálogo y la ficha públicos y permite registrar y recuperar solicitudes iniciales de salón o recreo con datos exclusivamente sintéticos. El área del propietario de UI/UX V1 gestiona borradores propios según RF08.

## Ejecutar

Requisitos del frontend: Node 22.12+ y npm. Para ejecutar todo en una sola máquina, usa la versión que corresponda al backend. El frontend se probó con Node 24.14.0 y npm 11.9.0.

1. Inicia la demo backend compatible con RF08 o usa la instancia de referencia en `127.0.0.1:30207`. Usa una SQLite sintética externa al checkout, sembrada con `SembradorDatosSinteticos` antes del arranque. Comprueba `/docs` y `/openapi.json`. [Instrucciones del backend](../backend/README.md)
2. Desde la raíz de este worktree, ejecuta:

   ```powershell
   npm --prefix frontend ci
   Copy-Item frontend/.env.example frontend/.env.local
   npm --prefix frontend run dev
   ```

3. Abre [UrbanPulse local](http://127.0.0.1:5173). El proxy de Vite usa `VITE_API_BASE_URL=/api` y `URBANPULSE_API_ORIGIN=http://127.0.0.1:30207`. Ambos valores tienen esos valores predeterminados. Mantén la demo en loopback y usa únicamente datos sintéticos.

Para sembrar una base nueva con el backend compilado, ejecuta desde la raíz del checkout que contiene su compilación:

```powershell
$env:URBANPULSE_SQLITE_PATH = Join-Path ([IO.Path]::GetTempPath()) ("urbanpulse-" + [guid]::NewGuid() + ".sqlite")
$env:URBANPULSE_PUERTO = "3000"
node --input-type=module -e 'import { SembradorDatosSinteticos } from "./backend/dist/src/establecimientos/infraestructura/sembrador-datos-sinteticos.js"; new SembradorDatosSinteticos().sembrarRutaNueva(process.env.URBANPULSE_SQLITE_PATH);'
node backend/dist/src/app-demo-establecimientos.js
```

## Demostración

- Inicio → Canchas → ficha de una cancha. La ficha muestra recursos y horarios de atención. El panel ofrece la consulta por recurso y fecha cuando el OpenAPI del backend configurado publica la operación GET de disponibilidad.
- En Explorar, combina categoría, distrito, nombre o descripción, ubicación textual y servicio. Prueba `/establecimientos?limite=1` para recorrer la paginación con el conjunto sintético.
- En Solicitar evento, elige salón o recreo, añade fecha, número de asistentes y servicios sintéticos. El envío utiliza `cliente-demo` y `ambiente-demo`. Tras el 201 la web consulta el registro por ID y puedes recargar el enlace. El formulario tiene acceso autónomo. La unidad de demo carece de asociación con establecimientos publicados.
- Si no se recibe confirmación del POST, usa **Consultar estado**. Si la API aún devuelve 404, la web ofrece reintentar el mismo envío con el mismo identificador.
- La interfaz registra solicitudes iniciales y consulta información. Las tarifas son referenciales y el horario de atención es informativo. La identidad V1 usa fondos CSS y recursos de marca seleccionados.

### Disponibilidad con Backend R2

Usa una instancia R2 con la base sembrada mediante `sembrar-disponibilidad-cancha-demo.js` y comprueba que su `/openapi.json` publique `GET /api/v1/demo/canchas/{recursoId}/disponibilidad`. Si R2 escucha en otro puerto, inicia Vite con el origen correspondiente. Por ejemplo, para R2 en el puerto 30202:

```powershell
$env:URBANPULSE_API_ORIGIN = "http://127.0.0.1:30202"
npm --prefix frontend run dev
```

Abre la ficha de Cancha Sintética Demo Alfa y selecciona el recurso `demo-rec-cancha-01-a`. En la base sintética, el **29/02/2028** muestra tres bloques. El de 09:00–10:00 figura impedido, y los otros dos quedan indeterminados por evidencia espacial insuficiente. El último muestra su fin a las 01:00 del **01/03/2028**. Al consultar el **01/03/2028**, la configuración está acreditada y no contiene bloques. El **02/03/2028** muestra configuración indeterminada.

## Comprobar

```powershell
npm --prefix frontend run typecheck
npm --prefix frontend run check:boundaries
npm --prefix frontend run build
openspec validate --all --strict --no-interactive
git diff --check
```

Para previsualizar el build local con el mismo proxy, ejecuta `npm --prefix frontend run preview` y abre [la vista previa](http://127.0.0.1:4173).

## Arquitectura Frontend Modular (ADR-014)

`frontend/src/` sigue una **Feature-Based Architecture** (monolito frontend modular, sin microfrontends):

```text
frontend/src/
├── app/       # Composición raíz (main.tsx, App.tsx), layouts (PublicLayout, OwnerLayout / P01), estilos globales
├── modules/   # Módulos de negocio con interfaz pública única en index.ts
│   ├── usuarios/         # Estado y comportamiento de sesión temporal Bearer en memoria, login y PrivateError
│   ├── establecimientos/ # UI-C01–UI-C03, P02–P05, EstablishmentSelector
│   ├── recursos/         # P06–P09 (inventario, detalle, alta/edición, activación)
│   ├── disponibilidad/   # UI-C04 (agenda R3 + Socket.IO + polling REST), fallback R2, P12 (calendario/editor)
│   └── solicitudes/      # Solicitud pública de evento, detalle público y P10–P11
├── shared/    # httpClient, useRead, States, OwnerUi base, tipos civiles/tarifarios y formateadores
└── assets/    # Recursos gráficos UrbanPulse V1
```

Módulos reservados para Sprint 03 (sin carpetas vacías hasta su implementación): `reservas` (`UI-C05`, `UI-C07`, `Mis reservas`), `pagos` (`UI-C06`) y `servicios`.

### Fronteras y grafo de dependencias

- `shared/` nunca importa de `modules/` ni de `app/`.
- `modules/*` nunca importa de `app/`.
- Todo consumo externo a un módulo pasa exclusivamente por `modules/<modulo>/index.ts`.
- Ningún archivo interno de un módulo importa su propio `index.ts`.
- Grafo permitido entre módulos:
  - `usuarios` → `[]`
  - `establecimientos` → `["usuarios"]`
  - `recursos` → `["establecimientos", "usuarios"]`
  - `disponibilidad` → `["establecimientos", "usuarios"]`
  - `solicitudes` → `["usuarios"]`
- Verificación estática: `npm --prefix frontend run check:boundaries` (`frontend/scripts/check-module-boundaries.mjs`).

### Cómo agregar un nuevo módulo

1. Crear `frontend/src/modules/<nombre>/` con las subcarpetas necesarias (`api/`, `components/`, `hooks/`, `pages/`, `types/`, `utils/`) y un `index.ts` mínimo.
2. Registrar el módulo y sus dependencias permitidas en `ALLOWED_MODULE_DEPS` dentro de `frontend/scripts/check-module-boundaries.mjs`.
3. Conectar sus rutas y composición en `frontend/src/app/App.tsx` o `OwnerLayout.tsx` (usando props/slots si se requiere composición cruzada sin crear ciclos).
4. Ejecutar `npm --prefix frontend run typecheck`, `npm --prefix frontend run check:boundaries` y `npm --prefix frontend run build`.

## Área del propietario UI/UX V1

La ruta `/propietario` usa una credencial temporal RF08 emitida desde la consola privada del backend de demo. El formulario de acceso preserva la credencial en memoria durante la navegación. Recargar o cerrar acceso borra la sesión de la página. Usa los procedimientos de emisión y revocación del backend para la SQLite de la instancia configurada.

- Panel → Mis establecimientos → Nuevo establecimiento. El documento creado por la API tiene estado borrador.
- Abre el detalle, edita los campos permitidos y guarda. La categoría del borrador se conserva al editar.
- El panel muestra una vista previa de solicitudes propias si OpenAPI publica la bandeja privada por titular.
- La UI deriva de las láminas locales C01–C03 y P01–P05. Figma MCP permitió consultar las páginas y agotó su cuota antes de la comparación de frames. Se usa Segoe UI Semibold para encabezados y Segoe UI para el cuerpo como alternativas de sistema. Las fotografías pendientes de permiso se sustituyen por fondos CSS.
