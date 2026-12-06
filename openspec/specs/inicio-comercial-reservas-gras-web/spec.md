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

La web SHALL mostrar estado, vencimiento informado por backend y obligación pendiente, y diferenciar errores de sesión, autorización, incompatibilidad y contención. SHALL mantener la clave para recuperar una respuesta incierta sin duplicación. SHALL NOT representar la operación como reserva confirmada ni presentar un flujo de cobro.

#### Scenario: Respuesta incierta y consulta de expiración

- **WHEN** se pierde la respuesta del inicio o se recarga una operación propia
- **THEN** la interfaz consulta o reintenta con la clave original y presenta las identidades y el estado confirmado por backend, sin renovar el plazo.

#### Scenario: Sesión inválida o consulta ajena

- **WHEN** la sesión falta o se solicita una operación de otro cliente
- **THEN** se utiliza el contrato de autenticación o error neutral sin mostrar detalles de terceros.
