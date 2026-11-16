# Diseño propuesto de Swagger UI

## Context

Ver [propuesta](proposal.md). El servidor usa `node:http`, con registro obligatorio y puerto de lectura opcional. `app-demo.ts` configura ambos y una base SQLite fuera del checkout. No existen Express ni middleware Swagger. La integración propuesta afecta exclusivamente Presentación y la composición de la demo.

## Goals / Non-Goals

**Goals:** ofrecer documentación interactiva del comportamiento existente y recursos locales reproducibles.

**Non-Goals:** definir nuevos contratos de negocio, seleccionar tecnologías generales del producto, adoptar mecanismos de seguridad productivos o alterar persistencia y reglas.

## Decisions

Todas las decisiones siguientes son propuestas pendientes de revisión humana.

1. Dependencia local `swagger-ui-dist`, fijada con versión exacta y lockfile al implementar. La [documentación oficial](https://swagger.io/docs/open-source-tools/swagger-ui/usage/installation/) contempla servir sus recursos desde el servidor. Usar el HTTP nativo existente evita incorporar Express solo para documentación. Servir desde CDN es alternativa descartada por dependencia de red durante el uso.
2. Un manejador de documentación en Presentación, antes del despacho funcional, atiende GET `/docs`, `/docs/`, `/openapi.json` y una lista explícita de recursos CSS/JS. No se construyen rutas físicas desde la URL recibida. Métodos no admitidos en estas rutas responden 405 con Allow; rutas ajenas continúan con el despacho existente. No cambiar el bind local.
3. OpenAPI 3.0.3 declarado en TypeScript, serializado como JSON, con servidor relativo `/`, sin depender del puerto elegido. GET por identificador se incluye solo si existe puerto de lectura. Un archivo JSON independiente es alternativa posible, pero exigiría copia adicional al compilar.
4. Describir los datos observados: solicitudId, clienteId, unidadId, modalidad salon/recreo, fechaEvento {anio, mes, dia}, cantidadPersonas, serviciosSolicitados y opcionales horaInicio/horaFin {hora, minuto}, fechaFin. Ejemplos sintéticos completos y sin horario; no convertir opcionales en requeridos. Registrar respuestas POST 201/400/409/413/415/500/503, GET 200/400/404/503 y errores de despacho aplicables. Describir restricciones reales de ruta GET sin query ni cuerpo.
5. Configurar Swagger para solicitudes del mismo origen y desactivar validador externo. La página explica el alcance de demo y que POST escribe datos. Actualizar mensaje de arranque y crear `backend/README.md` con instalación, compilación, variable SQLite, arranque y uso de Try it out; conservar scripts y herramientas existentes salvo comandos de conveniencia estrictamente necesarios.

## Risks / Trade-offs

- Desfase entre OpenAPI y controladores → cotejar esquemas y respuestas mediante pruebas HTTP, incluidos errores y lectura opcional.
- Creer que una solicitud confirma una reserva → texto explícito en documentación y ejemplo, sin atribuir aprobación de decisiones pendientes.
- Dependencia adicional y recursos grandes → versión exacta, lockfile revisado y lista de archivos permitidos; no exposición de todo node_modules.
- Confundir demo con selección tecnológica aprobada → conservar la distinción de la propuesta y los documentos históricos intactos.

## Migration Plan

Tras aprobar esta revisión: instalar dependencia, implementar manejador y especificación, conectar servidor, documentar y verificar. No hay migración de datos. Reversión selectiva de la integración y dependencia sin tocar base SQLite ni cambios preexistentes. Tests y Verify preceden a revisión Git; staging, commit, push, Sync y Archive requieren sus autorizaciones propias.
