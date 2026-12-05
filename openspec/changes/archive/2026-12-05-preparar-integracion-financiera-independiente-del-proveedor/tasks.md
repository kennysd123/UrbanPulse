# Tasks

La revisión R1 autoriza la propuesta. El responsable debe aprobar la revisión exacta del expediente y ratificar las condiciones del diseño antes de ejecutar este plan.

## 1. Contratos y coordinación

- [x] 1.1 Registrar aprobación de revisión y acordar con CF02/M05 los contratos de obligación y condiciones, escritores SQLite, composición y OBS01. Verificar la coordinación contra el inventario del diseño y la identidad actual de la base.
- [x] 1.2 Reutilizar obligación, intentos, puertos y normalización de evidencia de R1. Verificar que preparaciones equivalentes reutilicen el intento, contenido distinto produzca conflicto y permanezcan los invariantes DF-M08 en PEN, receptor y versión.
- [x] 1.3 Modelar vínculo, identidad, consentimiento, disponibilidad de acceso, acreditación de ambiente, autorización y revocación. Verificar precedencia de la revocación, historia posterior y separación entre identidad sintética y ambiente, con fixtures sin credenciales.

## 2. Despacho y recuperación

- [x] 2.1 Persistir la autorización de un único despacho en la unidad de trabajo de M08 con DDL temporal si se requiere. Verificar llamadas concurrentes con conexiones independientes, un solo emisor y ausencia de I/O externo antes del commit o dentro de la transacción.
- [x] 2.2 Recuperar por consulta según el diseño ratificado. Inyectar interrupciones antes y después del commit y después del envío, timeout con y sin efecto, reinicio, búsqueda vacía y rechazo definitivo acreditado. Verificar que la incertidumbre conserve historia y bloqueo y que el rechazo definitivo habilite únicamente lo permitido por DF-M08-06.
- [x] 2.3 Procesar señales de prueba con autenticidad y correlación, y reconsultar antes de acreditar. Verificar señales inválidas y duplicadas, eventos distintos del mismo resultado, discrepancias de importe, moneda y receptor, y observaciones tardías contradictorias.
- [x] 2.4 Aplicar el resultado acreditado mediante la guarda de R1 y conservar aprobados sin confirmación para conciliación. Verificar aplicación única bajo concurrencia, pérdida de disponibilidad, retención vencida y ausencia de aceptación de condiciones, con fixtures de CF02/M05/M06.

## 3. Simulación y validación

- [x] 3.1 Construir el adaptador determinista en el arnés de M08. Demostrar aprobación, rechazo definitivo, pendiente, timeout, incertidumbre, duplicados, contradicciones y receptor, importe y moneda incorrectos. Comprobar que el adaptador queda limitado a pruebas y carece de comunicaciones remotas.
- [x] 3.2 Ejecutar la suite local M08 y el script `./scripts/test-cf01-m08-r1.ps1`. Contrastar las marcas y esquemas de la copia temporal v5, autoridad de disponibilidad, composición HTTPS/demo y sus operaciones OpenAPI con la base. Verificar que DDL financiero operativo, versión global, dependencias, OBS01 y CI conservan la configuración de la base.
- [x] 3.3 Ejecutar validación OpenSpec estricta y Verify limpio luego de las pruebas. Revisar diferencial, índice y alcance con el responsable. Registrar separadamente lo acreditado por mocks y el estado de SB01–SB12. Remitir las acciones de cierre Git y OpenSpec a sus autorizaciones correspondientes.
