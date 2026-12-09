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

### Requirement: Acreditación de vínculo delegado para Preferencias

M08 SHALL fijar vínculo versionado por receptor histórico, aplicación, vendedor y ambiente acreditado. Cada emisión y renovación requiere verificación. El callback MUST comprobar redirect_uri exacta antes del canje y consumir state de un uso con PKCE S256.

#### Scenario: Cambio de redirect o repetición de consentimiento

- **WHEN** cambia la URI fijada o se reutiliza el estado
- **THEN** el callback deniega el canje y conserva diagnóstico saneado.

#### Scenario: Señal de ambiente ausente

- **WHEN** falta live_mode y solo se conoce la solicitud de prueba y la identidad sintética
- **THEN** la credencial queda bloqueada hasta obtener evidencia oficial alternativa verificable para esa generación y aprobación del criterio.

#### Scenario: Identidad OAuth acreditada en campaña sandbox autorizada (DH-MP-03 nivel 1)

- **WHEN** falta live_mode, una campaña sandbox autorizada explícitamente está activa, el canje o la renovación enviaron test_token=true y la aplicación y el usuario de la credencial, la identidad exacta fijada para el propietario y la consulta autenticada /users/me (test_user, MPE) concuerdan sin contradicciones
- **THEN** M08 fija el vínculo con ambiente «identidad_sintetica», distinto del live_mode=false explícito, y ese vínculo no habilita por sí solo operaciones financieras.

#### Scenario: Señales de ambiente prohibidas o ambiguas con campaña activa

- **WHEN** live_mode es true, null, texto u otro tipo; la identidad es real, desconocida, cruzada o de otra aplicación; falta test_token; el token no es verificable o /users/me falla o contradice
- **THEN** la credencial se rechaza, se bloquea o queda incierta, se descarta sin persistirse y nunca sustituye a una credencial válida; una renovación con un ambiente distinto del fijado suspende el vínculo.

#### Scenario: Ambiente financiero condicional (DH-MP-03 nivel 2)

- **WHEN** un cliente inicia un checkout sobre un vínculo «identidad_sintetica»
- **THEN** M08 exige antes de comprometer la guarda el criterio DH-MP-02 autorizado, token TEST- con aplicación y usuario coincidentes, /users/me vigente, preflight de solo lectura conforme y comprador sintético independiente acreditado; cualquier duda devuelve indisponible sin crear intento ni llamada de creación, y las puertas de creación (nivel 3) siguen siendo independientes.

#### Scenario: Renovación discordante o revocación

- **WHEN** cambia el sujeto delegado, falla la acreditación o se revoca el permiso
- **THEN** se suspende la emisión afectada y se mantienen las referencias históricas.

### Requirement: Sesión alojada con vencimiento histórico

M08 SHALL asociar una preferencia al intento mediante referencia opaca, PEN exacto, comisión autorizada y vencimiento absoluto de la retención. La entrega del enlace MUST reautorizar al cliente y verificar vigencia.

#### Scenario: Creación tardía y recuperación del enlace

- **WHEN** quedan dos minutos de retención y se obtiene una preferencia concordante
- **THEN** el vencimiento conserva el límite original y un replay autorizado dentro del plazo recupera la misma sesión.

#### Scenario: Retorno o enlace vencido

- **WHEN** vuelve el navegador o se alcanza el límite histórico
- **THEN** el retorno solo permite consulta autorizada y al vencer cesa la entrega del enlace, conservando evidencia de efectos tardíos.

### Requirement: Recuperación de preferencias y multiplicidad de pagos

M08 SHALL resolver búsquedas paginadas de sesiones y pagos por vendedor y referencia. MUST conservar cada efecto adicional y bloquear nuevos efectos ante ambigüedad o exposición residual.

#### Scenario: Búsqueda vacía o incompleta tras pérdida

- **WHEN** una búsqueda no acredita un resultado único y completo
- **THEN** se mantiene la recuperación sin emitir una segunda preferencia.

#### Scenario: Rechazo con enlace reutilizable

- **WHEN** un pago fue rechazado y la sesión todavía admite otro efecto
- **THEN** la guarda impide despachar un nuevo intento.

#### Scenario: Segundo pago para un intento

- **WHEN** otro identificador de pago aparece para la misma referencia
- **THEN** se conserva su evidencia separada, se concilia cualquier efecto adicional y se preserva la constancia anterior.

### Requirement: Resolución de señales payment de Mercado Pago

M08 SHALL autenticar la señal, persistir su recepción recuperable y verificar por consulta delegada la asociación de pago, preferencia, vendedor e intento antes de proyectar aprobación.

#### Scenario: Firma falsa o vendedor ambiguo

- **WHEN** la firma falla o el vendedor no puede resolverse con seguridad
- **THEN** se rechaza la falsificación o se aísla la señal válida pendiente de atribución, sin acreditar pago.

#### Scenario: Aviso válido con importe o asociación discordante

- **WHEN** la reconsulta del pago no acredita el importe íntegro en PEN o su preferencia de origen
- **THEN** se conserva la discrepancia y se impide una aplicación nueva.


### Requirement: Checkout API Payments con comisión de aplicación

M08 SHALL crear como máximo un pago `POST /v1/payments` por intento, con la credencial OAuth del vendedor receptor, `application_fee` fijada por la política versionada, importe y referencia fijados por el backend y clave de idempotencia igual al intento persistido antes del envío. MUST recibir del navegador solo el token del SDK oficial, sin datos completos de tarjeta, y MUST mantener creación y consultas remotas cerradas por defecto.

#### Scenario: Rechazo de la solicitud por confirmar

- **WHEN** el proveedor responde 400 o 422 a la creación
- **THEN** el intento sigue incierto y bloquea nuevos intentos hasta que, pasado el margen configurado, una enumeración completa de la referencia no contenga pagos; solo entonces se cierra como rechazado verificado sin referencia de pago y se admite otro intento si la retención sigue vigente.

#### Scenario: Respuesta no concluyente

- **WHEN** el proveedor responde 401, 403, 409, 5xx o no responde
- **THEN** el resultado es incierto, no se interpreta como ausencia de pago y la recuperación procede por búsqueda.

#### Scenario: Rechazo local sin envío

- **WHEN** el token o los datos auxiliares no tienen la forma admitida
- **THEN** no se abre intento ni se envía el POST.

#### Scenario: Pago rechazado

- **WHEN** la enumeración completa de la referencia solo contiene pagos rechazados o cancelados
- **THEN** el intento queda rechazado verificado y libera la guarda de la operación.

#### Scenario: Posible efecto financiero abierto

- **WHEN** el resultado es incierto, pendiente o con desafío 3DS abierto
- **THEN** no se admite un nuevo intento, no se reenvía el token ni se genera otra clave, y la recuperación procede por búsqueda.

#### Scenario: Desafío 3DS

- **WHEN** el pago queda `pending_challenge`
- **THEN** se entrega la URL y el `creq` solo si la URL es HTTPS hacia un host autorizado; en otro caso el intento sigue pendiente sin entregar la URL. La aprobación solo se reconoce por reconsulta autenticada y el `creq` no se persiste.

#### Scenario: Aprobado tardío

- **WHEN** el aprobado se observa después de vencer la retención M05
- **THEN** se conserva para conciliación, se informa no aplicable y la reserva no se confirma.

#### Scenario: Contradicción financiera

- **WHEN** aparece un pago tras un rechazo de la solicitud, la comisión observada difiere de la solicitada o hay multiplicidad
- **THEN** se abre incidencia, se conserva la evidencia y se impide una aplicación o un intento nuevos.

#### Scenario: Guardas cerradas

- **WHEN** la creación o la consulta no están habilitadas
- **THEN** no se envía ningún POST ni lectura remota y no queda rastro de intento.

### Requirement: Configuración y rutas HTTP del pago con tarjeta

M08 SHALL custodiar en cada vínculo la `public_key` de prueba recibida en la respuesta OAuth autorizada de ese mismo vínculo y MUST exponerla solo mediante la configuración del pago de la operación propia. MUST exigir cliente titular, retención M05 vigente sin reserva, ausencia de intento con posible efecto financiero, vínculo activo del propietario receptor, vendedor histórico coincidente, política de comisión acreditada y clave disponible. MUST rechazar en la creación cualquier campo distinto del resultado del Card Payment Brick.

#### Scenario: Vínculo sin clave pública

- **WHEN** el vínculo es histórico, la respuesta OAuth no trae `public_key` o esta no es de prueba o contradice la credencial
- **THEN** la clave queda vacía, la configuración responde no disponible y no se abre intento.

#### Scenario: Clave de otro vendedor

- **WHEN** una clave pública ya pertenece a otro vínculo vigente o la cuenta receptora difiere de la de intentos anteriores de la operación
- **THEN** la vinculación falla o la configuración responde vendedor discordante, sin entregar la clave ajena.

#### Scenario: Manipulación de importes

- **WHEN** el cuerpo de creación incluye importe, comisión, propietario, referencia u otro campo no admitido
- **THEN** se responde 400 sin abrir intento ni enviar el POST.

#### Scenario: Acceso cruzado

- **WHEN** otro cliente o un propietario solicita la configuración, la creación o la recuperación de una operación ajena
- **THEN** se responde de forma neutral como no encontrado.

### Requirement: Diagnóstico saneado de errores del proveedor

M08 SHALL conservar, como evidencia del intento, un diagnóstico saneado de toda respuesta no exitosa del proveedor a la creación o lectura de pagos. El diagnóstico MUST limitarse a estado HTTP, `message`, `error`, `status`, hasta diez `cause[]` con `code` y `description`, y el identificador de solicitud `x-request-id`. MUST retirar correos, credenciales, tokens y secuencias numéricas largas, y nunca MUST guardar el cuerpo crudo. El diagnóstico MUST NOT cambiar el estado del intento, abrir incidencia ni llegar a la aplicación web.

#### Scenario: Rechazo de la solicitud con causa

- **WHEN** el POST de creación responde 400 o 422 con `cause[]` y `x-request-id`
- **THEN** el intento sigue como candidato a rechazo (`rechazo_por_confirmar`) hasta la búsqueda completa vacía tras el margen, y la evidencia del intento conserva el diagnóstico saneado.

#### Scenario: Error incierto con respuesta

- **WHEN** la creación termina con 401, 403 o 5xx y el proveedor envió cuerpo o `x-request-id`
- **THEN** el resultado sigue incierto, sin reintento, y el diagnóstico queda como evidencia sin alterar el estado.

#### Scenario: Datos personales o secretos en la respuesta

- **WHEN** la descripción o el mensaje del proveedor contienen un correo, una credencial, un token o un número largo
- **THEN** el diagnóstico los sustituye por marcadores y ningún valor original se persiste ni se registra.

#### Scenario: Fallo al guardar el diagnóstico

- **WHEN** la escritura de la evidencia auxiliar falla
- **THEN** el resultado del intento no cambia y no se repite el POST.

#### Scenario: Consulta de la web

- **WHEN** la aplicación web consulta el resultado o la recuperación del intento
- **THEN** la respuesta no incluye el diagnóstico ni el `x-request-id`.
