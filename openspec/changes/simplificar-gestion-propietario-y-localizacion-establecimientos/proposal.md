# Proposal

## Why

El [backlog UX03-GEO01](../../../Doc/05-planificacion/02-proyecto-final/BACKLOG-UX03-GEO01.md) registra aceptación parcial y OBS-ACE-01–06. El propietario necesita continuidad desde el alta hasta la habilitación y poder corregir contacto y ubicación sin perder las protecciones de compromisos.

## What Changes

- OBS-ACE-01/02/06 del backlog: enlazar alta simple y compuesta, fotos, semana, tarifas, declaración, pendientes y resultado real.
- OBS-ACE-03/04: contacto autorizado en publicación y editor de atención con excepciones por cancha.
- OBS-ACE-05: posición confirmada, corrección revisada, mapa opcional y navegación externa. **BREAKING**: ocultar pares históricos sin confirmación en lecturas públicas.
- Resolver explícitamente el límite D-12 para contacto y correcciones y el desfase de cinco frente a seis pasos. R1.1 ratificada para producción comercial, con decisión cartográfica actualizada el 14/12/2026 a Leaflet y Geoapify, apertura programada y compartir URL pública.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `consulta-reservas-gras` — UX-F07 del 14/12/2026. Navegación voluntaria desde el detalle con la ficha pública confirmada como contraste.

- `gestion-operativa-establecimientos` — consentimiento, edición, horario informativo fuera de gras y correcciones.
- `gestion-operativa-establecimientos-web` — secciones, guía, mapa y navegación.
- `gestion-operativa-recursos-web` — asistente y aplicación compartida.
- `gestion-operativa-disponibilidad` — acotación semanal por cancha bajo la autoridad existente.

## Impact

Base aprobada según [ADM01 y extensión E](../gestionar-administracion-y-autonomia-propietario/approval.md), [UX02](../perfeccionar-usabilidad-ux02/approval.md) y [ADR](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) 001/002/003/005/006/007/008/015. Se conservan HU06/RF08, HU07/RF09, HU11/RF15, HU12/RF17 y HU17/RF23 en su alcance acreditado. El mandato de 13/12/2026 autoriza la resolución administrativa. Ver [diseño](design.md) para conflictos, piloto SQLite, REST, consumidores, pruebas y migración candidata. No se reabren expedientes ni se adoptan tecnologías de producción. Quedan fuera INF01, ENT01, B6, RF13, Redis, GPS continuo, pagos reales y nuevas reservas. PC-01–12 y ADR-012 conservan su estado. Apply autorizado por mandato separado.
