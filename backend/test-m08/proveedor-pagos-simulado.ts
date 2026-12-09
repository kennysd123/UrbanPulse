import assert from "node:assert/strict";
import type { RespuestaHttp, SolicitudHttp, Transporte } from "../src/pagos/infraestructura/adaptador-preferencias-http.js";

// FUNCTIONAL-CLOSURE-01 · Proveedor financiero SIMULADO, exclusivo de pruebas E2E.
// Sustituye el puerto `Transporte` del adaptador real de Checkout API Payments (POST /v1/payments, búsqueda por
// external_reference y consulta por id). Nunca abre red, vive fuera de `src/` y ninguna composición operativa lo
// importa. Sus resultados son simulados: no acreditan pagos de Mercado Pago, comisiones, Split ni liquidación.
export const PROVEEDOR_SIMULADO = "simulado-e2e" as const;

// Resultado del próximo POST /v1/payments.
//   aprobado | rechazado | pendiente: 201 con el estado correspondiente.
//   incierto: el pago se crea, pero la respuesta se pierde (timeout del adaptador).
//   rechazo_solicitud: 400 sin crear pago (forma de error del proveedor, con causa y x-request-id).
//   error_servidor: 500 sin crear pago.
export type EscenarioPago = "aprobado" | "rechazado" | "pendiente" | "incierto" | "rechazo_solicitud" | "error_servidor";

type PagoSimulado = { vendedor: string; clave: string; cuerpo: Record<string, unknown> };

const DETALLE: Record<string, string> = { approved: "accredited", rejected: "cc_rejected_other_reason",
  in_process: "pending_contingency" };

export class ProveedorPagosSimulado {
  readonly simulado = PROVEEDOR_SIMULADO;
  escenario: EscenarioPago = "aprobado";
  readonly tokens = new Map<string, string>();
  readonly pagos: PagoSimulado[] = [];
  // Cada POST recibido, incluso los repetidos con la misma X-Idempotency-Key.
  readonly posts: { clave: string; cuerpo: Record<string, unknown> }[] = [];
  private secuencia = 0;

  private json(estado: number, cuerpo: unknown, solicitud: string | null = null): RespuestaHttp {
    return { estado, cuerpo: JSON.stringify(cuerpo), redirigida: false, tipo: "application/json; charset=utf-8", solicitud };
  }

  // Un aviso tardío o una resolución asíncrona del emisor: cambia el estado de un pago ya creado.
  resolver(referencia: string, estado: "approved" | "rejected"): void {
    const p = this.pagos.find(x => x.cuerpo.external_reference === referencia);
    assert.ok(p, "pago simulado inexistente");
    Object.assign(p.cuerpo, { status: estado, status_detail: DETALLE[estado] });
  }

  referencias(): string[] { return this.pagos.map(p => String(p.cuerpo.external_reference)); }

  private crear(s: SolicitudHttp, vendedor: string): RespuestaHttp | Promise<RespuestaHttp> {
    const clave = s.cabeceras["X-Idempotency-Key"] ?? "";
    assert.ok(clave, "todo POST de pago lleva X-Idempotency-Key");
    const b = JSON.parse(s.cuerpo!) as Record<string, unknown>;
    this.posts.push({ clave, cuerpo: b });
    // Idempotencia del proveedor: la misma clave devuelve el mismo pago y no crea otro.
    const previo = this.pagos.find(p => p.vendedor === vendedor && p.clave === clave);
    if (previo) return this.json(201, previo.cuerpo);
    if (this.escenario === "rechazo_solicitud") {
      return this.json(400, { message: "simulated bad request", error: "bad_request", status: 400,
        cause: [{ code: "SIM-400", description: "rechazo simulado de la solicitud" }] }, "req-simulado-400");
    }
    if (this.escenario === "error_servidor") return this.json(500, { message: "simulated", status: 500 }, "req-simulado-500");
    const estado = this.escenario === "rechazado" ? "rejected" : this.escenario === "pendiente" ? "in_process" : "approved";
    const cuerpo: Record<string, unknown> = { id: 90000000000 + ++this.secuencia, status: estado,
      status_detail: DETALLE[estado], external_reference: b.external_reference, collector_id: Number(vendedor),
      currency_id: "PEN", transaction_amount: b.transaction_amount, live_mode: false,
      fee_details: b.application_fee === undefined ? [] : [{ type: "application_fee", amount: b.application_fee }] };
    this.pagos.push({ vendedor, clave, cuerpo });
    if (this.escenario === "incierto") {
      return new Promise<RespuestaHttp>((_r, rechazar) => s.senal.addEventListener("abort", () => rechazar(new Error("abort"))));
    }
    return this.json(201, cuerpo);
  }

  transporte: Transporte = async (s: SolicitudHttp) => {
    const url = new URL(s.url);
    assert.equal(url.origin, "https://api.mercadopago.com", "el simulador solo atiende el origen del adaptador");
    const vendedor = this.tokens.get(s.cabeceras.Authorization?.replace(/^Bearer /, "") ?? "");
    if (!vendedor) return this.json(401, { message: "unauthorized" });
    if (s.metodo === "POST" && url.pathname === "/v1/payments") return this.crear(s, vendedor);
    const propios = this.pagos.filter(p => p.vendedor === vendedor);
    if (s.metodo === "GET" && url.pathname === "/v1/payments/search") {
      const q = url.searchParams;
      const xs = propios.filter(p => p.cuerpo.external_reference === q.get("external_reference"));
      const offset = Number(q.get("offset")), limit = Number(q.get("limit"));
      return this.json(200, { paging: { total: xs.length, offset, limit },
        results: xs.slice(offset, offset + limit).map(p => p.cuerpo) });
    }
    const uno = /^\/v1\/payments\/([0-9]+)$/.exec(url.pathname);
    if (s.metodo === "GET" && uno) {
      const p = propios.find(x => String(x.cuerpo.id) === uno[1]);
      return p ? this.json(200, p.cuerpo) : this.json(404, {});
    }
    return this.json(404, {});
  };
}
