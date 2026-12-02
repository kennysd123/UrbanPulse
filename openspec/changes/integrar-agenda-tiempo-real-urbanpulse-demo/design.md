# Design: integrar-agenda-tiempo-real-urbanpulse-demo

## 1. Arquitectura integrada y puertos de verificación

- **Rama integrada:** `integration/urbanpulse-tiempo-real` (`e410940c70e5e8dd835bf255d966bc6ce645879c`).
- **Entorno de verificación aislado:** Frontend `http://127.0.0.1:5187` → Backend `http://127.0.0.1:30232` con SQLite sintética independiente (`%TEMP%/UrbanPulse-Integracion-TiempoReal/integrada-rt.sqlite`), preservando `5180/30218`, `5181/30222`, `30221` y `5186/30231`.
- **Configuración de orígenes permitidos:** `URBANPULSE_WS_ORIGENES="http://127.0.0.1:5187,http://localhost:5187"`.

## 2. Alcance de Verify integrado

1. **Compilación conjunta:** `npm --prefix backend ci`, `npm --prefix frontend ci`, `tsc` backend, `typecheck` + `build` frontend, `openspec validate --all --strict --no-interactive`, `git diff --check`.
2. **Pruebas backend pendientes:**
   - **A. Fallo posterior al commit:** `POST RF09-D` real con `AdaptadorSocketAgendaPublica` lanzando error tras `COMMIT` SQLite → verifica HTTP `201`, nueva revisión persistida y `GET R3` devolviendo la revisión vigente.
   - **B. Límites operativos dinámicos:** En instancia aislada, probar dinámicamente: `30` solicitudes / `10 s` (la 31.ª devuelve `frecuencia_excedida`), mensaje `> 4096` bytes rechazado/desconectado, `100` conexiones simultáneas (la 101.ª rechazada), origen no permitido rechazado, y limpieza de conexiones/salas al desconectar.
3. **Smoke test integrado en navegador (`5187 → 30232`):**
   - Portal, catálogo, ficha UI-C03, agenda UI-C04, panel propietario, editor P12, Swagger/OpenAPI, suscripción Socket.IO con ACK, mutación real en P12, recepción de `agenda.cambiada`, `GET R3` automático y actualización visual sin recarga.
4. **Evidencia experimental conservada:**
   - `30/30` mutaciones nominales (`p50 = 138 ms`, `p95 = 266 ms`, `p99 = 288 ms` desde inicio `POST` hasta DOM con `Date.now()` compartido en Windows, sin instrumentación directa de `COMMIT` SQLite).

## 3. Propuesta de actualización documental (pendiente de aprobación)

Archivos propuestos para modificar en una fase posterior autorizada:
- `README.md` (raíz): guía reproducible completa desde GitHub (Node/npm, build, SQLite, variables, Socket.IO, orígenes, credenciales, enlaces P12/UI-C04, corrección de P12 como editor operativo con POST RF09-D, limitaciones).
- `backend/README.md`: enlace/sincronización con la descripción corregida de P12 y entorno integrado `5187/30232`.
- Archivo de prueba adicional propuesto (si se autoriza su incorporación al repo): pruebas integradas de fallo post-commit y límites operativos dinámicos.
