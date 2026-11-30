# Listado privado de borradores del propietario

## Purpose

Permitir que un propietario consulte sus borradores en la demo local, conforme a HU06 y RF08.

## ADDED Requirements

### Requirement: Autorización y contrato HTTP del listado privado

La variante local habilitada SHALL atender GET `/api/v1/propietario/establecimientos` junto con el POST de registro. SHALL resolver el bearer en Usuarios, exigir rol propietario y permiso de consulta y luego validar el destino, cuerpo, cabeceras de identidad y parámetros antes de leer establecimientos. SHALL devolver errores saneados con 400, 401 con desafío Bearer, 403, 405 con Allow GET, POST o 503 según corresponda. Las respuestas privadas SHALL incluir Cache-Control no-store. HEAD SHALL responder sin cuerpo.

#### Scenario: L01 — Identidad, permiso y precedencia

- **WHEN** se invoca GET con una credencial ausente, inválida, vencida, revocada o con rol o permiso insuficiente
- **THEN** se devuelve 401 con desafío o 403, incluso ante parámetros inválidos y sin leer la colección.

#### Scenario: L02 — Entrada rechazada y despacho compartido

- **WHEN** un propietario autorizado envía un parámetro desconocido, repetido o inválido, un cuerpo declarado o una cabecera de identidad ajena al contrato
- **THEN** GET devuelve 400 genérico. Los métodos fuera de GET y POST reciben 405. El alta conserva su comportamiento.

#### Scenario: L03 — Fallo técnico

- **WHEN** falla Usuarios o la lectura del repositorio
- **THEN** GET devuelve 503 genérico con no-store.

### Requirement: Colección paginada limitada a borradores propios

El repositorio SHALL filtrar titularidad acreditada y estado borrador en SQLite mediante parámetros antes de aplicar LIMIT y OFFSET. SHALL ordenar por establecimiento_id COLLATE BINARY ASC. GET SHALL admitir solo decimales canónicos en limite (1–50, 20 por defecto) y desplazamiento (0–10000, 0 por defecto). SHALL leer hasta limite + 1 y retornar HTTP 200 con establecimientos y navegacion, incluso para la colección vacía. La proyección SHALL incluir establecimientoId, nombrePublico, categoria, estadoPublicacion, ubicacion y los opcionales acreditados de la representación privada. Páginas independientes SHALL carecer de garantía de instantánea común.

#### Scenario: L04 — Aislamiento, filtrado y navegación

- **WHEN** A y B consultan datos sintéticos con propios, ajenos, publicados, retirados y legados sin titular
- **THEN** cada uno recibe sus borradores en orden binario, con paginación aplicada después de filtrar, sin evidencias ni datos privados adicionales. La consulta sin coincidencias recibe 200 y una colección vacía.

#### Scenario: L05 — Registro y visibilidad pública

- **WHEN** el mismo propietario registra un borrador con POST y consulta con GET
- **THEN** GET devuelve la proyección privada persistida y el catálogo y la ficha públicos excluyen el borrador.
