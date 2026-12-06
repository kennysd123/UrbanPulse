# Delta de gestion-operativa-disponibilidad

## ADDED Requirements

### Requirement: Reservas confirmadas de gras como productor autoritativo de ocupación

CF02, la adquisición M05 y la confirmación M05 SHALL obtener, mediante un puerto de lectura M05 sobre el mismo corte transaccional, las Reservas confirmadas de gras cuyas unidades y periodo semiabierto se intersecten con la consulta, y SHALL tratarlas como impedimento durable que no expira con el reloj. La lectura SHALL aportar evidencia de cobertura de su inventario; una lista vacía sin esa evidencia no SHALL acreditar ausencia. La agenda pública SHALL conservar su semántica y no SHALL divulgar el detalle privado del impedimento. Fuentes: RF03, RF04; N04; RN-12/RN-13; requisitos vigentes «Cobertura efectiva de la selección de gras» del change de Incremento A y «Lectura operativa con cobertura explícita y continuidad pública».

#### Scenario: Bloque reservado deja de ofrecerse

- **WHEN** se confirma una Reserva sobre la unidad A de 18:00 a 19:00 y otro cliente consulta condiciones para un bloque solapado que usa A
- **THEN** CF02 no devuelve `Libre`, no ofrece condiciones adquiribles y no revela el titular de la Reserva

#### Scenario: Reserva confirmada después de vencer su retención

- **WHEN** han pasado más de 600 s desde la adquisición de un proceso confirmado
- **THEN** sus unidades siguen ocupadas para el periodo reservado aunque la retención esté expirada

#### Scenario: Lectura sin cobertura acreditada

- **WHEN** el puerto M05 no puede acreditar la cobertura de su inventario de reservas para el ámbito y la ventana
- **THEN** CF02 degrada a `Por verificar` y la adquisición y la confirmación no proceden

### Requirement: Protección de reservas confirmadas frente a escritores operativos

Antes de comprometer un efecto, los escritores de ocupaciones CF01, del horario y la malla M04, de la configuración espacial y de las unidades M03, y de la desactivación de recursos SHALL consultar en la misma frontera las Reservas confirmadas de gras afectadas. SHALL rechazar con `409 compromisos_no_acreditados` cualquier cambio que se solape con ellas o que dejaría sin cobertura sus bloques o unidades. SHALL NOT cancelar, mover ni alterar una Reserva confirmada (DH-B07). Conforme a DH-B06, SHALL aplicar la misma protección a las retenciones activas de gras (`ahoraMs < venceEnMs`) sobre las unidades y el periodo retenidos, sin renovarlas ni cancelarlas. El productor M05 expone ambos impedimentos en el mismo corte; la incorporación de la guarda a cada escritor corresponde a la composición conjunta. Fuentes: requisito vigente «Protección de compromisos frente a alta o corrección»; RN-13; RN-23; RF09.

#### Scenario: Ocupación del propietario sobre una reserva confirmada

- **WHEN** el propietario registra una ocupación CF01 que se solapa en unidad y periodo con una Reserva confirmada
- **THEN** recibe `409 compromisos_no_acreditados` y la Reserva y las ocupaciones previas permanecen sin cambios

#### Scenario: Cambio de horario que retira un bloque reservado

- **WHEN** una corrección de horario M04 eliminaría un bloque comprometido por una Reserva confirmada futura
- **THEN** la corrección se rechaza sin mutar horarios ni referencias

#### Scenario: Ocupación sobre una retención activa

- **WHEN** el propietario registra una ocupación CF01 solapada con la retención activa de otro proceso
- **THEN** recibe `409 compromisos_no_acreditados` y la retención conserva unidades, periodo y vencimiento

#### Scenario: Cambio compatible

- **WHEN** el cambio solo afecta unidades o periodos sin Reservas confirmadas, o periodos adyacentes
- **THEN** el escritor aplica sus guardas habituales y puede comprometer el cambio

### Requirement: Reacreditación OBS01 con productor de confirmación habilitado

Toda composición en la que el escritor de confirmación M05 esté habilitado SHALL invalidar para sus ámbitos la exclusión OBS01 «reservas-confirmadas-comerciales: excluida» del perfil aislado. SHALL exigir una acreditación nueva que declare esa fuente como cubierta por la evidencia del puerto M05 y que incluya un inventario completo de escritores (como mínimo `m05-inicio-retencion-gras`, `m05-confirmacion-reserva-gras`, `m08-obligacion-inicio` y el escritor de aplicación M08), el esquema y la versión efectivos, las huellas de composición, el ámbito, la ventana y el mecanismo de invalidación. Mientras no exista, CF02 SHALL mantener `Por verificar`, y la adquisición y la confirmación SHALL NOT proceder. Las acreditaciones históricas v4, v5 y v6 no SHALL reutilizarse automáticamente. Fuentes: BLQ-A4-02 (R4); requisito vigente «Autoridad operativa de acreditación del piloto HTTPS».

#### Scenario: Acreditación de exclusión heredada

- **WHEN** se arranca una composición con el escritor de confirmación habilitado y solo existe la acreditación v6 que excluye reservas confirmadas
- **THEN** la acreditación no surte efecto en esa composición, CF02 devuelve `Por verificar` y ninguna adquisición ni confirmación procede

#### Scenario: Nueva acreditación con productor cubierto

- **WHEN** se emite una acreditación vigente cuyo inventario incluye el escritor de confirmación y declara cubiertas las reservas confirmadas con evidencia M05
- **THEN** CF02 puede volver a ofrecer `Libre` para los ámbitos cubiertos, sujeto a revalidación en la escritura

#### Scenario: Cambio de escritor o esquema posterior

- **WHEN** se reemplaza un escritor, cambia la huella de esquema o se revoca la acreditación
- **THEN** la acreditación pierde efecto en los ámbitos afectados hasta emitir una nueva
