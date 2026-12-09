# Contrato HTTP del pago con tarjeta (Checkout API Payments)

- **Mandato:** PAYMENTS-HTTP-COMPLETION-01 (2026-12-07).
- **Consumidor:** aplicación web UrbanPulse (Antigravity), con Card Payment Brick.
- **Estado:** contrato candidato estable para implementar contra mocks. No habilita pagos: la creación y las consultas remotas siguen cerradas por defecto. No aprueba producción, ADR-012 ni la acreditación de SB03P.
- **Fuente ejecutable:** `backend/src/pagos/presentacion/openapi-preferencias.ts` (OpenAPI) y `backend/test-m08/pagos-http.test.ts` (R2B-PAYH-01…08).

## 1. Reglas comunes

| Aspecto | Regla |
| --- | --- |
| Base | `/api/v1`, mismo origen HTTPS que la aplicación web |
| Autenticación | Cookie de sesión UrbanPulse del **cliente titular** de la operación. Sin sesión: 401. Operación ajena, propietario o proceso inexistente: 404 neutral |
| Comandos (POST) | Cabecera `Origin` exacta de la aplicación web; si no, 403 |
| Cabeceras de respuesta | `Cache-Control: no-store`, `X-Content-Type-Options: nosniff` |
| Errores | `{ "error": "<codigo>", "mensaje": "<texto>" }` |
| Importes | Céntimos enteros en PEN. El navegador **nunca** envía importe, comisión, propietario, referencia ni pagador |
| Secretos | La web nunca recibe tokens OAuth ni identificadores de pago del proveedor. Solo recibe la `publicKey`, que es pública por diseño |

## 2. Rutas

### 2.1 `GET /operaciones-gras/{procesoId}/configuracion-pago`

Configuración del Brick. Se pide al abrir la pantalla de pago y otra vez antes de cada nuevo intento.

**200**

```json
{ "publicKey": "TEST-00000000-0000-4000-8000-000000001001", "importeCentimos": 2501, "moneda": "PEN",
  "locale": "es-PE", "maxCuotas": 1, "venceEnMs": 1796558400000 }
```

| Código | `error` | Acción en la web |
| --- | --- | --- |
| 409 | `retencion_vencida` | La retención venció o ya hay reserva. No ofrecer pago; consultar la operación |
| 409 | `intento_en_curso` | Hay un intento pendiente, en desafío o incierto, una incidencia o un pago ya aplicado. Ir a recuperación o al estado financiero |
| 409 | `vendedor_discordante` | La cuenta de cobro cambió respecto a intentos anteriores. Pago no disponible |
| 503 | `pagos_electronicos_no_habilitados` | Entorno cerrado (`Retry-After: 3600`). Ocultar el pago con tarjeta |
| 503 | `vinculo_no_disponible`, `clave_publica_no_disponible`, `politica_no_disponible` | El propietario no tiene cobro con tarjeta disponible |

### 2.2 `POST /operaciones-gras/{procesoId}/intentos-pago`

**Cabeceras:**
- `Origin`;
- `Content-Type: application/json`;
- `Idempotency-Key`: ASCII imprimible, de 1 a 128 caracteres.

La clave se genera una vez por envío del Brick y se conserva mientras se reintenta ese mismo envío.

**Cuerpo:** máximo 2 KiB; cualquier otro campo produce 400.

```json
{ "token": "<cardToken de onSubmit>", "medioPago": "<payment_method_id>", "emisorId": "<issuer_id>|null",
  "identificacion": { "tipo": "DNI", "numero": "12345678" } }
```

**Respuestas:**

| Código | Cuerpo | Significado |
| --- | --- | --- |
| 201 | `ResultadoTarjeta` con `intentoId` y cabecera `Location` hacia la recuperación | Intento creado. Puede incluir `Retry-After` |
| 200 | `{ intentoId, estado: "incierto", motivo: "repeticion" }` | Repetición de la misma `Idempotency-Key`: no se hace un segundo POST; continuar con la recuperación |
| 400 | `solicitud_invalida` | Cuerpo no admitido, token con forma inválida o sin clave |
| 403 | `origen_no_permitido` | Origen no permitido |
| 409 | `conflicto` | Retención vencida, intento con posible efecto, aplicación previa o vínculo no disponible |
| 413 | — | Cuerpo demasiado grande |
| 415 | — | No es JSON |
| 503 | `pagos_electronicos_no_habilitados` | Entorno cerrado |

### 2.3 `POST /operaciones-gras/{procesoId}/intentos-pago/{intentoId}/recuperacion`

Sin cuerpo; requiere `Origin`. Reconsulta al proveedor y devuelve un `ResultadoTarjeta` sin `intentoId`. Respeta `Retry-After`.

Con la consulta cerrada responde 503 `pagos_electronicos_no_habilitados`.

### 2.4 Rutas relacionadas sin cambios

- `GET /operaciones-gras/{procesoId}/estado-financiero`: retención, intento (`electronico: true`), incidencia y aplicado.
- `POST /operaciones-gras/{procesoId}/confirmacion` (M05, sin cuerpo):
  - 201 confirmada;
  - 200 repetición;
  - 409 con motivo de no confirmación (`PAGO_EN_PROCESO`, `PAGO_INCIERTO`, `PAGO_RECHAZADO`, …).
- `POST /notificaciones/mercado-pago`: avisos firmados del proveedor. No es una ruta de la web.

## 3. `ResultadoTarjeta`

```json
{ "intentoId": "…", "estado": "verificado|rechazado|pendiente|desafio|incierto|incidencia",
  "motivo": "…", "aplicable": true, "reintentarTrasMs": 30000,
  "desafio": { "url": "https://…", "creq": "…" } }
```

| `estado` | Significado | Acción en la web |
| --- | --- | --- |
| `verificado` con `aplicable: true` | El backend verificó el aprobado | Llamar a `POST …/confirmacion` |
| `verificado` con `aplicable: false` | Aprobado tardío, conservado para conciliación | Informar que la reserva no se confirmó y que el pago está en revisión |
| `rechazado` | Sin efecto posible | Ofrecer otro intento solo si `configuracion-pago` responde 200 |
| `pendiente` | Pago abierto, o `motivo: desafio_no_validado` | Sondear la recuperación. No ofrecer otro pago |
| `desafio` | Desafío 3DS | Ver §4.3 |
| `incierto` | Posible efecto financiero. Motivos: `rechazo_por_confirmar`, `proveedor_limitado`, `consulta_no_habilitada`, `sin_acceso`, `repeticion` | Sondear respetando `reintentarTrasMs` o `Retry-After`. No ofrecer otro pago |
| `incidencia` | En revisión | Mostrar «pago en revisión». Sin nuevo intento |

## 4. Ciclo de vida en la web

1. **Configuración:** con `configuracion-pago` 200 se inicializa `MercadoPago(publicKey, { locale })` y el Card Payment Brick con `amount = importeCentimos / 100` y `maxInstallments = 1`. El importe del Brick es solo de presentación: el backend cobra el suyo.
2. **Envío:** en `onSubmit` se envía un único POST a `intentos-pago` con el token. Se deshabilita el Brick mientras dura.
   - Si hay un error de red, se repite la misma petición con la misma `Idempotency-Key`.
   - Nunca se repite con una clave nueva, porque el token es de un solo uso.
3. **Desafío:** con `estado: desafio` se monta un iframe con un formulario POST oculto hacia `desafio.url` con el campo `creq`, y al terminar (o tras unos 5 minutos) se llama a la recuperación.
   - El `creq` no se guarda ni se registra.
4. **Sondeo:** se consulta la recuperación con retroceso (2 s, 4 s, 8 s… hasta 60 s), respetando `Retry-After`.
   - Se detiene en `verificado`, `rechazado` o `incidencia`.
5. **Vencimiento:** cuando se alcanza `venceEnMs` se oculta el pago. Si el intento quedó en curso, se sigue mostrando su estado: un aprobado tardío llega como `aplicable: false`.
6. **Nuevo intento:** solo tras `rechazado` y con `configuracion-pago` en 200. Se genera un token nuevo con el Brick y una `Idempotency-Key` nueva.

## 5. Mocks contractuales

Antigravity puede implementar contra estos mocks sin esperar a SB03P:

| Escenario | Secuencia |
| --- | --- |
| Aprobado | `configuracion-pago` 200 → POST 201 `verificado`/`aplicable: true` → `confirmacion` 201 |
| 3DS | POST 201 `desafio` → recuperación `pendiente` → recuperación `verificado` |
| Rechazo de la solicitud | POST 201 `incierto`/`rechazo_por_confirmar` (`Retry-After: 30`) → recuperación igual → recuperación `rechazado` → `configuracion-pago` 200 |
| Pago rechazado | POST 201 `rechazado` con `motivo` igual al `status_detail` (p. ej. `cc_rejected_other_reason`) |
| Timeout | POST 201 `incierto` → recuperación `verificado` |
| Tardío | recuperación `verificado`/`aplicable: false` → `confirmacion` 409 |
| Cerrado | `configuracion-pago` 503 `pagos_electronicos_no_habilitados` |

Las tarjetas y los titulares de prueba son los oficiales del sandbox de Mercado Pago Perú. No se usan tarjetas reales.

## 6. Límites

- **SB03P:** el contrato no acredita el Split 1:1 efectivo, la liquidación ni que la URL del ACS de sandbox esté entre los `hostsDesafio` configurados. Eso queda pendiente de SB03P.
- **Ejecución real:** el pago real requiere las puertas `SANDBOX_CONFIRMED`, `ALLOW_ORDER_CREATION` y `URBANPULSE_MP_PAGOS_TARJETA` abiertas, y además autorización financiera específica.

## 7. Aclaraciones de integración (FUNCTIONAL-CLOSURE-01)

Comprobadas en el recorrido E2E M05→M08 con proveedor simulado (`test-m08/e2e-m05-m08-pagos-simulados.test.ts`). No cambian rutas, cuerpos ni códigos.

| Situación | Respuesta de `POST …/confirmacion` (M05) | Acción en la web |
| --- | --- | --- |
| Pago `verificado` con `aplicable: true` | 201; repetición o carrera concurrente: 200, una sola reserva | Mostrar la reserva |
| Pago `rechazado` | 409 `PAGO_RECHAZADO` | Ofrecer otro intento si `configuracion-pago` responde 200 |
| Pago `pendiente` o `incierto` (probados); `desafio` por el mismo mecanismo, sin prueba E2E propia | 409 `PAGO_INCIERTO`. Un pago abierto de Payments mantiene el intento M08 en incierto, así que la web no debe esperar `PAGO_EN_PROCESO` en este flujo | Seguir con la recuperación del intento; no confirmar ni ofrecer otro pago |
| Aprobado tardío (`aplicable: false`) | 409 `RETENCION_EXPIRADA` | Informar que la reserva no se confirmó y que el pago queda en revisión para conciliación |

- `configuracion-pago` responde 409 `retencion_vencida` tanto tras la confirmación (ya hay reserva) como tras el vencimiento de la retención.
- El diagnóstico del proveedor (`cause[]`, `x-request-id`) nunca aparece en estas respuestas.
- Estado del contrato: candidato estable para la integración conjunta, sujeto a la revisión humana y a la conformidad de Antigravity. No acredita pagos reales.
