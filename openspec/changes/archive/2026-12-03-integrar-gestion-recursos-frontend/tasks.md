# Tasks: integrar-gestion-recursos-frontend

## 1. Consulta (UI-P06 V2, UI-P09 lectura y contrato HTTPS)

- [x] 1.1 Crear `frontend/src/modules/recursos/types/recurso.https.ts` con los DTOs cerrados (`M03Recurso`, `M03ListadoRecursos`, `M03AltaRecurso`, `M03EdicionRecurso`, `M03RespuestaActividad`, `M03TarifaReferencial`), mapeo estricto de modalidades (`gras_sintetico`, `karaoke_box`, `salon`, `recreo`) y criterios (`por_hora`, `por_evento`, `por_persona`) y conversión exacta cadena decimal → `montoCentimos` entero.
- [x] 1.2 Crear `frontend/src/modules/recursos/api/recursos.https.api.ts` consumiendo las 6 operaciones REST M03 con `AbortSignal`, manejo de errores cerrados (`400`, `401`, `403`, `404`, `409`, `413`, `415`, `503`) y rutas SPA `/cuenta/establecimientos/:establecimientoId/recursos/**`.
- [x] 1.3 Implementar `OwnerResourcesHttpsListPage.tsx` (`UI-P06 V2`) con `PortalShellLayout`, banner Arco del Triunfo, selector de establecimiento autorizado M02 (sin fan-out), tabla escritorio + tarjetas móvil, paginación contractual, filtros locales explícitamente etiquetados y conteos totales condicionados a colección completa (`desplazamiento === 0 && !hayMas`).
- [x] 1.4 Enlazar acceso a recursos desde las pantallas de propietario de Establecimientos (`OwnerHttpsListPage.tsx` / `OwnerHttpsDetailPage.tsx`) e incorporar acceso permanente `Recursos` en el menú lateral HTTPS (`/cuenta/recursos` con `OwnerResourcesEntryPage.tsx`) sin violar fronteras modulares (`check:boundaries`).

## 2. Alta y edición (UI-P07 V2 y UI-P08 V2)

- [x] 2.1 Implementar `OwnerResourceHttpsFormPage.tsx` en modo `create` (`UI-P07 V2`) con establecimiento y modalidad derivada en solo lectura, estado inicial `Inactivo`, validación exacta de `nombre`, `capacidadReferencial` opcional y `tarifaReferencial` opcional (sin imagen ni campos protegidos), bloqueo en `retirado` y prevención de doble envío en `POST` incierto.
- [x] 2.2 Implementar modo `edit` (`UI-P08 V2`) en `OwnerResourceHttpsFormPage.tsx` con establecimiento, modalidad y actividad en solo lectura, `PATCH` mínimo (omisión de sin cambios, `null` para limpiar opcionales, bloqueo de `PATCH` vacío), diálogo `Cambios sin guardar`, preservación de datos ante error y relectura `GET` ante mutación incierta.

## 3. Actividad (UI-P09 V2)

- [x] 3.1 Implementar `OwnerResourceHttpsDetailPage.tsx` (`UI-P09 V2`) normalizado a `PortalShellLayout` y Branding V1 (sin galería, descripción larga, eliminar ni enlaces a módulos pendientes), mostrando atributos acreditados, enlace a edición y estado de establecimiento retirado.
- [x] 3.2 Implementar activación explícita (`ConfirmModal` con advertencia obligatoria de irreversibilidad en R1 y ausencia de garantía de disponibilidad, gestión y retorno de foco) y desactivación conservadora restringida en activos con explicación accesible y manejo defensivo de `409 compromisos_no_acreditados`, más relectura `GET` tras resultado incierto.

## 4. Aislamiento, pruebas y cierre

- [x] 4.1 Actualizar `frontend/vite.config.ts` habilitando exclusivamente las 6 operaciones M03 bajo `profile === "https"` (sin capturar `horarios-atencion`, `bloques`, `revisiones-bloques` ni M04), actualizar `frontend/src/app/App.tsx` con las 4 rutas SPA antes de rutas dinámicas M02 y preservar `frontend/src/modules/recursos/index.ts` y perfil `demo`.
- [x] 4.2 Ejecutar verificaciones estáticas (`typecheck`, `check:boundaries`, `build` HTTPS y `build` demo) y pruebas integradas en navegador real (`1440`, `768`, `390` px) cubriendo inventario, paginación, filtros locales, alta/edición, activación, `409 compromisos_no_acreditados`, establecimiento retirado, aislamiento entre propietarios, cambio de rol, `logout_uncertain`, accesibilidad/foco y preservación M01/M02.
- [x] 4.3 Generar evidencias visuales, matriz de escenarios `resultado-verify-m03-frontend.json` y actualizar documentación de cierre tras aprobación humana.
