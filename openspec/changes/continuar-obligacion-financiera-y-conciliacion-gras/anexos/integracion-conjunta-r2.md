# Integración conjunta R2 · demostración académica

El responsable autorizó Apply y Verify conjuntos sobre los candidatos backend `bcc797d` y frontend `9ea42cb`. Esta adenda se aplica al checkout de gras de la demostración aislada. Las condiciones financieras de Checkout API Payments y las acreditaciones externas conservan su alcance.

## Composición

- `URBANPULSE_PAGOS_MODO` admite `deshabilitado` (valor por defecto), `demostracion` y `sandbox`. Producción se rechaza al iniciar. Sandbox conserva la infraestructura y las guardas cerradas para OAuth, creación, consultas y avisos. La selección se hace en el servidor.
- La instalación HTTPS migra SQLite a v8 con el delta `DDL_PREFERENCIAS_MP`. La migración valida la huella anterior, la integridad referencial y actualiza la identidad de esquema en la misma transacción. Una acreditación previa conserva sus registros y deja de ser vigente si cambia identidad, composición o inventario de escritores.
- En la demostración, el sembrador crea únicamente datos sintéticos y pide la acreditación a `AutoridadPilotoM04.emitir` con la huella de la composición compilada. El backend exige una base ligada al entorno `demostracion-m08`. El proveedor local conserva un registro SQLite de emisión por intento. M08 verifica la consulta correlacionada y M05 coordina aplicación y confirmación sobre su base HTTPS. La separación del registro de emisión permite que una caída entre el despacho y la verificación mantenga un resultado incierto recuperable.
- El contrato de tarjeta conserva su formato. En la demostración `GET configuracion-pago` devuelve `modalidad: demostracion`, importe y vencimiento. `POST intentos-pago` usa la clave de idempotencia y un cuerpo vacío. Las rutas rechazan cuerpos que intenten incluir datos de tarjeta o seleccionar el proveedor. El checkout recibe contexto de presentación y el identificador autoritativo de M05.
- El checkout distingue pago pendiente o incierto de pago tardío conforme al [contrato HTTP R2B](contrato-http-pago-tarjeta-r2b.md). Una referencia de reserva autoritativa prevalece frente a `retencion_vencida`. Los diagnósticos de la pasarela se conservan en la evidencia interna del intento. El navegador recibe solo motivos públicos del contrato.

## Arranque y recorrido

Desde la raíz del worktree, con las dependencias de ambos paquetes instaladas y Node disponible, ejecutar `./scripts/demo-pagos.ps1`. El script compila, genera el certificado HTTPS local si falta, siembra la base y arranca ambos procesos en loopback. Las bases y el certificado se guardan en `.ai-context/pagos-demostracion/`. Usar **Enter** en la consola del script o ejecutar `./scripts/demo-pagos.ps1 -Detener` desde otra consola del mismo worktree para detener ambos servidores.

- Frontend `https://127.0.0.1:5188/`.
- Swagger UI `https://127.0.0.1:5443/docs`.
- Cliente `cliente@urbanpulse.test` y propietario `propietario@urbanpulse.test`. Contraseña sintética para ambos `DemoUrbanPulse2026!`.
- En **Explorar**, abrir **Complejo Deportivo Huamanga → Cancha Principal → Consultar horarios**. La malla diaria va de 06:00 a 23:00, hora de Lima. Elegir un bloque libre, pulsar **Consultar condiciones**, elegir adelanto o total y pulsar **Iniciar operación temporal**. El checkout muestra el importe y la retención. Pulsar **Pagar**, abrir **Ver mi reserva** y comprobar la referencia en **Mis reservas**.
- Con el propietario, abrir **Mis establecimientos → Complejo Deportivo Huamanga → Reservas**. La misma referencia figura en `/cuenta/establecimientos/huamanga-demo/reservas-gras`. La vista **Cobros electrónicos** distingue el entorno local de una vinculación de Mercado Pago.
- Ejecutar `node frontend/scripts/e2e-pagos-demostracion.mjs` con la demo en marcha. Elegir un bloque libre con `URBANPULSE_E2E_HORARIO` si el bloque previsto ya está ocupado. El harness usa Chrome y confía solo en la huella de la clave del certificado local. Guarda el resultado y capturas en el directorio de ejecución local.

## Preparación de una aplicación futura

Usar `./scripts/pagos-entorno.ps1 -Accion setup`, `status`, `doctor` o `preflight`. El diagnóstico solo lista nombres de variables faltantes. Registrar en custodia el Client ID y Client Secret de la aplicación nueva, la URI exacta de retorno OAuth, la URL de aviso y su secreto. Configurar `URBANPULSE_MP_HOSTS_3DS` solo con hosts acreditados. La clave pública se obtiene de cada vendedor mediante el vínculo OAuth aprobado y se conserva por versión del vínculo.

Generar y rotar claves mediante el comando existente del laboratorio `generar-clave-custodia-r2b.ps1`. Conservar las claves anteriores para la evidencia histórica bajo custodia, y preparar un nuevo vínculo para cada vendedor bajo el nuevo identificador de aplicación. Mantener las referencias, evidencias y correlaciones originales en su ambiente de origen. Los tokens del aplicativo previo quedan vinculados a su propia identidad y no se copian al nuevo. Cualquier activación real de OAuth, webhooks, consultas o creación financiera sigue su revisión y acreditación externa. El error 2198, el primer pago sandbox y la lista autorizada de hosts 3DS siguen abiertos.
