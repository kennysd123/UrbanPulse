# Diseño del listado RF08

## Context

La demo de Establecimientos comparte servidor, Usuarios y SQLite con el registro privado. Su proyección de borrador sirve para la colección. La especificación de registro conserva sus requisitos vigentes.

## Goals / Non-Goals

Exponer la colección privada de borradores propios en la variante optativa. Consulta individual, cambios de estado, titularidad, recursos, disponibilidad, pagos y seguridad productiva quedan fuera del incremento.

## Decisions

- El controlador de la ruta compartida despacha GET y POST. El caso de uso de listado valida el principal y un permiso de lectura propio de la operación antes de interpretar la consulta. La variante local lo concede a propietarios, como política sintética independiente del alta.
- El repositorio existente de titularidad ejecuta un único SELECT parametrizado, filtra por vínculo y estado antes de paginar y proyecta únicamente los campos de alta. El caso de uso pide una fila adicional y calcula la navegación de la colección.
- El mismo objeto OpenAPI reúne ambos métodos en la composición optativa. El esquema bearer y la protección de fragmentos Swagger se aplican a la ruta compartida.

## Risks / Trade-offs

Cada página es una consulta independiente. SQLite y la política sintética se usan en la demo. PC-11 sigue abierto. Para la futura integración pueden coincidir tsconfig, composición, despacho HTTP, OpenAPI y README con trabajo de Antigravity.
