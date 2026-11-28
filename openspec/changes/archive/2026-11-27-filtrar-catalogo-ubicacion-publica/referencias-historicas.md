# Referencias históricas de R1

## Identificación del expediente

- Change: `filtrar-catalogo-ubicacion-publica`.
- Revisión: R1.
- Fecha efectiva de Archive: 2026-11-27 (America/Lima).
- Commit de implementación: `ba723d9b101898b3bfc0e33f282714fb94f48880`.
- Commit de integración: `4d28f575fa9edb925d91d8b137c172fabee67c18`.
- Commit documental de Sync: `f80787b8c9756123c8c9bcc33706ad1c5e83d214`.
- Capacidad principal sincronizada: [consulta-catalogo-por-ubicacion](../../../specs/consulta-catalogo-por-ubicacion/spec.md).

## Cierre humano

El 27 de noviembre de 2026, el responsable aprobó expresamente el cierre y Archive mediante «UrbanPulse — Aprobación del cierre humano y Archive de R1». Aceptó los cuatro requisitos, los escenarios U01–U14, las ocho tareas, Apply y Verify, la publicación de la implementación en su rama original, la integración local, la regresión combinada y el commit documental de Sync.

El cierre cubre el criterio de ubicación de HU01 → RF01 en la demo local. El filtro por disponibilidad y la validación de rendimiento productivo siguen pendientes. La autorización cubre el traslado intacto del expediente y la creación de este índice. Staging, commit, publicación, integración y nuevos procesos de Sync quedan fuera de esta autorización.

## Referencias históricas

El traslado añadió un nivel a la ruta de los documentos. Los ocho enlaces originales se conservan como evidencia histórica y quedaron desfasados. La columna de destino ofrece enlaces equivalentes resueltos desde este expediente.

| ID | Documento original | Sección | Enlace relativo original | Destino desde el archivo | Estado |
|---|---|---|---|---|---|
| R01 | [proposal.md](proposal.md) | Impact | `../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md` | [HU01 e historias de usuario](../../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md) | Verificado |
| R02 | [proposal.md](proposal.md) | Impact | `../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md` | [RF01 y requisitos funcionales](../../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) | Verificado |
| R03 | [proposal.md](proposal.md) | Impact | `../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md` | [Decisiones arquitectónicas](../../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md) | Verificado |
| R04 | [proposal.md](proposal.md) | Impact | `../../../backend/README.md` | [README del backend](../../../../backend/README.md) | Verificado |
| R05 | [proposal.md](proposal.md) | Impact | `../../specs/documentacion-api-demo/spec.md` | [Documentación interactiva de la demo](../../../specs/documentacion-api-demo/spec.md) | Verificado |
| R06 | [design.md](design.md) | Context | `../../../backend/src/establecimientos/infraestructura/repositorio-catalogo-establecimientos-sql.ts` | [Repositorio del catálogo](../../../../backend/src/establecimientos/infraestructura/repositorio-catalogo-establecimientos-sql.ts) | Verificado |
| R07 | [design.md](design.md) | Context | `../../../Doc/04-modelo-c4/03-componentes-c3.md` | [Diagrama C3](../../../../Doc/04-modelo-c4/03-componentes-c3.md) | Verificado |
| R08 | [design.md](design.md) | Decisions | `../../../backend/src/solicitudes/presentacion/openapi-demo.ts` | [OpenAPI de la demo](../../../../backend/src/solicitudes/presentacion/openapi-demo.ts) | Verificado |

## Integridad documental

Se compararon los bytes de cada artefacto antes y después del traslado y se verificaron las huellas SHA-256.

| Artefacto | Antes del traslado | Después del traslado | Correspondencia |
|---|---|---|---|
| `.openspec.yaml` | `B1EA099A979036760749B7BB64FB02AED93A6B9D0A517BD5F8D2EC2E256D4674` | `B1EA099A979036760749B7BB64FB02AED93A6B9D0A517BD5F8D2EC2E256D4674` | Idéntico |
| `proposal.md` | `F788D5E910915C0F7E219E22FFE7F2E6CC7E584D1458521DD36AF5E051F49789` | `F788D5E910915C0F7E219E22FFE7F2E6CC7E584D1458521DD36AF5E051F49789` | Idéntico |
| `design.md` | `567D48A96479F1338A4FE889BADD7EF1DF7436270F4513AEF75742D5AEDCFD49` | `567D48A96479F1338A4FE889BADD7EF1DF7436270F4513AEF75742D5AEDCFD49` | Idéntico |
| `specs/consulta-catalogo-por-ubicacion/spec.md` | `15AEE57B9C434FAB1A0B8048AE627CDC17A0AF5F5A49E5A610A23D98CE79F96B` | `15AEE57B9C434FAB1A0B8048AE627CDC17A0AF5F5A49E5A610A23D98CE79F96B` | Idéntico |
| `tasks.md` | `F971A291CB0D4DC28653DB4F806734BFF4B2AFAA2ECA8A549FDB3099E0B7B78B` | `F971A291CB0D4DC28653DB4F806734BFF4B2AFAA2ECA8A549FDB3099E0B7B78B` | Idéntico |
| `approval.md` | `EAC7F5457357121F4FB820442C389745DA6E3779FA4DACBD4A0B2CE61F57FC3D` | `EAC7F5457357121F4FB820442C389745DA6E3779FA4DACBD4A0B2CE61F57FC3D` | Idéntico |

## Alcance del índice

Este documento complementa el expediente y conserva la navegación histórica. La propuesta, el diseño y la aprobación originales mantienen su función. El índice carece de efecto normativo: no introduce requisitos, no modifica R1, no constituye una capacidad de OpenSpec y no establece una convención general para futuros changes.
