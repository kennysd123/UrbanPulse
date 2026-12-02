# Propuesta R1 — Operar Establecimientos en el perfil HTTPS

## Why

La base integrada `de5ff25884de4bdb837622925b081a6ea7bb46a0` reúne el frontend modular F00, la sesión HTTPS de M01 y los casos de uso de Establecimientos del entorno demo. El incremento propone usar esos casos y sus fronteras para gestionar establecimientos operativos, revisar su publicación y exponer una ficha informativa a través del perfil HTTPS.

## What Changes

- Habilitar en el piloto el alta de un borrador y su titularidad atómica, listado y detalle propios, y edición parcial de borradores. El servidor acredita la identidad y la vinculación. Los legados sin vínculo verificable conservan su visibilidad vigente y no se habilitan para gestión privada del propietario.
- Proponer revisión administrativa, publicación de borradores con datos mínimos y titularidad acreditada, y retirada de publicados con motivo. Los tres nombres de estado proceden del esquema demo. El responsable ratificó las transiciones, los permisos y los mínimos de HTTPS en APPLY-R1.
- Proponer una ficha y un catálogo para publicados, con ubicación civil, coordenadas opcionales y contacto WhatsApp autorizado y revocación propia mediante el PATCH existente. El catálogo cubre filtros base. La ficha informativa no habilita reservas ni pagos. RF16 sigue parcial hasta acreditar mapa real.
- Proponer un coordinador de migraciones compartido para SQLite del piloto y una composición HTTPS explícita con nueve operaciones, documentación OpenAPI y comprobación en Swagger. Las rutas, la autoridad Bearer, la siembra y las proyecciones demo conservan su alcance.
- Diferir republicación, edición de publicados, reasignación de titular existente, reservas, condiciones financieras y receptor de pagos, disponibilidad, recursos, oferta, Redis/RabbitMQ y despliegue público. La implementación de M01 frontend pertenece a su propio incremento.

## Capabilities

### New Capabilities

- `gestion-operativa-establecimientos` — Gestión propia y revisión administrativa de establecimientos, visibilidad pública y contacto informativo en el perfil HTTPS del piloto.

### Modified Capabilities

Ninguna. Las capabilities demo y los contratos vigentes de identidad y autorización se reutilizan como límites.

## Impact

- Ruta futura de implementación concentrada en Establecimientos, el ensamblado HTTP del piloto y el coordinador de migraciones. Las pruebas previstas se limitan a comportamiento M02, preservación contractual y coexistencia de superficies compartidas. La composición frontend, si requiere estáticos de mismo origen, se acuerda con Antigravity antes del cambio compartido.
- **Aprobado.** RF08/HU06 y RF15/HU11 cubren gestión propia y administrativa. RF01/HU01 y RF02/HU02 cubren descubrimiento y ficha. RF17/HU12, RC08 y RN-20 circunscriben la redirección a contacto. RF16/HU13 y RC09 requieren proveedor externo para visualizar mapa. [RF](../../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) · [HU](../../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md) · [RC](../../../../Doc/01-analisis-de-sistema/05-restricciones.md) · [RN](<../../../../Doc/03-diseño-software/01-reglas-de-negocio.md>)
- **Contratos vigentes.** [RF08](../../../specs/identidad-autorizacion-propietario-rf08/spec.md) acredita identidad, permiso, titularidad, atomicidad y 404 uniforme. [M01 sincronizada](../../../specs/identidad-acceso-usuarios/spec.md) aporta sesión HTTPS y separación demo. Las specs demo de [registro](../../../specs/registro-privado-establecimiento-demo/spec.md), [listado](../../../specs/listado-privado-borradores-propietario-demo/spec.md), [ficha privada](../../../specs/consulta-privada-borrador-propietario-demo/spec.md), [edición](../../../specs/edicion-privada-borrador-propietario-demo/spec.md) y [catálogo](../../../specs/consulta-catalogo-por-ubicacion/spec.md) conservan su perfil.
- **Diferencia de alcance.** El diseño demo acredita estados y CRUD de borradores. HU11/RF15 autoriza administrar establecimientos y carece de matriz detallada. ADR-010 exige retirada segura y deja su mecanismo operativo pendiente. El diseño propone una matriz acotada y lectura relacional directa. APPLY-R1 ratifica permisos, validación, contacto, retirada relacional, composición y migración para este incremento. PC-05, PC-11, RF13, DF-02 y ADR-012 conservan su estado. [Catálogo ADR](../../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md)
