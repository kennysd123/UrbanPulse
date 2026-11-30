# Revisión del change

- R1 autorizada por el mandato RF08 recibido el 2026-11-30, America/Lima. El permiso cubre Apply y cierre condicionados al alcance y Verify.
- OpenSpec estricto conforme antes de Apply.

## Huellas SHA-256 de R1

- .openspec.yaml — 4fc0a5c3b9228bd9c5b1f2e271155536a96ee14296299e2371dea615497a02e2
- proposal.md — dcff457dcacf8c554187ffc3b9bc3bcae11f2017b5a3c0900d1ddfb50bb639cb
- design.md — 6e0ba6abe1503a325953b202c415cf23685d69b5db2bcb98cb7c1bc5678cc76c
- specs/consulta-privada-borrador-propietario-demo/spec.md — e3f31095347d64c873c04d53490c3c0885c861898addabcf2ca8aa59635e8ca9
- specs/documentacion-api-demo/spec.md — 25b7691caf1fdef2292bdbe963a0c671b8d1ee49d3a37a21d84d6a7a5194aa78
- tasks.md — f1eb12fa9e198048c2fb6eed71b4a008feb13ffd98de78f59106a8c6169440b7

## Verify consolidado

- Node 24.22.3, npm 11.19.1, TZ=UTC y TypeScript conforme con el lockfile existente. Las nueve rutas de backend verificadas coinciden byte a byte con el checkout.
- Cuatro pruebas HTTP nuevas aprobadas y dos casos previos ampliados. La suite focal pasó 10 de 10 y la regresión pasó 1247 pruebas, con cero fallos y cuatro omisiones históricas de Windows.
- F01 pasó con SQLite en modo query_only para el GET. F02 confirmó neutralidad de estado, cuerpo y cabeceras para ajeno, inexistente, publicado, retirado y sin vínculo, con dos propietarios sintéticos. F03 y F04 acreditaron precedencia, métodos, errores saneados y 503.
- F05 comprobó en Swagger UI con Chrome POST 201, colección 200, ficha propia 200, ficha con otro propietario 404, credencial ausente 401 y ficha pública 404. La interfaz ocultó los fragmentos privados y mantuvo el bearer fuera del almacenamiento. Las credenciales se revocaron.
- OpenSpec validó 13 de 13 elementos, check-sdd y diff --check conformes. El aviso N04 preexiste en otro change. Las huellas R1 se cotejaron antes de marcar tareas. PC-11 sigue abierto.
- Reconciliar en una integración posterior el despachador HTTP, OpenAPI y README si existen cambios paralelos.
