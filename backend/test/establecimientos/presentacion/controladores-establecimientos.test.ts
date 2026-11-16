import assert from "node:assert/strict";
import { test } from "node:test";
import { request, type IncomingHttpHeaders } from "node:http";
import { ServidorDemoSolicitudesHttp } from "../../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";
import { ControladorCatalogoEstablecimientos } from "../../../src/establecimientos/presentacion/controlador-catalogo-establecimientos.js";
import { ControladorFichaEstablecimiento } from "../../../src/establecimientos/presentacion/controlador-ficha-establecimiento.js";
import type { EstablecimientoDetalleDto, EstablecimientoResumenDto } from "../../../src/establecimientos/dominio/establecimiento.js";

function enviar(
  puerto: number,
  path: string,
  method = "GET",
  body?: string,
  headers: Record<string, string> = {},
): Promise<{ codigo: number; headers: IncomingHttpHeaders; texto: string }> {
  return new Promise((resolve, reject) => {
    const req = request(
      { host: "127.0.0.1", port: puerto, path, method, headers, agent: false },
      (res) => {
        const partes: Buffer[] = [];
        res.on("data", (p) => partes.push(Buffer.from(p)));
        res.on("end", () =>
          resolve({
            codigo: res.statusCode!,
            headers: res.headers,
            texto: Buffer.concat(partes).toString("utf8"),
          }),
        );
        res.on("error", reject);
      },
    );
    req.on("error", reject);
    req.setTimeout(3000, () => req.destroy(new Error("petición bloqueada")));
    req.end(body);
  });
}

const resumenEjemplo: EstablecimientoResumenDto = {
  establecimientoId: "demo-est-cancha-01",
  nombrePublico: "Cancha Sintética Demo Alfa",
  categoria: "cancha",
  ubicacion: {
    distrito: "ayacucho",
    direccionCivil: "Av. Demostración 101",
  },
  servicios: ["Estacionamiento"],
  tarifaDesde: {
    concepto: "Hora diurna",
    montoCentimos: 4000,
    moneda: "PEN",
    criterio: "por_hora",
  },
};

const detalleEjemplo: EstablecimientoDetalleDto = {
  ...resumenEjemplo,
  horariosAtencion: [
    { dias: "Lunes a Domingo", horaApertura: "08:00", horaCierre: "22:00" },
  ],
  tarifasReferenciales: [],
  condicionesPublicas: ["Norma general."],
  recursos: [],
};

test("HTTP Establecimientos: Catálogo y Ficha contratos, cabeceras, HEAD y errores", async () => {
  let fallaLecturaCatalogo = false;
  let fallaLecturaFicha = false;

  const mockCatalogo = new ControladorCatalogoEstablecimientos({
    leerPagina: async () => {
      if (fallaLecturaCatalogo) throw new Error("Fallo simulado persistencia catálogo");
      return { establecimientos: [resumenEjemplo], hayMas: false };
    },
  });

  const mockFicha = new ControladorFichaEstablecimiento(
    {
      leerFichaPublica: async (id) => {
        if (fallaLecturaFicha) throw new Error("Fallo simulado persistencia ficha");
        if (id === "demo-est-cancha-01") return detalleEjemplo;
        return null;
      },
    },
    {
      obtenerRecursosPublicosPorEstablecimiento: async () => [],
      obtenerRecursosPublicosPorEstablecimientos: async () => new Map(),
    },
  );

  const servidor = new ServidorDemoSolicitudesHttp({
    registro: { async guardarNueva() { assert.fail(); } },
    catalogoEstablecimientos: mockCatalogo,
    fichaEstablecimiento: mockFicha,
    conEstablecimientos: true,
  });

  const info = await servidor.iniciar();
  try {
    const rutaCat = "/api/v1/demo/establecimientos";

    // 1. GET Catálogo exitoso (200) y cabeceras
    for (const query of ["", "?limite=10", "?desplazamiento=0", "?categoria=cancha&distrito=ayacucho"]) {
      const r = await enviar(info.puerto, rutaCat + query);
      assert.equal(r.codigo, 200, query);
      assert.equal(r.headers["cache-control"], "no-store");
      assert.equal(r.headers["content-type"], "application/json; charset=utf-8");
      assert.equal(Number(r.headers["content-length"]), Buffer.byteLength(r.texto));
      const parsed = JSON.parse(r.texto);
      assert.equal(parsed.estado, "consultada");
    }

    // 2. Parámetros inválidos en catálogo (400)
    for (const query of ["?limite=0", "?limite=51", "?desplazamiento=-1", "?desplazamiento=10001", "?categoria=invalida", "?distrito=invalido", "?desconocido=1", "?limite=10&limite=20"]) {
      const r = await enviar(info.puerto, rutaCat + query);
      assert.equal(r.codigo, 400, query);
      assert.equal(JSON.parse(r.texto).error, "parametros_invalidos");
    }

    // 3. Petición inválida por fragmento o cuerpo en catálogo (400)
    const rFrag = await enviar(info.puerto, rutaCat + "#frag");
    assert.equal(rFrag.codigo, 400);
    assert.equal(JSON.parse(rFrag.texto).error, "peticion_invalida");

    const rCuerpo = await enviar(info.puerto, rutaCat, "GET", undefined, { "Content-Length": "10" });
    assert.equal(rCuerpo.codigo, 400);
    assert.equal(rCuerpo.headers.connection, "close");

    // 4. Métodos no permitidos en catálogo (405) y HEAD
    for (const m of ["POST", "PUT", "DELETE", "HEAD"]) {
      const r = await enviar(info.puerto, rutaCat, m);
      assert.equal(r.codigo, 405, m);
      assert.equal(r.headers.allow, "GET");
      if (m === "HEAD") {
        assert.equal(r.texto, "");
        assert.ok(Number(r.headers["content-length"]) > 0);
      }
    }

    // 5. Fallo de lectura catálogo (503)
    fallaLecturaCatalogo = true;
    const r503Cat = await enviar(info.puerto, rutaCat);
    assert.equal(r503Cat.codigo, 503);
    assert.equal(JSON.parse(r503Cat.texto).error, "lectura_no_acreditada");
    fallaLecturaCatalogo = false;

    // 6. GET Ficha exitosa (200)
    const rutaFicha = "/api/v1/demo/establecimientos/demo-est-cancha-01";
    const rFicha = await enviar(info.puerto, rutaFicha);
    assert.equal(rFicha.codigo, 200);
    assert.equal(rFicha.headers["cache-control"], "no-store");
    assert.equal(rFicha.headers["content-type"], "application/json; charset=utf-8");
    assert.equal(Number(rFicha.headers["content-length"]), Buffer.byteLength(rFicha.texto));
    assert.equal(JSON.parse(rFicha.texto).estado, "encontrada");

    // 7. Ficha inexistente o no publicada (404)
    const rFicha404 = await enviar(info.puerto, "/api/v1/demo/establecimientos/demo-est-inexistente");
    assert.equal(rFicha404.codigo, 404);
    assert.equal(JSON.parse(rFicha404.texto).error, "establecimiento_no_encontrado");

    // 8. Ficha con identificador inválido o ruta malformada (400)
    for (const f of [
      "/api/v1/demo/establecimientos/.",
      "/api/v1/demo/establecimientos/..",
      "/api/v1/demo/establecimientos/inv/sub",
      "/api/v1/demo/establecimientos/id%20con%20espacio",
    ]) {
      const r = await enviar(info.puerto, f);
      assert.equal(r.codigo, 400, f);
    }

    // 9. Ficha con query o cuerpo no admitido (400)
    const rFichaQuery = await enviar(info.puerto, rutaFicha + "?q=1");
    assert.equal(rFichaQuery.codigo, 400);
    assert.equal(JSON.parse(rFichaQuery.texto).error, "peticion_invalida");

    // 10. Métodos no permitidos en ficha (405) y HEAD
    for (const m of ["POST", "PUT", "DELETE", "HEAD"]) {
      const r = await enviar(info.puerto, rutaFicha, m);
      assert.equal(r.codigo, 405, m);
      assert.equal(r.headers.allow, "GET");
      if (m === "HEAD") {
        assert.equal(r.texto, "");
        assert.ok(Number(r.headers["content-length"]) > 0);
      }
    }

    // 11. Fallo de lectura ficha (503)
    fallaLecturaFicha = true;
    const r503Ficha = await enviar(info.puerto, rutaFicha);
    assert.equal(r503Ficha.codigo, 503);
    assert.equal(JSON.parse(r503Ficha.texto).error, "lectura_no_acreditada");
  } finally {
    await servidor.detener();
  }
});
