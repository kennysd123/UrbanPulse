# Endpoints candidatos — Incremento B

> **Apply modular:** los adaptadores (`http-reservas-gras.ts`) y los fragmentos OpenAPI (`openapi-reservas-gras.ts`) implementan este anexo con estos ajustes: el listado usa `reservas` y `siguienteCursor`; E5 usa `clienteRef` (HMAC por establecimiento); los instantes se serializan en UTC (`…Z`), como en A; se suprime el filtro `desde` (no lo exige el contrato común; queda como propuesta); `condicionesVersion` no se expone en E3/E4/E5 por ser una huella; `resumenFinanciero` incluye `estado` (`verificado` o `no_verificable`); y `503` lleva `Retry-After: 1`. E2-B sustituye al GET de A en la composición; véase el [delta para Antigravity](delta-e2-antigravity.md). El [OpenAPI candidato](openapi-incremento-b-candidato.yaml) se genera desde el código.

Prefijo `/api/v1`. Sesión mediante la cookie `__Host-urbanpulse_sesion`, revalidada por M01 en cada petición antes de cualquier lectura. Encabezados comunes: `Cache-Control: no-store` y `X-Content-Type-Options: nosniff`. Errores con el cuerpo vigente de A `{ "error": string, "mensaje": string }`, ampliado con `"motivo"?: string` solo en `409 CONFIRMACION_NO_PROCEDENTE`. `401` lleva `WWW-Authenticate`; `429` y `503` llevan `Retry-After >= 1`. Un método no admitido devuelve `405` con `Allow`. Fragmento OpenAPI: [openapi-incremento-b-candidato.yaml](openapi-incremento-b-candidato.yaml) (3.0.3, igual que R4; la adaptación a 3.1.0 se hace en el agregador). Todos se incorporan al OpenAPI agregado y a Swagger UI durante el Apply.

## E1 · `POST /operaciones-gras/{procesoId}/confirmacion` (nuevo)

- **Actor:** cliente titular del proceso. El disparador de servicio T2 no es HTTP (DH-B02).
- **Entrada:** `procesoId` con el patrón vigente de A `^[A-Za-z0-9_-]{1,64}$`. Sin cuerpo: un `Content-Length > 0` da `400 ENTRADA_INVALIDA`. No hay query.
- **Idempotencia:** por recurso. Repetir devuelve `200` con la misma Reserva. No usa `Idempotency-Key`; si se envía, se ignora (decisión 3 del diseño).
- **Respuesta `201`** (nueva) y `Location: /api/v1/reservas-gras/{reservaId}`; **`200`** si ya existía:

```json
{
  "reservaId": "rsv-ejemplo-01",
  "procesoId": "proc-ejemplo-01",
  "estado": "confirmada",
  "confirmadaEn": "2026-12-20T18:03:12.000-05:00"
}
```

- **Errores:** `400 ENTRADA_INVALIDA`; `401 SESION_REQUERIDA`; `403 ROL_NO_PERMITIDO`; `404 NO_ENCONTRADO` (ajeno o inexistente, indistinguibles); `409 CONFIRMACION_NO_PROCEDENTE` con `motivo` ∈ {`PAGO_NO_INICIADO`, `PAGO_EN_PROCESO`, `PAGO_INCIERTO`, `PAGO_RECHAZADO`, `PAGO_CON_INCIDENCIA`, `PAGO_DISCORDANTE`, `RETENCION_EXPIRADA`, `TITULARIDAD_CAMBIADA`, `DISPONIBILIDAD_INCOMPATIBLE`, `COBERTURA_INSUFICIENTE`}; `503 CONTENCION_TEMPORAL` / `RESULTADO_INCIERTO`. El `429` queda reservado a una política futura; no se inventa un límite.

```json
{ "error": "CONFIRMACION_NO_PROCEDENTE", "mensaje": "La confirmación no procede.", "motivo": "PAGO_EN_PROCESO" }
```

## E2 · `GET /operaciones-gras/{procesoId}` (modificado, **BREAKING aditivo**)

Se añaden `estado: "confirmada"` y `reservaId: string | null`. `estadoObligacion` se conserva tal como está hasta que M08 consolide su proyección. Para un consumidor de enumeración cerrada (A5.2) hay que coordinarlo con Antigravity.

```json
{ "procesoId": "proc-ejemplo-01", "estado": "confirmada", "reservaId": "rsv-ejemplo-01", "venceEn": "…", "estadoObligacion": "pendiente", "…": "resto sin cambios" }
```

## E3 · `GET /reservas-gras` (nuevo)

- **Actor:** cliente. Solo devuelve sus Reservas.
- **Query:** `desde` (opcional, `AAAA-MM-DD` America/Lima), `limite` (1–50, por defecto 20), `cursor` (opaco). Cualquier otro parámetro da `400`.
- **`200`:**

```json
{
  "reservas": [
    { "reservaId": "rsv-ejemplo-01", "estado": "confirmada", "establecimientoId": "est_…", "recursoId": "rec_…",
      "inicioUso": "2026-12-20T18:00:00.000-05:00", "finUso": "2026-12-20T20:00:00.000-05:00",
      "moneda": "PEN", "totalCentimos": 12000, "opcion": "adelanto", "requeridoCentimos": 3000 }
  ],
  "siguienteCursor": null
}
```

- **Errores:** `400`, `401`, `403`, `503`.

## E4 · `GET /reservas-gras/{reservaId}` (nuevo)

- **Actor:** cliente titular. El propietario usa E5.
- **`200`:** el resumen de E3 más `procesoId`, `confirmadaEn`, `clavesDeBloque`, `desglose[]`, `modalidadPago`, `condicionesVersion` y `resumenFinanciero` (proyectado por M08):

```json
"resumenFinanciero": { "aplicadoCentimos": 3000, "pendienteCentimos": 9000, "recepcionPosterior": null }
```

- **Errores:** `400`, `401`, `403`, `404` neutral, `503 RESULTADO_INCIERTO` si M08 no puede proyectar.

## E5 · `GET /establecimientos/{establecimientoId}/reservas-gras` (nuevo; DH-B09)

- **Actor:** propietario titular vigente según M02.
- **Query y respuesta:** como E3, con `clienteRef` opaco y `resumenFinanciero` por elemento.
- **Errores:** `400`, `401`, `403`, `404` neutral, `503`.

## Sin ruta (deliberadamente)

No hay cancelación, finalización, reapertura ni devolución (RF13, RN-23, PC-10). No hay comandos M08 (iniciar pago, webhook, aplicar): pertenecen al frente M08 y siguen sus propias decisiones. No hay `DELETE` ni `PATCH` sobre Reservas.

## Escenarios de aceptación por endpoint

Véase la [matriz de aceptación](matriz-aceptacion.md) (AC-B01 a AC-B30).
