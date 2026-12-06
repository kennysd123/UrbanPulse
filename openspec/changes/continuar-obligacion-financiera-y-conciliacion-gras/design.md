# Design

## Context

El repositorio integrado conserva R1/R2A en `backend/src/pagos`, con arnés `backend/test-m08`. La composición HTTPS del inicio Gras usa el participante A3 y el coordinador v6. M05 fija retención, historial y correlación de operación, M08 fija obligación pendiente y receptor local. El Propose de confirmación de M05 mantiene su propia frontera. El contrato común ratifica el alcance modular de los puertos y del DDL. La composición compartida y las rutas futuras conservan sus propias puertas.

## Goals / Non-Goals

**Goals:** reutilizar A3 como única raíz operativa de identidad, portar invariantes financieros existentes a esa raíz y diseñar verificación, conciliación y aplicación única coordinable con M05. Acreditar primero con adaptador aislado.

**Non-Goals:** adaptar PSP real durante este mandato, repetir los ensayos R1–R5, añadir rutas de administración, confirmar reservas, activar devoluciones o extender alcance a otras modalidades, producción o frontend. No se elige versión global ni se adopta ADR-012.

## Decisions

### Correspondencia física

| Elemento | Histórico R1/R2A | A3 v6 y decisión candidata |
| --- | --- | --- |
| Obligación y operación | `m08_obligaciones`, `m08_operaciones` de arnés con campo de sujeto y relación 1:1 | `m08_a_obligaciones` y `m08_a_operaciones`, juntas por obligación y proceso. A3 enlaza cliente, retención/versión/huella M05, receptor/propietario y montos. Leer y extender por FK. Prohibir copiar, regenerar o invocar `GestionPagos.fijar` como puente. |
| Receptor | Referencia histórica de la obligación y vínculo en memoria del arnés R2A | `m08_a_receptores` estable por propietario. Conservar el par de la obligación. La identidad PSP/entorno/versionado futuro tiene alcance propio. El dueño actual no sustituye al histórico. |
| Idempotencia e historial | `m08_idempotencia`, `m08_historial` | `m08_a_idempotencia_inicio` y `m08_a_historial_inicio` son del inicio. Reusar concepto y canon versionado de idempotencia por comando. Añadir registro solo para transiciones nuevas que carezcan de registro durable. |
| Intento, pago externo, evidencia, aplicación y despacho | `m08_intentos`, `m08_pagos_externos`, `m08_evidencias`, `m08_aplicaciones`, `m08_r2a_despachos` y marcador TEMP | A3 no los monta. Implementar futura persistencia dependiente de A3, separada del esquema experimental, reusando semántica de `decidirTransicion`, `GestionPagos`, `ProveedorPagos` y las guardas R2A. |

Adaptar por un repositorio de continuidad y reutilizar el núcleo de validación/dinero y transiciones. R2A prueba una adquisición de despacho persistida antes de la comunicación, consulta después de ambigüedad y deduplicación de evidencias. `AdaptadorExperimental` y el doble R2A siguen confinados. `ReferenciaProveedor/Evidencia.receptorId` requiere separar explícitamente receptor local y sujeto PSP acreditado en el mapeo de R2B, con versión de vínculo congelada y comparación de ambos. No montar la implementación de arnés en los perfiles operativos.

### Estados y límites de transacción

| Eje | Estados candidatos y efecto |
| --- | --- |
| Intento | Preparado → emisión posible durable → pendiente / incierto / rechazado definitivo / aprobado verificado. La respuesta de creación o del navegador es una observación. Solo se acredita con autenticidad, consulta autoritativa, correlación y coincidencia de PEN/importe/receptor/entorno. |
| Conciliación | Sin evidencia concluyente, discrepancia o aprobado sin destino se mantienen recuperables. Repetición equivalente devuelve historial. Una contradicción tardía o referencia cruzada conserva el dato anterior y abre incidencia. Bloquear nuevo efecto y preservar identidad incluso tras revocación. |
| Aplicación | Pendiente → aplicada única con destino de M05 acreditado en la escritura. Un fallo conjunto revierte el efecto acordado. Si el destino falta o la retención vence, la aprobación se conserva sin forzar aplicación/confirmación. La resolución y política de devolución quedan pendientes. |
| Reserva | M05 confirma según disponibilidad y guardas propias con pago requerido efectivamente aplicado. M08 presenta el hecho y no confirma. Saldo de adelanto = total congelado menos aplicado, sin confundirlo con liquidación ni registrar recepción ficticia. |

Planear una transacción corta para adquirir la guarda, liberar antes del I/O del adaptador, y abrir otra para reautorizar, verificar versión, persistir observación y deduplicar. Tras caída entre persistencia y emisión, tratar como incierto y consultar, sin reenvío automático. Nuevo intento solo tras rechazo definitivo acreditado y DF-M08-06, con permiso vigente y sin intento con posible efecto. Respuestas irreconciliables nunca se convierten en rechazo para desbloquear. Aprobación durable se registra antes de cualquier coordinación de aplicación.

La aplicación participa en Tx-C con el scope de escritura auténtico del coordinador existente, la misma conexión SQLite y el reloj lógico del corte. M05 acredita el destino estable SujetoM05 en esa escritura. M05 puede rollback si fallan sus guardas, conservando la observación que ya se comprometió antes. M08 expone hechos y M05 define cuándo convoca, sin importar repositorios entre módulos. El participante no inicia, confirma ni revierte transacciones.

### Persistencia y API

Ver inventario local y contrato de coordinación. Proponer extensión de intentos/despacho, referencias externas, evidencia/incidencias, aplicación e historia bajo A3. Evitar asignar una versión global unilateralmente y registrar la migración y reacreditar escritores, versión y huellas OBS01 solo tras aprobación. Probar v6 en copia SQL saneada y reversión/restauración.

**Primer corte:** interno por puertos, pruebas aisladas y cero rutas nuevas. **Futuro HTTP candidato:**

| Superficie | Contrato candidato |
| --- | --- |
| Cliente autenticado | `POST /api/v1/operaciones-gras/{procesoId}/intentos-pago`, sesión y titularidad del proceso, `Idempotency-Key` y cuerpo cerrado sin importe ni receptor. 201 nueva/200 repetición, p. ej. `{"intentoId":"intento-demo","estado":"pendiente"}`. Opcional URL de checkout solo con proveedor/entorno acreditados. 400 entrada, 401/403 autenticación/rol, 404 neutral, 409 por conflicto, 503 resultado recuperable con misma clave. |
| Cliente autenticado | `GET /api/v1/operaciones-gras/{procesoId}/estado-financiero` devuelve proyección propia, p. ej. `{"obligacionId":"obl-demo","verificacion":"aprobado","aplicacion":"pendiente","moneda":"PEN","requeridoCentimos":2500}`. Sin cobro ni claves, 404 neutral para ajeno o inexistente. |
| Conciliación | Servicio interno autorizado, consulta por el mismo intento. Sin ruta administrativa hasta acordar roles, mínima exposición y operación PC-11. Incidencia privada, trazable e idempotente. |
| Proveedor | `POST /api/v1/notificaciones/mercado-pago` solo si R2B valida el tópico, firma y alcance. Entrada de señal con autenticidad y alta durable deduplicada, 202/204 tras aceptación segura si el contrato admite esos códigos, rechazo de firma inválida y reconsulta independiente. Sin login de cliente ni datos de cuenta en la respuesta. |

Todas las rutas son propuestas y requieren autorización, OpenAPI/Swagger en perfiles pertinentes, paridad y exclusión demo. Conservar contrato de A5.2. Códigos definitivos de contención/avisos y rutas de reconciliación pendientes.

## Risks / Trade-offs

- Un 404 remoto o timeout deja un resultado incierto. Correlación, vendedor y ventana de idempotencia remota requieren SB02/SB07–SB09. No reutilizar una sesión si el PSP no acredita su alcance.
- Actualizar titularidad, revocar acceso o expirar retención después de un pago exige conservar evidencia y evitar confirmar por inferencia. Revisión periódica y accesos históricos pendientes.
- Dos almacenes de obligaciones producen dobles efectos. Las nuevas FK apuntan a A3 y la evidencia experimental permanece aislada con pruebas de fronteras.
- Orden de migración y nuevos escritores pueden invalidar acreditaciones OBS01. Cerrar escrituras afectadas hasta reacreditar y conservar lecturas históricas autorizadas.

## Open Questions

Ratificado para el corte modular en el [contrato común M05/M08](anexos/contrato-comun-m05-m08-r1.md). Queda pendiente integrar ambos tramos de DDL en el orden M08 → M05, acreditar los escritores/OBS01 y las autoridades de composición, y definir política de conciliación/devolución y alcance HTTP. R2B requiere variante/país/entorno acreditados y aprobación financiera separada.

