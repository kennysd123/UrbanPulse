# Design

## Context

Véase [proposal.md](proposal.md) para la motivación y alcance funcional, y [spec.md](specs/consulta-publica-disponibilidad-cancha/spec.md) para los requisitos normativos `C01`–`C06`.

Estado técnico sobre la base consolidada `417a931bcf49847f419041af87939c0ad3f2055f`, que incorpora [G7-F13 aceptado y archivado](../2026-11-30-acreditar-ocupaciones-sinteticas-cancha-demo/approval.md):
- **Dominio (`disponibilidad/dominio/`):** [evaluar-disponibilidad-cancha.ts](../../../../backend/src/disponibilidad/dominio/evaluar-disponibilidad-cancha.ts) y [contrato-evaluacion-cancha.ts](../../../../backend/src/disponibilidad/dominio/contrato-evaluacion-cancha.ts) implementan las Etapas 1–13 (`D1`–`D6` + `BLQ-2 R3` opción A en Etapa 8) para un bloque seleccionado.
- **Aplicación (`disponibilidad/aplicacion/`):** [consultar-bloques-configurados-cancha.ts](../../../../backend/src/disponibilidad/aplicacion/consultar-bloques-configurados-cancha.ts) (`G7-F10`) y [consultar-disponibilidad-cancha.ts](../../../../backend/src/disponibilidad/aplicacion/consultar-disponibilidad-cancha.ts) (`G7-F9`) operan internamente sin caso de uso agregado por fecha para Presentación.
- **Infraestructura (`disponibilidad/infraestructura/` y `establecimientos/infraestructura/`):** [repositorio-ocupaciones-sinteticas-cancha-sql.ts](../../../../backend/src/disponibilidad/infraestructura/repositorio-ocupaciones-sinteticas-cancha-sql.ts) (`G7-F13`) captura una instantánea `BEGIN DEFERRED ... ROLLBACK` sobre las tablas sintéticas y mantiene `espacial: { estado: "desconocida", causa: "no-inicializada" }`; [esquema-establecimientos-sql.ts](../../../../backend/src/establecimientos/infraestructura/esquema-establecimientos-sql.ts) define `demo_establecimientos.estado_publicacion` y `demo_recursos_establecimiento.activo`.
- **Presentación (`solicitudes/presentacion/` y `establecimientos/presentacion/`):** [servidor-demo-solicitudes-http.ts](../../../../backend/src/solicitudes/presentacion/servidor-demo-solicitudes-http.ts) y [openapi-demo.ts](../../../../backend/src/solicitudes/presentacion/openapi-demo.ts) exponen capacidades HTTP opcionales por banderas explícitas sobre `node:http`, sin usar frameworks externos ni modificar `package.json`.

## Goals / Non-Goals

**Goals:**
- Conectar Presentación con Aplicación y su Dominio. Infraestructura implementa los puertos de Aplicación y la raíz de composición los conecta para `GET /api/v1/demo/canchas/{recursoId}/disponibilidad?fecha=YYYY-MM-DD` preservando `ADR-001`, `ADR-002`, `ADR-005` y `ADR-008`.
- Evaluar en una **única instantánea transaccional `BEGIN DEFERRED ... ROLLBACK`** la puerta de publicación, la configuración de bloques de `(recursoId, fecha)` y los paquetes de evidencia por bloque, sin abrir múltiples transacciones desacopladas por petición.
- Evitar cualquier edición en `establecimientos/` (`esquema-establecimientos-sql.ts`, repositorios o controladores), `package.json`, `package-lock.json`, contratos de Dominio o el evaluador puro `evaluarDisponibilidadCancha`, garantizando cero colisiones con el trabajo paralelo de Codex (`RF08`, cobertura, k6 y análisis SQLite).

**Non-Goals:**
- No introducir tablas SQLite nuevas ni modificar `SembradorDatosSinteticos`.
- No cachear respuestas en Redis (`ADR-010`) ni emitir mensajes RabbitMQ (`ADR-011`).
- No implementar endpoints de reserva (`RF04`), pagos (`ADR-012`) ni administración (`RF08`/`RF09`).

## Decisions

### 1. Ruta REST dedicada bajo `/api/v1/demo/canchas/{recursoId}/disponibilidad`

- **Decisión:** Exponer `GET /api/v1/demo/canchas/{recursoId}/disponibilidad?fecha=YYYY-MM-DD` mediante `ControladorDisponibilidadPublicaCancha` en `backend/src/disponibilidad/presentacion/controlador-disponibilidad-publica-cancha.ts`, despachado en `ServidorDemoSolicitudesHttp` antes del fallback de Solicitudes cuando `dependencias.disponibilidadCancha` esté presente.
- **Alternativa descartada:** Anidar bajo `/api/v1/demo/establecimientos/{establecimientoId}/canchas/{recursoId}/disponibilidad`. Se descarta porque [controlador-ficha-establecimiento.ts](../../../../backend/src/establecimientos/presentacion/controlador-ficha-establecimiento.ts) captura todo el prefijo `/api/v1/demo/establecimientos/` y rechaza segmentos adicionales con `400 ruta_invalida`; tocar ese controlador acoplaría innecesariamente `establecimientos/` y aumentaría el riesgo de conflicto con `RF08`.

### 2. Contrato JSON de respuesta y representación honesta de evidencia insuficiente

- **Decisión:** El cuerpo `200 OK` (`DisponibilidadPublicaCanchaDto`) tendrá estructura explícita y cerrada:
  ```json
  {
    "estado": "consultada",
    "naturalezaEvidencia": "sintetica",
    "recursoId": "demo-rec-cancha-01-a",
    "establecimientoId": "demo-est-cancha-01",
    "fecha": "2028-02-29",
    "referenciaTemporal": "America/Lima",
    "garantiaReserva": false,
    "retencionCreada": false,
    "estadoConfiguracion": "acreditada",
    "revisionConfiguracion": "r1",
    "resumen": {
      "totalBloquesConfigurados": 2,
      "compatiblesSegunEvidencia": 0,
      "impedidos": 1,
      "noDeterminables": 1
    },
    "bloques": [
      {
        "inicio": { "fecha": { "anio": 2028, "mes": 2, "dia": 29 }, "hora": { "hora": 9, "minuto": 0 } },
        "fin": { "fecha": { "anio": 2028, "mes": 2, "dia": 29 }, "hora": { "hora": 10, "minuto": 0 } },
        "resultado": "impedido",
        "motivo": "uso-incompatible"
      },
      {
        "inicio": { "fecha": { "anio": 2028, "mes": 2, "dia": 29 }, "hora": { "hora": 10, "minuto": 0 } },
        "fin": { "fecha": { "anio": 2028, "mes": 2, "dia": 29 }, "hora": { "hora": 11, "minuto": 30 } },
        "resultado": "no-determinable",
        "motivos": ["evidencia-espacial-insuficiente"]
      }
    ]
  }
  ```
  Los extremos usan `inicio.fecha`, `inicio.hora`, `fin.fecha` y `fin.hora`. En cruces de medianoche, `fin.fecha` indica explícitamente el día siguiente. El identificador interno del bloque se usa para ordenar cuando coincide el inicio.

  Cuando la cancha esté publicada pero la identidad sintética, el corte o la configuración de bloques para `fecha` no puedan acreditarse (por ejemplo, una cancha sembrada por `SembradorDatosSinteticos` sin filas en `demo_cortes_sinteticos_cancha` o `demo_configuraciones_cancha`, o con múltiples revisiones / testigo retirado), se responde `200 OK` con:
  - `estadoConfiguracion: "no-determinable"`,
  - `motivosNoDeterminable: readonly MotivoNoDeterminable[]` (sin `revisionConfiguracion`),
  - `resumen: { totalBloquesConfigurados: 0, compatiblesSegunEvidencia: 0, impedidos: 0, noDeterminables: 0 }`, y
  - `bloques: []`.
- **Justificación:** Cumple estrictamente la prohibición de inventar disponibilidad cuando falta evidencia (especialmente mientras `G7-F13` mantenga `espacial: no-inicializada`) y evita confundir una cancha publicada sin testigos sintéticos con una cancha inexistente (`404`) o con un día acreditado sin bloques (`estadoConfiguracion: "acreditada"` + `bloques: []`).

### 3. Orden de guardas de publicación, modalidad y evaluación en una sola instantánea

- **Decisión:** Crear en Aplicación `consultarDisponibilidadPublicaCancha(entrada, puerto)` (`backend/src/disponibilidad/aplicacion/consultar-disponibilidad-publica-cancha.ts`) y en Infraestructura `RepositorioDisponibilidadPublicaCanchaSql` (`backend/src/disponibilidad/infraestructura/repositorio-disponibilidad-publica-cancha-sql.ts`, o método/adaptador reutilizando la lógica de instantánea de `G7-F13` sin romper la interfaz de `RepositorioOcupacionesSinteticasCanchaSql`):
  1. **Validación intrínseca en Presentación/Aplicación (sin SQL):** método `GET`, ausencia de cuerpo y `#`, `recursoId` (`1..64` `[a-zA-Z0-9_-]+`) y `fecha` canónica `YYYY-MM-DD` válida en calendario gregoriano (`esFechaCivilValida`).
  2. **Instantánea única `BEGIN DEFERRED` + `SELECT` semilla + `ROLLBACK` en `finally`:**
     - **Paso A — Puerta de publicación (`JOIN demo_recursos_establecimiento r JOIN demo_establecimientos e`):** si no hay fila, `r.activo !== 1` o `e.estado_publicacion !== 'publicado'` → retorna `cancha-no-publicada` (`404 cancha_no_encontrada`, neutral incluso para recursos de karaoke/salón no publicados).
     - **Paso B — Guarda de modalidad publicada:** si `r.modalidad !== 'gras_sintetico'` → retorna `modalidad-fuera-de-alcance` (`400 modalidad_fuera_de_alcance`).
     - **Paso C — Lectura conjunta de bloques y evidencias sintéticas en la misma transacción:** captura una única vez las filas de `G7-F10`, `G7-F12` y `G7-F13`, ejecuta validación estructural global (`fallo-tecnico` → `503 lectura_no_acreditada`), verifica coherencia de contadores `data_version`/`total_changes()`, y:
       - Si la configuración e identidad no producen una única revisión acreditada en corte, evalúa una sonda sintética sobre `consultarDisponibilidadCancha` / `evaluarDisponibilidadCancha` para obtener el `MotivoNoDeterminable` exacto de las Etapas 2–7 (`vision-no-coherente`, `recurso-no-acreditado`, `configuracion-desconocida` o `evidencia-contradictoria`) sin reimplementar las reglas de Dominio.
       - Si existe revisión acreditada con `N` bloques configurados (`N >= 0`), construye desde la misma instantánea en memoria el `PaqueteEvidencias` de cada bloque `b_i` (respetando la dependencia de `periodoSeleccionado` en las Guardas 5 y 6 de vigencia/ámbito de `G7-F13`) e invoca `consultarDisponibilidadCancha` para obtener el dictamen exacto de cada `b_i`, proyectando solo campos públicos saneados.
- **Alternativa descartada:** Invocar `RepositorioOcupacionesSinteticasCanchaSql.obtener()` una vez por cada bloque `b_i` en transacciones separadas. Se descarta porque rompería `C05`/`D4` al permitir que una escritura concurrente entre el bloque `b_1` y `b_2` mezcle revisiones u ocupaciones distintas en una misma respuesta HTTP.

### 4. Revisión de dependencias transversales (`PC-04`, `PC-05`, `PC-11`, `RF08`, `N04`)

| Elemento | Estado actual | Efecto en este diseño |
| --- | --- | --- |
| **`PC-04` / `P04-05`** | Abiertos (espacios compartidos y liberación post-uso pendientes; extremos `[inicio, fin)` y `America/Lima` cerrados en `confirmacion-consistente`) | No se modela evidencia espacial SQLite (`D2`). En SQLite puro los bloques sin ocupación incompatible devuelven `no-determinable: ["evidencia-espacial-insuficiente"]`; `compatible-segun-evidencia` solo aparece cuando el puerto inyectado acredita `D2`. |
| **`PC-05` / `N04`** | `N04` obligatorio al confirmar; mecanismo concurrente `PC-05` abierto | Endpoint `100 %` de solo lectura (`ROLLBACK` garantizado, `garantiaReserva: false`, `retencionCreada: false`). No retiene recursos ni sustituye la verificación al confirmar (`N02`). |
| **`PC-11`** | Abierto (autenticación, autorización y vinculación financiera) | Lectura pública anónima (`HU03`/`RF03`) con saneamiento estricto de salida (`C05`): prohibido exponer IDs internos, emisores, clientes o importes. Sin operaciones de propietario. |
| **`RF08`** | Gestión privada de borradores integrada | Solo se lee `estado_publicacion = 'publicado'` y `activo = 1` sin alterar `esquema-establecimientos-sql.ts` ni archivos de `establecimientos/`; `Cache-Control: no-store` mantiene la disponibilidad fuera de Redis (`ADR-010`). |

### 5. Integración OpenAPI y punto de entrada demo

- **Decisión:** Añadir un séptimo parámetro opcional `conDisponibilidadCancha = false` al final de `crearOpenApiDemo` y `crearDocumentacionDemo`. Conservar las posiciones de `conLectura`, `conColeccion`, `conEstablecimientos`, `conRegistroEstablecimiento`, `conListadoBorradores` y `conEdicionBorrador`. El despachador deriva la opción de la presencia de `dependencias.disponibilidadCancha`, que también habilita la ruta. En `app-demo-establecimientos.ts`, inicializar también los DDL sintéticos `DDL_BLOQUES_CONFIGURADOS_CANCHA`, `DDL_ACREDITACION_SINTETICA_CANCHA_DEMO` y `DDL_OCUPACIONES_SINTETICAS_CANCHA_DEMO` (`CREATE TABLE IF NOT EXISTS`, idempotentes y aditivos) y configurar el controlador de disponibilidad para que Swagger UI (`/docs`) exponga la operación completa en la demo integrada.

## Risks / Trade-offs

- **[Riesgo] En una base recién sembrada con `SembradorDatosSinteticos`, `demo-rec-cancha-01-a` no tiene corte ni configuración sintética para una fecha arbitraria** → **Mitigación:** El endpoint responde `200 OK` limpio con `estadoConfiguracion: "no-determinable"` y `motivosNoDeterminable: ["vision-no-coherente"]` (al no existir corte activo), documentando en OpenAPI y `backend/README.md` tanto ese ejemplo real sobre base recién sembrada como ejemplos con bloques configurados.
- **[Riesgo] Reutilización de lógica entre `RepositorioOcupacionesSinteticasCanchaSql` (`G7-F13`) y el lector público de instantánea única** → **Mitigación:** Extraer helpers internos puros de captura/validación/ensamblaje en `disponibilidad/infraestructura/` (o exponer un método interno tipado de lectura por instantánea) durante `Apply` sobre la base consolidada que ya incorpora `G7-F13`, preservando intactos todos los tests de `G7-F13`.
- **[Riesgo] Colisión en `backend/tsconfig.json` o `openapi-demo.ts` con ramas paralelas** → **Mitigación:** Mantener los cambios en `openapi-demo.ts`, `servidor-demo-solicitudes-http.ts` y `tsconfig.json` estrictamente aditivos al final de las secciones existentes, sin tocar scripts npm ni `package.json`.
