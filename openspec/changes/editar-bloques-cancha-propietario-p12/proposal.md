# Proposal

## Why

El calendario del propietario P12 actualmente opera en solo lectura (`RF09-C`). El backend integrado ya publica el contrato piloto `RF09-D` (`POST /api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/revisiones-bloques`), por lo que corresponde ampliar P12 para permitir al propietario autorizado editar el conjunto completo de bloques horarios de una cancha elegible desde la web demo.

## What Changes

- Ampliar la vista P12 existente (`OwnerCalendar.tsx`) conservando la selección de establecimiento y cancha, selector de fecha, horarios comerciales, configuración vigente, identificador de revisión (`revisionConfiguracion`) y referencia temporal `America/Lima`.
- Incorporar modo de edición de bloques (`Editar bloques`, editar hora de inicio, editar fecha y hora de fin, agregar/retirar bloques con duración variable e identificación de bloques nocturnos, resumen de cambios, advertencia de cambios sin guardar, confirmación antes de enviar, `Guardar nueva revisión` y `Cancelar edición`).
- Validar en frontend la coherencia estructural civil (`America/Lima`) sin convertir a UTC ni imponer límites arbitrarios, y manejar respuestas `201`, `200` (`cambioAplicado: false`), `409` (`revision_desactualizada` con comparación entre configuración nueva y borrador, `compromiso_pertinente`, `cobertura_insuficiente`, etc.), `503`/timeout, `401`, `403` y `404`.
- Ampliar explícitamente el proxy Vite con `/revisiones-bloques` y aplicar dos ajustes visuales menores detectados en Verify (`UI-OBS-01`: recorte derecho de `#owner-access` a `1280×800`; `UI-OBS-02`: ajuste de línea en badges `Activo`, `Inactivo` y `Revisión`).

## Capabilities

### New Capabilities

- `editar-bloques-cancha-propietario-p12` — Editor web de revisiones completas de bloques horarios de cancha para el propietario autorizado sobre `RF09-D`, integrado en el calendario P12.

### Modified Capabilities

- Ninguna (se conservan `panel-operativo-propietario-web-demo`, `agenda-publica-cancha-ui-c03-c04`, `backend/`, `UI-C04` y la entrega académica `5180/30218` sin alteraciones).

## Impact

- **Rama base y destino:** desde `integration/urbanpulse-expansion-funcional` (`49035b3f29c8702d12a6e097d0745a31104932e6`) hacia `codex/frontend-editor-bloques-p12`.
- **Archivos previstos:** `frontend/vite.config.ts`, `frontend/src/api/owner.ts`, `frontend/src/pages/OwnerPanel.tsx`, `frontend/src/pages/OwnerCalendar.tsx` (más componentes auxiliares si reducen complejidad), `frontend/src/pages/owner.css`.
- **Entorno futuro de pruebas Apply:** frontend independiente en `5181` conectado a backend y SQLite sintética independientes (preservando `5180 → 30218`).
