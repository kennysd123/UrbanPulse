# Design

## Context

Véase `proposal.md` para la motivación. La evidencia de lockfiles de la base aprobada muestra dos ramas WebSocket:

- Cliente backend/frontend: `socket.io-client@4.8.4` → `engine.io-client@6.6.8` → `ws@8.21.3`.
- Servidor backend: `socket.io@4.8.4` → `engine.io@6.6.13` → `ws@8.23.1`, una resolución corregida según el aviso aceptado; no debe degradarse.
- Cobertura de desarrollo: `c8@12.0.0` → `test-exclude@8.0.0` → `glob@13.0.7` y `minimatch@10.2.6`; las versiones corregidas candidatas `glob@14.0.6` y `minimatch@11.0.8` exceden los rangos vigentes de `test-exclude@8.0.0`.

Los avisos y la exposición se basan en DEVOPS-F01 aceptado. No se repiten auditorías npm ni se infiere un árbol instalado a partir de los nuevos worktrees.

## Goals / Non-Goals

**Goals:**

- Separar las cadenas cliente/servidor y la cadena de cobertura.
- Obtener comparabilidad B→C y evidencia funcional reproducible en Linux.
- Definir un contrato candidato de excepciones utilizable por F02 y controlar los ensayos de overrides.

**Non-Goals:**

- Remediar o medir durante Propose; cambiar código, manifiestos, lockfiles, API, perfil DEMO o scripts de cobertura.
- Seleccionar un motor SQLite, esquema global, override o versión final de dependencias.
- Tratar una excepción temporal como remediación o autorización de despliegue.

## Decisions

### 1. Identidad de las mediciones de cobertura

- **A — histórica:** resultados acreditados con Node `24.14.0` y npm `11.9.0`. Se conserva como antecedente y no se vuelve a medir en esta fase.
- **B — previa:** medir inmediatamente antes de cambiar dependencias sobre la base integrada que recibirá la remediación, en Linux aislado Ubuntu 24.04 con Node `24.22.3` y npm `11.19.1`. Guardar SHA, versiones, conteos, duración, métricas, inventario de fuentes, exclusiones y reportes HTML/LCOV.
- **C — posterior:** repetir bajo el mismo Linux, runner, toolchain y condiciones, sobre B más los cambios de remediación. Si entre B y C cambian otras fuentes, pruebas o configuración de cobertura, registrar la diferencia y no atribuirla silenciosamente a dependencias.

La comparación principal es B→C. A no reemplaza B. C solo se declara comparable si Linux Ubuntu 24.04, Node/npm, selección/inventario de pruebas, configuración de cobertura y exclusiones son equivalentes. Las diferencias de fuente por el propio cambio se registran; no se corrigen excluyendo archivos para mejorar cifras. Se comparan tanto porcentajes/conteos como inventario de fuentes, exclusiones, HTML y LCOV.

### 2. Contrato candidato y estados de excepciones

El contrato lógico para F02 utiliza los mismos campos: `advisory_ids`, `package`, `version`, `dependency_chain`, `environment`, `exposure`, `mitigations`, `responsible`, `approval` (`approver`, `date`, `reference`) y `expires_at` UTC. Es candidato documental, no formato operativo aprobado. Para una excepción introducida o modificada en un PR, `approver` debe ser distinto del autor de ese PR; si no puede verificarse la identidad, no se acepta.

- **Remediado:** una auditoría exitosa deja de reportar el aviso para el paquete/resolución aplicable.
- **Excepción temporal aprobada:** el hallazgo persiste y se conserva visible; todos los campos están completos, el alcance coincide exactamente, la aprobación independiente es verificable y la fecha no ha vencido. Es aceptación condicionada, no remediación efectiva.
- **No conforme:** hallazgo sin registro, registro incompleto, expirado o con alcance distinto.
- Un fallo técnico de auditoría no demuestra ausencia de vulnerabilidades ni habilita una excepción.
- La excepción no elimina el hallazgo ni acredita despliegue; requiere reevaluación y retiro al existir una remediación compatible.

### 3. Protocolo para overrides

Actualizar primero la dependencia principal/transitiva dentro de rangos compatibles. Si se plantea un override fuera de rango, antes de ensayarlo se presenta un dossier con paquete/cadena, restricción original, versión candidata, justificación, alternativas, riesgos, plan de pruebas y retirada. Se requiere autorización humana específica para realizar el ensayo, independiente de la aprobación general de Apply; después, el responsable acepta o rechaza los resultados. No se ejecutan ensayos durante Propose.

Para WebSocket se evalúa actualización compatible de `socket.io-client`, luego `engine.io-client`, y solo después override acotado de `ws`. No se acepta el downgrade automático a `socket.io-client@4.2.0`. La ruta de producción `socket.io` → `engine.io` → `ws@8.23.1` debe conservar una resolución corregida y compatible.

Para cobertura se prioriza una cadena principal compatible de `c8`/`test-exclude`; no se da por compatible `glob@14.0.6`/`minimatch@11.0.8` fuera del rango actual. No degradar `c8` a `10.1.3`. Un override requiere demostrar selección de fuentes, exclusiones y semántica de cobertura.

### 4. Regresión de compatibilidad y reutilización de evidencia

Las pruebas de Socket.IO cubren cliente-servidor y agenda en tiempo real, incluida suscripción/desconexión/reconexión, únicamente en las composiciones existentes que usan Socket.IO. Por separado, las pruebas HTTPS cubren la composición HTTPS y sus controles de autenticación/autorización existentes; no se presume una composición HTTPS+Socket.IO.

Los cuatro SEC-02 se verifican individualmente desde el reporte TAP de la ejecución Linux de la suite completa con cobertura; no se lanza un comando de prueba adicional por caso ni se repite `npm test`. La evidencia previa puede reutilizarse solo si coinciden SHA probado, lockfiles, Linux Ubuntu 24.04, Node/npm y ejecución completa, y si el reporte individual demuestra 4 aprobadas, 0 omitidas y 0 fallidas. Cualquier diferencia invalida esa reutilización y los casos se comprueban dentro de la única regresión completa necesaria.

### 5. Regeneración y revisión de lockfiles

Solo durante Apply autorizado y coordinado:

1. Establecer evidencia B antes de modificar dependencias.
2. Esperar coordinación de cambios de manifiesto con CF01/M08; trabajar en una familia/lockfile a la vez.
3. Regenerar bajo Node `24.22.3` y npm `11.19.1`, sin `npm audit fix`.
4. Revisar rangos declarados, árbol efectivo, duplicados, downgrades y separación cliente/servidor.
5. Instalar limpiamente, ejecutar auditorías y la suite completa de regresión necesaria una sola vez bajo cobertura; obtener C bajo las mismas condiciones que B.
6. Rechazar la aceptación si B falta/no es comparable, si un resultado es inconcluso o si una excepción no está aprobada y vigente.

La evidencia histórica A permanece inmutable como referencia; no se presenta como nueva acreditación Linux.

### 6. Coordinación

SEC01 es responsable futuro de los manifiestos/lockfiles y del contrato candidato de excepciones; F02 lo consumirá tras revisión. CF01/M08 pueden tener cambios concurrentes en archivos compartidos, por lo que se coordina el estado de los cuatro manifiestos antes de Apply. La propuesta R1 de CF01 sobre acreditación espacial, ocupaciones prospectivas, agenda informativa, escrituras condicionadas a OBS01, coordinador SQLite y operaciones privadas se considera solo contexto suministrado; no bloquea esta corrección documental. No se asignan versiones SQLite ni se modifican migraciones.

## Risks / Trade-offs

- [La actualización principal no permite un árbol corregido] → no forzar un override; presentar el dossier y pedir aprobación específica, o mantener No conforme.
- [El override altera supuestos de Socket.IO] → ejecutar la matriz funcional y requerir aceptación humana posterior.
- [La actualización de `test-exclude` cambia selección/exclusiones] → comparar inventarios, configuraciones, HTML y LCOV B→C.
- [El baseline B se captura después de editar] → invalidarlo y establecer uno nuevo antes de continuar; no usar A como sustituto.
- [Un cambio concurrente altera un lockfile] → detener Apply para ese paquete hasta coordinar y revisar la nueva base.

## Migration Plan

1. Apply solo tras aprobación humana de esta revisión y de las decisiones concretas.
2. Registrar B, actualizar y verificar lockfiles por separado.
3. Obtener C en entorno idéntico, revisar compatibilidad y excepciones.
4. Revertir únicamente los cambios propios revisados si fallan; no usar resets destructivos ni revertir trabajo ajeno.

## Open Questions

- Versiones compatibles finales de Socket.IO/Engine.IO/ws y de c8/test-exclude/glob/minimatch.
- Si se requiere override, su dossier y autorización previa específica, además de aceptación posterior.
- Identidad del responsable, mecanismo de registro y fechas de vencimiento de excepciones futuras.
