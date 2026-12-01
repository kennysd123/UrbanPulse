# Panel del propietario web de demostración

## Purpose

Ofrecer cinco pantallas privadas de demo para que el propietario encuentre y gestione los borradores propios con operaciones RF08 documentadas en OpenAPI.

## Requirements

### Requirement: Inicio privado y listado de borradores propios

P01 SHALL enlazar las acciones respaldadas por RF08. P02 SHALL obtener y paginar los borradores propios mediante el contrato privado. La vista previa de solicitudes propias SHALL depender de la operación privada por titular en OpenAPI. Los datos y permisos SHALL proceder del backend.

#### Scenario: Propietario autenticado

- **WHEN** el propietario entra con credencial temporal válida y la API confirma su consulta
- **THEN** el inicio y listado presentan registros propios y navegación disponible según la respuesta. Si se ofrece una vista previa de solicitudes, sus datos proceden de la bandeja privada por titular.

#### Scenario: Acceso sin permisos o sin contrato

- **WHEN** falta la operación privada en OpenAPI, la credencial es inválida o el servidor deniega la operación
- **THEN** la aplicación presenta la limitación o el estado de acceso correspondiente, sin mostrar datos privados ni usar la colección general de demo.

### Requirement: Alta, edición y detalle de borrador

P03 SHALL crear un borrador mediante POST RF08, P04 SHALL consultar y editar un borrador propio mediante GET y PATCH, y P05 SHALL mostrar el detalle privado devuelto por GET. Los campos y las transiciones expuestos SHALL corresponder a los autorizados por el contrato.

#### Scenario: Registro y edición real

- **WHEN** el propietario registra un borrador válido y modifica uno de sus campos autorizados
- **THEN** el POST confirma el 201, el PATCH confirma el 200 y el GET posterior refleja el borrador y los cambios persistidos, conservando los valores omitidos.

#### Scenario: Identificador ajeno o inexistente

- **WHEN** la API devuelve 404 al consultar el detalle o la edición
- **THEN** se presenta el mismo estado neutral de borrador no encontrado.
