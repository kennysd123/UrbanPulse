# Propuesta R1 — Completar identidad y acceso de Usuarios

## Why

El SHA base acredita perfiles y control de titularidad en la demo RF08, pero la emisión de credenciales es interna y la composición escucha en loopback. Sprint 03 necesita acceso de cliente, propietario y administrador con identidad persistida para avanzar en operaciones privadas y preparar una publicación acotada.

## What Changes

- Proponer autorregistro de cliente, inicio y cierre de sesión y consulta del principal para cuentas habilitadas. Alta de propietario y administrador mediante operación controlada sin ruta HTTP pública. El responsable debe aprobar esta política de altas y el contrato R1 antes de Apply.
- Reutilizar el puerto de identidad, principal efectivo, elegibilidad y guardas de autorización. Mantener la titularidad y su evidencia en Establecimientos, con verificación junto al efecto en escrituras.
- Definir un perfil público separado en composición y datos, con persistencia relacional de cuentas, roles y sesiones revocables y documentación HTTP ajustada a cada instancia.
- Preservar los contratos existentes de demo, sus datos, la navegación pública y Socket.IO. Excluir gestión administrativa de usuarios, asignación de titular a registros existentes, restablecimiento de contraseña, renovación silenciosa, incorporación financiera y habilitación automática de operaciones de negocio. El cierre de RF08/RF15 pertenece a M02.

## Capabilities

### New Capabilities

- `identidad-acceso-usuarios` — alta de cliente y sesión de navegador para identidades aptas para el perfil público. La capability nueva cubre alta y autenticación pública, mientras el contrato RF08 conserva su alcance aprobado de principal, autorización y demo.

### Modified Capabilities

Ninguna.

## Impact

- Implementación futura concentrada en Usuarios y en una composición HTTP pública. Se prevé reutilizar los puertos y guardas de RF08 y mantener la autoridad de titularidad en Establecimientos. OpenAPI y Swagger verificarán el contrato de la instancia; el frontend se coordina por handoff.
- Base `c14680e2916d9a5b9f4e3575297650dd2e950d5c`. El [contrato RF08 vigente](../../../specs/identidad-autorizacion-propietario-rf08/spec.md) y su [acta R2](../2026-11-30-formalizar-identidad-autorizacion-propietario-rf08/approval.md) respaldan la reutilización. Sus restricciones sobre emisión de demo siguen aplicando a esa composición. La compatibilidad de errores y titularidad se conserva para toda futura operación privada RF08 habilitada.
- [Actores y responsabilidades](../../../../Doc/01-analisis-de-sistema/01-actores.md), [HU y RF](../../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) y [ADR](../../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) sustentan roles y alcance: HU06/RF08, HU07/RF09, HU08/RF10, HU10/RF14, HU11/RF15 y HU14/RF20 consumen autorización. El autorregistro, las rutas y la sesión son propuestas habilitadoras bajo PC-11, sin RF nuevo ni cierre general de PC-11.
