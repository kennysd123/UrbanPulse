# Design: integrar-configuracion-disponibilidad-gras-frontend

## 1. Contrato REST exacto (OpenAPI M04 R1)

| `operationId` | Método y ruta | Entrada / Query | Éxito | Errores cerrados | Pantalla |
|---|---|---|---|---|---|
| `obtenerHorarioAtencionM04` | `GET /api/v1/propietario/establecimientos/{establecimientoId}/horarios-atencion` | Path `establecimientoId` | `200 M04Horario` (`ausente` \| `registrado`) | `400`, `401`, `403`, `404`, `409`, `503` | `UI-P12A V2` |
| `guardarHorarioAtencionM04` | `PUT /api/v1/propietario/establecimientos/{establecimientoId}/horarios-atencion` | `M04Edicion`: `{ revisionEsperada: string \| null, vigenteDesde: YYYY-MM-DD, dias[7] }` | `201` (alta) / `200` (corrección o no-op) `M04HorarioEditado` (`cambioAplicado`) | `400`, `401`, `403`, `404`, `409 M04Conflicto`, `413`, `415`, `503` | `UI-P12A V2` + `UI-P12C V2` |
| `obtenerBloquesConfiguradosM04` | `GET /api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/bloques` | Query `fecha=YYYY-MM-DD` | `200 M04Bloques` (`generada` \| `cerrada` \| `indeterminada`) | `400`, `401`, `403`, `404`, `409`, `503` | `UI-P12B V2` |

- **Autenticación:** Cookie HTTPS M01 (`credentials: "include"`, mismo origen en `PUT`). Prohibido Bearer demo o cabeceras declaradas.
- **DTOs cerrados (`additionalProperties: false`):** `M04Dia` (`diaSemana: 1..7`, `intervalos` hasta 24 `{ horaApertura, horaCierre, diaSiguiente }` en `HH:00`), `M04Bloque` (`bloqueId`, `inicio: { fecha, hora }`, `fin: { fecha, hora }`), `M04Conflicto` (`establecimiento_retirado`, `modalidad_incompatible`, `revision_desactualizada`, `configuracion_ya_registrada`, `vigencia_invalida`, `solapamiento_entre_vigencias`, `compromisos_no_acreditados`).

## 2. Rutas SPA y navegación

1. `/cuenta/disponibilidad` (`OwnerAvailabilityEntryPage`): acceso lateral permanente `Disponibilidad` (junto a `Mis establecimientos`, `Nuevo establecimiento`, `Recursos`, `Mi cuenta`). Consulta `listOwnerEstablishmentsHttps` paginado (`limite=20`), filtra localmente sobre la página los de categoría `cancha` con aviso explícito si la colección es parcial, muestra estado vacío si no hay compatibles (con enlace a `Nuevo establecimiento`), redirige directo si hay `1` establecimiento compatible y colección completa (`desplazamiento === 0 && !hayMas`), o muestra selector paginado.
2. `/cuenta/establecimientos/:establecimientoId/disponibilidad` (`OwnerScheduleHttpsPage` — `UI-P12A V2` + `UI-P12C V2`).
3. `/cuenta/establecimientos/:establecimientoId/disponibilidad/bloques` (`OwnerBlocksPreviewHttpsPage` — `UI-P12B V2`).

`Disponibilidad` permanece activa en el menú lateral en las 3 rutas; `Recursos` se preserva intacto.

## 3. Diseño modular y proxy HTTPS

- **Módulo:** `frontend/src/modules/disponibilidad/` (Feature-Based ADR-014), preservando `disponibilidad.api.ts`, `disponibilidad.ts`, `CourtAvailabilityPanel.tsx`, `CourtAgendaPage.tsx`, `OwnerCalendarPage.tsx` y `ownerCalendarEditor.ts` para el perfil `demo`.
- **Nuevos archivos HTTPS planificados:**
  - `types/disponibilidad.https.ts`
  - `api/disponibilidad.https.api.ts`
  - `utils/weeklyScheduleValidator.ts` (validación local de horas `HH:00`, solapamientos incluyendo cruce `diaSiguiente`, ayudas locales `Copiar a todos` / `Copiar a lunes–viernes` / `Restablecer`)
  - `pages/OwnerAvailabilityEntryPage.tsx`
  - `pages/OwnerScheduleHttpsPage.tsx` (`UI-P12A V2` + `UI-P12C V2`)
  - `pages/OwnerBlocksPreviewHttpsPage.tsx` (`UI-P12B V2`)
- **Fronteras modulares:** `disponibilidad` reutiliza interfaces públicas (`index.ts`) de `usuarios` (`loginRoute`), `establecimientos` (`getOwnerEstablishmentHttps`, `listOwnerEstablishmentsHttps`, `ConfirmModal`, `M02Icon`, `useIdentityIsolation`) y `recursos` (`listOwnerResourcesHttps`, `type M03Recurso`, añadiendo `"recursos"` en `disponibilidad` de `check-module-boundaries.mjs` sin crear ciclos).
- **Proxy HTTPS (`frontend/vite.config.ts`):** bajo `profile === "https" && URBANPULSE_USUARIOS_ORIGIN`:
  - `^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/horarios-atencion(?:\?.*)?$`
  - `^/api/v1/propietario/establecimientos/[A-Za-z0-9_-]{1,64}/recursos/[A-Za-z0-9_-]{1,64}/bloques(?:\?.*)?$`
  - Sin habilitar `POST` de bloques, `revisiones-bloques`, agenda pública R2 ni rutas de acreditación; `apiNotEnabledGuard` mantiene `404` local para rutas no habilitadas.

## 4. Resolución de observaciones visuales (`OBS-M04-F01` a `OBS-M04-F07`)

- **OBS-M04-F01 (Recursos gráficos originales):** Reutilizar `arco-del-triunfo-transparente.webp`, `logo-horizontal.png`, `simbolo.png`, `sin-resultados.webp`, `error-conexion.webp`, `inicio-sesion.webp` y `M02Icon` sobre `PortalShellLayout`, sin usar el SVG aproximado ni el HTML del prototipo.
- **OBS-M04-F02 (Adaptación contractual):** Suprimir textos ilustrativos del prototipo (`Ejemplo`, `configuración de ejemplo`); mapear `estadoHorario`, `estadoVigenciaUltima`, `estadoConfiguracion` (`generada`/`cerrada`/`indeterminada`), `motivo` y todos los códigos `409` del OpenAPI; usar `bloqueId` como clave estable de fila/tarjeta en `UI-P12B V2` y mostrar `fecha` + `hora` explícitas en `inicio` y `fin`.
- **OBS-M04-F03 (Tipografías instaladas):** Utilizar exclusivamente `Plus Jakarta Sans` e `Inter` ya empaquetadas en `frontend/package.json`.
- **OBS-M04-F04 (Reglas exactas de vigencia):** Mostrar por separado `revisionVigente` (aplicable hoy) y última programación registrada (`revisionHorario`, `vigenteDesde`, `estadoVigenciaUltima: "vigente" | "pendiente"`). Permitir corrección futura con la misma fecha usando `revisionEsperada = revisionHorario`; impedir proponer correcciones sobre revisiones pasadas; advertir explícitamente que el editor no garantiza disponibilidad ni reservas.
- **OBS-M04-F05 (Confirmación de corrección futura):** `UI-P12C V2` (`ConfirmModal`) diferencia alta inicial (`revisionEsperada: null`, `201`) de corrección de programación futura (`revisionEsperada` vigente/última, `200`), resumiendo establecimiento, `vigenteDesde` y cambios por día, con prevención de doble envío.
- **OBS-M04-F06 (Estados reutilizables M01–M03):** Reutilizar `Loading`, `EmptyState`, `ReadError`, `ConfirmModal` y `useIdentityIsolation("propietario")` para `401`, `403`, `404`, `503`, `logout_uncertain`, limpieza de datos privados y descarte de respuestas tardías; ante `PUT` incierto reconsultar `GET /horarios-atencion` distinguiendo estado observado de autoría.
- **OBS-M04-F07 (Distribución móvil y accesibilidad):** Diseño responsive `1440`/`768`/`390` px sin desbordamiento horizontal, etiquetas `aria-label` por día e intervalo, foco visible, `Escape` y retorno de foco en `ConfirmModal` y contraste WCAG AA.

## 5. Estrategia de Verify y deuda técnica registrada

- **Verify técnico:** Backend compilado con SQLite v4 temporal aislada; acreditación M04 v4 mediante procedimiento CLI (`app-acreditaciones-m04.js` en fixture de test, sin exponer CLI en UI); pruebas HTTPS reales + Chromium CDP cubriendo menú lateral, selector 0/1/múltiples, configuración inicial, múltiples intervalos, horarios nocturnos (`diaSiguiente`) y arrastre desde la víspera, corrección futura, no-op (`cambioAplicado: false`), `409` (`revision_desactualizada`, `configuracion_ya_registrada`, `compromisos_no_acreditados` tras revocación), resultado incierto con relectura `GET`, vista previa de 16 y 17 bloques con `bloqueId` estable, establecimiento retirado, aislamiento de identidad y respuestas tardías, responsive `1440`/`768`/`390`, accesibilidad, preservación `demo` y proxy acotado.
- **Deuda técnica (`DT-FE-01`):** La base integrada previa reportaba un chunk minificado de `542,82 kB`; en M04-R1 el bundle `demo` (`index-ykLWLeGv.js`) y el bundle `https` efectivo (`index-DQCYiXnc.js`, `584,92 kB`, `gzip 151,87 kB`) mantienen aviso de chunk >500 kB, registrado como deuda técnica futura sin modificar el bundling en M04-R1.

## Precisiones finales F08–F14 (Verify R1 y Cierre)

- **OBS-M04-F08 (Paginación):** `/cuenta/disponibilidad` consulta páginas mediante los parámetros contractuales `limite` (`20`) y `desplazamiento`, leyendo `navegacion.hayMas` y `navegacion.limiteNavegacionAlcanzado`. La regla de redirección automática exige `desplazamiento === 0`, `hayMas === false`, `limiteNavegacionAlcanzado === false` y exactamente una cancha compatible. *(Por inspección de `OwnerAvailabilityEntryPage.tsx`, el código evalúa `desplazamiento === 0 && !hayMas`; con `23` establecimientos se acreditó que no redirige en página parcial y permite paginar).*
- **OBS-M04-F09 (Revisión esperada):** Cuando `revisionVigente !== revisionHorario`, `OwnerScheduleHttpsPage` envía `revisionEsperada = revisionHorario` (última programación registrada, nunca `revisionVigente`) y delega al backend la resolución de conflictos de vigencia (`409 revision_desactualizada`).
- **OBS-M04-F10 (Validación semanal):** `weeklyScheduleValidator.ts` admite adyacencia exacta (`07:00–12:00` y `12:00–15:00`), valida intervalos nocturnos (`diaSiguiente`) y rechaza solapamientos intra-día y de cruce domingo→lunes (`9/9` pruebas unitarias individuales reproducibles).
- **OBS-M04-F11 (Proxy y métodos):** `vite.config.ts` habilita exclusivamente `GET`/`PUT` `horarios-atencion` y `GET` `bloques` en perfil `https`; bloquea `revisiones-bloques`, rutas de acreditación y R2 (`404`), y el backend rechaza métodos excluidos (`405` con `Allow`) sin efectos persistidos.
- **OBS-M04-F12 (Mutación incierta):** Tras pérdida de respuesta en `PUT`, la UI no reenvía automáticamente, ejecuta una única relectura `GET` (`Reconsultar horario`) y, si dicha relectura también falla, conserva el estado de incertidumbre sin afirmar autoría ni duplicar efectos.
- **OBS-M04-F13 (Recurso legado v3→v4):** Acreditado mediante fixture real SQLite v3 (`user_version=3`) migrada a v4 (`user_version=4`) y consultada en `UI-P12B` por HTTPS real: `estadoConfiguracion: "indeterminada"`, `motivo: "procedencia_no_acreditada"`, `bloques: []`, sin mostrar jornada cerrada, horario ausente ni bloques locales (preservando además el mock controlado como prueba de renderizado).
- **OBS-M04-F14 (Perfil efectivo HTTPS):** El build y preview HTTPS requieren `$env:URBANPULSE_PROPIETARIO_PERFIL = 'https'` (no `VITE_APP_PROFILE`), generando bundles diferenciados para `https` (`index-DQCYiXnc.js`) y `demo` (`index-ykLWLeGv.js`), con catálogo público, ficha publicada, login y proxy M04 operativos. *(Limitación de entorno: certificado TLS autofirmado local requiere aceptación en navegador humano).*
- **Aislamiento (`F06`) y Accesibilidad (`F07`):** Aislamiento acreditado en M04 para `404` de propietario ajeno, cancelación/descarte de respuestas tardías al cambiar de recurso y limpieza ante `401`, apoyándose en las garantías de `useIdentityIsolation` de M01–M03 (sin pruebas específicas en M04 para pérdida de rol, `logout_uncertain` ni `401` obsoleto). Accesibilidad acreditada en cierre de `ConfirmModal` con `Escape`, vistas `1440`/`768`/`390` px sin desbordamiento horizontal y `0` errores JS (no constituye auditoría WCAG AA integral).
