# API de demostración — Swagger UI

Desde PowerShell en esta carpeta, con las versiones Node/npm declaradas en `package.json`:

```powershell
npm ci --ignore-scripts
npx tsc -p tsconfig.json
$env:URBANPULSE_SQLITE_PATH = Join-Path $env:TEMP 'urbanpulse-demo-swagger.db'
$env:URBANPULSE_PUERTO = '3000'
node dist/src/app-demo.js
```

La ruta SQLite debe ser absoluta, con directorio padre existente y fuera de todo el checkout. Puede apuntar a una base local de demostración ya existente. El servidor imprime la ruta usada; no cambie su configuración si necesita conservar esa misma base entre sesiones. Detener con Ctrl+C.

Abrir [Swagger UI](http://127.0.0.1:3000/docs) (también `/docs/`). La especificación está en [OpenAPI JSON](http://127.0.0.1:3000/openapi.json). Si cambia `URBANPULSE_PUERTO`, use ese puerto en las URLs. Se escucha exclusivamente en `127.0.0.1`.

## Probar los endpoints

1. Expandir POST `/api/v1/solicitudes-evento`, pulsar **Try it out**, seleccionar un ejemplo y asignar un `solicitudId` nuevo. Pulsar **Execute**. El 201 registra datos reales en la base local; repetir el identificador produce 409.
2. Expandir GET `/api/v1/solicitudes-evento/{solicitudId}`, pulsar **Try it out**, introducir ese identificador y **Execute**. Debe responder 200; un identificador inexistente responde 404.

Los ejemplos incluyen fechas y horas civiles como objetos, con una variante sin horario. Registrar una solicitud no confirma una reserva ni procesa pagos. La documentación describe únicamente los contratos existentes de esta demo; no acredita el stack definitivo ni nuevas funcionalidades de UrbanPulse. El GET solo aparece cuando el servidor recibe un puerto de lectura; `app-demo.ts` configura ambos puertos.

Swagger UI usa `swagger-ui-dist` 5.35.0 con JS/CSS servidos localmente; no necesita CDN ni validador remoto durante su uso. La instalación inicial requiere acceso a npm o una caché completa. El servidor solo expone los recursos documentales permitidos.

Esta guía corresponde a `app-demo.ts`. La demo de colección en desarrollo tiene su entrada independiente y no forma parte de esta integración.

## Verificaciones

```powershell
npx tsc -p tsconfig.json
$env:TZ = 'UTC'
$pruebas = Get-ChildItem dist/test -Recurse -Filter '*.test.js' | Select-Object -ExpandProperty FullName
node --test $pruebas
```

Las pruebas documentales usan SQLite en memoria y un puerto local asignado automáticamente. No utilizan su base de demostración. La suite temporal preexistente exige `TZ=UTC` en el proceso de pruebas; esto no cambia la referencia funcional America/Lima del dominio.
