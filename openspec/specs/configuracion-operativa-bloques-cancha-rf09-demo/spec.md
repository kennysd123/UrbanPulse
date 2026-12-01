# configuracion-operativa-bloques-cancha-rf09-demo Specification

## Purpose

Registrar revisiones diarias de bloques de cancha en un perfil sintético aislado con titularidad y protección de compromisos, preservando las lecturas actuales.

## Requirements

### Requirement: CB-01 — Autorización y alcance del piloto

El perfil piloto SHALL usar una SQLite sintética aislada y exigir bearer propietario vigente, titularidad persistida y pertenencia exacta. La escritura SHALL admitir exclusivamente canchas propias activas de establecimientos publicados con categoría y modalidad compatibles. Fuentes HU07/RF09, RN-19 y ADR-007.

#### Scenario: Acceso y recurso no elegible

- **WHEN** una petición tiene credencial inválida, rol incorrecto, par ajeno, recurso propio incompatible o establecimiento propio fuera del piloto, en variantes separadas
- **THEN** devuelve 401, 403, 404 neutral o 409 para las dos últimas variantes, sin modificar registros

### Requirement: CB-02 — Periodos civiles y revisión esperada

El POST privado SHALL exigir `fecha`, `revisionEsperada` y un conjunto completo de bloques no vacío. SHALL validar fecha gregoriana, extremos completos en America/Lima, fin posterior y unicidad. SHALL rechazar solapamientos internos y con bloques vigentes de la misma cancha iniciados en otras fechas, incluidos arrastres pertinentes. SHALL admitir duraciones variables, extremos semiabiertos, adyacencia y fin nocturno explícito. La revisión vigente debe existir y ser única.

#### Scenario: Revisión conflictiva o periodos válidos

- **WHEN** la revisión persistida es ausente, ambigua o distinta de la esperada, o se presentan fechas y periodos inválidos, o se presentan bloques adyacentes válidos con fin nocturno, en variantes separadas
- **THEN** devuelve 409 o 400 para las dos primeras variantes y solo considera la última elegible si supera las demás guardas

#### Scenario: Arrastres, adyacencia y revisión desactualizada

- **WHEN** la propuesta toca un extremo sin cruzarlo, solapa un arrastre vigente o la revisión cambió desde el GET privado, en variantes separadas
- **THEN** permite continuar con la primera variante y devuelve 409 en las otras dos. En la última devuelve `revision_desactualizada` para recuperar mediante el GET privado

### Requirement: CB-03 — Protección de compromisos y atomicidad

La escritura SHALL acreditar dentro de una unidad de trabajo cobertura sintética vigente, exhaustiva y consistente de la unión de intervalos anteriores y propuestos. El universo SHALL identificar clases, recursos, ámbitos temporales y espaciales y referencias a revisión o bloque, con inventarios reconciliados contra un manifiesto explícito. SHALL incluir cruces iniciados antes del intervalo y dependencias espaciales pertinentes. SHALL denegar ante conflicto, incertidumbre, incoherencia o fallo técnico. SHALL preservar historial y referencias, y seleccionar una sola revisión vigente de forma atómica.

El backend piloto SHALL emitir en la misma transacción el testigo G7 de la revisión exacta y su procedencia en el corte, mediante una concesión explícita limitada a configuración e inventario de bloques. SHALL revertir la revisión, bloques y selector si falla la persistencia del respaldo. El manifiesto de compromisos conserva su función exclusiva de acreditar la guarda de escritura.

#### Scenario: Cobertura insuficiente, conflicto, carrera o rollback

- **WHEN** falta respaldo de cobertura, se detecta un efecto o referencia comprometida, dos operaciones compiten con la misma revisión o se provoca un fallo parcial, en variantes separadas
- **THEN** las dos primeras variantes devuelven 409, la carrera admite como máximo un cambio y el fallo devuelve 503 sin escrituras parciales

#### Scenario: Ausencia acreditada y fuente inconsistente

- **WHEN** se cuenta con inventarios consistentes, completos y vigentes sin efectos ni referencias pertinentes, o un inventario se contradice con su manifiesto, en variantes separadas
- **THEN** la primera variante puede registrar la revisión y la segunda devuelve 409 `fuente_incoherente` y conserva la revisión anterior

### Requirement: CB-04 — Lectura posterior y contratos existentes

El perfil piloto SHALL documentar el POST en Swagger/OpenAPI y conservar los contratos R2, RF09-C y R3. El adaptador del piloto SHALL entregar a G7-F10 solo la revisión explícitamente vigente, preservando ausencia, ambigüedad y fallos. La guarda de escritura SHALL usar su propia fuente y SHALL NOT usar el DTO R3 como autoridad. El registro SHALL NOT extender las vigencias de ocupaciones o de testigos espaciales.

#### Scenario: Autoridad ausente o incompatible

- **WHEN** el corte, la fuente, el testigo exacto o la concesión de configuración carecen de compatibilidad, vigencia o alcance en variantes separadas
- **THEN** R3 conserva la degradación o el fallo correspondiente conforme a G7

#### Scenario: Revisión visible y disponibilidad sin evidencia

- **WHEN** se registra una revisión y se repiten las consultas privada y pública con un corte acreditado para la configuración pero con evidencia espacial insuficiente
- **THEN** las consultas reflejan la revisión nueva y la agenda R3 conserva el estado de disponibilidad indeterminado donde corresponda

#### Scenario: Configuración todavía sin acreditación pública

- **WHEN** RF09-C ya lee la revisión vigente nueva y R3 carece de un corte de configuración coherente que acredite esa revisión
- **THEN** el GET privado conserva la revisión registrada y R3 devuelve configuración no-determinable
