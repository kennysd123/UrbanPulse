# Tasks

## 1. Puerta común de Apply · F04

- [x] 1.1 Obtener aprobación humana de la revisión y manifiesto exactos y autorización de Apply. Cotejar SHA, árbol, cuatro blobs SEC01, ramas y rutas exclusivas. Registrar interfaces y handoffs de entrega sin duplicar el expediente.

## 2. F05 · SQLite v5

- [x] 2.1 Entregar apertura estricta, verificación de montaje, identidad y procedencia, señal de lectura acotada para F09-A y pruebas de variantes inválidas. Reutilizar el coordinador sin alterar su contrato.
- [x] 2.2 Entregar siembra sintética explícita, respaldo verificable y restauración separada. Probar repetición, interrupción, base ajena y respaldo alterado, con un registro identificable posterior a la siembra.

## 3. F09-A · Observabilidad

- [x] 3.1 Entregar salud, fragmento OpenAPI y pruebas 200/503/200, métodos, parámetros y cabeceras. Consumir la señal del contrato F05.
- [x] 3.2 Entregar logs saneados con códigos controlados, probar canales, transiciones y ausencia de valores centinela. F04 conecta arranque y señales de apagado en el proceso.

## 4. F04 · Composición e integración

- [x] 4.1 Integrar entrada HTTP explícita, lectura M02/M04, SQLite y observabilidad. Probar lista permitida en backend, ausencia de mutación HTTP, fallos de arranque y apagado único. Compilar la DEMO en destino separado y comprobar que la huella de composición CF01/M04 del build histórico coincide con la base.
- [x] 4.2 Integrar build del frontend, navegación pública, entrega estática y fallback restringido. Probar navegación, recarga, errores de API y que la UI funciona sin Swagger ni acciones excluidas.
- [x] 4.3 Componer OpenAPI de cuatro GET y cotejar respuestas observadas, cabeceras y exclusiones. Reservar el documento para revisión fuera de la publicación pública.

## 5. F03 · Imagen y configuración candidata

- [x] 5.1 Entregar Dockerfile multistage, contexto mínimo, UID/GID no root, paquetes protegidos, imagen base verificable y sonda.
- [x] 5.2 Entregar configuración Fly.io candidata y guía operativa local, con una instancia, volumen, HTTPS en el proxy y recuperación. Cotejar sin aprovisionar ni desplegar.

## 6. Tests, Verify integrado y cierre local · F04

- [x] 6.1 Ejecutar una vez la matriz siguiente sobre la composición final en Linux. Guardar identidad del árbol e imagen, versiones, fixtures, comandos, resultados y limitaciones. Reutilizar la regresión base SEC01/CF01/M08-R1 como antecedente y repetir M08 dedicado solo si se afecta su frontera.
- [x] 6.2 Ejecutar validación estricta OpenSpec, revisión SDD, revisión Git y Verify integrado limpio. Presentar inventario de cambios, índice y las huellas de evidencia para revisión humana de cierre. Las operaciones Git, Sync, Archive y publicación conservan sus autorizaciones separadas.

## Matriz única de aceptación

| ID | Frente | Evidencia exigida |
| --- | --- | --- |
| A01 · Base y empaquetado (R06) | F03/F04 | SHA, árbol, cuatro blobs intactos en Git y checkout, Node 24.22.3 y npm 11.19.1, digest base e imagen, no root, inspección del contenido sin base, secretos ni contexto local. |
| A02 · Composición y publicación candidata (R01) | F03/F04 | Docker Linux con imagen final, una instancia y montaje /data, puerto interno y sonda correctos, host local limitado a loopback. Configuración candidata cotejada para HTTPS en el proxy y volumen, con alcance local de la evidencia. |
| A03 · Web de lectura (R01–R02) | F04 | Inicio, catálogo, ficha y agenda llevan el mismo origen, rutas directas recargables y assets correctos. El navegador no intenta operaciones privadas, WebSocket ni OpenAPI. Asset inexistente, API desconocida y rutas privadas responden 404. |
| A04 · API y aislamiento (R02–R03) | F04 | Positivos y errores de los tres GET, visibilidad neutral y estados de agenda acreditados. Rutas excluidas 404 con o sin credenciales, métodos excluidos en rutas admitidas 405 con Allow GET. Base y resultados preservados tras las solicitudes. OpenAPI coincide con los cuatro GET y documentación pública devuelve 404. |
| A05 · Salud y logs (R03–R04) | F09-A/F04/F03 | 200→503→200, cuerpo y cabeceras exactos, rechazo de entrada ajena al contrato, sonda distingue desconexión de HTTP 503, espera acotada, fallo fatal con salida no cero. SIGINT/SIGTERM, drenaje y cierre único. Ningún centinela sensible en respuestas o logs. |
| A06 · Inicio y continuidad v5 (R05) | F05/F03 | Falla antes de escuchar sin montaje o con directorio ordinario, volumen vacío o de solo lectura, permisos inválidos, base privada, otra identidad o esquema incompatible. Siembra explícita y repetible. Persisten fila posterior a siembra, identidad y v5 tras recrear. |
| A07 · Respaldo y restauración (R05) | F05/F04 | Archivo verificado fuera del volumen original, checksum, integridad, relaciones, versión e identidad. Restauración sobre otro volumen y arranque con salud y lectura funcional. Copia ajena o alterada se rechaza. Registrar tiempo y pérdida observados. |
| A08 · Regresión y cierre | F04 | Una regresión backend sobre la composición final y controles frontend de tipos, fronteras y build. Pruebas de perfiles locales, huella histórica CF01/M04 y límites CF01/M08, OpenSpec estricto, diff e índice revisados y resultado Verify integrado con aprobación humana de cierre. |
