# Delta Spec: gestion-operativa-disponibilidad-web (UI-P16 — Agenda operativa CF01)

## ADDED Requirements

### Requirement: Gestión web de agenda operativa y ocupaciones privadas (`UI-P16`)
El frontend privado HTTPS del propietario (`modules/disponibilidad`) SHALL exponer las rutas `/cuenta/ocupaciones` y `/cuenta/establecimientos/:establecimientoId/ocupaciones` bajo `PortalShellLayout` y carga diferida (`DT-FE-01`), consumiendo exclusivamente `GET /ocupaciones`, `POST /ocupaciones`, `PATCH /ocupaciones/{ocupacionId}` y `POST /ocupaciones/{ocupacionId}/revocacion` bajo `/api/v1/propietario/establecimientos/{establecimientoId}` con precisión de segundos en `America/Lima`, filtros por recurso/tipo/periodo, paginación por cursor, distinción explícita de `esRevisionActual` frente al historial, `cobertura` (`acreditada` | `indeterminada`), corrección prospectiva y revocación con motivo, sin confundir compromisos externos con reservas confirmadas ni presentar una lista vacía como disponibilidad libre.

#### Scenario: Alta, corrección, revocación y vista multicancha con idempotencia y aislamiento de contexto
- **WHEN** un propietario consulta ocupaciones (o la vista multicancha opcional respaldada únicamente por datos reales de `GET /configuracion-espacial` y `GET /ocupaciones`) y ejecuta un alta, corrección prospectiva o revocación
- **THEN** la interfaz envía `Idempotency-Key` y `Origin`, conserva la clave y el DTO ante `503`/timeout para reintento explícito, exige relectura + nueva clave ante `409 revision_desactualizada`, descarta datos si cambia el establecimiento o la sesión (`useIdentityIsolation`), y no declara incompatibilidades ni disponibilidad libre cuando la cobertura es `indeterminada`.
