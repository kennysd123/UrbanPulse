# DDL consolidado candidato, orden y OBS01 — Incremento A

**Bloqueo 02 con solución de diseño, pendiente de ratificación conjunta.** Las tablas y el orden siguientes son candidatos. SQLite operativa sigue en v5. **v6 es candidata** si Codex 01 confirma que el próximo paso del coordinador está libre de una migración aprobada incompatible. La cadena registrada inspeccionada termina en v5 y los anexos de A aún no reservan número. Esto no acredita ausencia de una aprobación fuera de las fuentes accesibles ni asigna versión. El delta financiero sigue bajo custodia de Codex 02 y el registro global bajo Codex 01.

## Definición candidata

DDL textual para revisión. Los padres v5 `establecimientos`, `recursos`, `usuarios_cuenta` y `cf01_unidades` se conservan. UTC en milisegundos para instantes persistidos de A. Las formas JSON son documentos cerrados validados en Aplicación y versionados. `json_valid` solo protege su representación. El código de escritura acredita vigencia, titularidad y coherencia de fuentes en la misma conexión.

```sql
-- 1. M02 política de establecimiento, M03 específicos de recurso.
CREATE TABLE m02_a_politicas_gras (
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL CHECK (revision > 0),
  desde_ms INTEGER NOT NULL,
  hasta_ms INTEGER CHECK (hasta_ms > desde_ms),
  politica_json TEXT NOT NULL CHECK (json_valid(politica_json)),
  actor_id TEXT NOT NULL REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  registrada_en_ms INTEGER NOT NULL,
  PRIMARY KEY (establecimiento_id, revision),
  UNIQUE (establecimiento_id, desde_ms)
) STRICT;

CREATE TABLE m03_a_configuraciones_gras (
  recurso_id TEXT NOT NULL REFERENCES recursos(id) ON DELETE RESTRICT,
  revision INTEGER NOT NULL CHECK (revision > 0),
  desde_ms INTEGER NOT NULL,
  hasta_ms INTEGER CHECK (hasta_ms > desde_ms),
  especificos_json TEXT NOT NULL CHECK (json_valid(especificos_json)),
  actor_id TEXT NOT NULL REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  registrada_en_ms INTEGER NOT NULL,
  PRIMARY KEY (recurso_id, revision),
  UNIQUE (recurso_id, desde_ms)
) STRICT;

-- 2. M05: sujeto, retención, ocupaciones de retención e instantánea.
CREATE TABLE m05_a_inicios_gras (
  proceso_id TEXT PRIMARY KEY NOT NULL,
  cliente_id TEXT NOT NULL REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  establecimiento_id TEXT NOT NULL REFERENCES establecimientos(id) ON DELETE RESTRICT,
  recurso_id TEXT NOT NULL REFERENCES recursos(id) ON DELETE RESTRICT,
  UNIQUE (proceso_id, cliente_id),
  UNIQUE (proceso_id, establecimiento_id)
) STRICT;

CREATE TABLE m05_a_retenciones_gras (
  retencion_id TEXT PRIMARY KEY NOT NULL,
  proceso_id TEXT NOT NULL UNIQUE REFERENCES m05_a_inicios_gras(proceso_id) ON DELETE RESTRICT,
  adquirida_en_ms INTEGER NOT NULL,
  vence_en_ms INTEGER NOT NULL CHECK (vence_en_ms = adquirida_en_ms + 600000),
  inicio_uso_ms INTEGER NOT NULL,
  fin_uso_ms INTEGER NOT NULL CHECK (fin_uso_ms > inicio_uso_ms),
  UNIQUE (proceso_id, retencion_id)
) STRICT;

CREATE TABLE m05_a_retencion_unidades (
  proceso_id TEXT NOT NULL,
  retencion_id TEXT NOT NULL,
  establecimiento_id TEXT NOT NULL,
  unidad_id TEXT NOT NULL,
  PRIMARY KEY (retencion_id, unidad_id),
  FOREIGN KEY (proceso_id, retencion_id)
    REFERENCES m05_a_retenciones_gras(proceso_id, retencion_id) ON DELETE RESTRICT,
  FOREIGN KEY (proceso_id, establecimiento_id)
    REFERENCES m05_a_inicios_gras(proceso_id, establecimiento_id) ON DELETE RESTRICT,
  FOREIGN KEY (establecimiento_id, unidad_id)
    REFERENCES cf01_unidades(establecimiento_id, id) ON DELETE RESTRICT
) STRICT;

CREATE INDEX m05_a_retencion_por_unidad
  ON m05_a_retencion_unidades (establecimiento_id, unidad_id, retencion_id);

CREATE TABLE m05_a_instantaneas_gras (
  proceso_id TEXT PRIMARY KEY NOT NULL,
  retencion_id TEXT NOT NULL,
  condiciones_version TEXT NOT NULL,
  huella TEXT NOT NULL CHECK (length(huella) = 64 AND huella NOT GLOB '*[^0-9a-f]*'),
  instantanea_json TEXT NOT NULL CHECK (json_valid(instantanea_json)),
  UNIQUE (proceso_id, retencion_id, condiciones_version, huella),
  FOREIGN KEY (proceso_id, retencion_id)
    REFERENCES m05_a_retenciones_gras(proceso_id, retencion_id) ON DELETE RESTRICT
) STRICT;

-- 3. M08: identidad local, obligación y operación participantes.
CREATE TABLE m08_a_receptores (
  receptor_id TEXT PRIMARY KEY NOT NULL,
  propietario_id TEXT NOT NULL UNIQUE REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  emitido_en_ms INTEGER NOT NULL,
  UNIQUE (receptor_id, propietario_id)
) STRICT;

CREATE TABLE m08_a_obligaciones (
  obligacion_id TEXT PRIMARY KEY NOT NULL,
  autoridad TEXT NOT NULL CHECK (autoridad = 'M05'),
  proceso_id TEXT NOT NULL UNIQUE,
  retencion_id TEXT NOT NULL,
  condiciones_version TEXT NOT NULL,
  huella_instantanea TEXT NOT NULL,
  cliente_id TEXT NOT NULL,
  propietario_id TEXT NOT NULL,
  receptor_id TEXT NOT NULL,
  categoria TEXT NOT NULL CHECK (categoria = 'gras'),
  moneda TEXT NOT NULL CHECK (moneda = 'PEN'),
  modo_pago TEXT NOT NULL CHECK (modo_pago IN ('total','adelanto','eleccion')),
  opcion TEXT NOT NULL CHECK (opcion IN ('total','adelanto')),
  total_centimos INTEGER NOT NULL CHECK (total_centimos BETWEEN 1 AND 9007199254740991),
  adelanto_centimos INTEGER CHECK (adelanto_centimos BETWEEN 1 AND total_centimos),
  requerido_centimos INTEGER NOT NULL,
  CHECK ((modo_pago = 'total' AND adelanto_centimos IS NULL) OR
         (modo_pago <> 'total' AND adelanto_centimos IS NOT NULL)),
  CHECK (modo_pago = 'eleccion' OR modo_pago = opcion),
  CHECK ((opcion = 'total' AND requerido_centimos = total_centimos) OR
         (opcion = 'adelanto' AND adelanto_centimos IS NOT NULL AND requerido_centimos = adelanto_centimos)),
  UNIQUE (obligacion_id, proceso_id),
  FOREIGN KEY (proceso_id, cliente_id)
    REFERENCES m05_a_inicios_gras(proceso_id, cliente_id) ON DELETE RESTRICT,
  FOREIGN KEY (proceso_id, retencion_id, condiciones_version, huella_instantanea)
    REFERENCES m05_a_instantaneas_gras(proceso_id, retencion_id, condiciones_version, huella) ON DELETE RESTRICT,
  FOREIGN KEY (receptor_id, propietario_id)
    REFERENCES m08_a_receptores(receptor_id, propietario_id) ON DELETE RESTRICT
) STRICT;

CREATE INDEX m08_a_obligacion_por_actor ON m08_a_obligaciones (cliente_id, obligacion_id);

CREATE TABLE m08_a_operaciones (
  operacion_id TEXT PRIMARY KEY NOT NULL,
  obligacion_id TEXT NOT NULL UNIQUE,
  proceso_id TEXT NOT NULL,
  fijada_en_ms INTEGER NOT NULL,
  UNIQUE (operacion_id, obligacion_id, proceso_id),
  FOREIGN KEY (obligacion_id, proceso_id)
    REFERENCES m08_a_obligaciones(obligacion_id, proceso_id) ON DELETE RESTRICT
) STRICT;

-- 4. Resultado de M05, idempotencia de cada módulo e historial.
CREATE TABLE m05_a_resultados_inicio (
  proceso_id TEXT PRIMARY KEY NOT NULL,
  retencion_id TEXT NOT NULL,
  operacion_id TEXT NOT NULL UNIQUE,
  obligacion_id TEXT NOT NULL UNIQUE,
  FOREIGN KEY (proceso_id, retencion_id)
    REFERENCES m05_a_retenciones_gras(proceso_id, retencion_id) ON DELETE RESTRICT,
  FOREIGN KEY (operacion_id, obligacion_id, proceso_id)
    REFERENCES m08_a_operaciones(operacion_id, obligacion_id, proceso_id) ON DELETE RESTRICT
) STRICT;

CREATE TABLE m05_a_idempotencia_inicio (
  perfil TEXT NOT NULL CHECK (perfil = 'https'),
  actor_id TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol = 'cliente'),
  comando TEXT NOT NULL CHECK (comando = 'iniciar_gras'),
  clave TEXT NOT NULL CHECK (length(clave) BETWEEN 16 AND 128 AND clave NOT GLOB '*[^A-Za-z0-9_-]*'),
  version_canon INTEGER NOT NULL CHECK (version_canon = 2),
  canon_json TEXT NOT NULL CHECK (json_valid(canon_json)),
  huella TEXT NOT NULL CHECK (length(huella) = 64 AND huella NOT GLOB '*[^0-9a-f]*'),
  proceso_id TEXT NOT NULL REFERENCES m05_a_resultados_inicio(proceso_id) ON DELETE RESTRICT,
  PRIMARY KEY (perfil, actor_id, rol, comando, clave),
  FOREIGN KEY (proceso_id, actor_id)
    REFERENCES m05_a_inicios_gras(proceso_id, cliente_id) ON DELETE RESTRICT
) STRICT;

CREATE TABLE m08_a_idempotencia_inicio (
  perfil TEXT NOT NULL CHECK (perfil = 'https'),
  actor_id TEXT NOT NULL,
  rol TEXT NOT NULL CHECK (rol = 'cliente'),
  comando TEXT NOT NULL CHECK (comando = 'fijar_obligacion_inicio'),
  clave_interna TEXT NOT NULL,
  version_canon INTEGER NOT NULL CHECK (version_canon = 2),
  huella TEXT NOT NULL CHECK (length(huella) = 64 AND huella NOT GLOB '*[^0-9a-f]*'),
  operacion_id TEXT NOT NULL,
  obligacion_id TEXT NOT NULL,
  proceso_id TEXT NOT NULL,
  PRIMARY KEY (perfil, actor_id, rol, comando, clave_interna),
  FOREIGN KEY (proceso_id, actor_id)
    REFERENCES m05_a_inicios_gras(proceso_id, cliente_id) ON DELETE RESTRICT,
  FOREIGN KEY (operacion_id, obligacion_id, proceso_id)
    REFERENCES m08_a_operaciones(operacion_id, obligacion_id, proceso_id) ON DELETE RESTRICT
) STRICT;

CREATE TABLE m08_a_historial_inicio (
  operacion_id TEXT PRIMARY KEY NOT NULL REFERENCES m08_a_operaciones(operacion_id) ON DELETE RESTRICT,
  actor_id TEXT NOT NULL REFERENCES usuarios_cuenta(id) ON DELETE RESTRICT,
  registrada_en_ms INTEGER NOT NULL,
  causa TEXT NOT NULL CHECK (causa = 'obligacion_fijada')
) STRICT;
```

La relación recurso/establecimiento se verifica con la autoridad M03 bajo la misma escritura. La instantánea conserva referencias a revisiones M02/M03, titularidad M02, fundamentos M04/CF01, ámbito, bloques, desglose y condiciones. Adquisición valida vigencias sin solapamientos, todas las unidades físicas relevantes, dueño de la política e integridad del importe. El índice de unidades acelera la búsqueda de candidatos y el coordinador serializa la evaluación de intervalos vigentes. El índice por sí solo no garantiza exclusión. A4 debe verificar dos escritores reales y carreras con CF01. La historia de éxito de M05 se reconstruye desde inicio, retención, instantánea y recibo inmutables. Si se decide auditoría M05 adicional, incluirla dentro de la misma unidad y en la revisión del esquema. Proteger las filas comprometidas mediante puertos de escritura de solo alta, FK sin cascada y una política de historial. Los criterios de purga o tombstones idempotentes requieren otra decisión. Las tablas `m08_a_*` distinguen explícitamente la familia operativa de R1/R2A. B requerirá su propio plan de evolución hacia un único registro financiero por sujeto.

## Orden definitivo candidato de migración y promoción

1. **Precontrol v5.** Confirmar `application_id = 0x55504d31`, `user_version = 5`, huella v5 acreditada, composición, FK, integridad y ausencia de tablas financieras de laboratorio. Inventariar otras migraciones aprobadas. Realizar un respaldo consistente verificable y comprobar restauración aislada antes de promover. Bases demo, desconocidas o de laboratorio quedan fuera del coordinador.
2. **Una unidad aditiva.** Crear primero M02/M03, luego padres M05 y sus índices, después receptor/obligación/operación M08, y por último resultado M05, deduplicación e historial de inicio. La instantánea apunta a la pareja proceso/retención y la obligación exige también versión y huella. El resultado posterior une la operación y obligación del mismo proceso. El esquema evita una dependencia cíclica de creación y cualquier obligación parcial.
3. **Validación dentro de la migración.** Comprobar FK, integridad, límites y huella efectiva, conservar datos y marcas de la instancia y registrar la huella de esquema y versión aprobada en la misma transacción del coordinador. La composición operativa, el inventario de escritores y el permiso de ámbito se vuelven a evaluar independientemente. A4 acredita copia v5, arranque limpio, rollback tras cada fase, reinicio y restauración coherente con la versión anterior. La operación desplegada sigue cerrada hasta recuperar OBS01.
4. **Restauración y promoción.** Ante error previo al commit, verificar v5 intacta. Ante error posterior que impida promoción, mantener deshabilitado el nuevo alcance. Para una restauración real se requiere procedimiento autorizado con escritores detenidos y evidencia comprobable sobre las escrituras posteriores. Probar solo copias aisladas cuando se autorice Apply/Verify. Este encargo no ejecutó ni ensayó SQL.

## Escritores y transición OBS01

| Escritor candidato adicional | Efecto y custodia |
| --- | --- |
| `m02-politica-comercial-gras` | Política y revisión de titular. Codex 01. |
| `m03-configuracion-comercial-gras` | Específicos versionados por recurso. Codex 01. |
| `m05-inicio-retencion-gras` | Inicio, retención, unidades, instantánea, resultado y deduplicación. Codex 01. |
| `m08-obligacion-inicio` | Dentro de la escritura anterior, alta/recuperación de receptor, obligación, operación, deduplicación e historia. Codex 02 y composición por Codex 01. |

Mantener escritores v5 M01–M04 y CLI de acreditación/CF01 conforme al inventario vigente. CF02 solo resuelve lecturas. Expiración por reloj backend sin escritor adicional. Preservar el ámbito de reservas confirmadas e importadores. Si una fuente se excluye del nuevo corte, dejar evidencia de su alcance y ausencia de escritos relevantes. Ningún escritor A realiza pagos, aplicación, confirmación ni envío PSP.

A4 define la nueva identidad aceptada por `AutoridadPilotoM04` y los manifiestos de CF01. Comparar esquema, versión, binarios de composición y escritores efectivos, incluidos CLI. Rechazar acreditaciones anteriores incompatibles aun si sobreviven sus filas. Acreditar con operador autorizado, ventana, ámbito, fuentes, exclusiones y prueba de revocación/vencimiento. Hasta entonces conservar `Por verificar` y bloquear escrituras nuevas del corte. El resultado histórico de una operación ya comprometida sigue consultable con autorización vigente.

Preservar las tablas experimentales `m08_obligaciones`, `m08_operaciones`, `m08_idempotencia`, `m08_historial`, `m08_intentos`, `m08_evidencias`, `m08_pagos_externos`, `m08_aplicaciones`, `m08_r2a_despachos` y `temp.m08_r2a_arnes`, con sus triggers, índices e inicializador en el arnés. Los nombres `m08_a_*` son exclusivamente del esquema operativo de A y el piloto nunca instala el inicializador R1/R2A.

[Plan de migración de R1](<C:/Users/Jose Valentin/.codex/worktrees/sprint03-cf02-m05-m08-inicio-gras/UrbanPulse/openspec/changes/operar-inicio-comercial-reservas-gras/anexos/propuesta-migracion.md>) · [Delta financiero previo](<C:/Users/Jose Valentin/.codex/evidencias-cierre/sprint03-incremento-a-m08-conformidad/delta-ddl-financiero-candidato.md>) · [Coordinador HTTPS](<C:/Users/Jose Valentin/.codex/worktrees/sprint03-cf02-m05-m08-inicio-gras/UrbanPulse/backend/src/piloto/infraestructura/base-https.ts>) · [Autoridad OBS01](<C:/Users/Jose Valentin/.codex/worktrees/sprint03-cf02-m05-m08-inicio-gras/UrbanPulse/backend/src/disponibilidad/infraestructura/autoridad-piloto-m04.ts>).
