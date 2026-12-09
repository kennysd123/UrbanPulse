# Tasks

## 1. Revisión humana y corte interno con simulación aislada

- [x] 1.1 Obtener aprobación explícita de la revisión interna, contrato M05/M08 y alcance de implementación. Cotejar destino, transacción, migración/escritores y límites de conciliación contra la base integrada.
- [x] 1.2 Adaptar la raíz operativa al contexto A3, reutilizando las guardas y las reglas monetarias. Verificar ausencia de una segunda obligación, replay tras reapertura y rechazo neutro de acceso ajeno.
- [x] 1.3 Reutilizar guarda y recuperación R2A con persistencia dependiente de A3. Verificar consulta fuera de SQLite, caída antes y después de emisión, reentrega, contradicción, identificación cruzada e incertidumbre sin redisparo.
- [x] 1.4 Probar aplicación participante al destino autorizado mediante doble, con dos conexiones, competencia y rollback coordinado. Verificar aprobado tardío, conservación histórica y ausencia de confirmación.
- [x] 1.5 Ejecutar typecheck, suites M08 y preservación, Verify, OpenSpec estricto y revisión Git. Si se ratifican cambios compartidos, probar v6 en copias, migración, restauración, actualización de OBS01 y paridad OpenAPI/Swagger con exclusión demo. Mantener dobles fuera de perfiles operativos.

## 2. R2B condicionado a autorización separada

- [ ] 2.1 Completar SB01 sin creación de órdenes. Acreditar ambiente financiero, vínculo de A/B, renovación/consulta histórica y controles de seguridad. Registrar evidencia saneada y verificación humana de puertas.
- [ ] 2.2 Ratificar variante peruana y contrato del adaptador. Cotejar Split, comisión, receptor, moneda, tópico, recuperación por referencia y sandbox. Si producto/cuenta o método sigue sin evidencia, mantener la función respectiva bloqueada.
- [ ] 2.3 Solo con autorización posterior para implementar y operar sandbox, aplicar adaptador al puerto y ejecutar SB02–SB10 conforme a la matriz. Verificar que incertidumbre, firma, duplicación y eventos tardíos no duplican efectos.
- [ ] 2.4 Acreditar SB11/SB12 con las capacidades y políticas aprobadas del sandbox. Registrar resultados por caso y distinguirlos de cobros, conciliación o liquidación de producción.

### Desglose verificable de R2B

Las tareas originales 2.1–2.4 siguen abiertas. Estos pasos concretan su aceptación en el [plan actualizado](anexos/sandbox-preferencias-r2b.md).

- [ ] 2.5 Como parte de 2.1, acreditar elegibilidad, comprobar redirect antes del canje y ensayar la regla de ambiente aprobada para emisión y rotación A/B. Documentar fallos cerrados y límites de lectura.
- [ ] 2.6 Como parte de 2.2, revisar con responsables política de comisión, contratos de sesión y conciliación múltiple, custodia, DDL, escritores y versión conjunta. Obtener autorización específica antes de implementar.
- [ ] 2.7 En Apply autorizado de 2.3, adaptar puertos y repositorio manteniendo A3 y compatibilidad histórica. Probar copia v7, restauración, concurrencia, integridad y reacreditar OBS01.
- [ ] 2.8 En ese Apply, comprobar guarda única, expiración absoluta, búsqueda completa, evidencia por pago, autenticación de avisos, recuperación sin redisparo y aplicación única, incluyendo pruebas de fallo.
- [ ] 2.9 Coordinar contratos web, permisos, OpenAPI y Swagger, regresión E1–E5, aislamiento demo y pruebas de retorno. Mantener el frontend sujeto a su autorización.
- [ ] 2.10 Solo con permiso financiero posterior, priorizar SB02, SB07, SB08 y SB09. Completar el resto de 2.3 y registrar los límites de 2.4. Someter evidencia y riesgos residuales a decisión antes de habilitar.

### Adenda DH-MP-03 (SB02-READINESS-01)

- [x] 2.11 Formalizar DH-MP-03 en diseño, escenarios y aprobación, conservando OAUTH-03 sin campaña.
- [x] 2.12 Apply focalizado del nivel 1: puerto `perfil` (/users/me), estructura del token sin exponerlo, campaña por propietario, ambiente `identidad_sintetica` persistido y suspensión por ambiente discordante.
- [x] 2.13 Apply focalizado del nivel 2: `PuertoNivelFinanciero` comprobado antes de la guarda; atestación cerrada por defecto. Nivel 3 sin cambios.
- [x] 2.14 Pruebas de regresión R2B-DHMP03-01…05 y Verify M08 106/106; huella v7 + delta reemitida.
- [ ] 2.15 Contrato frontend de los nuevos motivos (anexo de completitud §4), sujeto a la autorización del frontend.
- [ ] 2.16 Atestación operativa del nivel 2 (preflight y comprador) y apertura de cualquier criterio, solo con autorización posterior.


### Checkout API Payments (DH-PAY-01…04)

- [x] 2.17 Formalizar DH-PAY-01…04 en diseño, spec y tareas; Preferencias y Orders quedan inactivas.
- [x] 2.18 Adaptador Payments (`/v1/payments`, búsqueda completa, consulta, 3DS) y clasificación de resultados; R2B-PAY-01…04.
- [x] 2.19 Servicio `CheckoutPagosApi` sobre Tx-D/Tx-V/Tx-C; hallazgos 02 y 03 cerrados para Payments; delta candidato ampliado a `mp-payments`; R2B-PAYC-01…06; Verify M08 116/116.
- [x] 2.20 Custodia de la `public_key` del vendedor en el vínculo, ruta `configuracion-pago` y montaje HTTP de Payments; rechazo 400/422 confirmado por búsqueda; OpenAPI; R2B-PAYH-01…08; Verify M08 124/124. Contrato frontend entregado; su implementación queda sujeta a la autorización del frontend.
- [ ] 2.21 SB03P: primer pago sandbox solo con autorización financiera específica; evidencia por niveles de comisión.
- [x] 2.22 Migración conjunta del delta con el custodio SQLite y reacreditación OBS01.

### Cierre funcional (FUNCTIONAL-CLOSURE-01)

- [x] 2.23 Observabilidad financiera: diagnóstico saneado del proveedor como evidencia del intento, sin cambio de estado ni exposición web; R2B-PAY-05 y R2B-PAYH-09.
- [x] 2.24 Proveedor simulado exclusivo de pruebas (puerto `Transporte`) y recorrido E2E M05→M08 por HTTP (E2E-PAY-01…06): aprobado, rechazado, pendiente, incierto, rechazo de la solicitud, idempotencia, pago tardío, confirmación única y conservación para conciliación. Suite M08 132/132.
- [x] 2.25 Integración conjunta: montar `componerPreferenciasMp` en el agregador HTTPS compartido con M01/M02/M05 reales y puertas cerradas por defecto, junto con la migración conjunta del delta (2.22).
- [ ] 2.26 Resolver con Mercado Pago el error 2198 del `payer.email` en Payments API antes de reanudar cualquier campaña (2.21).
