# Especificación de inicio-comercial-reservas-gras-web

## Purpose

Permitir que titulares configuren condiciones y clientes inicien y consulten una operación comercial temporal de gras sin confundirla con una reserva confirmada.

## Requirements

### Requirement: Configuración, selección y resumen comercial de gras

La web SHALL permitir al titular gestionar política y configuración propias mediante contratos HTTPS autorizados, y al cliente consultar y seleccionar bloques y revisar un resumen versionado. Solo una acción explícita autenticada SHALL iniciar el proceso temporal. SHALL preservar P16/P18, los contratos informativos M04-R2 y la separación demo.

#### Scenario: Selección y resumen sin escritura

- **WHEN** un cliente consulta bloques y arma una selección consecutiva
- **THEN** la interfaz presenta cobertura, desglose, total y opción elegible sin adquirir ni generar obligación.

#### Scenario: Revisión cambiada o cobertura insuficiente

- **WHEN** el backend responde conflicto de revisión o declara el periodo Por verificar
- **THEN** la interfaz pide revisar el resumen actualizado o bloquea el inicio según el caso, sin reintento automático.

### Requirement: Seguimiento de operación propia y recuperación visible

La web SHALL mostrar estado (`retenida`, `expirada` o `confirmada` según el contrato `E2-B` `GET /api/v1/operaciones-gras/{procesoId}`), vencimiento informado por backend cuando la operación sigue retenida, obligación pendiente e importes exactos en PEN desde céntimos, y diferenciar errores de sesión (`401`), autorización (`403`), recurso inexistente o ajeno (`404` neutral), incompatibilidad y contención (`503`). SHALL mantener la clave de idempotencia para recuperar una respuesta incierta de inicio sin duplicación. Cuando `estado` sea `confirmada`, la web SHALL ocultar el temporizador de retención y SHALL habilitar la navegación al detalle `/reservas-gras/{reservaId}` únicamente cuando el backend entregue `reservaId` no nulo autorizado. SHALL NOT presentar un flujo de cobro ni botones que simulen o ejecuten confirmaciones públicas en perfiles no acreditados. Fuentes: RF14, RF19; E2-B `openapi-reservas-gras.ts`.

#### Scenario: Respuesta incierta y consulta de expiración

- **WHEN** se pierde la respuesta del inicio o se recarga una operación propia en estado `retenida` o `expirada`
- **THEN** la interfaz consulta o reintenta con la clave original y presenta las identidades, importes exactos en PEN y el estado confirmado por backend, sin renovar el plazo ni habilitar enlace a reserva si `reservaId` es `null`.

#### Scenario: Operación confirmada con reservaId autorizado

- **WHEN** `GET /api/v1/operaciones-gras/{procesoId}` devuelve `estado: "confirmada"` y `reservaId` no nulo
- **THEN** la interfaz presenta el estado `Confirmada`, omite el contador regresivo de retención y muestra el enlace directo a `/reservas-gras/{reservaId}` sin simular ni invocar confirmación desde el navegador.

#### Scenario: Sesión inválida o consulta ajena

- **WHEN** la sesión falta (`401`) o se solicita una operación de otro cliente o inexistente (`404`)
- **THEN** se utiliza el contrato de autenticación o error neutral sin mostrar detalles de terceros ni enlaces a reservas.
