# Proposal

## Why

La auditoría DEVOPS-F01 aceptada encontró avisos en las cadenas del cliente Socket.IO y de cobertura. Se requiere una remediación compatible y reproducible que preserve `ws@8.23.1` del servidor, pruebe la compatibilidad funcional y compare cobertura antes/después bajo un entorno idéntico, sin convertir una excepción en remediación ni autorización de despliegue.

## What Changes

- Separar la evidencia histórica A (Node `24.14.0`/npm `11.9.0`), el baseline B previo a remediación y la medición C posterior. B→C usará el mismo Linux aislado (Ubuntu 24.04), Node `24.22.3` y npm `11.19.1`; no se ejecutarán mediciones durante Propose.
- Distinguir remediación efectiva (el aviso ya no está en la resolución auditada) de aceptación condicionada por excepción temporal; esta última conserva el hallazgo y no autoriza despliegue.
- Exigir un dossier y aprobación humana específica antes de ensayar overrides fuera de los rangos declarados, y aceptación humana posterior de sus resultados.
- Separar la regresión del cliente/servidor Socket.IO y agenda en tiempo real de las pruebas de HTTPS, autenticación y autorización de sus composiciones existentes.
- Acreditar individualmente los cuatro SEC-02 dentro de la única ejecución necesaria de la suite completa con cobertura en Linux. Reutilizar evidencia solo si SHA, lockfiles, entorno y resultado completo coinciden; no volver a ejecutar los casos por separado.
- Mantener las alternativas de resolución compatibles y preservar la instancia corregida del servidor Socket.IO.

No ejecutar `npm install`, `npm update`, `npm audit fix`, `npm audit fix --force`, mediciones de cobertura ni pruebas durante Propose. No modificar código ni manifiestos/lockfiles funcionales.

## Capabilities

### New Capabilities

- `dependency-security`: resolución verificable y compatible de dependencias vulnerables, evidencia de regresión comparable y excepciones controladas.

### Modified Capabilities

Ninguna. No se modifican las capacidades funcionales de UrbanPulse.

## Impact

- Futuros candidatos de Apply: `backend/package.json`, `backend/package-lock.json`, `frontend/package.json` y `frontend/package-lock.json`. Esta revisión solo modifica artefactos de planificación.
- Versiones del lockfile base: cliente backend/frontend `socket.io-client@4.8.4` → `engine.io-client@6.6.8` → `ws@8.21.3`; servidor backend `socket.io@4.8.4` → `engine.io@6.6.13` → `ws@8.23.1`; cobertura backend `c8@12.0.0` → `test-exclude@8.0.0` → `glob@13.0.7`/`minimatch@10.2.6`.
- Avisos aceptados en DEVOPS-F01: `GHSA-37g9-w4hg-h9qr` / `CVE-2026-140009` para `ws`; `GHSA-qxr8-q827-836c`, `GHSA-g3hv-75wg-m249` y `GHSA-c859-jr93-m5j4` para la cadena de cobertura.
- La presencia de `ws` en el lockfile frontend no prueba inclusión en el bundle de navegador ni explotación efectiva; la auditoría previa aceptada lo encontró fuera del bundle.
- No cambia API, OpenAPI, reservas, pagos ni perfiles DEMO. No selecciona motor SQLite ni versión global de esquema.
