# Presentación UI/UX V1

## Purpose

Unificar la identidad visual de UrbanPulse en el portal público y en el área privada del propietario sin cambiar el sentido de los datos que devuelve la API.

## Requirements

### Requirement: Identidad V1 y recursos seleccionados

La interfaz SHALL aplicar la paleta y tipografía V1 aprobadas para este cambio, usar la marca reconocible en los encabezados y presentar la navegación del propietario con Glass claro. La interfaz SHALL ofrecer texto, navegación, controles y estados como elementos interactivos y accesibles. Las fotografías integradas SHALL tener procedencia y permiso documentados para su uso y una relación verificable cuando se atribuyan a un establecimiento.

#### Scenario: Revisión en dos tamaños

- **WHEN** se recorren C01–C03 y P01–P05 a 375 px y 1280 px
- **THEN** el logotipo, los controles y los textos son legibles, el área privada conserva la navegación Glass clara y los controles se pueden operar con teclado.

#### Scenario: Estado vacío o fallo de red

- **WHEN** una consulta devuelve una colección vacía o falla la conexión
- **THEN** la interfaz muestra un estado explícito acorde a la respuesta y conserva legibles el mensaje y la acción, aunque falte el recurso decorativo.

### Requirement: Regresión del portal público

Los cambios visuales SHALL conservar los recorridos R1 y su vinculación a los datos reales del backend.

#### Scenario: Consulta pública existente

- **WHEN** se busca por categoría, se abre una ficha y se consulta la disponibilidad habilitada por OpenAPI
- **THEN** el portal conserva filtros, datos de ficha y dictámenes de disponibilidad servidos, sin promover resultados indeterminados a disponibilidad favorable.
