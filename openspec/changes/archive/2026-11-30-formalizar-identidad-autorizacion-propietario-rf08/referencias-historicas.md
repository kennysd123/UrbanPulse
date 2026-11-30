# Referencias históricas y cierre de RF08 R2

El responsable aceptó la remediación de H01 y el Verify consolidado del commit `30869426a0e04e14dad8fc5fecfee7850f2068c1` y autorizó Sync, Archive y el commit documental el 2026-11-30, America/Lima. El cierre abarca las bases de identidad, autorización y titularidad en la demo. La [spec vigente](../../../specs/identidad-autorizacion-propietario-rf08/spec.md) conserva los seis requisitos y sus catorce escenarios. El historial de [aprobación](approval.md) se conserva en los artefactos originales.

H02 exige un puerto de escritura vinculado a la unidad de trabajo antes de una mutación real. O01 queda diferido al incremento que implemente y verifique el endpoint privado. RF08 permanece parcialmente desarrollado y PC-11 sigue abierto.

## Enlaces afectados por el traslado

Los enlaces originales quedan preservados. Estos destinos se resolvieron desde el archivo histórico.

| Artefacto | Referencia original | Destino desde el archivo |
| --- | --- | --- |
| [approval.md](approval.md) | `../../../backend/test/usuarios/infraestructura/identidad-demo-sql.test.ts` | [Destino](../../../../backend/test/usuarios/infraestructura/identidad-demo-sql.test.ts) |
| [approval.md](approval.md) | `../../../backend/test/establecimientos/infraestructura/titularidad-demo-sql.test.ts` | [Destino](../../../../backend/test/establecimientos/infraestructura/titularidad-demo-sql.test.ts) |
| [approval.md](approval.md) | `../../../backend/test/establecimientos/presentacion/autorizacion-propietario-http.test.ts` | [Destino](../../../../backend/test/establecimientos/presentacion/autorizacion-propietario-http.test.ts) |
| [proposal.md](proposal.md) | `../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md#hu06--administrar-establecimiento` | [Destino](../../../../Doc/01-analisis-de-sistema/02-historias-del-usuarios.md#hu06--administrar-establecimiento) |
| [proposal.md](proposal.md) | `../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md` | [Destino](../../../../Doc/01-analisis-de-sistema/03-requisitos-funcionales.md) |
| [proposal.md](proposal.md) | `../../../Doc/01-analisis-de-sistema/04-atributos-de-calidad.md#ac04--seguridad` | [Destino](../../../../Doc/01-analisis-de-sistema/04-atributos-de-calidad.md#ac04--seguridad) |
| [proposal.md](proposal.md) | `../../../Doc/01-analisis-de-sistema/06-driver-arquitectonicos.md#da05--seguridad-y-control-de-acceso` | [Destino](../../../../Doc/01-analisis-de-sistema/06-driver-arquitectonicos.md#da05--seguridad-y-control-de-acceso) |
| [proposal.md](proposal.md) | `../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-007--autenticación-y-autorización-por-roles` | [Destino](../../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-007--autenticación-y-autorización-por-roles) |
| [proposal.md](proposal.md) | `../../../Doc/01-analisis-de-sistema/08-escenarios-atributos-calidad.md` | [Destino](../../../../Doc/01-analisis-de-sistema/08-escenarios-atributos-calidad.md) |
| [proposal.md](proposal.md) | `../../../Doc/03-diseño-software/01-reglas-de-negocio.md` | [Destino](../../../../Doc/03-diseño-software/01-reglas-de-negocio.md) |
| [proposal.md](proposal.md) | `../../../Doc/04-modelo-c4/03-componentes-c3.md` | [Destino](../../../../Doc/04-modelo-c4/03-componentes-c3.md) |
| [proposal.md](proposal.md) | `../../../Doc/01-analisis-de-sistema/01-actores.md` | [Destino](../../../../Doc/01-analisis-de-sistema/01-actores.md) |
| [proposal.md](proposal.md) | `../../../Doc/01-analisis-de-sistema/05-restricciones.md#rc04--base-de-datos-relacional` | [Destino](../../../../Doc/01-analisis-de-sistema/05-restricciones.md#rc04--base-de-datos-relacional) |
| [proposal.md](proposal.md) | `../../../Doc/01-analisis-de-sistema/06-driver-arquitectonicos.md` | [Destino](../../../../Doc/01-analisis-de-sistema/06-driver-arquitectonicos.md) |
| [proposal.md](proposal.md) | `../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-008--persistencia-mediante-repositorios` | [Destino](../../../../Doc/01-analisis-de-sistema/07-decisiones-arquitectonicas.md#adr-008--persistencia-mediante-repositorios) |
| [proposal.md](proposal.md) | `../../specs/consulta-catalogo-por-ubicacion/spec.md` | [Destino](../../../specs/consulta-catalogo-por-ubicacion/spec.md) |
| [proposal.md](proposal.md) | `../../specs/documentacion-api-demo/spec.md` | [Destino](../../../specs/documentacion-api-demo/spec.md) |

## Integridad documental

Se cotejaron los SHA-256 antes y después del traslado. Los seis artefactos coinciden byte a byte.

| Artefacto | SHA-256 antes y después |
| --- | --- |
| `.openspec.yaml` | `8b9ca21166cdd3c46632a2940df3f168401ed9ca6c4739046c69727cb80aad68` |
| `approval.md` | `91baa1c02adc9d4bdd496c4829d657d224dc29ffec1c14be1cb520bd4f089fc7` |
| `design.md` | `f65a8c28dbd65ac27e51d02f6f5f688cf69b08d759d25def76bbfb9464955403` |
| `proposal.md` | `35fce96d2680e99f7ce0890669b070c6f3fac4fd5c5e833ebff371bfa328aa54` |
| `tasks.md` | `01a6dff10609faf1d397709e52140aa43aa7ba8ab212ffa6ae86ebf5ba1b8d68` |
| `specs/identidad-autorizacion-propietario-rf08/spec.md` | `7fefef89c5b5a22af3628319c87635425eecbf9c3d5ff33279e855a5a0ef78b0` |
