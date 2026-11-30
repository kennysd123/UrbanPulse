# Diseño de la consulta privada individual

## Context

La demo ya resuelve el bearer con Usuarios y filtra el listado por titularidad y estado en SQLite.

## Goals / Non-Goals

Consultar un borrador propio por identificador con la proyección privada existente. Las operaciones de escritura posteriores al alta, recursos y seguridad productiva quedan fuera del incremento.

## Decisions

- La ficha reutiliza el permiso de lectura privada. La autorización precede a la interpretación del destino. Un identificador de 1 a 64 caracteres alfanuméricos ASCII, guion o guion bajo sigue la convención de la ficha. Query, cuerpo declarado y cabeceras de identidad son entradas de transporte fuera del contrato. El GET carece de contenido de negocio que deba validarse tras comprobar titularidad.
- Un SELECT parametrizado filtra identificador, titularidad y borrador. Comparte la proyección del listado y devuelve el borrador directamente como el POST.
- La composición existente habilita las tres operaciones privadas. La ficha tiene su propio objeto de ruta OpenAPI y comparte la protección Swagger de la colección.

## Risks / Trade-offs

La política de permisos sigue siendo sintética y local. Las futuras integraciones deben revisar la composición, el despachador HTTP, OpenAPI y README.
