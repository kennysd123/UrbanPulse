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
