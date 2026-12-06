# Entornos independientes · propuesta de ejecución

HEAD de referencia `1e44a0973d2787f4e211e03f569868660ff8b4d8`; tree `75df898009bbcd8ecb7159c071a8718a771bd588`.

| Carril | Rama | Checkout | Backend/web |
|---|---|---|---|
| A1 | claude/sprint03-incremento-a-a1 | D:\UrbanPulse-Worktrees\Sprint03-A1 | 3461/5191 |
| A2 | antigravity/sprint03-incremento-a-a2 | D:\UrbanPulse-Worktrees\Sprint03-A2 | 3462/5192 |
| A3 | codex/sprint03-incremento-a-a3-m08 | D:\UNSCH\Arquitectura de sotfware\Proyecto final\UrbanPulse-Codex-A3 | 3463/5193 |
| A4 | integration/urbanpulse-funcional | D:\UNSCH\Arquitectura de sotfware\Proyecto final\UrbanPulse | 3464/5194 |

Raíz de ejecución futura `D:\UrbanPulse-Worktrees\_runtime\A1` (sustituir el sufijo por A2, A3 o A4). Subdirectorios por carril: `db` (SQLite y sus WAL/SHM), `fixtures`, `obs01`, `logs`, `tmp`, `coverage`, `artifacts`, `evidence`, `npm-cache`, `validation` y `tls`. Base absoluta `db\piloto.sqlite` dentro de esa raíz. Configurar solo por proceso `URBANPULSE_USUARIOS_SQLITE`, `URBANPULSE_USUARIOS_PUERTO`, `URBANPULSE_USUARIOS_ORIGEN`, `URBANPULSE_USUARIOS_ORIGIN` para el proxy web, las rutas TLS locales, `npm_config_cache`, TEMP/TMP y `URBANPULSE_EVIDENCE_DIR`. Ejecutar validadores y material temporal en D:. Mantener build/test output bajo el carril. Vite localhost con puerto estricto propio; perfiles de navegador separados por sesión. Revalidar puertos con netstat o Get-NetTCPConnection antes de iniciar. No usar la base operativa, su WAL o sus acreditaciones.

Estas rutas de ejecución se documentan como propuesta. La preparación de worktrees no crea bases, fixtures ni certificados, no arranca servicios y no modifica configuración global.
