# Revisión del change UX03-GEO01

- Estado metodológico: Apply autorizado sobre R1 ratificada con precisiones R1.1. Evidencia del responsable del 13/12/2026, mandato PRODUCTION-RATIFICATION-PARALLEL-APPLY-VERIFY-01 §§2, 5, 35–45. R1 verificada 12/12 con SHA-256 del manifiesto 47F4388FBFE17FDF6D2D25BD4AE6D9F59A8A7F769399A6DA8202E7F19B78C207, preservada en instantaneas/R1. Revisión congelada R1.1 en instantaneas/R1.1 y MANIFIESTO-R1.1.sha256 bajo D:/UrbanPulse-Worktrees/_runtime/UX03-GEO01.
- Base fc23be099ee846190fb689e3e5892d289574c2b7. Once decisiones ratificadas con Google Maps JavaScript API condicionado, captura, apertura y compartir. SQLite v11 aditiva en entornos aislados. Staging y commits locales tras verificar, integración local tras ambos candidatos. Verify integrado y aceptación pendientes. Sin Sync, Archive, merge a main, push ni despliegue.

## Inventario revisable

| Delta existente | Requisitos | Escenarios |
|---|---:|---:|
| [Establecimientos](specs/gestion-operativa-establecimientos/spec.md) | 6 | 14 |
| [Establecimientos web](specs/gestion-operativa-establecimientos-web/spec.md) | 5 | 19 |
| [Recursos web](specs/gestion-operativa-recursos-web/spec.md) | 2 | 4 |
| [Disponibilidad](specs/gestion-operativa-disponibilidad/spec.md) | 2 | 8 |

15 requisitos (5 modificados y 10 añadidos), 45 escenarios incluidos los conservados, cuatro capacidades afectadas y cero nuevas, 32 tareas previstas con 14 E2E. Ocho operaciones ampliadas y una nueva. Ver [propuesta](proposal.md), [diseño](design.md), [tareas](tasks.md) y matriz de archivos del mandato.

## Historial

13/12/2026 · Diagnóstico documental y de código y Propose R1. Sin ejecución funcional. Se mantienen ADM01 3.8, ADM01-E 4.10 y 4.12, UX02 7.1–7.4 y CI 5.6 y 6.5 abiertos. No atribuir evidencia nueva a resultados históricos.

13/12/2026 · Apply de Codex reanudado por CODEX-RESUME-01. Se conserva la instantánea R1.1 (SHA-256 del manifiesto 43EE02AC2CE297B84151E5772D9B7DC039123EF6ED0D10C2AE7CA85D7B218F3F). La fila D-GEO01-01 de la copia operativa se ajusta al mandato y al diseño ratificado de Google Maps JavaScript API. Se conserva Leaflet únicamente como antecedente. Sin habilitar tráfico externo.

Pruebas focalizadas de ADM01 y UX03 con SQLite independiente, 38 aprobadas. Recorrido HTTPS previo a la integración con pago de demostración, 28 comprobaciones y 5 adicionales tras reinicio. Comprobados por separado la persistencia del punto y la semana informativa, la privacidad del contacto y la revocación. La composición con registro expone 80 operaciones y el proxy admite 78. Los dos retornos de Mercado Pago quedan fuera. Las tareas 1.2 y 2.6 esperan el cotejo con el candidato frontend. La integración, los 14 recorridos de navegador, Verify conjunto y aceptación personal permanecen abiertos.

La regresión global de backend incluye 1.942 pruebas, con 1.938 aprobadas, cero fallos y cuatro omisiones de enlaces simbólicos por permisos en Windows. Se conservan las expectativas históricas de M03 y M04 comprobando por separado la nueva operación administrativa.

## Integración local UX03-GEO01 · 13/12/2026

FULL-INTEGRATION-VERIFY-01 e INTEGRATION-RESUME-01 autorizan integración y commits locales. El expediente ratificado R1.1 se conserva. Esta nota actualiza el estado de ejecución de la sección anterior. La aceptación personal y el cierre siguen pendientes.

- 1.2 y 2.6 contrastadas con los consumidores integrados. De las 80 operaciones de OpenAPI, el proxy cubre 78 y excluye ambos retornos de Mercado Pago. Swagger y el flujo HTTPS oficial pasaron.
- 3.1–3.4 y 4.1–4.8, 4.10–4.11, 4.13–4.15 verificadas con las suites, Chrome y SQLite v11. Se recuperó la respuesta de alta con la misma clave y se reintentó una foto de dos canchas sin duplicar recursos. Se comprobó persistencia y renovación de OBS01. R2 real terminó con cero objetos de ensayo y cero limpiezas pendientes.
- 4.18 cubre la revisión del diferencial, el índice, la selección explícita y el relevo local. La autorización no se extiende a publicación, Sync ni Archive.
- Siguen abiertas 3.5, 3.6, 4.9, 4.12 y 4.16 en su parte cartográfica. Selección en doble aislado sin persistir, fallo de carga inducido y enlace externo no acreditan atribución, teselas o captura real. Ambas habilitaciones siguen apagadas. La tarea 4.17 requiere aceptación OBS-ACE-01–06 y Verify final.
- Regresión integrada de 2.204 aprobadas, 0 fallidas y 4 omitidas en Windows. El expediente local e2e-integrado conserva los registros y el informe. Se mantienen las obligaciones previas de ADM01, ADM01-E, UX02 y CI.

## GEOAPIFY-PRODUCTION-COMPLETION-01 · 14/12/2026

El responsable seleccionó Leaflet y Geoapify como mapa visual y autorizó la adaptación sobre el candidato d826a3b. Esta decisión reemplaza la selección condicionada de Google Maps JavaScript API en D-GEO01-01. Conserva Google Maps URLs, SQLite v11, confirmación y revisión. R1.1 y los resultados del 13/12 se preservan. La decisión no acredita pruebas reales ni aceptación personal.

## GEOAPIFY-FULL-INTEGRATION-VERIFY-01 · 14/12/2026

El responsable autorizó integrar el frontend 42ce01a en el candidato 9a26799 y habilitar Geoapify real para aceptación. El merge local 6a8ca29 conserva los consumidores y el contrato. El ajuste b010788 mantiene una botonera de zoom por mapa, evita seleccionar sobre un mapa fallido y distingue los siete días ISO de M04.

- **3.5 y 3.6**. Suite aislada y Chrome en 1280 × 900 y 360 × 800. Carga a demanda, atribución enlazada, zoom, teclado, toque, arrastre, reconfirmación y liberación del mapa. La suite comprueba medianoche, horario no informado y URL de compartición. Se conserva la evidencia de copia del recorrido integrado anterior.
- **4.9**. Captura real sobre teselas estándar de Geoapify, alta, edición, corrección de publicado y decisión administrativa. Las coordenadas públicas solo cambiaron al aprobar. SQLite v11 conservó el punto al reiniciar. GPS del navegador con permiso denegado y posición de prueba autorizada. Google Maps externo mostró rutas al destino de ensayo. No se acredita navegación GPS en calle ni precisión de un establecimiento real.
- **4.12**. Se interrumpieron las imágenes en Chrome. Se conservó el formulario, la dirección y Cómo llegar. Se comprobó el reintento. Con el bloqueo aún activo el cliente pudo consultar catálogo y disponibilidad y completar una reserva de demostración en el establecimiento sembrado.
- **4.16**. Regresión integrada, TypeScript, build HTTPS, fronteras, contratos, controles de Git y OpenSpec. Se conserva la verificación previa de R2, sin repetir cargas sobre aceptación. El registro externo geoapify/integrado contiene evidencias, resultado y límites de la prueba real.

Permanece abierta **4.17** para OBS-ACE-01–06 y revisión final por el responsable. No se cierran obligaciones previas ni se autoriza publicación, Sync o Archive.

## FINAL-UX-POLISH-MAIN-RELEASE-01 · 14/12/2026

El responsable comunicó su conformidad personal con el candidato integrado 35bc1a5, incluida la cartografía real Leaflet y Geoapify. Autorizó UX-F01–06 y solicitó Cómo llegar desde el detalle de Mis reservas tras observar que allí solo podía copiar las coordenadas. Autorizó además Sync, publicación y Archive condicionado. Esta autorización actualiza los límites de la nota anterior.

| Observación | Evidencia técnica y visual de Codex | Declaración personal |
| --- | --- | --- |
| OBS-ACE-01 | Alta individual y compuesta, recuperación de fotos | Conformidad general |
| OBS-ACE-02 | Configuración y distribución de canchas | Conformidad general |
| OBS-ACE-03 | WhatsApp y consentimiento por número | Conformidad general |
| OBS-ACE-04 | Semana y excepciones por cancha | Conformidad general |
| OBS-ACE-05 | Captura real, corrección revisada, ficha y detalle con mapa diferido | Cartografía real conforme y observación sobre el detalle |
| OBS-ACE-06 | Continuidad de alta, horarios, tarifas y guía | Conformidad general |

La evidencia de Codex para UX-F01–07 incluye pruebas aisladas y Chrome en escritorio y móvil con datos de ensayo. No se atribuyen al responsable recorridos individuales no comunicados ni aceptación personal de la versión posterior. Queda abierta 4.17 por ese contraste personal pendiente. No impide publicar según el mandato, pero impide Archive. Se mantienen las obligaciones independientes de ADM01, ADM01-E, UX02 y CI.
