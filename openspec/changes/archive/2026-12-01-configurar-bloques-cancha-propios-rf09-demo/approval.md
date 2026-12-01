# Revisión del change

- Estado metodológico: RF09-D cerrado con Sync y Archive autorizados por el responsable. Se conservan las observaciones de aceptación técnica.
- Base: `8b14e5bde08bf3c1cd666a531120b58222e49a95`, rama `codex/disponibilidad-publica-cancha-r3`.
- «URBANPULSE — PUBLIC-COURT-AGENDA-R3-FORMAL-CLOSURE» autoriza preparar esta propuesta tras el cierre de R3.
- «URBANPULSE — RF09-D-PILOT-DECISIONS-AND-REMEDIATION-R2» confirma las cinco huellas de R1 y autoriza actualizar los artefactos Propose. R2 formaliza las condiciones restrictivas del piloto y propone una fuente sintética de escritura separada de la proyección R3.
- «URBANPULSE — RF09-D-CONFIGURATION-AUTHORITY-DECISION-AND-APPLY» aprueba los siete escenarios R2 y autoriza al registro transaccional del backend piloto a emitir el testigo G7 de configuración, con concesión explícita y sin extender otras evidencias.
- Merge y push de RF09-D requieren autorización separada.

## Huellas SHA-256 históricas de Propose R1

| Artefacto | SHA-256 |
| --- | --- |
| [.openspec.yaml](.openspec.yaml) | `7144f44e82f495ffed6d0574a2f84006d4fa020749722d115c179da9d4bdc49e` |
| [proposal.md](proposal.md) | `65f8a935a09c0e750ddcb89acff7cc410970b2a0968bf15bd4778512cbd0ac55` |
| [design.md](design.md) | `334bc4d769f22c8a62461d6f686449e07bcd7c260afce063f5b66b8d5e206d25` |
| [spec.md](specs/configuracion-operativa-bloques-cancha-rf09-demo/spec.md) | `ec20e43c8dcbab1576837a70b45c81577e6d5130e1842f0b970710c3f7cf709a` |
| [tasks.md](tasks.md) | `df6b74deaad8bbbca1ed5d819994c0811e6dd2c21ef20d50d384fd3363cd6f78` |

## Huellas SHA-256 de Propose R2

| Artefacto | SHA-256 |
| --- | --- |
| [.openspec.yaml](.openspec.yaml) | `7144f44e82f495ffed6d0574a2f84006d4fa020749722d115c179da9d4bdc49e` |
| [proposal.md](proposal.md) | `b9753545f0786605a1125fa1eba34e1b744b86d7f18f2f2871c63b0a261decd4` |
| [design.md](design.md) | `e2f66b3b21299042b68e8ab313b5f06998bac7f6412362fb013efdefe5e9d922` |
| [spec.md](specs/configuracion-operativa-bloques-cancha-rf09-demo/spec.md) | `fdb3389c0a224ea0d447cbb6bd30337b55ac26ea0976090446146f229c9760b8` |
| [tasks.md](tasks.md) | `1cedacadcd48a84b7da8a83a99170196df0a1dda4284072a76e4d7fc7fc79ccb` |

## Huellas SHA-256 de Propose R3 al iniciar Apply

| Artefacto | SHA-256 |
| --- | --- |
| [.openspec.yaml](.openspec.yaml) | `7144f44e82f495ffed6d0574a2f84006d4fa020749722d115c179da9d4bdc49e` |
| [proposal.md](proposal.md) | `b9753545f0786605a1125fa1eba34e1b744b86d7f18f2f2871c63b0a261decd4` |
| [design.md](design.md) | `49c926e28cc33359d7a58b1f2526157f09c1fb14c7dff78c05ae20741b744a96` |
| [spec.md](specs/configuracion-operativa-bloques-cancha-rf09-demo/spec.md) | `29436d71679ca7fe24207c0ea4e659fa918ec5021a1b79e9d22fa355345b10a0` |
| [tasks.md](tasks.md) | `2c0a604213beba3ff154ef8f86885088958e70aa602899b1d64f1d9aae8a31dd` |

La huella R3 de `tasks.md` corresponde al inicio de Apply. Los cambios posteriores de ese archivo registran la ejecución de las tareas.

## Verify del 01/12/2026

- TypeScript con Node 24.22.3 y npm 11.19.1. Prueba dirigida de RF09-D con 17 aprobadas. Regresión `npm --prefix backend test` con 1745 aprobadas, cuatro omitidas por permisos de enlaces simbólicos en Windows y cero fallos. Las ejecuciones se informan por separado.
- Se comprobaron los siete escenarios, rollback del testigo y concurrencia de escritura con dos conexiones más una lectura concurrente. Las pruebas de configuración no cierran PC-05.
- Una demo independiente sirve Swagger, OpenAPI y los GET existentes. El recorrido HTTP verificó revisión nueva en RF09-C y configuración acreditada en R3 con bloques indeterminados por falta de evidencia espacial. También verificó 409 por compromiso, cobertura insuficiente y revisión desactualizada.

## Aceptación técnica del 01/12/2026

«URBANPULSE — RF09-D-TECHNICAL-ACCEPTANCE-STAGING» acepta Apply, Tests y Verify con dictamen **CONFORME CON OBSERVACIONES**. Autoriza preparar únicamente los 17 archivos de backend y seis artefactos OpenSpec de RF09-D. Las 17 pruebas dirigidas y las 1745 de regresión aprobadas corresponden a ejecuciones independientes.

- El piloto es exclusivamente sintético.
- La autoridad de configuración está limitada a su universo autorizado.
- La fuente de compromisos tiene horizonte acotado y vigencia de siete días desde la siembra.
- La configuración acreditada no implica disponibilidad acreditada.
- R3 conserva los estados indeterminados cuando falta evidencia espacial.
- Las cuatro omisiones de pruebas corresponden a permisos de enlaces simbólicos en Windows.
- PC-05 permanece abierto.
- Socket.IO sigue pendiente de implementación y ADR-013 de adopción.
- El inicio de reserva directa y el pago siguen pendientes.
- La demo 30216 permanece en `r1` para repetir el recorrido.

## Cierre formal del 01/12/2026

«URBANPULSE — RF09-D-FORMAL-CLOSURE-AND-INTEGRATION-PREPARE» aprueba el commit técnico, Sync de CB-01 a CB-04, Archive y commit documental. El cierre conserva la decisión de autoridad G7, las huellas originales R1, R2 y R3, y las diez observaciones técnicas.

- Commit técnico `4f3f390f3fcf3ea97d80b1d85ccba5a0bdebd4ea`, padre `8b14e5bde08bf3c1cd666a531120b58222e49a95`.
- Árbol `5e1ebb8000263d63e5e176b3988576ad3040482d` y SHA-256 `1a5405f4c25d805e199c5c1da7e71bc71f59eb7f64745efc4720bedbd1166c59`, recomputado sobre los 348 bytes binarios de `git cat-file tree`.
- [Especificación principal sincronizada](../../../specs/configuracion-operativa-bloques-cancha-rf09-demo/spec.md).
