# SQLite y OBS01 — coordinación candidata del Incremento B

> **Apply modular:** el DDL vigente del tramo M05-B está en `backend/src/reservas/infraestructura/migracion-reservas-gras.ts` (`MIGRACION_RESERVAS_GRAS`, `aplicarTramoM05B`), **sin registrar** en `MIGRACIONES_HTTPS_V6` y sin tocar `PRAGMA user_version`. La tabla de aplicación M08 es `m08_c_aplicaciones`, congelada por el contrato común §13, con la FK `(aplicacion_id, operacion_id)`. La compatibilidad con `DDL_M08_CONTINUIDAD_GRAS` (SHA-256 `1158316a…49fdf5`) se ensayó sobre v6 aislada en `backend/test-m05b`. Diferencias respecto al borrador de §2: se añade `establecimiento_id` con FK `(proceso_id, establecimiento_id)` hacia `m05_a_inicios_gras` y su índice para E5; la columna de evaluación se llama `resultado`, que admite también `CONFIRMADA`; y hay disparadores de inmutabilidad (`UPDATE`/`DELETE`) en ambas tablas. El resto de este anexo se conserva como plan de coordinación.

**Punto de partida verificado:** `MIGRACIONES_HTTPS_V6` (`backend/src/piloto/infraestructura/base-https.ts`) registra seis migraciones: v1–v4, CF01 y el Incremento A (13 tablas y 2 índices). `abrirBaseHttps` aplica las pendientes y fija `PRAGMA user_version = i + 1`. El coordinador `CoordinadorInicioGrasSql` emite capacidades `Corte`/`Escritura` sobre una conexión con `BEGIN IMMEDIATE`. **No se asigna número de versión**: el siguiente registro se denomina aquí «vN candidata posterior a v6».

## 1. Estructuras reutilizadas sin cambios

| Estructura | Reutilización |
|---|---|
| `m05_a_inicios_gras`, `m05_a_retenciones_gras`, `m05_a_instantaneas_gras` | Origen, periodo e instantánea inmutable de la Reserva (FK) |
| `m05_a_retencion_unidades` e índice `m05_a_retencion_por_unidad` | Unidades ocupadas por la Reserva (DH-B05: reutilizar) |
| `m05_a_resultados_inicio` | Garantiza que solo se confirman procesos comprometidos |
| `m08_a_operaciones`, `m08_a_obligaciones` | Correlación con M08 (FK) |
| `cf01_unidades`, `cf01_ocupaciones*` | Impedimentos CF01 (lectura) |
| `disponibilidad_acreditaciones*` | Reacreditación OBS01 (sin DDL nuevo previsto) |

## 2. Tablas candidatas nuevas (M05, Claude)

```sql
-- Tramo M05-B (posterior al tramo M08-B de Codex)
CREATE TABLE m05_b_reservas_gras (
  reserva_id TEXT PRIMARY KEY NOT NULL,
  proceso_id TEXT NOT NULL UNIQUE REFERENCES m05_a_resultados_inicio(proceso_id) ON DELETE RESTRICT,
  retencion_id TEXT NOT NULL UNIQUE,
  cliente_id TEXT NOT NULL,
  condiciones_version TEXT NOT NULL,
  huella_instantanea TEXT NOT NULL,
  operacion_id TEXT NOT NULL UNIQUE,
  obligacion_id TEXT NOT NULL UNIQUE,
  aplicacion_id TEXT NOT NULL UNIQUE,            -- referencia opaca M08
  estado TEXT NOT NULL CHECK (estado = 'confirmada'),
  origen TEXT NOT NULL CHECK (origen IN ('cliente','servicio')),
  confirmada_en_ms INTEGER NOT NULL,
  FOREIGN KEY (proceso_id, cliente_id)
    REFERENCES m05_a_inicios_gras(proceso_id, cliente_id) ON DELETE RESTRICT,
  FOREIGN KEY (proceso_id, retencion_id, condiciones_version, huella_instantanea)
    REFERENCES m05_a_instantaneas_gras(proceso_id, retencion_id, condiciones_version, huella) ON DELETE RESTRICT,
  FOREIGN KEY (operacion_id, obligacion_id, proceso_id)
    REFERENCES m08_a_operaciones(operacion_id, obligacion_id, proceso_id) ON DELETE RESTRICT,
  FOREIGN KEY (aplicacion_id, operacion_id)
    REFERENCES m08_c_aplicaciones(aplicacion_id, operacion_id) ON DELETE RESTRICT  -- congelado (contrato común §13)
) STRICT;

CREATE INDEX m05_b_reservas_por_cliente
  ON m05_b_reservas_gras (cliente_id, reserva_id);

CREATE TABLE m05_b_evaluaciones_confirmacion (
  proceso_id TEXT NOT NULL REFERENCES m05_a_resultados_inicio(proceso_id) ON DELETE RESTRICT,
  motivo TEXT NOT NULL CHECK (motivo IN (
    'PAGO_DISCORDANTE','RETENCION_EXPIRADA','TITULARIDAD_CAMBIADA',
    'DISPONIBILIDAD_INCOMPATIBLE','COBERTURA_INSUFICIENTE')),
  origen TEXT NOT NULL CHECK (origen IN ('cliente','servicio')),
  intento_id TEXT NOT NULL,                      -- intento aprobado observado (opaco M08)
  evaluada_en_ms INTEGER NOT NULL,
  PRIMARY KEY (proceso_id, motivo)               -- DH-B11: una por proceso y motivo
) STRICT;
```

**Notas de diseño:**

- `estado` es constante: no hay transiciones de Reserva (RF13). La columna existe para hacer explícita la semántica.
- El periodo y las unidades no se copian: se obtienen por join con `m05_a_retenciones_gras` y `m05_a_retencion_unidades`, mediante `retencion_id` (UNIQUE).
- El establecimiento y el recurso se obtienen de `m05_a_inicios_gras`. El listado del propietario puede requerir un índice `(establecimiento_id)` sobre `m05_a_inicios_gras`; su necesidad se medirá en Verify y no se propone índice sin evidencia.
- La consulta de solape usa `m05_a_retencion_por_unidad` → `m05_a_retenciones_gras` (intervalo) ⋈ `m05_b_reservas_gras` (por `retencion_id`). Las retenciones sin Reserva cuentan solo si `ahora < vence_en_ms`; las que tienen Reserva cuentan siempre.

## 3. Dependencias FK y orden

```text
v6 (existente)
 └─ Tramo M08-B (Codex): intento / evidencia / aplicación piloto → expone (aplicacion_id, operacion_id) UNIQUE
     └─ Tramo M05-B (Claude): m05_b_reservas_gras → m05_a_*, m08_a_operaciones, tabla de aplicación M08
                              m05_b_evaluaciones_confirmacion → m05_a_resultados_inicio
         └─ Registro (coordinación): agregar MIGRACION_INCREMENTO_B al arreglo, verificar huella v6 previa,
            actualizar disponibilidad_instancia.huella_esquema, PRAGMA user_version = (número asignado)
```

Una sola transacción `BEGIN IMMEDIATE` para ambos tramos, con `foreign_key_check` antes y después, siguiendo el patrón de `aplicarMigracionIncrementoAAislada` y de `abrirBaseHttps` (guarda de huella `i === 6`).

## 4. Escritores afectados

| Escritor | Cambio | Titular |
|---|---|---|
| `m05-confirmacion-reserva-gras` (nuevo) | Inserta la Reserva y la evaluación | Claude |
| Aplicación M08 para confirmar (nuevo) | Inserta la aplicación en Tx-C | Codex |
| Verificación y recuperación M08 (nuevo en el piloto) | Intento y evidencia, fuera de Tx-C | Codex |
| `m05-inicio-retencion-gras` (existente) | Debe ver las Reservas como impedimento, vía CF02 y `LecturaReservasConfirmadasM05` en la composición | Claude + CF02 |
| Ocupaciones CF01, horario M04, espacio y unidades M03, desactivación de recurso | Guarda de compromisos M05 (delta de disponibilidad) | Coordinación con los titulares respectivos |

## 5. Impacto sobre v6

Es aditivo: no se modifica ni reconstruye ninguna tabla de v6. Las CHECK de A (`comando = 'iniciar_gras'`) no se tocan, porque la confirmación no usa la idempotencia HTTP. Una base v6 actualizada conserva todas las operaciones de A, que se proyectan `retenida`/`expirada` sin Reserva.

## 6. Impacto OBS01

1. Al habilitar `m05-confirmacion-reserva-gras`, la fuente `reservas-confirmadas-comerciales` deja de poder declararse `excluida`. Hay que cambiar `evaluadorObs01PorDefecto` y `crearEvaluadorObs01Real`/`evaluarComercialGras` para exigir `cubierta` con evidencia M05 cuando el escritor está presente. Son archivos compartidos.
2. La nueva acreditación exige: inventario de escritores (v6 + §4), esquema y versión efectivos, `huella_esquema` nueva, huellas de composición, recurso, establecimiento y unidades, ventana e invalidación.
3. Las acreditaciones v4, v5 y v6 no se reutilizan. Hasta emitir la nueva, CF02 queda en `Por verificar` y se bloquean el inicio y la confirmación.

## 7. Verificación futura (Apply)

Migración fresca y actualización v6 → vN, inyección de fallo y rollback por tramo, `foreign_key_check`, respaldo y restauración en una ruta aislada, y concurrencia multiproceso real (confirmación frente a confirmación, frente a inicio, frente a CF01 y frente a M04/M03). El inicializador experimental M08-R1/R2A sigue prohibido en el piloto salvo decisión de Codex.
