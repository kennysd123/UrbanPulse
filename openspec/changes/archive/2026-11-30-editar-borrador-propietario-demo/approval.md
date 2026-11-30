# Revisión del change

- R1 autorizada por el mandato RF08 del 2026-11-30, America/Lima, con Apply y cierre condicionados al alcance y Verify.
- OpenSpec estricto conforme antes de Apply.

## Huellas SHA-256 de R1

- .openspec.yaml — 4fc0a5c3b9228bd9c5b1f2e271155536a96ee14296299e2371dea615497a02e2
- proposal.md — e0a280bbabfc66c9e5e5312096849b180c110e1ab9f0e7895414b5a821167887
- design.md — d818466c66f3085b10e85a75beaa5bc1385d2941639b006c9fe3252a016aebbe
- specs/edicion-privada-borrador-propietario-demo/spec.md — c6b00a502742b85e41d2138ff2d198bef9cff012c0ed1d2c1f37be6cfbef3d27
- specs/consulta-privada-borrador-propietario-demo/spec.md — 836a7717c0f8d4099531fc735429a2517831804421060acdb333c474ce713436
- specs/documentacion-api-demo/spec.md — 0dc848b706a1f9dbd120f4aec32ccd1818cbf6bdb5301b114b8bfef02561a4f7
- tasks.md — e345e9b4da2d27f4e239bbc115de4bed99f2f10a0767d3274b2b8f872cf99e99

## Verify consolidado

- TypeScript conforme con Node 24.22.3, npm 11.19.1 y TZ=UTC. Las 14 rutas de backend coincidieron byte a byte con la copia verificada.
- Cinco pruebas nuevas aprobadas. Suite focal 19/19. Backend 1252 aprobadas, cero fallos y cuatro omisiones históricas de Windows.
- E01–E03 acreditaron actualización parcial, null, preservación del vínculo, neutralidad del 404, precedencia, alcance y tipos de entrada. E04 intercaló en una segunda conexión cambios de elegibilidad, titularidad y estado tras autorizar el borrador. En HTTP, una FK diferida causó fallo de COMMIT y rollback de todos los cambios. H01 y H02 pasaron en la regresión del límite compartido.
- E05 se verificó con Swagger UI en Chrome. POST 201, listado y ficha 200, PATCH propio 200, GET posterior 200 con cambios persistidos, PATCH ajeno 404 y PATCH sin credencial 401. El catálogo 200 excluyó el borrador y su ficha pública devolvió 404. Las credenciales se revocaron y no aparecieron en fragmentos ni almacenamiento.
- OpenSpec estricto 14/14, check-sdd, huellas R1 y revisión Git conformes. N04 conserva su aviso histórico en otro change. PC-11 sigue abierto y RF08 parcial.
- La integración coordinada deberá revisar composición de la demo, despacho HTTP, OpenAPI, inicializador de Swagger, pruebas compartidas y README.
