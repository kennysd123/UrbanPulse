# Proposal

## Why

La demo local ya documenta operaciones REST de catálogo, ficha y solicitudes iniciales. Una aplicación web permite demostrar esos recorridos de UrbanPulse en Huamanga para la entrega del 1 de diciembre de 2026 por la noche, con respuestas del backend.

## What Changes

- Inicio con identidad UrbanPulse, buscador y accesos a canchas, karaokes, salones y recreos. Catálogo filtrable y paginado, con tarjetas y fichas públicas adaptables a móvil.
- Registro inicial de salón o recreo y consulta por el identificador de la respuesta. Se propone un recorrido local con datos sintéticos y una unidad proporcionada para la demo. Vincular una ficha con la solicitud requiere que el backend documente esa asociación.
- Consulta de bloques de cancha como ampliación condicionada a la aprobación y publicación del contrato en OpenAPI. Hasta entonces, la ficha conserva su información pública y comunica que la consulta aún no está habilitada.
- Carga, vacío, error y éxito según el resultado de cada operación. El alcance de la demo llega hasta la ficha, la consulta informativa de cancha cuando se habilite y el registro/lectura inicial. Cotización, aceptación, confirmación, cobros, cancelación y gestión de propietario quedan fuera.

## Capabilities

### New Capabilities

- `aplicacion-web-demo` — Descubrimiento, fichas, solicitudes iniciales y consulta condicional de cancha desde el navegador sobre la API REST local.

### Modified Capabilities

## Impact

- Aplicación Web de C2 en `frontend/`, con React, Vite, TypeScript y Tailwind CSS como pila propuesta para este change, sujeta a aprobación explícita. RC01 y RC03/ADR-005 respaldan el cliente web y REST. La arquitectura vigente deja lenguaje y frameworks abiertos. Se preservan la separación web/backend y las cuatro capas del backend. [Restricciones](../../../../Doc/01-analisis-de-sistema/05-restricciones.md) · [ADR](../../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) · [C2](../../../../Doc/04-modelo-c4/02-contenedores-c2.md)
- Cobertura acotada de HU01/RF01, HU02/RF02, HU05/RF07 y, al habilitarse, HU03/RF03. RF01 contempla disponibilidad como criterio de búsqueda y el catálogo observado carece de ese filtro. RF03 se aborda por ficha y fecha cuando exista contrato aprobado. DF-02/DF-03, RN-12 y RF13 conservan su alcance y estado vigente. [HU](../../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md) · [RF](../../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) · [Reglas de negocio](../../../../Doc/03-diseño-software/01-reglas-de-negocio.md)
- La integración depende de una instancia local con `/openapi.json` y datos de demostración. El agente de backend confirmó la base común y el OpenAPI exportado por HTTP documenta catálogo, ficha y solicitudes. Las fichas sembradas de salón y recreo carecen de recursos y el contrato de solicitudes requiere `unidadId` sin definir su enlace con la ficha. La disponibilidad pública figura en el change local `consultar-disponibilidad-publica-cancha-demo`, pendiente de aprobación. [Backend demo](../../../../backend/README.md)
