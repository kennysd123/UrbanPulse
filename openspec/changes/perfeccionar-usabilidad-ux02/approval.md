# Revisión del change

- **Estado metodológico:** Aprobada por el responsable → En implementación.
- **Revisión de artefactos:** proposal, design, tasks y deltas completados el 2026-12-09 sobre la base `69811537e24aa7cde9dab41cf8d19f1a04b00430` (tree `bb32c4d201957ccbc0fe4e1928ddbee52cf11e23`), en la rama `claude/sprint03-ux02-backend`.
- **Validación técnica:** superada. `openspec validate perfeccionar-usabilidad-ux02 --strict --no-interactive` respondió «Change 'perfeccionar-usabilidad-ux02' is valid» antes de Apply, y se repite tras los ajustes de diseño del Apply.
- **Aprobación de Apply:** autorizada por `URBANPULSE — SPRINT03 — UX02 — COHESIVE-BLOCKS-APPROVAL-APPLY-01 — R2`, una vez completado el expediente y superada su validación estricta.
- **Evidencia del responsable:** mandato `COHESIVE-BLOCKS-APPROVAL-APPLY-01 — R2`, recibido el 2026-12-09 (America/Lima). Sustituye los complementos de aprobación UX02 anteriores.
- **Verify limpio:** satisfactorio el 2026-12-09.
  - **Regresión global del backend** (`node scripts/run-tests.mjs`): 1878 pruebas, 1874 pasan, 0 fallan y 4 omitidas, las mismas 4 que en la base. Incluye las 10 pruebas UX02.
  - **`test-m05b`:** 30/30 en Windows.
  - **`test-m08`:** 133/133 con la huella de composición previa de la base.
  - **`tsc`:** 0 errores.
  - **`git diff --check`:** limpio.
  - **Secretos:** sin coincidencias de claves privadas, credenciales Mercado Pago ni tokens.

  - **`test-m05b` con materialización LF del commit `87259ef`:** 30/30.
  - **Commits locales:** `a2c122a`, `1132645` y `87259ef`, más el de este expediente.
- **Selección/staging y commit:** autorizados los commits locales cohesivos del backend UX02, tras verificar el diferencial, el inventario y los secretos, con Verify satisfactorio y staging explícito.
- **Push/PR:** sin autorización.
- **Sync:** sin autorización.
- **Cierre/Archive:** sin autorización.

## Decisiones del responsable

| Decisión | Estado | Condiciones registradas |
|---|---|---|
| DH-UX02-01 · Declaración del propietario | **Aprobada con condiciones** | Ver la lista posterior a esta tabla. |
| DH-UX02-02 · Operación compuesta | **Aprobada y ampliada** | Canchas independientes (configuración por defecto) y divisibles en dos (opcional por cancha); establecimientos mixtos; un único coordinador SQLite; rollback total; sin duplicados por reintentos; sin reasignar Reservas históricas; se preservan los recursos no afectados; concurrencia acreditada con la creación de reservas. |
| DH-UX02-03 · `horarios-tarifas` | **Aprobada** | Corte único; reutiliza M04, CF02, CF01, M05 y la política efectiva; sin petición por bloque; sin usar la agenda indeterminada como fuente; se mantiene el contrato de la agenda. |
| DH-UX02-04 · Filtros del propietario | **Aprobada** | `desde`, `hasta` y `recursoId`; fechas civiles de Lima; como máximo 31 días; medianoche explícita; filtros antes de paginar; cursor ligado a los filtros. |
| DH-UX02-05 · Correo de sesión | **Aprobada** | Solo el usuario autenticado; sin secretos ni datos ajenos. |
| DH-UX02-06 · Perfil editable | **Diferida** | Sin campos persistentes nuevos, fotografía, cambio de contraseña ni v9. |
| DH-UX02-07 · HTTPS local | **Aprobada la preparación técnica** | La instalación automática en `CurrentUser\Root` no está aprobada y requiere una autorización humana específica. |

Condiciones de DH-UX02-01:

- El propietario titular es la fuente válida sobre los compromisos externos de su establecimiento, con los tipos A, B y C.
- En el tipo B, se comprueba la representación de los compromisos en CF01.
- Se registran el declarante, el origen `declaracion-propietario`, la fecha, la revisión, el contexto, la huella, la ventana, el vencimiento y la revocación.
- No se emite ni se falsifica OBS01, no se crean acreditaciones ficticias, no se admiten establecimientos ajenos y no se eliminan controles técnicos.
- Se mantienen las acreditaciones del operador.

## Decisiones materiales tomadas dentro del mandato

Se toman dentro del alcance autorizado, sin nueva aprobación, y se registran para su revisión:

1. **Revisión espacial.** La guarda «cualquier compromiso futuro bloquea la revisión» se refina a «compromisos de los recursos cuya composición cambia, o que abarcan el inicio de la nueva vigencia». Cumple el mandato de preservar los recursos independientes no afectados y conserva el invariante del requisito.
2. **Contexto de la declaración del propietario.** No incluye la huella de composición del código, que sigue en OBS01. Incluye la instancia, la procedencia, el horario, la revisión y la huella de la propuesta.
3. **Sembrador de demostración UX02.** Emite OBS01 con `incluirNuevosRecursos: true`, una opción explícita del contrato del operador. Se implementa como opción explícita del operador: `--incluir-nuevos-recursos` y `-IncluirNuevosRecursos`. Por defecto vale `false`, como antes. La demo del responsable (joint-r2) no se modifica.
4. **Medianoche en los filtros.** Se aplica la intersección del intervalo de uso con el rango civil.

Decisiones tomadas durante el Apply, también dentro del mandato y para su revisión:

5. **Atribución de impedimentos en CF02.** Una Reserva confirmada conserva su retención hasta que vence. Una retención con el mismo intervalo y las mismas unidades que una Reserva incompatible se atribuye a la Reserva, de modo que `horarios-tarifas` informe `reservado` y no `ocupado`. La disponibilidad («No disponible») no cambia, y `condiciones-gras` y su versión canónica tampoco.
6. **Estado de configuración sobre la última revisión.** `GET configuracion-canchas` se calcula sobre la última revisión espacial, sea vigente o programada, para que una configuración con `desde` desplazado sea visible de inmediato (design D3).
7. **Huellas OpenAPI históricas.** Las pruebas de preservación de M04 (`m04-piloto.test.ts`) y M08 (`test-m08/preservacion.test.ts`) **no cambian sus huellas esperadas**. Se añade:
   - la comprobación exacta del único delta aprobado (`Principal.correo`, DH-UX02-05);
   - su retirada antes de calcular la huella;
   - la exclusión inventariada de las rutas y esquemas `UX02*`.

   Cualquier otro cambio del contrato histórico sigue fallando. No se reduce la guarda: se acota al delta aprobado.
8. **Script DH-UX02-07.** Usa EC P-256 en lugar de RSA (diseño B5 actualizado) y un `openssl.cnf` mínimo propio, porque la instalación local de openssl carece del suyo.
9. **Unicidad de retención por cliente (M05) en las pruebas.** Las pruebas UX02 usan un cliente distinto para cada retención simultánea. La regla `RETENCION_ACTIVA_EXISTENTE` no se modifica.

## Historial

- **2026-12-09 (America/Lima), Propose.** Claude preparó la propuesta DH-UX02-01 a 07 con el diagnóstico reproducido. No hubo Apply.
- **2026-12-09 (America/Lima), aprobación.** El responsable aprobó el mandato `COHESIVE-BLOCKS-APPROVAL-APPLY-01 — R2`. Claude completó el expediente por bloques B1–B6. RF13, PC-05, ADR-012 y las tareas 2.21 y 2.26 de M08 siguen abiertos.
- **2026-12-09 (America/Lima), Apply.**
  - **Bloques implementados:** B1–B4 en el backend, el script de B5 y `.gitattributes`. No hay migración: SQLite v8 basta.
  - **Coordinación con el frontend:** contratos entregados en `_runtime/UX02/FRONTEND-COHESIVE-BLOCKS-01.md` (sección 9), conservando el original.
  - **Límites respetados:** no hay instalación de certificados, push, merge, Sync ni Archive.
