# Delta del contrato E2 para Antigravity (A5.2) — Incremento B

**Estado:** entregado por M05 para conformidad del consumidor. No modifica `frontend/**`. E2-B **no está montado**: hasta la composición conjunta, el GET servido sigue siendo el de A.

## Ruta

`GET /api/v1/operaciones-gras/{procesoId}`: misma ruta, mismo `operationId` (`consultarOperacionGras`), mismo actor (`cliente`) y misma precedencia de errores que en A.

## Cambios en la respuesta `200`

| Campo | A (vigente) | B | Compatibilidad |
|---|---|---|---|
| `estado` | `"retenida" \| "expirada"` | `"retenida" \| "expirada" \| "confirmada"` | **Rompe una enumeración cerrada** en el consumidor |
| `reservaId` | — | `string \| null` (siempre presente) | Aditivo; `additionalProperties: false` en el esquema B |
| Resto de campos | `procesoId`, `retencionId`, `obligacionId`, `operacionId`, `estadoObligacion`, `adquiridaEn`, `venceEn`, `moneda`, `totalCentimos`, `adelantoCentimos`, `modalidadPago`, `opcion`, `requeridoCentimos`, `condicionesVersion`, `clavesDeBloque`, `desglose` | Sin cambios de nombre, tipo ni semántica | Conservados |

Precedencia de `estado`: `confirmada` si existe Reserva; si no, `retenida` mientras `ahora < venceEn`; si no, `expirada`. Una operación `confirmada` no vuelve a `retenida` ni a `expirada`, aunque `venceEn` quede en el pasado.

`estadoObligacion` se conserva como literal histórico `"pendiente"` por compatibilidad. **No debe usarse para el estado financiero**: el resumen financiero se obtiene con E4 (`GET /api/v1/reservas-gras/{reservaId}`).

## Ejemplo `confirmada`

```json
{
  "procesoId": "proc-ejemplo-01",
  "retencionId": "ret-ejemplo-01",
  "obligacionId": "obl-ejemplo-01",
  "operacionId": "op-ejemplo-01",
  "estado": "confirmada",
  "reservaId": "res-ejemplo-01",
  "estadoObligacion": "pendiente",
  "adquiridaEn": "2026-12-06T14:00:00.000Z",
  "venceEn": "2026-12-06T14:10:00.000Z",
  "moneda": "PEN",
  "totalCentimos": 8000,
  "adelantoCentimos": 3000,
  "modalidadPago": "adelanto",
  "opcion": "adelanto",
  "requeridoCentimos": 3000,
  "condicionesVersion": "<64 hex>",
  "clavesDeBloque": ["g1.recurso-ejemplo.2026-12-06.10"],
  "desglose": [{ "claveDeBloque": "g1.recurso-ejemplo.2026-12-06.10", "franja": "diurna", "tarifaCentimos": 8000 }]
}
```

## Operaciones nuevas relacionadas (referencia)

- `POST /api/v1/operaciones-gras/{procesoId}/confirmacion`, sin cuerpo:
  - `201` con `Location` en una creación; `200` en un replay. El cuerpo es `{ reservaId, procesoId, estado: "confirmada", confirmadaEn }`.
  - `409 { error: "CONFIRMACION_NO_PROCEDENTE", mensaje, motivo }` con `motivo` en `PAGO_NO_INICIADO`, `PAGO_EN_PROCESO`, `PAGO_INCIERTO`, `PAGO_RECHAZADO`, `PAGO_CON_INCIDENCIA`, `PAGO_DISCORDANTE`, `RETENCION_EXPIRADA`, `TITULARIDAD_CAMBIADA`, `DISPONIBILIDAD_INCOMPATIBLE` o `COBERTURA_INSUFICIENTE`.
  - `503` con `Retry-After: 1`; `404` neutral.
- `GET /api/v1/reservas-gras?limite=&cursor=`, `GET /api/v1/reservas-gras/{reservaId}` y `GET /api/v1/establecimientos/{establecimientoId}/reservas-gras`. Esquemas en [openapi-incremento-b-candidato.yaml](openapi-incremento-b-candidato.yaml).

## Recomendaciones al consumidor

1. Tratar `estado` como enumeración abierta o añadir `confirmada` antes de la composición.
2. Ante un `503` o una respuesta perdida en la confirmación, repetir el `POST` (idempotente por proceso) o consultar E2: no inferir resultado.
3. No mostrar `confirmada` a partir de una respuesta de pago del navegador: solo a partir de E1 o E2.
4. No existen rutas de cancelación, devolución ni reembolso (RF13 pendiente).

## Pendiente

- Conformidad de Antigravity con este delta (tarea 0.4).
- Montaje de E2-B en lugar de la rama GET de A (tarea 4.3b).
