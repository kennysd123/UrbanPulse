# Consulta privada individual de borradores

## Purpose

Permitir al propietario consultar por identificador un borrador propio en la demo de Establecimientos.

## Requirements

### Requirement: Consulta autorizada y proyección privada

La variante habilitada SHALL atender GET `/api/v1/propietario/establecimientos/{establecimientoId}`. SHALL resolver el bearer y exigir rol propietario y permiso de lectura antes de validar la petición. SHALL aceptar un identificador de 1 a 64 caracteres alfanuméricos ASCII, guion o guion bajo, con rechazo del cuerpo declarado, query y cabeceras de identidad ajenas al contrato. Un SELECT parametrizado SHALL exigir en conjunto identificador, titularidad y estado borrador. SHALL responder 200 con la representación de registro sin escrituras.

#### Scenario: F01 — Borrador propio y ausencia de escrituras

- **WHEN** el propietario registra el borrador, lo lista y lo consulta por identificador
- **THEN** las tres operaciones devuelven la misma proyección y la consulta no escribe datos. La ficha pública devuelve 404.

#### Scenario: F02 — Resultado neutral fuera del alcance

- **WHEN** un propietario autorizado consulta un identificador válido que corresponde a un registro ajeno, inexistente, publicado, retirado o sin titularidad
- **THEN** recibe el mismo 404 en estado, cuerpo y cabeceras funcionales.

### Requirement: Precedencia y errores de la ficha

La ficha SHALL devolver 401 con desafío Bearer para credenciales inválidas o ausentes, 403 cuando falte rol o permiso, 400 ante petición inválida de un principal autorizado y 503 saneado si falla identidad o persistencia. SHALL incluir Cache-Control no-store. Los métodos no admitidos SHALL devolver 405 con Allow GET, PATCH cuando la edición esté habilitada y Allow GET cuando solo se componga la ficha. HEAD SHALL carecer de cuerpo.

#### Scenario: F03 — Credencial, permiso y petición

- **WHEN** el destino es inválido y se presenta una credencial ausente, inválida, expirada o revocada, un principal sin rol o permiso, o un propietario autorizado
- **THEN** la respuesta es 401, 403 o 400, respectivamente, sin consultar persistencia de establecimientos.

#### Scenario: F04 — Fallo técnico

- **WHEN** la lectura del borrador no puede completarse por un fallo de servicio
- **THEN** GET devuelve 503 saneado con no-store.
