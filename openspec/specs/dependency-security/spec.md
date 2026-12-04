# dependency-security Specification

## Purpose

Define requisitos verificables para remediar dependencias vulnerables sin regresiones funcionales, comparar cobertura de forma reproducible y mantener las excepciones de seguridad explícitas, temporales y aprobadas.

## Requirements

### Requirement: Resolución corregida de WebSocket
El repositorio SHALL resolver las instancias de `ws` del cliente Socket.IO a versiones no afectadas por avisos aplicables. SHALL conservar una resolución corregida y compatible para el servidor Socket.IO y SHALL NOT degradarla para reparar la cadena del cliente.

#### Scenario: Instancias cliente y servidor separadas
- **WHEN** se instala cada proyecto desde su lockfile y se inspeccionan las cadenas cliente y servidor
- **THEN** ninguna instancia cliente queda en un rango afectado y la instancia del servidor Socket.IO continúa corregida y compatible, aunque npm mantenga versiones separadas.

#### Scenario: Exposición del cliente
- **WHEN** se evalúan las dependencias de frontend
- **THEN** la presencia de `ws` en un lockfile no se presenta por sí sola como prueba de que integra el bundle de navegador o de que sea explotable desde este.

### Requirement: Compatibilidad Socket.IO y agenda en tiempo real
La remediación SHALL preservar la comunicación Socket.IO cliente-servidor y la agenda en tiempo real en las composiciones existentes que incluyen esa integración. Las pruebas de esta capacidad SHALL NOT presumir que el perfil HTTPS compone Socket.IO si esa composición no existe.

#### Scenario: Conexión cliente-servidor y agenda
- **WHEN** el cliente autorizado se conecta al servidor Socket.IO y recibe una actualización válida de agenda
- **THEN** la conexión y la actualización funcionan sin degradar el protocolo ni alterar el perfil de agenda informativa.

#### Scenario: Suscripción, desconexión y reconexión
- **WHEN** un cliente se suscribe a la agenda, pierde la conexión y luego se reconecta
- **THEN** la suscripción y la entrega posterior se comportan según las pruebas existentes, sin duplicar ni perder el estado autorizado.

### Requirement: Compatibilidad de HTTPS, autenticación y autorización
La remediación SHALL preservar el comportamiento HTTPS, la autenticación y la autorización en las composiciones existentes que cubren esos controles, sin exigir que incluyan Socket.IO o agenda en tiempo real.

#### Scenario: Regresión de la composición HTTPS existente
- **WHEN** se ejecutan las pruebas de la composición HTTPS y de autenticación/autorización ya existentes
- **THEN** los controles y resultados esperados se mantienen, sin inferir una composición HTTPS+Socket.IO no acreditada.

### Requirement: Cadena de cobertura compatible
Las dependencias `c8`, `test-exclude`, `glob` y `minimatch` SHALL quedar en resoluciones corregidas y compatibles con sus rangos declarados, o en rangos actualizados mediante una cadena compatible. SHALL NOT usarse un downgrade de `c8` ni un override incompatible sin evidencia de compatibilidad y aprobación humana.

#### Scenario: Instalación y cobertura reproducibles
- **WHEN** se instala el backend desde el lockfile con el toolchain ratificado y se ejecuta una vez la suite completa con cobertura
- **THEN** `c8` y sus dependencias de exclusión usan versiones compatibles, la suite se ejecuta y se conservan HTML, LCOV, inventario de fuentes y exclusiones.

#### Scenario: Candidato corregido fuera del rango
- **WHEN** una versión corregida de `glob` o `minimatch` queda fuera del rango de `test-exclude`
- **THEN** se evalúa primero una cadena principal compatible o se presenta un override delimitado con evidencia y aprobación; el lockfile no se acepta solo porque la auditoría deje de reportar el aviso.

### Requirement: Baseline de cobertura comparable
La evidencia SHALL identificar A como histórica con Node `24.14.0`/npm `11.9.0`, B como baseline inmediatamente previo a remediación y C como resultado posterior. La comparación principal SHALL ser B→C en el mismo Linux aislado (Ubuntu 24.04), con Node `24.22.3`, npm `11.19.1` y condiciones equivalentes; A SHALL permanecer histórica y no sustituir B.

#### Scenario: Comparación antes y después
- **WHEN** se informa el resultado C de una remediación
- **THEN** se comparan contra B el inventario de pruebas, aprobadas/fallidas/omitidas/canceladas, suites, métricas de cobertura, inventario de fuentes, exclusiones, HTML y LCOV, con SHA y entorno identificables.

#### Scenario: Baseline B ausente o no comparable
- **WHEN** no existe evidencia B suficiente o difieren las condiciones necesarias para comparar B y C
- **THEN** el resultado se declara no comparable y no se afirma que la cobertura se mantuvo o mejoró por comparación con A.

### Requirement: Instalación Linux verificable
La remediación SHALL poder instalarse reproduciblemente desde los lockfiles con Node `24.22.3` y npm `11.19.1` en Linux. SHALL ejecutarse la suite backend completa y SHALL mantenerse el inventario y semántica de cobertura sin debilitar exclusiones o guardas.

#### Scenario: Instalación limpia Linux
- **WHEN** se instala cada paquete desde un checkout limpio en Linux con el toolchain ratificado
- **THEN** `npm ci` reproduce el árbol aprobado y las auditorías y resultados quedan asociados al SHA probado.

#### Scenario: Cuatro pruebas SEC-02 dentro de la suite completa
- **WHEN** se ejecuta una vez la suite completa con cobertura en Linux y capacidad de crear enlaces simbólicos
- **THEN** se aprueban los cuatro casos —enlace válido interno, enlace roto, enlace válido externo y enlace roto como ancestro— con 0 omitidas y 0 fallidas, sin alterar guardas ni pruebas.

#### Scenario: Reutilización de evidencia SEC-02 vigente
- **WHEN** ya existe evidencia de los cuatro casos para el mismo SHA probado, lockfiles, Linux, Node/npm y ejecución completa con reporte individual verificable
- **THEN** esa evidencia se reutiliza sin volver a ejecutar los casos; si cambia cualquiera de esas identidades o falta el reporte, se comprueban dentro de la única ejecución necesaria de la suite completa.

### Requirement: Clasificación y contrato de excepciones
Cada hallazgo SHALL clasificarse como Remediado, Excepción temporal aprobada o No conforme. Remediado SHALL significar que una auditoría efectiva ya no reporta el aviso para la resolución examinada. Una excepción SHALL identificar, como mínimo, `advisory_ids` (GHSA/CVE), `package`, `version`, `dependency_chain`, `environment`, `exposure`, `mitigations`, `responsible`, `approval` (aprobador, fecha y referencia) y `expires_at` en UTC. Si la excepción se presenta o modifica en un PR, su aprobador SHALL ser distinto del autor de ese PR. Una excepción SHALL NOT equivaler a remediación ni autorizar un despliegue.

#### Scenario: Hallazgo remediado
- **WHEN** una auditoría exitosa ya no reporta el aviso para la resolución aplicable
- **THEN** se clasifica como Remediado y no se requiere una excepción para esa resolución.

#### Scenario: Excepción específica, aprobada y vigente
- **WHEN** persiste un hallazgo y el registro completo coincide exactamente con aviso, paquete, versión, cadena y ambiente, tiene mitigaciones y aprobación humana, y no ha vencido
- **THEN** se clasifica como aceptación condicionada por Excepción temporal aprobada, el hallazgo permanece visible y no se reporta Remediado ni autorizado para despliegue.

#### Scenario: El autor del PR no aprueba su propia excepción
- **WHEN** un PR presenta o modifica una excepción cuyo aprobador coincide con el autor del PR
- **THEN** la excepción se clasifica como No conforme y bloquea la aceptación hasta que exista aprobación independiente verificable.

#### Scenario: Excepción incompleta, vencida o de alcance distinto
- **WHEN** falta un campo obligatorio, vence la fecha o no coincide el alcance del hallazgo
- **THEN** se clasifica como No conforme y bloquea la aceptación.

### Requirement: Overrides fuera de rango sujetos a aprobación
Antes de ensayar un override fuera del rango declarado SHALL presentarse el paquete y cadena exactos, restricción original, versión candidata, justificación, alternativas, riesgos, plan de pruebas y procedimiento de retirada. El ensayo SHALL requerir aprobación humana específica previa; su resultado SHALL requerir aceptación humana posterior.

#### Scenario: Ensayo sin aprobación específica
- **WHEN** se propone un override fuera de rango sin dossier completo o sin aprobación previa específica
- **THEN** no se realiza el ensayo y el override no se acepta como solución.

#### Scenario: Resultado del override
- **WHEN** un ensayo autorizado produce evidencia de instalación, compatibilidad, pruebas y retirada
- **THEN** una revisión humana posterior acepta o rechaza explícitamente los resultados; la aprobación de ensayo por sí sola no los acepta.
