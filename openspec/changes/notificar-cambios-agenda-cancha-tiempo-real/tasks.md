# Tasks: notificar-cambios-agenda-cancha-tiempo-real

> **Aprobación registrada:** Aprobado con observaciones `RT-OBS-01`–`RT-OBS-05` para adopción de ADR-013 en piloto y Apply backend condicionado (`approval.md`). `frontend/` queda fuera del alcance de este Apply.

## 1. Preparación y entorno aislado

- [x] 1.1 Verificar disponibilidad del puerto backend `30221` y preparar una base SQLite sintética independiente mediante `sembrar-entorno-funcional-demo.ts` (sin tocar `30218` ni `30222` ni sus SQLite activas).
- [x] 1.2 Instalar `socket.io` (`^4.8.4`) y `socket.io-client` (`^4.8.4`, devDependency para pruebas reales de transporte) en `backend/` sin modificar `frontend/`.

## 2. Implementación backend en Clean Architecture

- [x] 2.1 Crear `backend/src/disponibilidad/aplicacion/puerto-notificacion-agenda-publica.ts` sin importar `socket.io` ni detalles de transporte.
- [x] 2.2 Implementar `backend/src/disponibilidad/infraestructura/servidor-socket-agenda-publica.ts` adjunto al `http.Server` existente, habilitado solo con `URBANPULSE_AGENDA_TIEMPO_REAL=1`, con elegibilidad pública neutral (`RT-OBS-01`), ACK obligatorio e idempotente (`RT-OBS-02`), límite de 10 suscripciones, control de frecuencia, tamaño máximo de mensaje (`4096` B), límite de conexiones (`100`), orígenes permitidos y limpieza al desconectar (`RT-OBS-04`).
- [x] 2.3 Implementar `backend/src/disponibilidad/infraestructura/adaptador-socket-agenda-publica.ts` emitiendo `agenda.cambiada` con `{ eventoId, recursoId, fechas }` saneado y manejo seguro de fallos post-commit.
- [x] 2.4 Integrar el ciclo de vida de `ServidorSocketAgendaPublica` en `ServidorDemoSolicitudesHttp` (`iniciar` / `detener`) y componer el adaptador en `app-demo-establecimientos.ts`.
- [x] 2.5 Conectar la notificación post-commit en `ControladorRevisionBloquesPiloto` únicamente cuando `resultado.estado === "guardada" && resultado.dato.cambioAplicado === true`, derivando `fechas` según la proyección `fecha_inicio` de R3 (incluyendo bloques nocturnos) y preservando `201` aunque falle la emisión.

## 3. Verificación funcional, contratos y medición backend

- [x] 3.1 Escribir pruebas en `backend/test/integracion/notificacion-tiempo-real-agenda.test.ts` cubriendo elegibilidad pública, inexistente, no pública, payload inválido, límite, duplicada, desuscripción, ACK, aislamiento entre salas, disconnect, perfil deshabilitado, post-commit, `cambioAplicado: false`, `409`, bloques nocturnos, fallo del adaptador post-commit, recuperación vía `GET R3`, reconexión y cierre limpio.
- [x] 3.2 Ejecutar compilación TypeScript (`npx tsc -p tsconfig.json`), suite backend (`npm test`: 1748 pass, 4 skipped preexistentes, 0 fail) y verificar independencia de Clean Architecture (`dominio/` y `aplicacion/` sin `socket.io`).
- [x] 3.3 Ejecutar medición experimental backend de `30` mutaciones sintéticas exitosas en entorno aislado (`30221`), registrando `t_commit`, `t_emit`, `t_recv` y `t_get_end` (`p95 = 14.543 ms` desde commit a `t_get_end`; `0` perdidos, `0` errores; medición E2E hasta `t_dom` queda para UI-C04 conforme a `RT-OBS-05`).

## 4. Cierre de Verify backend, documentación y handoff

- [x] 4.1 Actualizar `backend/README.md` con las instrucciones del entorno aislado `30221` y `URBANPULSE_AGENDA_TIEMPO_REAL=1`, y validar `openspec validate notificar-cambios-agenda-cancha-tiempo-real --strict --no-interactive`.
- [x] 4.2 Entregar handoff definitivo para **Antigravity 01** con URL/path, perfil, versiones, eventos, ACK, códigos de error, límites, privacidad, reconexión, polling de respaldo (30 s), reconsulta en vuelo, proxy de mismo origen, recursos/fechas de SQLite y protocolo E2E futuro.
