# editar-bloques-cancha-propietario-p12 Specification

## Purpose
Permitir al propietario autorizado editar el conjunto completo de bloques horarios de una cancha elegible desde el calendario P12 mediante el contrato `RF09-D`, conservando la lectura `RF09-C` y las garantías de seguridad y concurrencia.

## Requirements

### Requirement: Elegibilidad y habilitación del editor P12

El calendario P12 SHALL comprobar en `/openapi.json` la publicación de `POST /api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/revisiones-bloques` (diferenciando operación no publicada de error al consultar OpenAPI) y habilitar `Editar bloques` únicamente para una cancha propia activa, de modalidad compatible, con configuración `registrada`, `revisionConfiguracion` identificada y al menos un bloque configurado.

#### Scenario: Operación no publicada o recurso no elegible

- **WHEN** el contrato `POST .../revisiones-bloques` no figura en `/openapi.json` o la cancha está inactiva o con configuración indeterminada o vacía
- **THEN** el editor permanece deshabilitado u oculto sin ofrecer alta inicial ni eliminación completa del conjunto, conservando la vista de solo lectura `RF09-C`.

### Requirement: Edición de conjunto completo y validaciones civiles RF09-D

El editor P12 SHALL permitir modificar hora de inicio, fecha y hora de fin, agregar y retirar bloques con duraciones variables e identificación de bloques nocturnos, mostrar resumen de cambios, advertir cambios sin guardar y exigir confirmación antes del envío. Deberá validar fecha civil, horas `HH:mm`, inicio en la fecha configurada, fin estrictamente posterior al inicio, fecha final explícita, conjunto no vacío, ausencia de duplicados y solapamientos internos, permitiendo adyacencia exacta, sin convertir a UTC ni imponer límites arbitrarios de duración.

#### Scenario: Edición exitosa, agregar, retirar, bloque nocturno y adyacencia válida

- **WHEN** el propietario agrega un bloque adyacente o nocturno, retira o modifica otro bloque válido y confirma el envío
- **THEN** el sistema envía `fecha`, `revisionEsperada` y el conjunto completo de `bloques` en `POST .../revisiones-bloques`, recibe `201`, relee `GET .../bloques`, muestra la nueva revisión y actualiza la vista.

#### Scenario: Solapamiento o conjunto vacío rechazado en frontend

- **WHEN** el borrador contiene bloques solapados, duplicados, fin no posterior al inicio o cero bloques
- **THEN** la interfaz rechaza el envío antes de llamar al backend y conserva el borrador para corrección.

### Requirement: Manejo de respuestas, conflictos 409, fallos y sesión

La interfaz SHALL prevenir doble envío y respuestas obsoletas, conservar el borrador ante `409` o `503`/timeout, releer la revisión vigente tras `409 revision_desactualizada` mostrando comparación entre la configuración nueva y el borrador sin reenvío automático ni sustitución silenciosa de `revisionEsperada`, y descartar borradores al cambiar de titular.

#### Scenario: Revisión desactualizada (409) con preservación de borrador

- **WHEN** el backend responde `409 revision_desactualizada`
- **THEN** la interfaz conserva el borrador del propietario, relee `GET .../bloques`, presenta la comparación entre la nueva configuración vigente y el borrador y solicita revisión explícita antes de cualquier nuevo envío.

#### Scenario: Compromiso pertinente, cobertura insuficiente y 503 con recuperación

- **WHEN** el backend responde `409 compromiso_pertinente`, `409 cobertura_insuficiente` o `503`/timeout
- **THEN** la interfaz conserva el borrador, muestra el motivo contractual o exige releer antes de reintentar tras `503` sin asumir éxito ni pérdida de datos.

#### Scenario: Doble envío, cambio de titular y visibilidad en R3

- **WHEN** el usuario pulsa guardar repetidamente o cambia de credencial o la revisión `201` se consulta posteriormente en R3
- **THEN** el bloqueo impide envíos duplicados, el cambio de credencial descarta borradores previos, la nueva revisión es visible mediante R3 y la configuración acreditada no implica disponibilidad acreditada.

### Requirement: Ajustes visuales menores en el panel del propietario

La interfaz SHALL corregir el recorte derecho de `#owner-access` a `1280×800` (`UI-OBS-01`) y evitar el salto de línea en las etiquetas `Activo`, `Inactivo` y `Revisión` (`UI-OBS-02`).

#### Scenario: Regresión del calendario de lectura y etiquetas

- **WHEN** se consulta una fecha en solo lectura o en vista de acceso/tarjetas a `1280×800`
- **THEN** el calendario de lectura mantiene su comportamiento previo y las tarjetas y etiquetas se visualizan completas sin recorte ni quiebre de línea.
