# Design

## Context

El OpenAPI de `app-demo-establecimientos` se publica en `/openapi.json`. Se cotejaron el generador TypeScript, su salida compilada y el OpenAPI 3.0.3 exportado por HTTP por el agente de backend para el SHA común. [Generador OpenAPI](../../../../backend/src/solicitudes/presentacion/openapi-demo.ts) · [Backend demo](../../../../backend/README.md)

## Goals / Non-Goals

La web presenta información pública y envía solicitudes iniciales por REST. El backend valida y persiste los datos. La demo local de solicitudes usa exclusivamente datos sintéticos, porque su API actual recibe `clienteId` sin acreditar identidad ni titularidad. El alcance de los recorridos está en la [propuesta](proposal.md).

## Decisions

### Pila y archivos previstos

React, Vite, TypeScript y Tailwind CSS con el plugin oficial de Vite son la selección propuesta para el frontend de este change. La aplicación se renderiza en el navegador. El bloqueo de versiones quedará en `package-lock.json` al verificar el runtime acordado para la demo. Se propone usar Fetch y enlaces de navegador con fallback de SPA para enlaces directos y recargas locales. [React con Vite y TypeScript](https://react.dev/learn/build-a-react-app-from-scratch) · [Variables de Vite](https://vite.dev/guide/env-and-mode) · [Tailwind con Vite](https://tailwindcss.com/docs/installation/using-vite)

| Ruta prevista | Responsabilidad |
|---|---|
| `frontend/package.json`, `package-lock.json`, `tsconfig*.json`, `vite.config.ts`, `index.html` | Dependencias, comprobación de tipos y compilación. |
| `frontend/.env.example`, `frontend/.gitignore`, `frontend/README.md` | Configuración pública de ejemplo, exclusiones locales e instrucciones para ejecutar y demostrar. |
| `frontend/src/app/`, `frontend/src/components/`, `frontend/src/styles.css` | Navegación, identidad, estados compartidos y estilos responsive. |
| `frontend/src/pages/`, `frontend/src/api/` | Pantallas, DTO de las operaciones consumidas y adaptador HTTP. |

### Rutas web

| Ruta | Pantalla y componentes |
|---|---|
| `/` | Inicio, encabezado UrbanPulse, buscador por nombre/descripción y accesos a las cuatro categorías. |
| `/establecimientos` | Filtros, tarjetas y paginación. Las URL conservan filtros y página al volver o recargar. |
| `/establecimientos/:establecimientoId` | Ficha con ubicación, servicios, horarios, tarifas referenciales, condiciones y recursos publicados según la respuesta. Panel de disponibilidad únicamente según la condición de habilitación. |
| `/solicitudes/nueva` | Formulario de demo para seleccionar modalidad, ingresar unidad sintética, fecha civil, asistentes y servicios. Acceso desde navegación. Enlace contextual desde ficha únicamente con asociación documentada para esa unidad. |
| `/solicitudes/:solicitudId` | Lectura por ID después del registro, con enlace recargable. La ruta literal `nueva` tiene prioridad. |

### Contratos e integración HTTP

| Operación | Uso en la interfaz |
|---|---|
| `GET /api/v1/demo/establecimientos` | `q`, `categoria`, `distrito`, `ubicacion`, `servicio`, `limite` y `desplazamiento`. Codificar una vez, omitir filtros vacíos y reiniciar desplazamiento al cambiar filtros. Usar `establecimientos` y `navegacion.siguienteDesplazamiento` y respetar el límite de navegación del servidor. |
| `GET /api/v1/demo/establecimientos/{establecimientoId}` | Consumir `establecimiento` del 200. Mostrar 404 neutral, campos opcionales con ausencia explícita cuando corresponda, y horarios de atención como información. |
| `POST /api/v1/solicitudes-evento` | Enviar JSON con `solicitudId` nuevo por intento lógico, `clienteId` sintético, `unidadId` sintético proporcionado para la demo, `modalidad`, `fechaEvento` como objeto civil, `cantidadPersonas` y `serviciosSolicitados` como arreglo. Horas y fecha final son opcionales en el contrato y pueden omitirse en esta primera UI. Usar el ID del cuerpo 201 para abrir la consulta. |
| `GET /api/v1/solicitudes-evento/{solicitudId}` | Renderizar el objeto devuelto en 200. Tratar 404 como solicitud no encontrada. La UI de demo carece de listado general de solicitudes y de acceso a rutas privadas. |
| `GET /api/v1/demo/canchas/{recursoId}/disponibilidad?fecha=YYYY-MM-DD` | Ruta propuesta y sujeta al OpenAPI aprobado. Usar el recurso de cancha publicado y la fecha civil elegida. Conservar extremos, duraciones variables y dictamen de la API. |

`VITE_API_BASE_URL=/api` es el prefijo público local. Vite lo reenvía a `URBANPULSE_API_ORIGIN=http://127.0.0.1:3000`, con el servidor del frontend enlazado a loopback. El agente de backend verificó este acceso mediante proxy y reportó 405 en el preflight directo. Las variables públicas contienen únicamente URL, sin secretos. El cliente traduce estados HTTP y fallos de transporte a mensajes útiles, cancela o descarta lecturas obsoletas y evita envíos dobles durante el POST. En caso de resultado incierto, conserva el ID para consultar por GET antes de cualquier reenvío manual. [Proxy de Vite](https://vite.dev/config/server-options#server-proxy)

## Risks / Trade-offs

- **Unidad de evento.** Las fichas demo sembradas de salón/recreo carecen de recursos y OpenAPI solo tipa `unidadId` como cadena obligatoria. El ejemplo confirmado por backend usa `unidadId: "ambiente-demo"` y `clienteId: "cliente-demo"` para el recorrido autónomo. El ID de establecimiento y la equivalencia con `recursoId` requieren evidencia contractual antes de usarse como unidad. [Sembrado demo](../../../../backend/src/establecimientos/infraestructura/sembrador-datos-sinteticos.ts)
- **Disponibilidad.** La ruta de cancha y sus estados siguen en revisión en el change local `consultar-disponibilidad-publica-cancha-demo`. La consulta estará deshabilitada por defecto. Con contrato aprobado y habilitado, la UI distinguirá configuración acreditada sin bloques, resultado indeterminado y falla técnica. El texto «Compatible según la evidencia» conserva el carácter informativo del dato.
- **Base de integración.** El agente de backend confirmó en el handoff local el SHA común `a41571a0bae66e9a7396f3cefd096bd260022f33`. El entorno previsto para implementar es la rama `codex/sprint02-frontend-mvp` en un worktree aislado desde ese SHA.
