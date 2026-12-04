# Tasks

## 1. Aprobación, coordinación y baseline B

- [x] 1.1 Confirmar revisión de esta revisión R2 y aprobación humana explícita de Apply; registrar la revisión y SHA aprobados sin inferirlos del estado OpenSpec.
- [x] 1.2 Coordinar con CF01/M08 los cambios activos en los cuatro manifiestos/lockfiles; verificar diffs y registrar la base efectiva antes de editar.
- [x] 1.3 En Linux aislado Ubuntu 24.04, registrar baseline B antes de cambiar dependencias con Node `24.22.3` y npm `11.19.1`; adjuntar SHA, sistema, versiones, conteos de tests/suites, duración, métricas, inventario, exclusiones, HTML y LCOV.
- [x] 1.4 Confirmar que B es comparable y distinguirlo de A histórico Node `24.14.0`/npm `11.9.0`; detener la comparación B→C si falta algún dato necesario.

## 2. Remediar WebSocket con compatibilidad

- [x] 2.1 Evaluar versiones compatibles de `socket.io-client` y `engine.io-client`; verificar rangos y árbol candidato sin aceptar el downgrade automático a `4.2.0`.
- [x] 2.2 Si hace falta un override fuera de rango, entregar dossier completo y obtener aprobación humana específica antes del ensayo; verificar que no se ejecutó el ensayo antes de esa aprobación.
- [x] 2.3 Aplicar solo la alternativa aprobada y revisar `npm ls ws engine.io-client socket.io-client --all` y `npm explain ws` para cliente y servidor.
- [x] 2.4 Verificar que la resolución corregida de producción del servidor Socket.IO permanece corregida y compatible, sin ser degradada por la solución del cliente.

## 3. Remediar la cadena de cobertura

- [x] 3.1 Evaluar cadena compatible de `c8`/`test-exclude` para `glob`/`minimatch`; verificar rangos efectivos y no degradar `c8` a `10.1.3`.
- [x] 3.2 Si se necesita override fuera de rango, presentar y aprobar el dossier específico antes de ensayar; verificar selección de fuentes y exclusiones.
- [x] 3.3 Actualizar solo el manifiesto/lockfile aprobado y verificar `npm ls c8 test-exclude glob minimatch --all` y `npm explain`.

## 4. Regresión, comparación y aceptación

- [x] 4.1 Ejecutar instalación limpia Linux con el toolchain ratificado y guardar árbol efectivo y auditorías completa/`--omit=dev` asociados al SHA.
- [x] 4.2 Ejecutar una sola vez la suite completa con cobertura para C en el mismo Linux Ubuntu 24.04/toolchain de B; guardar conteos, métricas, inventario, exclusiones, HTML y LCOV sin alterar guardas o configuración para cambiar la cifra.
- [x] 4.3 Comparar B→C bajo condiciones equivalentes; documentar diferencias de tests, fuentes, exclusiones, métricas, HTML y LCOV, o declarar el resultado no comparable si la evidencia no alcanza.
- [x] 4.4 Ejecutar `npm run typecheck`, `npm run check:boundaries` y `npm run build` en frontend; guardar resultados ligados al SHA y comprobar el bundle sin afirmar exposición basándose solo en lockfile.
- [x] 4.5 Probar Socket.IO cliente-servidor y agenda en tiempo real —incluida suscripción/desconexión/reconexión— solo en las composiciones existentes que los incluyen; verificar el resultado sin duplicados.
- [x] 4.6 Probar por separado la composición HTTPS existente y sus controles de autenticación/autorización; no asumir que incorpora Socket.IO.
- [x] 4.7 Revisar el TAP individual de la misma suite completa Linux con cobertura; reutilizarlo solo si SHA, lockfiles, runner, Node/npm y ejecución coinciden y muestra 4 aprobadas, 0 omitidas y 0 fallidas. Si no, verificar los casos dentro de la única suite completa necesaria, sin invocarlos por separado.
- [x] 4.8 Clasificar cada aviso como Remediado, Excepción temporal aprobada o No conforme; verificar cada campo, coincidencia de alcance, vencimiento y aprobación independiente del autor del PR.
- [x] 4.9 Para cada override ensayado, obtener aceptación humana posterior o retirarlo; verificar que ninguna excepción u override se interpreta como autorización de despliegue.
- [x] 4.10 Ejecutar validación OpenSpec estricta y revisión de diffs/lockfiles/manifiestos; conservar evidencia de aprobación Apply pendiente hasta decisión explícita del responsable.
