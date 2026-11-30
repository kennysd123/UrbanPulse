# Consulta privada individual de borradores

## MODIFIED Requirements

### Requirement: Precedencia y errores de la ficha

La ficha SHALL devolver 401 con desafío Bearer para credenciales inválidas o ausentes, 403 cuando falte rol o permiso, 400 ante petición inválida de un principal autorizado y 503 saneado si falla identidad o persistencia. SHALL incluir Cache-Control no-store. Los métodos no admitidos SHALL devolver 405 con Allow GET, PATCH cuando la edición esté habilitada y Allow GET cuando solo se componga la ficha. HEAD SHALL carecer de cuerpo.

#### Scenario: F03 — Credencial, permiso y petición

- **WHEN** el destino es inválido y se presenta una credencial ausente, inválida, expirada o revocada, un principal sin rol o permiso, o un propietario autorizado
- **THEN** la respuesta es 401, 403 o 400, respectivamente, sin consultar persistencia de establecimientos.

#### Scenario: F04 — Fallo técnico

- **WHEN** la lectura del borrador no puede completarse por un fallo de servicio
- **THEN** GET devuelve 503 saneado con no-store.
