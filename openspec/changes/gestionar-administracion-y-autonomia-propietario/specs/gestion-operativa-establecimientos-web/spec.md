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
