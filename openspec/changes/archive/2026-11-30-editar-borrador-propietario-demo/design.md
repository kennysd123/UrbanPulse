# Diseño de edición RF08

## Context

La demo ya tiene identidad resuelta por Usuarios, una ficha filtrada por titularidad y estado, y una unidad de trabajo SQLite compartida que cierra la conexión ante fallo de rollback.

## Goals / Non-Goals

Editar información permitida de borradores propios. Categoría, vínculo, publicación, recursos, disponibilidad y pagos quedan fuera del cambio.

## Decisions

- Credencial y permiso de edición preceden a la interpretación del destino. La comprobación preliminar de alcance precede al cuerpo, al tipo de contenido y a los datos de autoridad ajenos al contrato. Los errores de alcance comparten la respuesta neutral de la ficha.
- El puerto de edición ejecuta la mutación dentro del límite existente de SQLite. Revalida elegibilidad mediante Usuarios vinculado a la conexión, titularidad y estado después de BEGIN IMMEDIATE. Actualiza por parámetros y recupera la proyección dentro de ese límite. El resultado se entrega después de COMMIT y el fallo revierte o inutiliza la conexión según H01. H02 se conserva con un puerto explícito de edición.
- Omitir conserva. null elimina solo descripción, referencia y el par de coordenadas. Se reutilizan los validadores del alta. Se rechaza cualquier objeto parcial vacío.
- Swagger agrega PATCH al objeto de ruta de ficha y reutiliza su protección de credenciales.

## Risks / Trade-offs

Los permisos son sintéticos y PC-11 permanece abierto. Las superficies compartidas para la futura integración son composición, despacho, OpenAPI, Swagger y README.
