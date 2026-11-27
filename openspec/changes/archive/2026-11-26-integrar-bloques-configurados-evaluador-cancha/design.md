# Design

## Context

- **G7-F10** (`backend/src/disponibilidad/aplicacion/consultar-bloques-configurados-cancha.ts` y `backend/src/disponibilidad/infraestructura/repositorio-bloques-configurados-cancha-sql.ts`) consulta `demo_recursos_establecimiento`, `demo_configuraciones_cancha` y `demo_bloques_configurados_cancha` en SQLite.
- **G7-F9** (`backend/src/disponibilidad/aplicacion/consultar-disponibilidad-cancha.ts` y `backend/src/disponibilidad/dominio/evaluar-disponibilidad-cancha.ts`) recibe `EntradaEvaluacionCancha` y solicita `PaqueteEvidencias<EntradaPeriodo>` a `PuertoEvidenciasDisponibilidadCancha`.

## Análisis de compatibilidad e incompatibilidades estructurales (G7-F10 vs. G7-F9)

La inspección directa de `evaluar-disponibilidad-cancha.ts` y `consultar-disponibilidad-cancha.ts` confirma que el contrato actual de G7-F9 **permite** la integración sin modificar tipos ni fabricar datos, **con las siguientes limitaciones estructurales explícitas**:

1. **L-G7-F11-01 — Coherencia de corte y acreditación obligatoria previa (Etapas 2, 3 y 5 de G7-F9):**
   - `evaluarDisponibilidadCancha` exige en Etapa 2 `paquete.coherencia.estado === "acreditada"` (con `visionId`, `mecanismoRef`, `respaldoRef` y `corte.versiones`) antes de evaluar `recurso`, `modalidad` o `configuracion`.
   - Además, en Etapas 3 y 5 exige `Respaldo`, `HechoSintetico`, `ConcesionSintetica` habilitada y `ReferenciaResuelta` (`criterio`, `acreditacion`, `vigencia`) para que `recurso` o `configuracion` puedan tener `estado: "conocida"`.
   - **Efecto:** Dado que SQLite actual no almacena cortes/visiones, concesiones ni vigencias y este incremento prohíbe fabricarlos, el adaptador debe emitir `coherencia: { estado: "no-acreditada", causa: "cobertura-de-revisiones-insuficiente" }`, y `recurso`/`configuracion` como `desconocida` (o `contradictoria` en `configuracion` si hay `>1` revisiones). Como consecuencia directa de la precedencia D5 de G7-F9, `consultarDisponibilidadCancha` devolverá `no-determinable` (`["vision-no-coherente"]`) para toda lectura válida de SQLite hasta que existan fuentes reales o un contexto sintético explícito de corte/concesiones.
2. **L-G7-F11-02 — Identidad reducida en `PuertoLecturaBloquesCancha`:**
   - `PuertoLecturaBloquesCancha` devuelve `{ recursoId, modalidad: "cancha" | "otra", revisiones }`: omite `establecimientoId` y colapsa `karaoke`/`salon`/`recreo` en `"otra"`. Aunque `demo_recursos_establecimiento` sí posee `establecimiento_id` y `modalidad` original, el adaptador que reutiliza exclusivamente `PuertoLecturaBloquesCancha` no dispone de `establecimientoId` ni del literal específico de otra modalidad.
3. **L-G7-F11-03 — Identificadores estructurales no acreditados en `baseSintetica.corte`:**
   - `validarEstructuraPaquete` en `consultar-disponibilidad-cancha.ts` exige `baseSintetica.conjuntoId`, `baseSintetica.corte.corteId`, `baseSintetica.corte.visionId` no vacíos y `baseSintetica.corte.versiones.length > 0` incluso cuando `coherencia.estado === "no-acreditada"`.
   - Para satisfacer exclusivamente esa validación estructural sin fabricar hechos, versiones ni concesiones acreditadas, el adaptador emite marcadores estructurales explícitamente no acreditados (p. ej. `conjuntoId: "sqlite-demo-no-acreditado"`, `corteId: "corte-no-acreditado"`, `visionId: "vision-no-acreditada"`, y una entrada en `versiones` con `fuenteId: "sqlite-demo-bloques-cancha"` y `revision: "sin-acreditacion"`), manteniendo `coherencia.estado === "no-acreditada"` y `concesiones: []`, `universos: []`, `hechos: []`, `referencias: []`. Ninguno de esos identificadores estructurales acredita versión, hecho ni concesión.
4. **L-G7-F11-04 — Validación de `configuracion` con múltiples revisiones:**
   - Cuando G7-F10 devuelve `>1` revisiones, no hay respaldo ni vigencia que permita proyectarlas. El adaptador las representa en `configuracion` como `{ estado: "contradictoria", referencias: [...revisiones] }` (usando los identificadores reales de revisión devueltos por G7-F10, sin elegir ninguno).

## Goals / Non-Goals

- **Goals:**
  - Implementar `AdaptadorEvidenciasBloquesCanchaSql` en `backend/src/disponibilidad/infraestructura/` implementando `PuertoEvidenciasDisponibilidadCancha` mediante `PuertoLecturaBloquesCancha`.
  - Probar la integración real contra SQLite en memoria (`RepositorioBloquesConfiguradosCanchaSql` + `consultarDisponibilidadCancha`).
- **Non-Goals:**
  - No modificar `contrato-evaluacion-cancha.ts`, `evaluar-disponibilidad-cancha.ts`, `consultar-disponibilidad-cancha.ts` ni `consultar-bloques-configurados-cancha.ts`.
  - No crear tablas nuevas en SQLite ni modificar el esquema de G7-F10 o `esquema-establecimientos.sql`.
  - No añadir endpoints HTTP ni selección de revisión vigente.

## Decisions

### Diseño del adaptador (`AdaptadorEvidenciasBloquesCanchaSql`)

- **Ubicación:** `backend/src/disponibilidad/infraestructura/adaptador-evidencias-bloques-cancha-sql.ts`.
- **Dependencia:** Recibe `PuertoLecturaBloquesCancha` por constructor (inyección de dependencias, permitiendo reutilizar `RepositorioBloquesConfiguradosCanchaSql(db)`).
- **Flujo de `obtener(entrada: EntradaEvaluacionCancha)`:**
  1. Invoca `this.puertoBloques.leer({ recursoId: entrada.recursoId, fecha: entrada.fecha })` dentro de `try/catch`. Si lanza excepción, devuelve `{ tipo: "fallo-tecnico", causa: "lectura-fallida" }`.
  2. Si la lectura devuelve `fallo-tecnico`:
     - `causa === "lectura-fallida"` → `{ tipo: "fallo-tecnico", causa: "lectura-fallida" }`.
     - `causa === "datos-invalidos"` → `{ tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" }`.
  3. Si devuelve `recurso-leido` con `lectura.recursoId !== entrada.recursoId`, `modalidad` inválida, `revisiones` no arreglo o con identificadores de revisión vacíos o duplicados → `{ tipo: "fallo-tecnico", causa: "contrato-de-evidencia-invalido" }`.
  4. En cualquier lectura válida (`recurso-inexistente`, `modalidad: "otra"`, `0`, `1` o `>1` revisiones):
     - `naturaleza: "sintetica"`.
     - `coherencia: { estado: "no-acreditada", causa: "cobertura-de-revisiones-insuficiente" }`.
     - `baseSintetica`: marcadores estructurales explícitamente no acreditados (`conjuntoId: "sqlite-demo-no-acreditado"`, `corte: { corteId: "corte-no-acreditado", visionId: "vision-no-acreditada", versiones: [{ fuenteId: "sqlite-demo-bloques-cancha", revision: "sin-acreditacion" }] }`, `concesiones: []`, `universos: []`, `hechos: []`).
     - `referencias: []`.
     - `recurso`: `desconocida` con `causa: "ausente"` si `recurso-inexistente`; `desconocida` con `causa: "sin-acreditacion"` si existe el recurso (`modalidad: "otra"` o `"cancha"`).
     - `configuracion`:
       - `recurso-inexistente` o (`modalidad: "cancha"` con `0` revisiones) → `{ estado: "desconocida", causa: "ausente" }`.
       - `modalidad: "otra"` → `{ estado: "desconocida", causa: "no-inicializada" }` (G7-F10 no consulta configuración para modalidades fuera de cancha).
       - `modalidad: "cancha"` con `1` revisión → `{ estado: "desconocida", causa: "sin-acreditacion" }` (al no existir concesión/vigencia/corte en SQLite).
       - `modalidad: "cancha"` con `>1` revisiones → `{ estado: "contradictoria", referencias: [rev1, rev2, ...] }` (sin selección automática).
     - `espacial`: `{ estado: "desconocida", causa: "no-inicializada" }`.
     - `ocupaciones`: `{ estado: "desconocida", causa: "no-inicializada" }`.

## Risks / Trade-offs

- **Resultado `no-determinable` constante en integración actual:** Es el comportamiento esperado y honesto bajo D2/D3/D4/D5 mientras no existan tablas de ocupaciones, espacio y concesiones/corte. Intentar forzar `compatible-segun-evidencia` o `impedido` fabricando concesiones/cortes violaría las reglas de G7-F9 y el alcance de G7-F11.
- **Reversibilidad:** Al ser un adaptador aditivo sin cambios de esquema ni de contratos existentes, es 100% reversible y reemplazable cuando futuros incrementos incorporen persistencia de ocupaciones, espacio y concesiones.
