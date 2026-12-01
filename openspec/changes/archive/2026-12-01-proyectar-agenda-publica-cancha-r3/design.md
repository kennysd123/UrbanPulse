# Design

## Context

R2 prueba publicación, identidad, inventario de bloques y dictámenes bajo un corte sintético. C05 sanea los identificadores internos. G7-F13 siempre entrega evidencia espacial desconocida. D5 devuelve impedimento genérico y omite qué efecto probado fue concluyente. RF09-C lee una revisión registrada, incluida la vacía. El horario comercial es informativo. El árbol publicado carece de fuente operativa aprobada de reservas confirmadas, bloqueos y compromisos completos.

## Goals / Non-Goals

Proyectar una tabla pública por cancha y fecha con atribución estricta, proteger el contrato R2 y demostrar todos los resultados representables con datos sintéticos aislados. Operaciones de reserva, configuración, retenciones, cobros y confirmaciones quedan para cambios separados.

## Decisions

### Contrato candidato R3

- GET /api/v1/demo/canchas/{recursoId}/agenda?fecha=YYYY-MM-DD. Reutiliza validación C01, el alcance neutral C02 y el saneamiento C05. Las otras modalidades activas y publicadas reciben 400. Recurso ausente, inactivo o establecimiento no publicado recibe el mismo 404 neutral. GET de solo lectura, 400 para entrada inválida, 405 con Allow: GET, 503 para fallo de lectura o corrupción y 500 para fallo inesperado de presentación.
- En 200, exponer estado consultada, establecimientoId, recursoId, fecha, referenciaTemporal America/Lima, consultadaEn en UTC RFC 3339, naturalezaEvidencia sintetica, garantiaReserva false y retencionCreada false. Con estadoConfiguracion acreditada se incluyen revisionConfiguracion y bloques ordenados por inicio y desempate interno. Cada bloque incluye inicio y fin como objetos fecha {anio,mes,dia} y hora {hora,minuto}, y estado. Indeterminado exige motivos tipados. Impedido tiene motivo uso-incompatible. Libre, reservado y bloqueado omiten el motivo público. Una revisión acreditada puede contener cero bloques. Configuración no-determinable devuelve bloques vacíos, motivosNoDeterminable y omite revisionConfiguracion. consultadaEn informa cuándo se capturó la lectura y no certifica vigencia por sí sola.
- Aplicar Cache-Control: no-store. El cliente puede repetir GET al elegir fecha, al volver a la vista o mediante actualización explícita. Si falla la actualización, el cliente puede conservar la lectura anterior identificada como tal, sin tratarla como confirmación vigente. Cada 200 se calcula desde una nueva instantánea; una respuesta anterior no reserva recursos. No se requiere WebSocket.

| Estado R3 | Condición de proyección | Significado en la demo |
| --- | --- | --- |
| libre | D5 devuelve compatible-segun-evidencia tras identidad, configuración, visión, coberturas de ocupación y respaldo espacial suficientes. | Compatible según la evidencia de la instantánea. |
| reservado | D5 concluye impedido y el fundamento concluyente es un compromiso-confirmado con vínculo sintético verificable a una reserva confirmada del mismo recurso y solapamiento. La categoría queda inequívocamente acreditada. | Reserva confirmada representada por un testigo sintético. |
| bloqueado | D5 concluye impedido con fundamento atribuible inequívocamente a una restriccion-operativa específica, explícitamente testificada como bloqueo sobre el recurso y periodo. | Bloqueo representado por un testigo sintético. El alta operativa de bloqueos queda pendiente. |
| impedido | D5 concluye impedido y la causa pública no es inequívocamente una de las anteriores. Incluye efectos externos, fundamento no tipificable o ambas categorías concluyentes. | Impedimento acreditado con causa pública genérica uso-incompatible. |
| indeterminado | D5 no concluye por falta, contradicción, incoherencia, revisión obsoleta o falta de comparabilidad pertinente. | El bloque no es elegible para iniciar una operación. Los motivos conservan la semántica conservadora R2. |

El proyector reflejará únicamente categorías probadas por la misma evaluación. Nunca tipificará causas a partir de campos de presentación o recorriendo filas crudas por fuera del evaluador. Puede reutilizarse la validación interna que determina el fundamento concluyente y exponer un resultado interno aditivo, preservando la interfaz D5 existente. Conflictos sobre el fundamento impiden emitir un impedimento concluyente. Un fallo estructural devuelve 503 aunque otros bloques puedan leerse. No se publican IDs de bloques, reservas o efectos, textos libres de conflicto, importes, personas ni referencias de evidencias.

### Evidencia y persistencia

- En el perfil sintético independiente, una sola captura de solo lectura vincula publicación y actividad, recurso, revisión y bloques, corte, testigos, efectos, respaldo espacial y concesiones. Reutilizar las formas y validaciones G7 existentes. La nueva adquisición espacial sintética adapta los testigos explícitos de D2, incluido su inventario y cobertura, alcance, vigencias, unidades de uso y referencias exactas. Una marca de independencia o IDs distintos son insuficientes.
- Preservar G7-F13 y la proyección R2, incluido su caso espacial desconocido. La agenda agrega un proveedor demo aislado para los nuevos testigos. Reusar las tablas de configuración y ocupaciones. Proponer almacenamiento SQLite aditivo, específico del perfil sintético, para testigos espaciales y atribución verificable, ligados al corte, recurso, fecha y revisión. Mantener esos datos en la misma base y transacción de lectura, sin adoptar persistencia de reservas o bloqueos reales.
- Sembrado offline repetible en una SQLite externa nueva, con fecha-base civil explícita, sin dependencia del reloj. Elegir una fecha que admita todos los desplazamientos hasta D+2. Preparar D con duraciones variables, dos bloques adyacentes y final nocturno explícito, pruebas concluyentes sintéticas y variantes de atribución incompleta. D+1 tiene revisión vacía acreditada. D+2 carece de revisión acreditada. La prueba refresca una consulta tras cambiar o retirar un testigo en una segunda conexión al fixture. El primer cierre no mezcla instantáneas. Los casos que carezcan de evidencia suficiente conservan indeterminado. La fecha elegida no modifica los casos históricos R2.
- La cobertura de las clases pertinentes incluye efectos que empiezan antes de D y alcanzan un bloque de D o su fin en D+1. Configuración, inventario y cobertura espacial son pruebas distintas. No generar bloques a partir del horario comercial ni tratar la ausencia de registros como cobertura. Usar el orden de G7-F10 y extremos semiabiertos, fecha fin explícita y sin límite universal de duración; los solapamientos registrados no habilitan políticas nuevas de escritura.

### Secuencia hacia reserva directa y bloqueos

1. **R3 lectura**. Probar y clasificar la evidencia sintética. Para operar con hechos reales faltan fuentes identificadas de reservas confirmadas, restricciones y demás clases pertinentes, procedencia y vigencia, cobertura de compromisos, reglas de ocupación y liberación, independencia espacial y permisos (PC-04/P04-05/PC-11).
2. **Configurar bloques**. Tras RF09-C, diseñar un cambio de escritura de configuración por propietario. Identidad y titularidad en la unidad de trabajo, fecha de inicio y final explícito, duraciones variables, revisión registrada y política aprobada de vigencia/solapamiento, con guardas ante compromisos y cambios concurrentes. La adyacencia temporal tiene base normativa; el criterio de rechazo de solapamientos para escritura es pendiente. No adoptar por defecto una revisión reciente, ni sobreescribir la revisión con compromisos. Sin fuente fiable de compromisos se mantiene lectura o se delimita un sandbox sintético.
3. **Seleccionar e iniciar**. Contrato futuro de resumen e inicio con bearer de cliente autorizado, ámbito de establecimiento/recurso, referencia pública opaca y resoluble a revisión y a un bloque exacto, fecha e intervalo canónicos. No usar el índice de fila ni solo los extremos, que pueden repetirse. Backend revalida publicación, actividad, pertenencia, revisión y disponibilidad, y deriva importe, moneda, receptor y condiciones de fuentes aprobadas. Proponer clave de idempotencia vinculada a cliente, operación y datos canónicos, respuesta repetida para el mismo intento y error por reutilización con contenido distinto, sujeto a aprobar PC-02/05/06/08/11. Un estado inicial como iniciada conserva una intención sin retener ni confirmar; nombre, reintentos y resultado exactos requieren revisión. El formulario salón/recreo sigue separado.
4. **Pago y confirmación**. Aprobar ADR-012/proveedor y vinculación verificable del receptor, total o adelanto configurado y fijado, importe/moneda/receptor/correlación verificados servidor a servidor, aplicación única, revalidación en la confirmación y mecanismo de PC-05 probado con dos operaciones incompatibles concurrentes. Si el pago se aprueba y la confirmación falla, preservar evidencia para conciliación o devolución según política aprobada. Se separan estado técnico de operación, pago verificado y confirmación. RF04/RF11/RF12/RF18/RF19 y N03–N08 gobiernan estas puertas.

### Mapa de contratos para Antigravity

| Pantalla | Contrato y estado |
| --- | --- |
| UI-C03 ficha y recursos | Disponible GET /api/v1/demo/establecimientos/{establecimientoId}. Elegir recurso por recursoId incluido en la ficha. |
| UI-C04 detalle y disponibilidad | Disponible R2 GET /api/v1/demo/canchas/{recursoId}/disponibilidad?fecha=YYYY-MM-DD, con estados originales. Agenda R3 es candidata en la ruta de este documento. Reutiliza los metadatos de recurso de la ficha. |
| UI-C05 resumen e inicio | Contratos candidatos de lectura de condiciones e inicio autenticado de operación. Dependen del identificador opaco de bloque/revisión, guardas de revalidación, importe y términos autorizados. |
| UI-C06 pago | Contrato futuro de pago total o adelanto. Depende de las decisiones financieras y la vinculación de receptor. |
| UI-C07 resultado y estado | Contrato futuro de lectura privada por operación, distinguiendo incertidumbre, aprobación verificada, aplicación, confirmación y conciliación. Depende del modelo de estados y titularidad. |

Documentar en Swagger/OpenAPI cada contrato en el incremento en que resulte aprobado. Para integrar UI-C04 en el perfil sintético, el descriptor OpenAPI anunciará R3 de forma condicional. No presentar libre como permiso para iniciar cobro o garantizar reserva.

## Risks / Trade-offs

Una ruta aditiva preserva clientes R2 estrictos. Separar el perfil sintético impide convertir la demostración en afirmación operativa. La modificación de horarios y el inicio real permanecen bloqueados por decisiones y fuentes independientes de la aprobación de este Propose.
