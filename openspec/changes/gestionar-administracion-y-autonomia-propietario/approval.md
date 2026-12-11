# Revisión del change

- Estado metodológico: Aprobado para Apply y Verify → Apply en curso.
- Revisión de artefactos: proposal, design, tasks y ocho deltas preparados el 2026-12-11 sobre la base `f7ee11fd46a28866b6f649bc3247878244ed1ce6` (tree `8832a99`), rama `claude/adm01-administracion-autonomia`, worktree `D:/UrbanPulse-Worktrees/ADM01-Claude`, y ajustados con las precisiones del mandato de aprobación.
- Validación técnica: `openspec validate 'gestionar-administracion-y-autonomia-propietario' --strict --no-interactive` válido. Dos avisos `INFO` esperados: los MODIFIED de «Declaración operativa del propietario sobre compromisos externos» y de «Configuración compuesta de canchas independientes y divisibles» modifican requisitos que añade `perfeccionar-usabilidad-ux02`, aún sin Sync.
- Aprobación Apply: **concedida** el 2026-12-11 por el responsable mediante `URBANPULSE — ADM01 — CONSOLIDATED-APPROVAL-APPLY-VERIFY-01`, sobre la propuesta preparada en `ADMINISTRATION-OWNER-AUTONOMY-COHESIVE-BLOCK-01`.
- Autorizaciones incluidas: registrar la aprobación; actualizar los documentos normativos afectados; ajustar proposal, design, tasks y deltas; Apply; Verify; entregar el mandato frontend; commits locales cohesivos con staging explícito e identidad del responsable; integración interna de los candidatos verificados en `integration/adm01`.
- Fuera de esta autorización: merge hacia `main`, push, despliegue, Sync y Archive, que se decidirán en una única autorización consolidada después de la validación personal del responsable.
- Evidencia del responsable: pendiente (validación personal del candidato integrado).
- Verify limpio: pendiente.
- Sync: pendiente. Orden obligatorio: `perfeccionar-usabilidad-ux02` antes que este change, porque este modifica requisitos añadidos por UX02 en `gestion-operativa-disponibilidad` y `gestion-operativa-recursos`.
- Cierre/Archive: pendiente del responsable.

## Decisiones aprobadas y precisiones obligatorias

| ID | Estado | Precisiones del mandato incorporadas |
|---|---|---|
| D-01 | Aprobada | Alcance del administrador ampliado: listar, buscar y filtrar usuarios, consultar detalles, suspender y reactivar cuentas ordinarias, y aprobar o rechazar solicitudes del rol propietario. Sin gestión arbitraria de privilegios. Identificadores comprobados libres: HU15, HU16, RF21 y RF22 (sin colisión; sin renumerar). |
| D-02 | Aprobada | La aprobación concede solo el rol propietario y conserva cliente; ninguna ruta HTTP asigna administrador; solicitud y concesión en una misma transacción; motivo de rechazo, trazabilidad, protección ante concurrencia y consulta del resultado. |
| D-03 | Aprobada | La suspensión revoca sesiones, impide iniciar sesión, conserva reservas, pagos, obligaciones, saldos y titularidades, no suspende establecimientos ni administradores. Revisión financiera conjunta: se rechaza temporalmente (`409 operaciones_en_curso`) con retenciones vigentes o intentos de pago en curso o inciertos del cliente. |
| D-04 | Aprobada | Suspensión reversible de establecimientos con motivo y trazabilidad, publicación como dimensión independiente, visibilidad pública retirada, reservas confirmadas conservadas, acceso del propietario a historial y agenda. Guarda financiera: retención vigente no confirmada, intento pendiente, preparado o incierto; no basta la ausencia de retención. Carreras con inicio, intento financiero, confirmación y recuperación serializadas por la frontera de escritura. Sin permisos financieros nuevos. |
| D-05 | Aprobada | Acreditación técnica de instancia emitida solo por el operador (CLI o sembrador oficial), con manifiesto completo, vínculos técnicos, vencimiento, revocación y trazabilidad; evaluación de procedencia por establecimiento y recurso; precedencia de la acreditación de establecimiento sin eludir una revocada, vencida o inválida; separación respecto de la declaración del propietario. Vigencia: 7 días en demostración; 24 horas en otros entornos; producción sin habilitar. |
| D-06 | Aprobada | Cambio de horario compatible con vigencia mínima de mañana; rechazo sin escrituras parciales con conflictos (cancha, fecha, horas, tipo) sin datos de clientes; vigencia sugerida sobre el universo completo; 20 conflictos más el total; revalidación en cada intento. |
| D-07 | Aprobada | Declaración desvinculada de la revisión de horario. Reutilización de declaraciones anteriores solo si están vigentes, cubren el ámbito y la ventana, no están revocadas, coinciden en instancia y procedencia y su revisión espacial sigue aplicada; sin ampliar retrospectivamente su cobertura. Las franjas abiertas después de una declaración no se presumen libres de compromisos externos. |
| D-08 | Aprobada | Crear, combinar, configurar divisiones, separar (dos variantes), retirar y programar; independientes por defecto; editor de bajo nivel fuera de la navegación habitual. Protección de configuraciones futuras sobre reservas, retenciones y ocupaciones posteriores, resuelta por la revisión aplicable al periodo de uso y en la misma transacción que M05. Materialización idempotente tras reiniciar; sin borrar recursos históricos. |
| D-09 | Aprobada | Migración aditiva v9 de cinco tablas en la autoridad existente, sin modificar migraciones históricas; guardas de huella v8, integridad y claves foráneas; restricciones contra estados parciales; pruebas en bases aisladas; copia previa (`VACUUM INTO`) antes de migrar una base existente. La base personal del responsable no se migra en Apply ni en Verify. Sin restauración destructiva automática. |
| D-10 | Aprobada | `administrador@urbanpulse.test` con el aprovisionamiento oficial: sembrador en bases nuevas de demostración y `npm run aprovisionar` (entrada oculta) en bases existentes. Sin credenciales reales ni segunda aplicación administrativa. |
| D-11 | Aprobada | Cada operación M05 verifica el rol que exige su contrato y la titularidad; una cuenta cliente + propietario opera en ambos papeles; sin selector de rol que sustituya comprobaciones. |
| D-12 | Aprobada | Edición publicada de nombre, descripción y referencia con actor, fecha y valores anteriores; dirección, distrito, coordenadas y titularidad bloqueados; sin efecto sobre reservas existentes. |

## Contradicción resuelta

- **Fuentes:** `Doc/01-analisis-de-sistema/01-actores.md` (notas), HU11 en `02-historias-del-usuarios.md` y `AGENTS.md` §4.
- **Contenido anterior:** el administrador solo gestionaba establecimientos (RF15) y AGENTS.md prohibía ampliar su alcance a la gestión de usuarios.
- **Resolución:** el responsable autorizó expresamente la ampliación (D-01/D-02). Se actualizaron los tres documentos y AGENTS.md §3–§4 con HU15, HU16, RF21 y RF22.
- **Desfase documental residual (no editado, etapas cerradas):** `06-driver-arquitectonicos.md`, `07-decisiones-arquitectonicas.md` (catálogo ADR y tabla de desfases gráficos), `08-escenarios-atributos-calidad.md`, `ADR-011`, `diseño-interno-de-modulos.md` y `05-codigo-c4-establecimientos-redis.md` conservan frases históricas que excluyen la gestión de usuarios. Su actualización requiere una indicación expresa del responsable.

## Historial

- 2026-12-11 · Diagnose + Propose (mandato `ADM01 — ADMINISTRATION-OWNER-AUTONOMY-COHESIVE-BLOCK-01`). Change creado con `openspec new change`.
- 2026-12-11 · Aprobación consolidada (`CONSOLIDATED-APPROVAL-APPLY-VERIFY-01`). Precisiones incorporadas a proposal, design, tasks y deltas; validación estricta; inicio de Apply.
