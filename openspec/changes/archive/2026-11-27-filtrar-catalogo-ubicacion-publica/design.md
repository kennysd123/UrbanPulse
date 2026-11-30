# Diseño del filtro de ubicación

## Context

El [catálogo SQL](../../../backend/src/establecimientos/infraestructura/repositorio-catalogo-establecimientos-sql.ts) lee dirección y referencia de `demo_establecimientos` y consulta el puerto público de Recursos por lotes después de paginar. La presencia de `q` o `servicio` incorpora predicados parametrizados. El [diseño C3](../../../Doc/04-modelo-c4/03-componentes-c3.md) distingue las autoridades de Establecimientos, Recursos y Disponibilidad. Véase la [propuesta](proposal.md) para el alcance funcional.

## Goals / Non-Goals

- Mantener los datos y el predicado nuevos en Establecimientos, con validación en Aplicación y SQL en Infraestructura.
- Reutilizar la ruta, la composición del servidor y las suites existentes. Quedan fuera los cambios al modelo de datos, los puertos entre módulos, el esquema, las migraciones y los demás casos de uso.

## Decisions

1. **Contrato HTTP.** Añadir `ubicacion` opcional al GET actual y a la entrada y consulta normalizada locales del catálogo. El controlador aplica el parser actual con decodificación única. Aplicación conserva las reglas Unicode de `q` y `servicio` y entrega una clave validada al repositorio. Un parámetro propio conserva el significado de `q` y separa el filtro de texto del distrito enumerado.
2. **Predicado relacional.** Reutilizar la función literal de dos textos que el adaptador SQLite registra por conexión para `q`, pasándole dirección, referencia nullable y una clave enlazada. Integrarla mediante AND junto al predicado de publicación en WHERE. Esto permite conservar ORDER BY, LIMIT/OFFSET y la lectura de recursos solo para filas de la página. Un filtrado posterior a la página produciría navegación incorrecta. Una búsqueda por patrones exigiría definir el escape de comodines y la equivalencia Unicode. La opción elegida reutiliza las semánticas ya verificadas para la demo.
3. **Documentación compartida.** Acotar la futura edición de [openapi-demo.ts](../../../backend/src/solicitudes/presentacion/openapi-demo.ts) a `operacionCatalogoEstablecimientos`. Describir el GET, sus filtros, los ejemplos de consulta y las respuestas con su esquema y ejemplos. Conservar ficha, Solicitudes y esquemas compartidos. La página Swagger usa la especificación servida por la misma demo.
4. **Composición y pruebas.** Añadir cobertura en las pruebas registradas de Establecimientos. Usar SQLite en memoria o una base sintética exclusiva fuera del checkout y puertos loopback efímeros. Mantener intactos los puntos de entrada, el puerto de Recursos y `backend/tsconfig.json`.

## Risks / Trade-offs

| Riesgo | Control |
|---|---|
| La función de búsqueda hace trabajo síncrono por fila candidata. | Mantener acotada la demo. El paquete de pruebas verifica semántica y paginación. El rendimiento productivo queda pendiente. |
| La referencia puede ser nula y los dos campos pueden coincidir. | Acreditar que null conserva la posibilidad de coincidencia por dirección y que un resultado aparece solo una vez. |
| OpenAPI está en un archivo compartido bajo Solicitudes. | Revisar el diff de una sola operación y verificar las variantes de documentación con y sin catálogo. Coordinar si aparece un cambio concurrente sobre esa operación. |
| Disponibilidad usa la identidad y modalidad de Recursos. | Mantener sin cambios la tabla y el adaptador de Recursos, sus datos de prueba compartidos y las dependencias de Disponibilidad. |
| `backend/tsconfig.json` puede cambiar por el trabajo de Antigravity. | Extender suites ya registradas y revisar la diferencia entre ramas antes de integrar. |

## Migration Plan

1. Crear la revisión documental y establecer la línea base en el worktree aislado desde `f581293`.
2. Obtener aprobación explícita de las huellas antes de Apply. Ejecutar pruebas, Verify y revisión de rutas autorizadas. El cambio es aditivo y usa las bases existentes de la demo.
3. Comparar las ramas por rutas antes de una integración posterior autorizada por separado. Ante solapamiento en OpenAPI o un cambio de contrato, detener esa integración y revisar el diferencial con el responsable. Validar de nuevo los endpoints y la suite combinada tras la integración autorizada.
4. Si se requiere revertir la entrega, gestionar la reversión mediante una revisión separada de los cambios de aplicación y documentación. El alcance carece de migración o transformación persistente que deshacer.
