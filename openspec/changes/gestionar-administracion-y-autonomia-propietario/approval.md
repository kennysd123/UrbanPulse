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

## Ampliación ADM01-E (fotografías y observaciones)

- Autorización: mandato `URBANPULSE — ADM01-E — MEDIA-R2-COHESIVE-APPLY-VERIFY-01` del 12/12/2026, que autoriza Diagnose, diseño consolidado, actualización normativa y OpenSpec, Apply backend y frontend, integración, Verify integrado, prueba acotada en R2, commits locales cohesivos e integración en `integration/adm01`, sin un ciclo adicional de Propose/aprobación. Se amplía este change (no se crea otro) por cohesión con el candidato ADM01 pendiente de aceptación.
- Base: `42126fb` (tree `edc0e30`). Ramas: `claude/adm01-e-multimedia` (backend) y `antigravity/adm01-e-multimedia` (frontend).
- Identificadores comprobados libres: HU17, RF23, ADR-015 y D-13–D-20.
- Fuera de la autorización: merge hacia `main`, push, despliegue (INF01), Sync y Archive; bucket de producción, otros productos de Cloudflare y cambios de configuración global.

| ID | Estado | Decisión |
|---|---|---|
| D-13 | Aprobada (mandato ADM01-E) | HU17/RF23: galerías opcionales por establecimiento (10) y por recurso (5); 5 MB; JPG, JPEG, PNG y WebP; una portada con reemplazo determinista (primera del orden restante); borrador, publicado y suspendido gestionables; retirado solo consulta; recurso inactivo gestionable y no público; administrador solo lectura; sin efectos sobre publicación, OBS01, declaraciones, horarios, tarifas, reservas ni pagos. |
| D-14 | Aprobada (mandato ADM01-E) | ADR-015: almacén de objetos sustituible; Cloudflare R2 por API S3 (`@aws-sdk/client-s3`) con bucket privado `urbanpulse-media-dev`; adaptador local persistente y aislado en memoria; deshabilitado por defecto; credenciales en archivo privado fuera del repositorio, nunca en Git, OpenAPI, registros ni `VITE_`. |
| D-15 | Aprobada (mandato ADM01-E) | Procesamiento con Sharp fuera de transacciones y con concurrencia acotada (2 activos, 6 en espera, luego 503): validación por firma y coherencia, límites de dimensiones y píxeles, sin animación; orientación corregida, metadatos y ubicación retirados; principal ≤ 1920 px y miniatura ≤ 480 px en WebP (calidad 82/76). |
| D-16 | Aprobada (mandato ADM01-E) | Consistencia: pendiente → objetos → publicación; fallos e incertidumbre dejan fallida y obligaciones persistentes de limpieza; conciliador interno (inicio, cada 60 s y tras mutaciones) con espera creciente; nunca borra claves no registradas o en uso; reemplazo sin retirar la anterior antes de tiempo; `Idempotency-Key` opcional con comparación de huella; sin reenvío a ciegas. |
| D-17 | Aprobada (mandato ADM01-E) | Migración aditiva v10 (`multimedia_fotografias`, `multimedia_limpiezas`) en la autoridad existente con guarda v9, copia previa, integridad y FK; escritor `m02-m03-multimedia` en la identidad de la autoridad; reemisión de la acreditación OBS01 tras el cambio de backend. |
| D-18 | Aprobada (mandato ADM01-E) | API: 12 operaciones nuevas (galería, carga, organización, eliminación, reemplazo y contenido, por establecimiento y por recurso) y 3 ampliadas (catálogo, ficha y revisión administrativa) con la extensión `x-urbanpulse-adm01-e`; contenido entregado por el backend con `Cache-Control: private, no-cache`, ETag estable, `Vary: Cookie` y CSP `sandbox`; proxy Vite ampliado; total 79 operaciones. |
| D-19 | Aprobada (mandato ADM01-E) | Observaciones ADM01: 24.1 corregida en el contrato (la ficha devolvía siempre `horariosAtencion: []`; ahora proyecta el horario vigente); 24.2 y 24.3 en el frontend; 24.4 paginación con más de 20 cuentas sintéticas; 24.5 aprovisionamiento interactivo o procedimiento manual; 24.6 revisión del límite de vigencia del retiro programado sin debilitar garantías; 24.7 se conserva el aviso de horas nuevas. |
| D-20 | Aprobada (mandato ADM01-E) | Experiencia: asistente de seis pasos con Fotografías opcional, creación del borrador antes de cargar, reintento individual, vocabulario natural sin términos técnicos, identidad púrpura y horas en 12 h. Mandato frontend entregado a Antigravity en `_runtime/ADM01-E/MANDATO-FRONTEND-ADM01-E.md`. |

## Aceptación personal parcial e integración en `main` (2026-12-12)

- Autorización: mandato `URBANPULSE — ADM01 + ADM01-E — CONSOLIDATED-MAIN-RELEASE-01` del 12/12/2026. El responsable revisó personalmente el candidato `6319fe2` (tree `4768742`) y autoriza incorporarlo a `main` antes de comenzar nuevas funcionalidades, con Sync y Archive de los changes elegibles, commits, push normal a `origin/main` y verificación de CI.
- **Alcance de la aceptación: parcial.** No es una aprobación incondicional de todos los escenarios de aceptación ni la aceptación definitiva de todas las tareas OpenSpec. Este registro reproduce lo comunicado por el responsable y no añade comprobaciones que no realizó.
- Aspectos valorados favorablemente:
  - el proceso inicial de registro del establecimiento resulta adecuado;
  - la incorporación de fotografías constituye una mejora favorable;
  - conviene integrar la versión actual en `main` antes de desarrollar nuevas funcionalidades.
- Observaciones pendientes (trasladadas al backlog de UX03-GEO01, [`Doc/05-planificacion/02-proyecto-final/BACKLOG-UX03-GEO01.md`](../../../Doc/05-planificacion/02-proyecto-final/BACKLOG-UX03-GEO01.md); ninguna se declara resuelta):
  1. el registro de recursos resulta poco intuitivo;
  2. la configuración de canchas presenta una dificultad de uso considerable;
  3. durante la edición de establecimientos no se pudo activar o configurar adecuadamente la comunicación mediante WhatsApp (incidencia funcional pendiente de diagnóstico; no se presume su causa);
  4. el propietario necesita configurar y editar los horarios de atención del establecimiento;
  5. se requiere un proveedor de mapas para seleccionar la ubicación de los establecimientos y facilitar que los clientes lleguen a ellos;
  6. se requiere mejorar la continuidad entre registro de recursos, configuración de canchas, horarios, tarifas y activación.
- Efecto sobre las tareas: 3.8 y 4.12 registran la aceptación parcial y siguen abiertas hasta la aceptación definitiva; 4.10 sigue abierta porque 24.5 (aprovisionamiento interactivo con contraseña oculta) no fue ejecutado por el responsable ni acreditado por el agente. El change queda abierto en `main` y **no se archiva**; sus deltas se sincronizaron en `openspec/specs/` después de los de UX02.

## Contradicción resuelta

- **Fuentes:** `Doc/01-analisis-de-sistema/01-actores.md` (notas), HU11 en `02-historias-del-usuarios.md` y `AGENTS.md` §4.
- **Contenido anterior:** el administrador solo gestionaba establecimientos (RF15) y AGENTS.md prohibía ampliar su alcance a la gestión de usuarios.
- **Resolución:** el responsable autorizó expresamente la ampliación (D-01/D-02). Se actualizaron los tres documentos y AGENTS.md §3–§4 con HU15, HU16, RF21 y RF22.
- **Desfase documental residual (no editado, etapas cerradas):** `06-driver-arquitectonicos.md`, `07-decisiones-arquitectonicas.md` (catálogo ADR y tabla de desfases gráficos), `08-escenarios-atributos-calidad.md`, `ADR-011`, `diseño-interno-de-modulos.md` y `05-codigo-c4-establecimientos-redis.md` conservan frases históricas que excluyen la gestión de usuarios. Su actualización requiere una indicación expresa del responsable.

## Historial

- 2026-12-11 · Diagnose + Propose (mandato `ADM01 — ADMINISTRATION-OWNER-AUTONOMY-COHESIVE-BLOCK-01`). Change creado con `openspec new change`.
- 2026-12-11 · Aprobación consolidada (`CONSOLIDATED-APPROVAL-APPLY-VERIFY-01`). Precisiones incorporadas a proposal, design, tasks y deltas; validación estricta; inicio de Apply.
- 2026-12-12 · Ampliación ADM01-E (`MEDIA-R2-COHESIVE-APPLY-VERIFY-01`): D-13–D-20, HU17, RF23 y ADR-015; deltas de establecimientos y recursos (backend y web); Apply backend y mandato frontend.
- 2026-12-12 · Aceptación personal parcial e integración en `main` (`CONSOLIDATED-MAIN-RELEASE-01`): observaciones trasladadas a UX03-GEO01; Sync de los deltas tras UX02 (con el título histórico del escenario «Renovación ante un cambio de contexto» conservado en el delta de disponibilidad); sin Archive.
