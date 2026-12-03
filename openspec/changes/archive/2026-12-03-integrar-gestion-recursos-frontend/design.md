# Design: integrar-gestion-recursos-frontend

## 1. Matriz contractual definitiva (6 operaciones M03)

Base REST: `/api/v1/propietario/establecimientos/{establecimientoId}/recursos`
Autenticación: Cookie `__Host-urbanpulse_sesion` (M01, `SameSite=Lax; Secure; HttpOnly`). Escrituras (`POST`, `PATCH`) exigen cabecera `Origin` HTTPS del mismo origen. Todas las respuestas privadas incluyen `Cache-Control: no-store`. Parámetros de ruta: `^[A-Za-z0-9_-]{1,64}$`.

| Operación (`operationId`) | Método y ruta relativa | Query / Body | Permiso M03 | Respuesta éxito | Errores cerrados | Pantalla consumidora | Estado |
|---|---|---|---|---|---|---|---|
| `listarRecursosPropios` | `GET /` | Query: `limite` (1–50, def 20), `desplazamiento` (0–10000, def 0) | `recursos:leer` | `200 { recursos: M03Recurso[], navegacion }` | `400`, `401`, `403`, `404`, `405`, `503` | `UI-P06 V2` | **CONECTABLE** |
| `registrarRecursoPropio` | `POST /` | Body: `M03AltaRecurso` (`{ nombre, capacidadReferencial?, tarifaReferencial? }`) | `recursos:crear` | `201 { recurso }` + `Location` | `400`, `401`, `403`, `404`, `405`, `409 establecimiento_retirado`, `413`, `415`, `503` | `UI-P07 V2` | **CONECTABLE** |
| `consultarRecursoPropio` | `GET /{recursoId}` | Sin query ni body | `recursos:leer` | `200 { recurso }` | `400`, `401`, `403`, `404`, `405`, `503` | `UI-P08 V2`, `UI-P09 V2` | **CONECTABLE** |
| `editarRecursoPropio` | `PATCH /{recursoId}` | Body: `M03EdicionRecurso` (`minProperties: 1`, `null` solo en `capacidadReferencial` o `tarifaReferencial`) | `recursos:editar` | `200 { recurso }` | `400`, `401`, `403`, `404`, `405`, `409 establecimiento_retirado \| modalidad_incompatible`, `413`, `415`, `503` | `UI-P08 V2` | **CONECTABLE** |
| `activarRecursoPropio` | `POST /{recursoId}/activar` | Sin query ni body | `recursos:activar` | `200 { recurso, cambioAplicado }` | `400`, `401`, `403`, `404`, `405`, `409 establecimiento_retirado \| modalidad_incompatible`, `503` | `UI-P09 V2` | **CONECTABLE** |
| `desactivarRecursoPropio` | `POST /{recursoId}/desactivar` | Sin query ni body | `recursos:desactivar` | `200 { recurso, cambioAplicado: false }` (solo inactivo elegible) | `400`, `401`, `403`, `404`, `405`, `409 compromisos_no_acreditados \| establecimiento_retirado \| modalidad_incompatible`, `503` | `UI-P09 V2` (restringida en R1 para activos; defensivo `409`) | **CONECTABLE** (restringido en R1 para activos) |

### Mapeo estricto de enumeraciones

- **Modalidades (`modalidad`):** `gras_sintetico` ("Gras sintético"), `karaoke_box` ("Karaoke box"), `salon` ("Salón de eventos"), `recreo` ("Recreo"). No usar "Por bloques", "Fútbol 7", "Sala privada" ni "Área recreativa" como valores del modelo.
- **Criterios de tarifa (`criterio`):** `por_hora` ("Por hora"), `por_evento` ("Por evento"), `por_persona` ("Por persona"). Moneda fija `PEN` (`S/`). No admitir `por_turno`.
- **Conversión monetaria sin punto flotante:** Validar entrada decimal `^\d+(?:\.\d{1,2})?$` mediante análisis de cadena (`entero * 100 + centimosPad2`) para obtener `montoCentimos` entero seguro `>= 0`.

## 2. Matriz visual y adaptaciones contractuales (UI-P06 V2 a UI-P09 V2)

| Pantalla | Referencia PNG (SHA-256) | Componentes reutilizados | Elementos conectables | Elementos parciales | Elementos diferidos / omitidos | Adaptaciones contractuales clave | Rutas SPA | Escenarios de aceptación |
|---|---|---|---|---|---|---|---|---|
| **UI-P06 V2** Inventario | `UI-P06-V2-inventario-recursos.png` (`99eb829b...`) | `PortalShellLayout`, `M02Icon`, `Loading`, `EmptyState`, `ReadError`, `m02.css`, `useIdentityIsolation` | Tabla escritorio + tarjetas móvil, paginación (`limite`/`desplazamiento`), badges estado/modalidad, navegación a alta/edición/detalle | Indicadores numéricos (solo si `desplazamiento === 0 && !hayMas`); filtros locales (`nombre`, `estado`, `modalidad`) sobre página cargada | `Indicadores de negocio`, buscador global topbar, campana de notificaciones, tarjetas inferiores con fotos ilustrativas, fan-out entre establecimientos | Inventario segmentado por `{establecimientoId}` con selector de establecimiento M02; etiquetas explícitas de filtro local; sin totales globales desde página parcial | `/cuenta/establecimientos/:establecimientoId/recursos` | Listado, vacío, paginación, filtros locales, retirado solo lectura, 401/403/404, responsive 1440/768/390 |
| **UI-P07 V2** Registrar recurso | `UI-P07-V2-registrar-recurso.png` (`acf40def...`) | `PortalShellLayout`, `M02Icon`, `ConfirmModal`, `m02.css`, `useIdentityIsolation` | Establecimiento solo lectura, modalidad derivada solo lectura, estado inicial `Inactivo`, `nombre` obligatorio, `capacidadReferencial` y `tarifaReferencial` opcionales | Ninguno | Dropzone/carga de imagen de recurso, obligatoriedad visual `*` en capacidad/tarifa, valor "Por bloques" | Capacidad y tarifa opcionales; conversión decimal exacta a `montoCentimos`; criterios `por_hora`/`por_evento`/`por_persona`; sin campos protegidos en `POST`; bloqueo en establecimiento `retirado` | `/cuenta/establecimientos/:establecimientoId/recursos/nuevo` | Alta válida inactiva en 4 categorías, opcionales omitidos, validación monetaria, 409 retirado, mutación incierta sin reenvío automático |
| **UI-P08 V2** Editar recurso | `UI-P08-V2-editar-recurso.png` (`dcf2e2bf...`) | `PortalShellLayout`, `M02Icon`, `ConfirmModal`, `Loading`, `ReadError`, `m02.css` | Edición de `nombre`, `capacidadReferencial` (o `null`), `tarifaReferencial` (o `null`); establecimiento/modalidad/actividad solo lectura; diálogo `Cambios sin guardar` | Ninguno | `Cambiar imagen`, dropdown de establecimiento, links sidebar `Reservas`/`Reportes`, variante antigua de logo | Normalizado a `PortalShellLayout` + Branding V1; establecimiento en solo lectura (no trasladable); `PATCH` mínimo con omisión de sin cambios y bloqueo de `PATCH` vacío; preserva valores ante error | `/cuenta/establecimientos/:establecimientoId/recursos/:recursoId/editar` | Edición parcial, limpieza con `null`, bloqueo `PATCH` vacío, `Cambios sin guardar`, conservación de actividad, 409 modalidad/retirado, mutación incierta con relectura `GET` |
| **UI-P09 V2** Detalle del recurso | `UI-P09-V2-detalle-recurso.png` (`17b702ea...`) | `PortalShellLayout`, `M02Icon`, `ConfirmModal`, `Loading`, `ReadError`, `m02.css` | Detalle completo (`establecimiento`, `modalidad`, `capacidad`, `tarifa`, `activo`), enlace a edición, diálogo `Confirmar activación` + `POST /activar` | `POST /desactivar` (solo para inactivos idempotente; restringida/bloqueada para activos en R1 con explicación accesible y manejo defensivo `409`) | Carrusel/galería `1 / 4`, descripción larga, botón eliminar, promesas de disponibilidad inmediata o reactivación futura, links `Reservas`/`Reportes` | Normalizado a `PortalShellLayout` + Branding V1; advertencia expresa previa a activar (irreversibilidad en R1 + activación no garantiza disponibilidad); desactivación restringida en activos con explicación clara | `/cuenta/establecimientos/:establecimientoId/recursos/:recursoId` | Detalle, advertencia y activación explícita, idempotencia `cambioAplicado`, desactivación restringida en activos + `409`, retirado solo lectura, aislamiento 404/401/403 |

## 3. Inventario de recursos gráficos existentes reutilizados

Se reutilizan exclusivamente los activos versionados en `frontend/src/assets/`, sin incorporar nuevas dependencias ni copiar los PNG mockups completos:

- `frontend/src/assets/auth/arco-del-triunfo-transparente.webp`: banner institucional de `UI-P06 V2` y `UI-P07 V2`.
- `frontend/src/assets/brand/logo-horizontal.png` y `frontend/src/assets/brand/simbolo.png`: identidad oficial en `PortalShellLayout`.
- `frontend/src/assets/states/sin-resultados.webp`, `error-conexion.webp`, `inicio-sesion.webp`: estados vacío, error recuperable y sesión requerida.
- Iconos SVG de categorías (`frontend/src/assets/icons/categories/outline/*.svg` o `M02Icon`) cuando corresponda.

## 4. Arquitectura modular y rutas SPA

- **Módulo:** `frontend/src/modules/recursos/` (Feature-Based, ADR-014), manteniendo `index.ts` como interfaz pública y preservando `recursos.api.ts`, `recurso.ts` y `OwnerResourcesPage.tsx` para el perfil `demo` (`/propietario/**`).
- **Nuevos archivos planificados en `recursos/`:**
  - `types/recurso.https.ts`: DTOs cerrados `M03Recurso`, `M03AltaRecurso`, `M03EdicionRecurso`, `M03ListadoRecursos`, `M03RespuestaActividad`, `M03TarifaReferencial`, helpers de formato y conversión exacta decimal → `montoCentimos`.
  - `api/recursos.https.api.ts`: funciones HTTP sobre `httpClient` con `AbortSignal`, rutas `/api/v1/propietario/establecimientos/:id/recursos`, sin Bearer demo y sin reintentos automáticos en mutaciones.
  - `pages/OwnerResourcesHttpsListPage.tsx` (`UI-P06 V2`), `OwnerResourceHttpsFormPage.tsx` (`UI-P07 V2` y `UI-P08 V2`), `OwnerResourceHttpsDetailPage.tsx` (`UI-P09 V2`).
- **Dependencias de módulos:** `recursos` importa exclusivamente de `establecimientos` (`getOwnerEstablishmentHttps`, `listOwnerEstablishmentsHttps`, `M02Icon`, `ConfirmModal`, `useIdentityIsolation`, `m02.css`), `usuarios` (`loginRoute`) y `shared`. No se crean ciclos (`check:boundaries` = 0 ciclos).
- **Composición desde Establecimientos:** En `OwnerHttpsDetailPage.tsx` / `OwnerHttpsListPage.tsx` se añade enlace `<a href="/cuenta/establecimientos/:id/recursos">` mediante ruta literal/navegación SPA sin importar `modules/recursos` desde `modules/establecimientos`.
- **Rutas SPA candidatas (evaluadas en `App.tsx` antes de rutas dinámicas de M02):**
  1. `/cuenta/recursos` (`OwnerResourcesEntryPage` — acceso permanente desde menú lateral; resuelve 0, 1 completo o selector paginado)
  2. `/cuenta/establecimientos/:establecimientoId/recursos/nuevo` (`UI-P07 V2`)
  3. `/cuenta/establecimientos/:establecimientoId/recursos/:recursoId/editar` (`UI-P08 V2`)
  4. `/cuenta/establecimientos/:establecimientoId/recursos/:recursoId` (`UI-P09 V2`)
  5. `/cuenta/establecimientos/:establecimientoId/recursos` (`UI-P06 V2`)

## 5. Diseño del proxy HTTPS (`frontend/vite.config.ts`)

En el bloque `if (profile === "https" && URBANPULSE_USUARIOS_ORIGIN)` se agregará exactamente una regla adicional apuntando a `httpsProxy` (preservando `URBANPULSE_API_TLS_CA`, `secure: true`, `changeOrigin: false`):

```ts
proxy["^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/recursos(?:/[A-Za-z0-9_-]{1,64}(?:/(?:activar|desactivar))?)?(?:\\?.*)?$"] = httpsProxy;
```

- **Aislamiento:** No captura `horarios-atencion`, `bloques`, `revisiones-bloques` ni rutas de M04–M08; cualquier otra ruta `/api/*` continúa bloqueada localmente con `404` por `apiNotEnabledGuard`.
- **Perfil `demo`:** Permanece intacto con sus rutas actuales y sin fallback hacia HTTPS.

## 6. Aislamiento de identidad y mutaciones inciertas

- **Aislamiento (`useIdentityIsolation("propietario")`):** Limpieza inmediata de inventario/detalle/formulario en memoria al cambiar de principal, perder rol `propietario`, recibir `401` actual o `logout_uncertain`. Descarte de respuestas tardías de generaciones previas (`beginRequest()`).
- **Mutaciones inciertas:**
  - `POST` alta: bloqueo de doble envío mientras está en curso; ante timeout/corte de red, no reenviar automáticamente; mostrar aviso explícito con acceso al inventario para reconciliar.
  - `PATCH` edición y `POST /activar` / `POST /desactivar`: ante resultado incierto, ejecutar relectura `GET` de detalle distinguiendo explícitamente estado observado de autoría efectiva; si la relectura falla, conservar la incertidumbre visible sin emitir nuevas mutaciones automáticas.
