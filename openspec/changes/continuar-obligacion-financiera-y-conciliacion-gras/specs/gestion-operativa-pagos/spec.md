# Spec Delta

## ADDED Requirements

### Requirement: Continuidad sobre la obligación A3 original

M08 SHALL continuar el contexto financiero comprometido por A3 conservando sujeto, retención, obligación, operación, importe PEN, opción y receptor histórico. La creación y recuperación financieras SHALL exigir autorización del sujeto. La versión de condiciones y la huella de instantánea SHALL conservarse como campos distintos.

#### Scenario: Repetición autorizada de un inicio financiero
- **WHEN** llega una solicitud equivalente para una obligación A3 válida
- **THEN** se conserva la obligación y operación originales y se devuelve el mismo resultado durable.

#### Scenario: Contexto incoherente o ajeno
- **WHEN** difieren el sujeto, las condiciones, el receptor o los derechos del actor
- **THEN** se rechaza la solicitud sin crear otra obligación ni revelar la operación ajena.

### Requirement: Recuperación y conciliación sobre la operación A3

M08 SHALL reutilizar la guarda durable R2A para un intento con posible efecto. MUST comprometer la guarda antes del I/O en Tx-D, prohibir nuevo despacho al vencer y consultar fuera de SQLite tras ambigüedad. Tx-V MUST comprometer evidencia e incidencias de forma independiente antes de la aplicación.

#### Scenario: Pérdida de respuesta tras comprometer la emisión
- **WHEN** se pierde la respuesta o cae el proceso después de comprometer la emisión posible
- **THEN** se reconsulta el mismo intento y se bloquea un nuevo efecto mientras siga incierto.

#### Scenario: Eventos repetidos o en contradicción
- **WHEN** observaciones múltiples refieren el mismo pago o una observación contradice la acreditada
- **THEN** el historial conserva el hecho y la incidencia que corresponda sin duplicar acreditación ni aplicación.

#### Scenario: Señal plausible con datos no acreditados
- **WHEN** el navegador o una señal recibida informa aprobación sin consulta autoritativa coincidente
- **THEN** el estado verificado y la aplicación permanecen sin acreditar.

### Requirement: Aplicación única coordinada con la autoridad de reservas

M08 SHALL separar evidencia verificada, aplicación y estado de reserva. MUST aplicar el importe requerido a lo sumo una vez sobre un destino acreditado por M05 en Tx-C, usando el destino estable SujetoM05 y el scope auténtico que comparte conexión y reloj lógico con M05. El resumen autorizado SHALL informar total, requerido, aplicado y pendiente en PEN, con recepción posterior sin registrar.

#### Scenario: Aprobación verificada con destino acreditado
- **WHEN** M05 acredita el destino y dos acciones compiten por aplicar el mismo pago
- **THEN** se produce una sola aplicación durable y M05 mantiene la autoridad sobre confirmación.

#### Scenario: Aprobado tardío al vencer la retención
- **WHEN** se verifica el pago y la retención ya venció o falla la autoridad de destino
- **THEN** se conserva la aprobación conciliable sin confirmación automática, nueva retención ni devolución por inferencia.

#### Scenario: Fallo antes de comprometer la aplicación
- **WHEN** falla la escritura coordinada después de verificar la evidencia
- **THEN** se revierten los efectos de aplicación del comando y se conserva el hecho verificado previamente comprometido.

### Requirement: Aislamiento de simulación y acreditación externa

M08 SHALL verificar la continuidad interna en un arnés aislado. MUST exigir autorización y acreditación explícitas de proveedor, entorno, variante y receptor antes de activar cualquier carril real.

#### Scenario: Proveedor simulado frente a composición operativa
- **WHEN** se ejecuta la composición ordinaria
- **THEN** el doble, la evidencia experimental y sus habilitaciones permanecen fuera del perfil operativo.

#### Scenario: Identidad sintética sin prueba del ambiente financiero
- **WHEN** solo se acredita la identidad de una cuenta de prueba o la documentación de un producto
- **THEN** la creación de órdenes permanece bloqueada hasta acreditar entorno, producto, vendedor y autorización.

