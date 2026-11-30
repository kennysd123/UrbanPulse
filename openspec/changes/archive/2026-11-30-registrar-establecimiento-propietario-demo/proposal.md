# Propuesta R1 — Registro privado de establecimientos en la demo

## Why

HU06 contempla que el propietario registre y administre su establecimiento. RF08 R2 ya acredita identidad, autorización y titularidad en la demo, y el primer incremento funcional necesita persistir un borrador propio y su vínculo en una sola transacción.

## What Changes

- Proponer `POST /api/v1/propietario/establecimientos` para una composición local explícitamente habilitada. Autenticar con el bearer opaco de R2, resolver roles efectivos y comprobar el permiso de registro antes de validar el contenido.
- Admitir los datos básicos del establecimiento y devolver una proyección privada de un borrador. El servidor genera el identificador y acredita el vínculo inicial con el propietario autenticado.
- Resolver H02 en este change mediante puertos de escritura ligados a una unidad de trabajo. Abrir la transacción, comprobar la participación y elegibilidad, escribir el borrador y su vínculo, y responder al confirmar ambos. Reutilizar H01 para un rollback fallido.
- Documentar y ejecutar el nuevo endpoint desde el Swagger local y su OpenAPI. O01 queda por acreditar durante Apply y Verify. El catálogo y la ficha públicos conservan su visibilidad.
- El incremento cubre el alta privada. Edición, eliminación, publicación, transferencia, recursos, disponibilidad, contacto sin contrato vigente de alta, condiciones de reserva y de pago, integración financiera, cuentas públicas y seguridad productiva quedan para sus respectivos alcances.

## Capabilities

### New Capabilities

- `registro-privado-establecimiento-demo` — Registro autenticado de un borrador, titularidad atómica y correspondencia con Swagger.

### Modified Capabilities

- `identidad-autorizacion-propietario-rf08` — Mantener la asignación interna sintética de R2 y delimitar una autoridad de backend distinta para el vínculo creado por un registro autenticado.
- `documentacion-api-demo` — Precisar que la documentación refleja la operación privada solo en la instancia que la habilite y conserva la compatibilidad de las demás. La documentación sigue sin crear rutas por sí misma.

## Impact

- **Aprobado y vigente.** HU06 origina RF08. AC04 y RF08 sustentan DA05 y ADR-007. RC04 y ADR-008 respaldan persistencia relacional y repositorios. RF01 y RF02 preservan catálogo y ficha pública. [HU06](../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md#hu06--administrar-establecimiento), [RF y trazabilidad](../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md), [Atributos](../../../Doc/01-analisis-de-sistema/04-atributos-de-calidad.md#ac04--seguridad), [Drivers](../../../Doc/01-analisis-de-sistema/06-driver-arquitectonicos.md#da05--seguridad-y-control-de-acceso), [ADR](../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)
- **Base implementada.** R2 acredita el principal y los roles vigentes, la comprobación por recurso, el vínculo sintético y la invalidación de la conexión al fallar rollback. H02 condiciona la primera mutación de negocio. O01 conserva la obligación de correspondencia e interacción. PC-11 permanece abierto. [Spec R2](../../specs/identidad-autorizacion-propietario-rf08/spec.md), [Cierre R2](../archive/2026-11-30-formalizar-identidad-autorizacion-propietario-rf08/referencias-historicas.md)
- **Decisiones de este Propose.** Ruta, permiso específico, campos iniciales, evidencia de registro, puerto transaccional y composición de demo constan en el [diseño](design.md). El alta toma los campos mínimos del DDL existente y los opcionales ya representados por la ficha. La flexibilidad de HU06 se conserva para otros incrementos.
- **Ajustes explícitos de compatibilidad.** La redacción original de asignación de R2 reservaba la operación al operador local. La documentación previa acotaba sus recursos y operaciones. Las dos deltas propuestas delimitan el registro nuevo sin extender la autoridad del operador ni transformar los recursos Swagger en endpoints. RF15, N04 y G7-F13 quedan fuera del incremento. [Documentación vigente](../../specs/documentacion-api-demo/spec.md), [Catálogo vigente](../../specs/consulta-catalogo-por-ubicacion/spec.md)
