# Revisión del change

- Estado metodológico — R1 implementada y Verify conforme dentro del alcance autorizado.
- Evidencia humana — mandato RF08 recibido el 2026-11-30, America/Lima. Autoriza Apply directo, Verify, staging, commits, Sync, Archive y push de la rama independiente condicionados a los criterios de aceptación.
- Validación — OpenSpec estricto conforme antes de Apply.
- Verify — conforme. Sincronización, archivo y publicación sujetos al cierre Git previsto en el mandato.

## Huellas SHA-256 de R1 antes de Apply

- .openspec.yaml — 4fc0a5c3b9228bd9c5b1f2e271155536a96ee14296299e2371dea615497a02e2
- proposal.md — 02d58cf1d3300257f81f267e7e8de38a1ccd3eb8736efc35bdc151676a762d08
- design.md — bba5d8870d829524d2a9a407d28349f72908ea55a08e41b8d20d263f9b2e5540
- specs/listado-privado-borradores-propietario-demo/spec.md — a11ac69a44e9b7c4db29910484b9b3bf56f198e44e4c111f34e17d7d7e537605
- specs/documentacion-api-demo/spec.md — 0071e5fbfda0e250193da48fd8cba459770f4c7c3a665be49f065d88f182e728
- tasks.md — b8ab3d7b5089451682ec04e7fbdea4c4edd98b0c8305f634168865024f8066e8

## Verify consolidado

- Node 24.22.3, npm 11.19.1 y TZ=UTC. Instalación offline desde el lockfile y compilación TypeScript conformes. Las 12 rutas de backend coinciden byte a byte con las de la copia verificada.
- L01–L06. Seis pruebas HTTP nuevas aprobadas con SQLite sintético. Dos principales distintos recuperaron sus propios borradores. Se verificaron colección vacía, filtro previo a LIMIT/OFFSET, proyección, precedencia de autorización, 503 ante fallo, contrato OpenAPI y variante pública.
- Suite completa con 1243 pruebas aprobadas, cero fallos y cuatro omisiones históricas de Windows.
- Swagger UI local en Chrome. POST 201 y GET privado 200 con el mismo bearer devolvieron el mismo borrador. GET público 200 lo excluyó. GET privado devolvió 400 con decimal no canónico, 401 con desafío sin bearer y 403 con rol cliente. El bearer no apareció en fragmentos, DOM de respuesta ni almacenamiento del navegador. Credenciales revocadas al finalizar.
- OpenSpec estricto y check-sdd conformes. El aviso histórico N04 pertenece a otro change. Revisión de diferencial, huellas originales R1 e inventario Git conformes. Las marcas de tareas documentan ejecución.
- Para la futura integración, reconciliar tsconfig, composición de demo, despachador HTTP, OpenAPI y README con cambios paralelos en esas superficies. PC-11 sigue abierto.
