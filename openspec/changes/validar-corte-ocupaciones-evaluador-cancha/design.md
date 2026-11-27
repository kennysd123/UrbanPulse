# Design

## Context

**Estado actual.** La opción A de D5 y sus seis escenarios de Propose R3 cuentan con aceptación humana. La reconciliación documental queda pendiente de revisión final y cierre humano. El [registro de aprobación](approval.md) conserva los hitos y sus huellas. El [delta](specs/evaluacion-interna-disponibilidad-cancha/spec.md) contiene el delta D4 y D5 objeto de revisión.

- **Propose R1.** El responsable aprobó el diseño original y su alcance a partir de [proposal.md](proposal.md).
- **Apply y Verify iniciales.** La implementación se completó en el alcance autorizado y sus resultados quedaron registrados como antecedente.
- **Auditoría independiente.** Se identificaron dos rutas con falsos impedimentos, un problema de prioridad en inventarios, un fixture del Caso 8 que no aislaba las mutaciones y una discrepancia documental en la Etapa 8.
- **Remediación R2.** Se corrigieron los cuatro hallazgos técnicos y se repitieron la compilación y las suites. El evaluador R2 es la referencia para los rangos de código de este documento.
- **Decisión D5 y Propose R3.** El responsable eligió la opción A. El delta distingue la acreditación previa del inventario de bloques del diagnóstico posterior de ocupaciones.

Restricciones del diseño aprobado en Propose R1:
- Superficie exclusiva autorizada para el Apply original: [evaluar-disponibilidad-cancha.ts](../../../backend/src/disponibilidad/dominio/evaluar-disponibilidad-cancha.ts) y [evaluar-disponibilidad-cancha.test.ts](../../../backend/test/disponibilidad/dominio/evaluar-disponibilidad-cancha.test.ts).
- Permanecen estrictamente inmutables: [contrato-evaluacion-cancha.ts](../../../backend/src/disponibilidad/dominio/contrato-evaluacion-cancha.ts), [consultar-disponibilidad-cancha.ts](../../../backend/src/disponibilidad/aplicacion/consultar-disponibilidad-cancha.ts), [puerto-evidencias-disponibilidad-cancha.ts](../../../backend/src/disponibilidad/aplicacion/puerto-evidencias-disponibilidad-cancha.ts), G7-F10, G7-F11 y G7-F12.
- Justificación de Propose R1 y correspondencia con el evaluador R2:
  1. `primerMotivo` (líneas `43–46`) ya define la jerarquía exacta `["contradictorio", "vision-no-coherente", "insuficiente"]`.
  2. Antes de Apply, `verificarRespaldo` comprobaba el estado de la concesión antes de su corte. Ese orden podía ocultar el desfase de una concesión retirada en el Caso 9a. En R2, `verificarRespaldo` valida el corte de una concesión resoluble antes de su estado y capacidad (líneas `484–505`).
  3. Antes de Apply, la revisión de inventarios de ocupaciones quedaba en la Etapa 12, después de la salida por evidencia espacial insuficiente. En R2, `verificarInventarioCobertura` (líneas `905–1169`) se reutiliza en el diagnóstico de las Etapas 8 y 10 sin exigir la proyección contra efectos. Gracias a esa distinción, un efecto válido en C1 puede sustentar el impedimento previsto por los controles históricos incluso cuando el inventario de su clase está vacío. La Etapa 12 conserva la proyección exhaustiva (líneas `2048–2068`).
  4. En `H5.4 precedencia` ([evaluar-disponibilidad-cancha.test.ts](../../../backend/test/disponibilidad/dominio/evaluar-disponibilidad-cancha.test.ts#L4632-L4651)), `paquete.ocupaciones.respaldo` tiene `hechoId: "h-inexistente"` (con `fuenteId: "f1", revision: "r1"` en corte): su ausencia de testigo es `"insuficiente"` (no `"contradictorio"` ni `"vision-no-coherente"`) y **no** invalida `impedido ("uso-incompatible")` en Etapa 11.

## Goals / Non-Goals

**Goals:**
- Diseñar un único helper interno puro en `evaluar-disponibilidad-cancha.ts` que reutilice las funciones internas existentes para detectar incoherencia de corte (`"vision-no-coherente"`) y contradicciones pertinentes (`"contradictorio"`) en `ocupaciones.respaldo`, en las coberturas `'completa'` y `'no-aplicable'` y (durante Etapa 8) en los efectos `'conocida'`.
- Preservar el orden de las Etapas 1–13 de `D5` y el comportamiento de los controles históricos, cubriendo los diez escenarios mixtos de `G7-F13-PROPOSE-R2`.

**Non-Goals:**
- No modificar contratos TypeScript, puertos, Aplicación ni Infraestructura, ni duplicar lógica de Dominio en `RepositorioOcupacionesSinteticasCanchaSql`.
- No adelantar a Etapas 8 o 10 la igualdad exhaustiva de proyección `conjuntosIguales(hechoInv.datos.miembros, efectosDeEstaClase)` ni tratar respaldos/testigos ausentes (`"insuficiente"`) como contradicciones.

## Decisions

### 1. Diseño exacto del helper interno puro y reutilización sin duplicación

1. **Orden de comprobación de corte sobre `concesion` dentro de `verificarRespaldo` (líneas `484–505`):**
   - Si `!concesion`, devolver `{ valido: false, motivo: "insuficiente" }`.
   - Inmediatamente después, comprobar `if (!esVersionValidaEnCorte(concesion.fuenteId, concesion.revision)) return { valido: false, motivo: "vision-no-coherente" };` **antes** de `if (concesion.estado !== "habilitada") return { valido: false, motivo: "insuficiente" };`.
   - Impacto: una concesión en corte y `'retirada'` sigue devolviendo `"insuficiente"` (`B3 D`, `B4 C` intactos), mientras que una concesión fuera de corte devuelve `"vision-no-coherente"` aunque esté `'retirada'` o carezca de capacidad (Caso 9a).
2. **Parametrización limpia de `verificarInventarioCobertura` (sin duplicar código):**
   - El parámetro opcional `exigirProyeccionElementos` tiene valor predeterminado `true`. Con `false`, se omite la comparación con la proyección de efectos. Se mantienen la concordancia entre universo e inventario, la comparación de cada afirmación pertinente con los miembros del inventario y las comprobaciones de duplicados, aplicabilidad, colisión de evidencia, corte, procedencia, ámbito y vigencia retirada (líneas `905–1169`).
   - En la Etapa 12, las llamadas de las líneas `2058–2060` usan el valor predeterminado `true` para acreditar `compatible-segun-evidencia`.
3. **Helper interno puro `diagnosticarAnomaliasDeOcupaciones(incluirEfectosConocidos: boolean): "contradictorio" | "vision-no-coherente" | undefined`:**
   - Si `paquete.ocupaciones.estado !== "conocida"`, retorna `undefined`. La rama de bloque ausente trata el estado contradictorio en las líneas `1783–1803`. La Etapa 10 trata los estados desconocido y contradictorio en las líneas `1870–1880`.
   - Acumula motivos en `motivos = new Set<MotivoRespaldo>()` filtrando únicamente `"contradictorio"` y `"vision-no-coherente"` (ignorando `"insuficiente"` para no adelantar insuficiencias de Etapa 12 ni alterar `H5.4 precedencia`):
     - **Sobre `respaldoExterior = paquete.ocupaciones.respaldo`:**
       - Si `hayColisionDeEvidencia(respaldoExterior.hechoId, respaldoExterior)` → añade `"contradictorio"`.
       - `diagnosticarProcedenciaRespaldo` comprueba el corte del respaldo, la procedencia de sus referencias resolubles y el corte de sus concesiones resolubles, aun si falta el testigo exterior (líneas `353–378` y `1663–1669`).
       - Si `testigoExterior = hechosMap.get(respaldoExterior.hechoId)` **sí** existe: verifica `testigoExterior.datos.clase === "inventario"`, `consulta` en las cinco `ClaseEfecto`, `mismoRecursoUso(ocupaciones.ambito, testigoExterior.ambito)` (si falla, registra `"contradictorio"`, como en las líneas `2026–2034` para la Etapa 12) e invoca `verificarInventarioCobertura(testigoExterior.datos.consulta, respaldoExterior.hechoId, respaldoExterior, [], periodoSeleccionado, undefined, false)` registrando solo `"contradictorio"` o `"vision-no-coherente"`. Si `testigoExterior` **no** existe (`undefined`), su ausencia por sí sola es insuficiencia de Etapa 12 (líneas `2021–2025`).
     - **Sobre las cinco entradas de `ocupaciones.contenido.cobertura`:**
       - Recorre las cinco `ClaseEfecto`: cuando `cob.estado === "completa" || cob.estado === "no-aplicable"`, invoca `verificarInventarioCobertura(clase, cob.respaldo.hechoId, cob.respaldo, [], periodoSeleccionado, cob.estado, false)` y, si falla con `"contradictorio"` o `"vision-no-coherente"`, lo añade a `motivos` (sin hacer `return` anticipado en la primera clase, garantizando con `primerMotivo(motivos)` que una contradicción en la quinta clase prevalezca siempre sobre un desfase de corte en la primera o en el contenedor: Caso 8).
     - **Sobre `ocupaciones.contenido.efectos` cuando `incluirEfectosConocidos === true` (uso exclusivo en Etapa 8):**
       - Reutiliza `diagnosticarEfectoConocido` de la Etapa 10 (líneas `1626–1646`). Este llama a `verificarEfectoConocido` (líneas `1545–1624`) para comprobar duplicados, respaldo, ámbito, fundamento y testigo. R2 añade un diagnóstico separado de la procedencia resoluble para que la insuficiencia de una parte del respaldo no oculte un desfase. La Etapa 8 registra aquí `"contradictorio"` o `"vision-no-coherente"`.
   - Retorna `primerMotivo(motivos)` (que por construcción solo puede ser `"contradictorio"`, `"vision-no-coherente"` o `undefined`).

### 2. Impacto exacto etapa por etapa sobre `evaluarDisponibilidadCancha` (`D5`)

| Etapa | Líneas del evaluador R2 | Estado tras `BLQ-2` | Comportamiento garantizado |
|---|---|---|---|
| **Etapas 1–7** | `170–1369` | **Intactas** | Entrada inválida, `D4` global, identidad, modalidad, configuración desconocida/contradictoria, `seleccion-desactualizada` (Etapa 6) y `bloqueId` duplicado (Etapa 7) se ejecutan antes sin cambio alguno (preserva Casos 1 y 3). |
| **Etapa 8** | `1732–1843` | **Protegida puntualmente (R3, opción A)** | Primero se acredita la cobertura de bloques y su inventario (`fundRef` y `vInvBloques`). La guarda devuelve `configuracion-desconocida` por insuficiencia, o el motivo propio del inventario si es contradictorio o está fuera de corte. Con el inventario acreditado se examinan faltantes y se reúnen las anomalías pertinentes mediante `hayContradiccionEnOcupaciones` y `diagnosticarAnomaliasDeOcupaciones(true)`. En este diagnóstico prevalece `evidencia-contradictoria` sobre `vision-no-coherente`, y ambas preceden a la eventual `configuracion-desconocida` por insuficiencia posterior. Solo se devuelve `impedido` con `bloque-no-configurado` si se satisfacen las guardas restantes. La secuencia resuelve el Caso 5 y preserva `REM11` y `REM12`. |
| **Etapa 9** | `1845–1861` | **Intacta** | Si el bloque existe pero sus extremos difieren, retorna `entrada-invalida ("seleccion-no-corresponde-al-bloque")` antes de Etapa 10 (preserva Caso 2). |
| **Etapa 10** | `1863–1975` | **Protegida puntualmente** | Cuando `paquete.ocupaciones.estado === "conocida"`, `anomaliaOcupaciones = diagnosticarAnomaliasDeOcupaciones(false)` activa `hayContradiccionPertinente = true` si devuelve `"contradictorio"` o `hayVisionIncoherente = true` si devuelve `"vision-no-coherente"`. En líneas `1963–1975`, `hayContradiccionPertinente` (`evidencia-contradictoria`) prevalece siempre sobre `hayVisionIncoherente` (`vision-no-coherente`) (resuelve Casos 4, 6, 7, 8 y 9). |
| **Etapa 11** | `1977–1989` | **Protegida por Etapa 10** | Nunca puede alcanzarse `impedido ("uso-incompatible")` si concurrió contradicción pertinente o desfase de corte en efectos, coberturas o respaldo exterior del contenedor; sí se alcanza cuando solo hay respaldo exterior ausente en corte (`H5.4`) o inventario vacío en corte con efecto válido (`R2 A1`). |
| **Etapa 12–13** | `1991–2078` | **Intactas** | Conserva intactos `hayInsuficienciaEspacial`, `hayDependenciaFueraDelAlcance`, `hayInsuficienciaOcupaciones`, `if (!espacioValido)` y la validación completa `verificarInventarioCobertura` con `exigirProyeccionElementos = true` sobre las cinco clases y `respaldoExterior` previa a `compatible-segun-evidencia` (preserva Caso 10, `H1.1` y `H5.4` sin impedimento). |

### 3. Compatibilidad comprobada con pruebas históricas

> Propose R1 documentó estos controles mediante inspección estática. Apply ejecutó 325 pruebas de Dominio y R2 ejecutó 341, con las 307 históricas preservadas en ambos pases. R3 comprobó sus seis escenarios mediante evaluaciones dirigidas con fixtures existentes sobre el ejecutable R2. El [registro de aprobación](approval.md) conserva el detalle de ambas formas de verificación.

- **`H5.4` y `H5.4 precedencia` (líneas `4617–4651`):** con `respaldoExterior.hechoId = "h-inexistente"` y `(fuenteId, revision) = ("f1", "r1")` en corte, `diagnosticarAnomaliasDeOcupaciones` devuelve `undefined` (es `"insuficiente"`, no contradicción ni desfase de corte): con impedimento válido en `C1` sigue devolviendo `impedido ("uso-incompatible")` en Etapa 11, con efecto contradictorio sigue devolviendo `evidencia-contradictoria` en Etapa 10, y sin impedimento falla en Etapa 12 (líneas `2021–2025`) (`cobertura-de-ocupaciones-insuficiente`).
- **`R2 A1`, `Impedimento con faltante ajeno`, `R2 C1`, `R2 D1`, `R2 E1`, `R2 G1`, `H2.2`, `H3.1` y `H6.3`:** todos construyen `u-conf.miembros = []` y `h-inv-conf.datos.miembros = []` en corte `"r1"` mientras añaden un efecto válido en `C1`. Al usar `exigirProyeccionElementos = false` en Etapa 10, `conjuntosIguales([], [])` es `true`, `diagnosticarAnomaliasDeOcupaciones` devuelve `undefined` y Etapa 11 conserva `impedido ("uso-incompatible")`.
- **`H1.1` (línea `3598`):** sin efectos, todo en corte `"r1"` y `espacial` desconocida → `diagnosticarAnomaliasDeOcupaciones` devuelve `undefined` y Etapa 12 (líneas `2011–2017`) conserva `evidencia-espacial-insuficiente`.
- **`REM11` y `REM12` (líneas `5058–5260`):** en `REM11` Caso D el efecto `'conocida'` ajeno está en corte `"r1"` (`undefined` en el helper → conserva `bloque-no-configurado`), y en `REM12` el efecto es `'contradictoria'` sobre `C2` con fuente y separación espacial acreditadas (manejado intacto por `esContradiccionPertinente`).

## Risks / Trade-offs

- **[Riesgo] Adelantar por error `conjuntosIguales(hechoInv.datos.miembros, efectosDeEstaClase)` o `"insuficiente"` a Etapa 10** → **Mitigación:** separación explícita mediante `exigirProyeccionElementos = false` y filtrado exclusivo de `"contradictorio"` y `"vision-no-coherente"` en `diagnosticarAnomaliasDeOcupaciones`, manteniendo intacto el bucle completo de Etapa 12 (líneas `2039–2068`).
- **[Riesgo] Dependencia de orden de iteración entre `clasesEfecto` cuando una clase está fuera de corte y otra es contradictoria (Caso 8)** → **Mitigación:** acumulación en `Set<MotivoRespaldo>` sobre el respaldo exterior y las cinco clases antes de resolver con `primerMotivo` (`"contradictorio" > "vision-no-coherente"`), verificada con permutaciones primera/última clase.
- **[Riesgo] Ejecutar `Apply` de G7-F13 sin tener cerrado este micro-change** → **Mitigación:** bloqueo explícito cruzado en los `approval.md` de ambos changes.
