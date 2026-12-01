# Tasks

## 1. Contratos y proxy

- [x] 1.1 Verificar `GET /api/v1/demo/canchas/{recursoId}/agenda` en `http://127.0.0.1:30211/openapi.json` y ampliar el proxy de `frontend/vite.config.ts` con la ruta de agenda pública.
- [x] 1.2 Agregar tipos R3 (`CourtAgendaResponse`, cinco estados de bloque, `consultadaEn`, `referenciaTemporal`) en `frontend/src/api/contracts.ts` y `agendaPath` en `frontend/src/api/client.ts`.

## 2. UI-C03 y UI-C04

- [x] 2.1 Actualizar `frontend/src/pages/PlaceDetail.tsx` (UI-C03) para mostrar tarjetas individuales por recurso de cancha con capacidad/tarifa referenciales y botón `Ver disponibilidad`, retirando la agenda del final de la ficha.
- [x] 2.2 Registrar la ruta `/establecimientos/:establecimientoId/recursos/:recursoId` en `frontend/src/app/main.tsx` e implementar `frontend/src/pages/CourtAgenda.tsx` (UI-C04) con validación de pertenencia vía ficha, selector de fecha, tabla de 5 estados, leyenda visual, `Actualizar disponibilidad`, `consultadaEn`, bloques nocturnos y refresco periódico visible sin respuestas obsoletas.
- [x] 2.3 Reutilizar y ajustar estilos en `frontend/src/styles.css` para las tarjetas UI-C03, leyenda y tabla de 5 estados UI-C04 en escritorio y móvil, manteniendo `Continuar con la reserva` deshabilitado y sin enlace a `/solicitudes/nueva`.

## 3. Verificación

- [x] 3.1 Ejecutar `npm --prefix frontend run typecheck`, `npm --prefix frontend run build`, `openspec validate agenda-publica-cancha-ui-c03-c04 --strict --no-interactive` y `git diff --check`.
- [x] 3.2 Verificar en navegador (escritorio y móvil) contra `http://127.0.0.1:30211` los fixtures de `demo-rec-cancha-01-a` (`2026-12-10` cinco estados + nocturno, `2026-12-11` revisión vacía, `2026-12-12` indeterminada), selección de bloque libre, descarte de respuestas obsoletas y regresión P06–P12/catálogo.
