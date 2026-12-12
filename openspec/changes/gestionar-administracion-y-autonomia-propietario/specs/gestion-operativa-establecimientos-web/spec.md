## ADDED Requirements

### Requirement: Panel administrativo ADM01

La aplicación raíz SHALL componer el panel administrativo en `/admin/**`, sin aplicación separada ni noveno módulo, con las secciones Inicio, Usuarios, Solicitudes de propietarios y Establecimientos. El Inicio SHALL mostrar únicamente los indicadores devueltos por `GET /api/v1/admin/resumen`, incluido el estado de la acreditación técnica, y SHALL NOT mostrar métricas fijas ni inferidas. Establecimientos SHALL ofrecer búsqueda, filtros por estado de publicación y administrativo, titular, detalle, publicación, retirada, suspensión, reactivación y observaciones, con confirmación expresa y motivo donde el contrato lo exige. El panel del propietario SHALL mostrar el estado administrativo, el motivo de suspensión y las observaciones abiertas de su establecimiento en la navegación existente, y SHALL permitir la edición publicada limitada. Fuentes: HU11/RF15 y D-04/D-12 de ADM01 (aprobadas el 11/12/2026).

#### Scenario: Inicio con datos reales

- **WHEN** el administrador abre `/admin`
- **THEN** los indicadores coinciden con la respuesta del resumen, y si la consulta falla se muestra «No disponible» sin cifras.

#### Scenario: Suspensión rechazada por operaciones en curso

- **WHEN** el administrador confirma suspender y recibe `409 operaciones_en_curso`
- **THEN** la interfaz explica que hay reservas o pagos en curso y que puede intentarlo más tarde, sin cambiar el estado mostrado.

#### Scenario: Propietario con observación

- **WHEN** el titular abre su establecimiento en borrador con una observación abierta
- **THEN** ve el texto de la observación con su fecha en lenguaje natural y puede corregir la ficha.

### Requirement: Fotografías en el asistente, la edición, el portal y la revisión

El asistente de registro SHALL tener seis pasos (Información general, Ubicación, Contacto, **Fotografías**, Vista previa, Confirmación). El paso Fotografías SHALL ser opcional y ofrecer selección múltiple, arrastrar y soltar, miniaturas, portada, orden, contador, validación previa, errores por archivo y progreso real, conservando la selección entre pasos sin `localStorage` y revocando las URL locales. Al confirmar SHALL crear primero el borrador una sola vez y luego cargar las fotografías con reintento individual; un fallo de carga SHALL NOT duplicar el establecimiento ni presentarse como éxito. La edición SHALL ofrecer la sección Fotografías dentro del formulario existente, solo lectura para retirados. El catálogo SHALL mostrar la portada o un marcador por categoría y la ficha una galería con visor accesible y las fotografías de cada recurso, con carga diferida. El detalle de revisión del administrador SHALL mostrar las fotografías sin acciones de modificación. Los textos SHALL NOT mencionar proveedor, bucket, claves ni códigos internos; las horas de la ficha SHALL mostrarse en 12 h AM/PM. Fuentes HU17/RF23 y D-13/D-20 de ADM01-E.

#### Scenario: Carga parcial en el asistente

- **WHEN** el propietario confirma un borrador con tres fotografías y una falla
- **THEN** el borrador existe una sola vez, dos fotografías aparecen en su galería y la fallida ofrece reintento sin repetir el alta.
