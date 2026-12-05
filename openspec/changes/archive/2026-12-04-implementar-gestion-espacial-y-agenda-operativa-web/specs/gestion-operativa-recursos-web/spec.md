# Delta Spec: gestion-operativa-recursos-web (UI-P18 — Configuración espacial CF01)

## ADDED Requirements

### Requirement: Gestión web de configuración espacial y revisiones por establecimiento (`UI-P18`)
El frontend privado HTTPS del propietario (`modules/recursos`) SHALL exponer las rutas `/cuenta/espacio` y `/cuenta/establecimientos/:establecimientoId/espacio` bajo `PortalShellLayout` y carga diferida (`DT-FE-01`), consumiendo exclusivamente `GET` y `PUT /api/v1/propietario/establecimientos/{establecimientoId}/configuracion-espacial` con sesión HTTPS M01 y `Idempotency-Key`, distinguiendo `revision` aplicable de `revisionUltima`, `vigenteDesde`, `historial`, cobertura (`acreditada` | `indeterminada`), `altasUnidades` mediante alias locales resueltos a IDs estables por el servidor, y representando visualmente relaciones independientes, divisibles y mixtas como ayuda visual no autoritativa.

#### Scenario: Consulta y alta inicial o prospectiva con acreditación operativa y manejo de conflictos
- **WHEN** un propietario autorizado consulta o propone una configuración espacial (`revisionEsperada`, `vigenciaDesde`, `altasUnidades`, `asignaciones`)
- **THEN** la interfaz muestra por separado la revisión aplicable, la `revisionUltima`, el historial y la cobertura (`acreditada` o `indeterminada`)
- **AND** ante ausencia de acreditación o `409` (`compromisos_no_acreditados`, `vigencia_invalida`, `revision_desactualizada`, `establecimiento_retirado`, `modalidad_incompatible`) informa el código específico sin permitir autoacreditación, conservando la `Idempotency-Key` y DTO ante `503`/timeout y exigiendo relectura + nueva clave ante `revision_desactualizada`.
