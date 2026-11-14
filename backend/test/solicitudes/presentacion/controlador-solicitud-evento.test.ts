import { describe, it, before, after } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unlinkSync, existsSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { RepositorioSolicitudesEventoSql } from "../../../src/solicitudes/infraestructura/repositorio-solicitudes-evento-sql.js";
import { ServidorSolicitudesHttp } from "../../../src/solicitudes/presentacion/servidor-solicitudes-http.js";
import {
  RUTA_SOLICITUDES_EVENTO,
  LIMITE_BYTES_CUERPO,
} from "../../../src/solicitudes/presentacion/controlador-solicitud-evento.js";
import type { PuertoRegistroSolicitudEvento, SolicitudInicialEvento } from "../../../src/solicitudes/aplicacion/registrar-solicitud-evento.js";

function solicitudSalon(parcial: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    solicitudId: randomUUID(),
    clienteId: "cli-test-http",
    unidadId: "unidad-salon-01",
    modalidad: "salon",
    fechaEvento: { anio: 2026, mes: 12, dia: 20 },
    cantidadPersonas: 40,
    serviciosSolicitados: ["sonido", "iluminación"],
    ...parcial,
  };
}

function solicitudRecreo(parcial: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    solicitudId: randomUUID(),
    clienteId: "cli-test-http",
    unidadId: "unidad-recreo-01",
    modalidad: "recreo",
    fechaEvento: { anio: 2026, mes: 12, dia: 22 },
    cantidadPersonas: 120,
    serviciosSolicitados: ["piscina", "zona-parrilla"],
    ...parcial,
  };
}

async function enviarPost(
  url: string,
  cuerpo: string | Buffer,
  cabeceras: Record<string, string> = {},
): Promise<{ status: number; body: Record<string, unknown> }> {
  const resp = await fetch(url + RUTA_SOLICITUDES_EVENTO, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...cabeceras },
    body: cuerpo,
  });
  const bodyText = await resp.text();
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(bodyText);
  } catch {
    body = { _raw: bodyText };
  }
  return { status: resp.status, body };
}

describe("Controlador HTTP — solicitudes de evento", () => {
  const rutaDb = join(tmpdir(), `urbanpulse-test-http-${randomUUID()}.db`);
  let db: DatabaseSync;
  let repo: RepositorioSolicitudesEventoSql;
  let servidor: ServidorSolicitudesHttp;
  let baseUrl: string;

  before(async () => {
    db = new DatabaseSync(rutaDb);
    repo = new RepositorioSolicitudesEventoSql(db);
    servidor = new ServidorSolicitudesHttp(repo);
    const info = await servidor.iniciar(0);
    baseUrl = info.url;
  });

  after(async () => {
    await servidor.detener();
    try { repo.cerrar(); } catch { /* ignore */ }
    if (existsSync(rutaDb)) unlinkSync(rutaDb);
  });

  // 1. Solicitud válida de salón
  it("201 — registra solicitud de salón válida", async () => {
    const datos = solicitudSalon();
    const { status, body } = await enviarPost(baseUrl, JSON.stringify(datos));
    assert.equal(status, 201);
    assert.equal(body.estado, "registrada");
  });

  // 2. Solicitud válida de recreo
  it("201 — registra solicitud de recreo válida", async () => {
    const datos = solicitudRecreo();
    const { status, body } = await enviarPost(baseUrl, JSON.stringify(datos));
    assert.equal(status, 201);
    assert.equal(body.estado, "registrada");
  });

  // 3. Solicitud sin horas
  it("201 — solicitud sin horas", async () => {
    const datos = solicitudSalon();
    delete datos.horaInicio;
    delete datos.horaFin;
    const { status, body } = await enviarPost(baseUrl, JSON.stringify(datos));
    assert.equal(status, 201);
    assert.equal(body.estado, "registrada");
  });

  // 4. Solicitud con una sola hora
  it("201 — solicitud con solo horaInicio", async () => {
    const datos = solicitudSalon({
      horaInicio: { hora: 10, minuto: 0 },
    });
    const { status, body } = await enviarPost(baseUrl, JSON.stringify(datos));
    assert.equal(status, 201);
    assert.equal(body.estado, "registrada");
  });

  // 5. Solicitud con período completo
  it("201 — solicitud con período completo (horaInicio, horaFin, fechaFin)", async () => {
    const datos = solicitudRecreo({
      horaInicio: { hora: 9, minuto: 0 },
      horaFin: { hora: 18, minuto: 0 },
      fechaFin: { anio: 2026, mes: 12, dia: 23 },
    });
    const { status, body } = await enviarPost(baseUrl, JSON.stringify(datos));
    assert.equal(status, 201);
    assert.equal(body.estado, "registrada");
  });

  // 6. JSON inválido
  it("400 — JSON inválido", async () => {
    const { status, body } = await enviarPost(baseUrl, "{no es json");
    assert.equal(status, 400);
    assert.equal(body.error, "json_invalido");
  });

  // 7. Datos obligatorios ausentes
  it("400 — datos obligatorios ausentes (sin clienteId)", async () => {
    const datos = solicitudSalon();
    delete datos.clienteId;
    const { status, body } = await enviarPost(baseUrl, JSON.stringify(datos));
    assert.equal(status, 400);
    assert.equal(body.error, "solicitud_invalida");
    assert.ok(Array.isArray(body.motivos));
  });

  // 8. Fecha inválida
  it("400 — fecha inválida (mes 13)", async () => {
    const datos = solicitudSalon({
      fechaEvento: { anio: 2026, mes: 13, dia: 1 },
    });
    const { status, body } = await enviarPost(baseUrl, JSON.stringify(datos));
    assert.equal(status, 400);
    assert.equal(body.error, "solicitud_invalida");
  });

  // 9. Modalidad no permitida (cancha)
  it("400 — modalidad cancha rechazada", async () => {
    const datos = solicitudSalon({ modalidad: "cancha" });
    const { status, body } = await enviarPost(baseUrl, JSON.stringify(datos));
    assert.equal(status, 400);
    assert.equal(body.error, "solicitud_invalida");
  });

  // 10. ID duplicado
  it("409 — id duplicado", async () => {
    const datos = solicitudSalon();
    await enviarPost(baseUrl, JSON.stringify(datos));
    const { status, body } = await enviarPost(baseUrl, JSON.stringify(datos));
    assert.equal(status, 409);
    assert.equal(body.error, "id_duplicado");
  });

  // 11. Método no permitido (GET)
  it("405 — método GET no permitido", async () => {
    const resp = await fetch(baseUrl + RUTA_SOLICITUDES_EVENTO, { method: "GET" });
    assert.equal(resp.status, 405);
    const body = await resp.json() as Record<string, unknown>;
    assert.equal(body.error, "metodo_no_permitido");
  });

  // 12. Content-Type inválido
  it("415 — Content-Type text/plain rechazado", async () => {
    const resp = await fetch(baseUrl + RUTA_SOLICITUDES_EVENTO, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(solicitudSalon()),
    });
    assert.equal(resp.status, 415);
    const body = await resp.json() as Record<string, unknown>;
    assert.equal(body.error, "tipo_contenido_no_soportado");
  });

  // 13. Cuerpo mayor de 64 KiB
  it("413 — cuerpo mayor de 64 KiB", async () => {
    const grande = JSON.stringify({
      ...solicitudSalon(),
      observaciones: "x".repeat(LIMITE_BYTES_CUERPO + 2048),
    });
    const resp = await fetch(baseUrl + RUTA_SOLICITUDES_EVENTO, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: grande,
    });
    assert.equal(resp.status, 413);
    const body = (await resp.json()) as Record<string, unknown>;
    assert.equal(body.error, "peticion_demasiado_grande");
  });

  // 14. application/json; charset=utf-8 accepted
  it("201 — Content-Type application/json; charset=utf-8 aceptado", async () => {
    const datos = solicitudSalon();
    const resp = await fetch(baseUrl + RUTA_SOLICITUDES_EVENTO, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify(datos),
    });
    assert.equal(resp.status, 201);
  });

  // 15. Caracteres UTF-8 en serviciosSolicitados
  it("201 — servicios con caracteres multibyte", async () => {
    const datos = solicitudSalon({
      serviciosSolicitados: ["música en vivo", "decoración temática", "parrilla"],
    });
    const { status, body } = await enviarPost(baseUrl, JSON.stringify(datos));
    assert.equal(status, 201);
    const sol = body.solicitud as Record<string, unknown>;
    const servicios = sol.serviciosSolicitados as string[];
    assert.ok(servicios.includes("música en vivo"));
  });

  // 16. Carácter UTF-8 dividido exactamente entre fragmentos de red
  it("201 — carácter multibyte dividido entre fragmentos de red se reconstruye sin corrupción", async () => {
    const datos = solicitudSalon({
      serviciosSolicitados: ["decoración"],
    });
    const jsonBuffer = Buffer.from(JSON.stringify(datos), "utf-8");

    // Localizar el byte de la 'ó' (en UTF-8 son dos bytes: 0xc3 0xb3)
    const indiceC3 = jsonBuffer.indexOf(0xc3);
    assert.ok(indiceC3 > 0, "Debe contener el primer byte de ó");

    // Dividir exactamente entre 0xc3 y 0xb3
    const trozo1 = jsonBuffer.subarray(0, indiceC3 + 1);
    const trozo2 = jsonBuffer.subarray(indiceC3 + 1);

    const http = await import("node:http");
    const urlObj = new URL(baseUrl + RUTA_SOLICITUDES_EVENTO);

    const respuesta = await new Promise<{ status: number; body: Record<string, unknown> }>(
      (resolve, reject) => {
        const req = http.request(
          {
            hostname: urlObj.hostname,
            port: urlObj.port,
            path: urlObj.pathname,
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Transfer-Encoding": "chunked",
            },
          },
          (res) => {
            let data = "";
            res.on("data", (chunk) => {
              data += chunk;
            });
            res.on("end", () => {
              try {
                resolve({ status: res.statusCode ?? 0, body: JSON.parse(data) });
              } catch {
                resolve({ status: res.statusCode ?? 0, body: { raw: data } });
              }
            });
          },
        );
        req.on("error", reject);
        // Escribir los trozos por separado para forzar la división
        req.write(trozo1);
        setTimeout(() => {
          req.write(trozo2);
          req.end();
        }, 10);
      },
    );

    assert.equal(respuesta.status, 201);
    const sol = respuesta.body.solicitud as Record<string, unknown>;
    const servicios = sol.serviciosSolicitados as string[];
    assert.deepStrictEqual(servicios, ["decoración"]);
  });
});

describe("Controlador HTTP — error de persistencia simulado", () => {
  it("503 — puerto de persistencia que lanza error", async () => {
    const puertoFallido: PuertoRegistroSolicitudEvento = {
      async guardarNueva(_sol: SolicitudInicialEvento): Promise<"guardada" | "id-duplicado"> {
        throw new Error("Fallo simulado de almacenamiento");
      },
    };
    const servidor = new ServidorSolicitudesHttp(puertoFallido);
    const info = await servidor.iniciar(0);
    try {
      const datos = solicitudSalon();
      const resp = await fetch(info.url + RUTA_SOLICITUDES_EVENTO, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(datos),
      });
      assert.equal(resp.status, 503);
      const body = await resp.json() as Record<string, unknown>;
      assert.equal(body.error, "persistencia_no_acreditada");
    } finally {
      await servidor.detener();
    }
  });
});

describe("Controlador HTTP — ausencia de confirmación, retención y exclusividad", () => {
  it("la respuesta 201 no incluye campos de confirmación, reserva ni bloqueo", async () => {
    const rutaDb = join(tmpdir(), `urbanpulse-test-noconf-${randomUUID()}.db`);
    const db = new DatabaseSync(rutaDb);
    const repo = new RepositorioSolicitudesEventoSql(db);
    const srv = new ServidorSolicitudesHttp(repo);
    const info = await srv.iniciar(0);
    try {
      const datos = solicitudSalon();
      const { status, body } = await enviarPost(info.url, JSON.stringify(datos));
      assert.equal(status, 201);
      const sol = body.solicitud as Record<string, unknown>;
      assert.equal(sol.reservaId, undefined, "No debe existir reservaId");
      assert.equal(sol.confirmada, undefined, "No debe existir confirmada");
      assert.equal(sol.bloqueada, undefined, "No debe existir bloqueada");
      assert.equal(sol.pagoId, undefined, "No debe existir pagoId");
    } finally {
      await srv.detener();
      try { repo.cerrar(); } catch { /* ignore */ }
      if (existsSync(rutaDb)) unlinkSync(rutaDb);
    }
  });
});
