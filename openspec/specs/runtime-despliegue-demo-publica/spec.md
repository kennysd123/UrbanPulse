# Runtime de la DEMO pública

## Purpose

Hacer verificable la ejecución de una DEMO alojable de UrbanPulse con lecturas públicas, aislamiento de perfiles y recuperación de sus datos autorizados.

## Requirements

### Requirement: R01 Perfil alojable y navegación del mismo origen

La DEMO alojable SHALL ejecutarse como una instancia inicial que sirve el frontend compilado y su API en un origen HTTPS externo, con HTTP interno en el puerto 8080. El perfil SHALL seleccionarse explícitamente y SHALL preservar los perfiles locales e históricos y sus contratos.

#### Scenario: Entrada directa a ficha y agenda

- **WHEN** el navegador abre inicio, catálogo, ficha o agenda de un recurso elegible y recarga la página
- **THEN** la página y sus assets se sirven correctamente y todas sus peticiones a API utilizan el mismo origen.

#### Scenario: Ruta fuera de la navegación

- **WHEN** se pide una ruta de API desconocida, un asset inexistente o una ruta privada
- **THEN** se devuelve 404 y el servidor no entrega el HTML de la SPA como sustituto.

### Requirement: R02 Superficie de lectura acreditada

La DEMO alojable SHALL exponer como lecturas de negocio únicamente los GET documentados de catálogo, ficha publicada y agenda pública de gras, con sus reglas de visibilidad y degradación. La instancia SHALL excluir Solicitudes, cuentas, registro, administración, operaciones de propietario, reservas, pagos y tiempo real. La interfaz SHALL mostrar solo acciones de lectura. Los demás métodos sobre rutas API admitidas SHALL recibir 405 con Allow GET. El perfil SHALL responder 404 neutral para rutas excluidas.

#### Scenario: Consultar con datos acreditados

- **WHEN** se consulta un catálogo, ficha publicada o agenda elegible con entradas válidas
- **THEN** se devuelve el resultado del contrato vigente, con indeterminación visible cuando falte la evidencia requerida para clasificar disponibilidad.

#### Scenario: Petición fuera de la lista permitida

- **WHEN** se intenta un método excluido en una ruta habilitada, o cualquier operación de una familia privada o deshabilitada
- **THEN** se devuelve 405 con Allow GET o 404 neutral respectivamente, sin revelar datos ni producir escrituras.

### Requirement: R03 Compatibilidad documental OpenAPI

El perfil alojable SHALL documentar GET de catálogo, ficha, agenda y salud, con esquemas, parámetros, ejemplos y respuestas acordes con lo servido. El contrato SHALL ser verificable fuera del sitio público. Los perfiles locales SHALL conservar sus modalidades vigentes de documentación.

#### Scenario: Correspondencia y privacidad de la documentación

- **WHEN** se compara el OpenAPI del perfil alojable con sus respuestas efectivas y se solicitan Swagger, sus assets y OpenAPI a la instancia pública
- **THEN** el contrato coincide con los cuatro GET habilitados y todas las rutas de documentación responden 404.

### Requirement: R04 Salud y diagnóstico acotados

GET `/healthz` SHALL responder 200 JSON `{"status":"ok"}` cuando la composición esté lista y la señal de lectura SQLite sea positiva, o 503 JSON `{"status":"unavailable"}` cuando responda sin preparación. Ambas respuestas SHALL llevar Cache-Control no-store. El runtime SHALL emitir eventos saneados de arranque, fallo y apagado, sin datos sensibles en cuerpos ni logs. SHALL liberar recursos una sola vez al detenerse.

#### Scenario: Pérdida y recuperación de lectura

- **WHEN** la señal pasa de positiva a fallida y vuelve a ser positiva
- **THEN** la sonda observa 200, 503 y 200, y los logs registran transiciones sin incluir datos SQLite ni detalles de la petición.

#### Scenario: Apagado y fallo de arranque

- **WHEN** se repite la señal de apagado, o el arranque falla por configuración o almacenamiento inválidos
- **THEN** la instancia libera recursos una sola vez, nunca informa disponibilidad durante el cierre y termina con un resultado distinguible del fallo de arranque. Sin escucha, la sonda observa fallo de conexión o timeout.

### Requirement: R05 Persistencia SQLite v5 y recuperación demostrable

El servicio SHALL abrir exclusivamente una SQLite v5 provisionada en su volumen persistente, con datos sintéticos o expresamente autorizados para DEMO. SHALL rechazar volumen ausente, inválido o sin permisos y base ausente, incompatible o ajena. SHALL preservar datos e identidad al recrear el contenedor y disponer de respaldo consistente, verificable, separado del volumen activo y restaurable sobre un volumen separado.

#### Scenario: Recreación con el volumen original

- **WHEN** se recrea el contenedor con el mismo volumen que contiene un registro sintético posterior a la siembra
- **THEN** el registro, la identidad y la versión v5 siguen disponibles, sin volver a sembrar.

#### Scenario: Recuperar o rechazar un respaldo

- **WHEN** se verifica y restaura en otro volumen un respaldo DEMO correcto o se intenta restaurar una copia alterada o ajena
- **THEN** el respaldo correcto recupera registros e identidad y permite una lectura HTTP. La copia alterada o ajena se rechaza sin afectar al volumen previo.

### Requirement: R06 Empaquetado reproducible

La unidad de ejecución SHALL usar la versión de runtime acordada, conservar los manifests y lockfiles protegidos y ejecutar el servicio como usuario sin privilegios. La imagen SHALL excluir bases, respaldos, secretos y contexto local.

#### Scenario: Inspección y ejecución del artefacto

- **WHEN** se construye y arranca la imagen a partir de la base y el cambio revisados
- **THEN** las versiones efectivas y los cuatro blobs de dependencias coinciden con el acuerdo, el usuario no es root y la aplicación funciona con el volumen permitido.
