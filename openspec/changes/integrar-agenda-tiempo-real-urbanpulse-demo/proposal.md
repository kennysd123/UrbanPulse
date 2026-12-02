# Proposal: integrar-agenda-tiempo-real-urbanpulse-demo

## Why

Los incrementos cerrados de frontend (`codex/frontend-agenda-tiempo-real`, `32428732abbe616643152c499b63b0a0dc086647`) y backend (`codex/agenda-tiempo-real`, `b79f9c72f28f6c1ceb22471716b9484394e5a69c`) ya sincronizaron sus capacidades OpenSpec (`actualizar-agenda-publica-ui-c04-tiempo-real` y `notificacion-tiempo-real-agenda-cancha`). Se requiere un change de integración técnica para registrar el merge controlado (`e410940c70e5e8dd835bf255d966bc6ce645879c`), el alcance de **Verify integrado**, la propuesta de actualización reproducible de `README.md` / `backend/README.md` y el eventual inventario de pruebas adicionales antes de su aprobación.

## What Changes

1. **Integración técnica (merge):** Merge `--no-ff` en `integration/urbanpulse-tiempo-real` (`e410940c70e5e8dd835bf255d966bc6ce645879c`) con `32428732abbe616643152c499b63b0a0dc086647` como primer padre y `b79f9c72f28f6c1ceb22471716b9484394e5a69c` como segundo padre.
2. **Verify integrado (`skip_specs: true`):**
   - Compilación conjunta (`npm ci`, `tsc`, frontend `typecheck`/`build`, OpenSpec strict global).
   - Verificaciones backend pendientes: (A) fallo posterior al commit con `POST RF09-D` real; (B) límites operativos dinámicos (`30/10s`, `4096` B, `100` conexiones, rechazo de origen, limpieza de salas).
   - Demo funcional integrada en entorno aislado (`5187` → `30232`) y smoke test E2E real (P12 → `POST RF09-D` → `agenda.cambiada` → `GET R3` → actualización visual sin recarga).
3. **Propuesta documental (pendiente de aprobación antes de Apply/staging):**
   - Actualizar `README.md` y `backend/README.md` con guía reproducible desde GitHub, versiones Node/npm, compilación, SQLite sintética, variables de entorno (`URBANPULSE_AGENDA_TIEMPO_REAL=1`, `URBANPULSE_WS_ORIGENES`), credenciales temporales, enlaces P12/UI-C04, corrección de la descripción de P12 (ahora con editor y POST RF09-D, no exclusivamente lectura) y limitaciones funcionales.

## Non-Goals

- **No** duplicar specs de `notificacion-tiempo-real-agenda-cancha` ni `actualizar-agenda-publica-ui-c04-tiempo-real`.
- **No** implementar reservas ni pagos, ni cerrar `PC-05` o `RF13`, ni añadir Outbox.
- **No** ejecutar Sync, Archive, commit de remediaciones/docs ni push sin autorización explícita.
