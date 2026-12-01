# Tasks

## 1. Resolver fuentes y preparar identidad

- [x] 1.1 Registrar la aprobación explícita de esta revisión, cotejar frames y componentes de Figma o exportaciones autorizadas contra las láminas, y preparar una lista cerrada de proveniencia y permisos para fotografías y tipografías. Capturar prueba de legibilidad de marca y favicon.
- [x] 1.2 Incorporar solo los archivos de marca, iconos e ilustraciones que consuman los componentes. Aplicar los tokens V1 y verificar el encabezado, iconos e ilustraciones en escritorio y móvil. Usar el fondo alternativo previsto para cualquier fotografía aún pendiente.

## 2. Priorizar UI-P01–P05

- [x] 2.1 Revisar el OpenAPI de la instancia de demo y preparar navegación privada, manejo en memoria de la credencial, sidebar Glass clara y adaptador con el proxy de mismo origen. Verificar 401, 403, recarga y ausencia de credenciales en URL, almacenamiento persistente y evidencias.
- [x] 2.2 Implementar P01 y P02 contra RF08 con paginación, vacío, error y estados permitidos. Verificar propiedad en la respuesta y que la vista previa de solicitudes, cuando esté habilitada, use solo el endpoint privado por titular.
- [x] 2.3 Implementar P03, P04 y P05 con los campos RF08 admitidos y navegación coherente. Verificar POST 201, PATCH 200 y GET 200 contra la API real, campos omitidos y nulos permitidos, y 404 neutral.

## 3. Ajustar el portal y verificar

- [x] 3.1 Aplicar la identidad V1 a C01–C03 reutilizando componentes. Verificar navegación, filtros, paginación, detalle, disponibilidad R2 y formulario autónomo R1 con las pruebas de regresión aplicables.
- [x] 3.2 Ejecutar instalación según el lockfile, comprobación de tipos, build, OpenSpec estricto, pruebas reales a 375 y 1280 px, Verify y revisión de rutas y diferencial Git. Guardar capturas y evidencias fuera del repositorio para revisión, antes de staging o commit.
