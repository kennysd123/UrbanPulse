import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { globSync, readFileSync } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { dirname, relative, resolve, sep } from "node:path";
import { test } from "node:test";
import ts from "typescript";
import { openapiAgendaGrasHttps } from "../src/disponibilidad/presentacion/openapi-agenda-gras-https.js";
import { openapiCf01 } from "../src/disponibilidad/presentacion/openapi-cf01.js";
import { openapiDisponibilidadHttps } from "../src/disponibilidad/presentacion/openapi-disponibilidad-https.js";
import { openapiEstablecimientosHttps } from "../src/establecimientos/presentacion/openapi-establecimientos-https.js";
import { openapiRecursosHttps } from "../src/recursos/presentacion/openapi-recursos-https.js";
import { crearDocumentacionDemo } from "../src/solicitudes/presentacion/documentacion-api-demo.js";
import { crearSwaggerUsuarios } from "../src/usuarios/presentacion/swagger-usuarios.js";

type Documentacion = (req: IncomingMessage, res: ServerResponse) => boolean;
function solicitar(documentar: Documentacion, url: string) {
  const peticion = { method: "GET", url, resume() {} } as unknown as IncomingMessage;
  let codigo = 0;
  let texto = "";
  const respuesta = {
    writeHead(status: number) { codigo = status; return this; },
    end(cuerpo: string | Buffer) { texto = String(cuerpo); },
  } as unknown as ServerResponse;
  return { atendida: documentar(peticion, respuesta), codigo, texto };
}

/**
 * UX02 (DH-UX02-05): el único delta aprobado sobre los contratos históricos es `correo` en Principal. Se comprueba
 * exactamente y se retira para reconstruir el texto histórico, de modo que las huellas previas no cambian.
 */
function sinCorreoUx02(texto: string): string {
  const spec = JSON.parse(texto);
  const principal = spec.components.schemas.Principal;
  assert.deepEqual(principal.required, ["usuarioId", "correo", "roles"]);
  assert.deepEqual(Object.keys(principal.properties), ["usuarioId", "correo", "roles"]);
  delete principal.properties.correo;
  principal.required = ["usuarioId", "roles"];
  const historico = JSON.stringify(spec);
  assert.equal(JSON.stringify(JSON.parse(texto)).length, texto.length, "serialización compacta reproducible");
  return historico;
}

test("R1-18 frontera HTTP: Swagger HTTPS conserva 22/23 y las huellas de la base; demo sin rutas M08", () => {
  const extensiones = [openapiEstablecimientosHttps(), openapiRecursosHttps(),
    openapiDisponibilidadHttps(), openapiAgendaGrasHttps()];
  for (const [registro, operaciones, sha] of [
    [false, 22, "567e895a0edf84e87608f0851dea4f3687e5cfb5814cbdcf91490a7ecde9a43c"],
    [true, 23, "4a1e4a65592ca4957d68f396e87555cc240d6bd6271b8c77e6af6888f95a7e4b"],
  ] as const) {
    const docs = crearSwaggerUsuarios(registro, ...extensiones);
    const respuesta = solicitar(docs, "/openapi.json");
    assert.equal(respuesta.codigo, 200);
    const spec = JSON.parse(respuesta.texto);
    const metodos = new Set(["get", "post", "put", "patch", "delete", "head", "options"]);
    const total = Object.values(spec.paths).flatMap(p => Object.keys(p as object))
      .filter(clave => metodos.has(clave)).length;
    assert.equal(total, operaciones);
    assert.equal(createHash("sha256").update(sinCorreoUx02(respuesta.texto)).digest("hex"), sha);
    assert.match(solicitar(docs, "/docs").texto, /swagger-ui-bundle/);
  }

  for (const [registro, total, sha] of [
    [false, 28, "0cc987d159d703154cc4fe5377237d78a78023cd0406d91afdac76cc9f599643"],
    [true, 29, "6b00181a63b5844a5090333ccc0d7f5f21f54bf96b9d2e7ab85b0f75b2fcf89c"],
  ] as const) {
    const respuesta = solicitar(crearSwaggerUsuarios(registro, ...extensiones, openapiCf01()), "/openapi.json");
    assert.equal(respuesta.codigo, 200);
    const docs = JSON.parse(respuesta.texto);
    const verbos = new Set(["get", "post", "put", "patch", "delete", "head", "options"]);
    const rutas = Object.keys(docs.paths);
    assert.equal(Object.values(docs.paths).flatMap(p => Object.keys(p as object)).filter(k => verbos.has(k)).length, total);
    assert.ok(rutas.every(ruta => !/pago|resumen-financiero/i.test(ruta)));
    assert.equal(createHash("sha256").update(sinCorreoUx02(respuesta.texto)).digest("hex"), sha);
  }

  for (const privado of [false, true]) {
    const demo = crearDocumentacionDemo(true, true, true, privado, privado, privado, true,
      privado, privado, privado, true, false);
    const respuesta = solicitar(demo, "/openapi.json");
    assert.equal(respuesta.codigo, 200);
    const spec = JSON.parse(respuesta.texto);
    assert.ok(Object.keys(spec.paths).length > 6);
    assert.ok(Object.keys(spec.paths).every(ruta => !/pago|resumen-financiero/i.test(ruta)));
    assert.match(solicitar(demo, "/docs").texto, /swagger-ui-bundle/);
  }
});

test("fronteras M08 sin ciclos, dependencias ajenas ni dobles en el runtime HTTPS", () => {
  const backend = resolve("backend");
  const fuente = resolve(backend, "src");
  const pagos = resolve(fuente, "pagos");
  const accesosR2B = new Map([
    // MAIN-CONSOLIDATION-UNIFIED-STARTUP-01: la composición oficial pasó de app-usuarios.ts (retirado después) a app.ts.
    [resolve(fuente, "app.ts"), [resolve(pagos, "presentacion", "openapi-preferencias.ts")]],
    [resolve(fuente, "piloto", "infraestructura", "base-https.ts"), [resolve(pagos, "infraestructura", "migracion-preferencias.ts")]],
    [resolve(fuente, "piloto", "infraestructura", "composicion-pagos-https.ts"), [
      resolve(pagos, "aplicacion", "puertos.ts"), resolve(pagos, "infraestructura", "composicion-preferencias.ts"),
      resolve(pagos, "infraestructura", "seguridad-preferencias.ts"),
    ]],
  ]);
  const archivos = globSync("**/*.ts", { cwd: fuente }).map(f => resolve(fuente, f));
  const grafo = new Map<string, string[]>();
  for (const archivo of archivos) {
    const capa = relative(pagos, archivo).split(sep)[0];
    const propio = archivo.startsWith(pagos + sep);
    const imports = ts.preProcessFile(readFileSync(archivo, "utf8"), true, true).importedFiles;
    if (!propio) {
      const permitidosComposicion = new Set([
        resolve(pagos, "aplicacion", "obligacion-inicio-gras.ts"),
        resolve(pagos, "aplicacion", "continuidad-gras.ts"),
        resolve(pagos, "aplicacion", "puertos.ts"),
        resolve(pagos, "infraestructura", "migracion-obligacion-inicio.ts"),
        resolve(pagos, "infraestructura", "migracion-continuidad-gras.ts"),
        resolve(pagos, "infraestructura", "repositorio-obligacion-inicio-sql.ts"),
        resolve(pagos, "infraestructura", "repositorio-continuidad-gras-sql.ts"),
      ]);
      const esComposicionA4 =
        archivo === resolve(fuente, "reservas", "infraestructura", "composicion-inicio-gras.ts") ||
        archivo === resolve(fuente, "piloto", "infraestructura", "coordinador-inicio-gras.ts") ||
        archivo === resolve(fuente, "piloto", "infraestructura", "base-https.ts");
      for (const imp of imports) {
        const destino = resolve(dirname(archivo), imp.fileName.replace(/\.js$/, ".ts"));
        const enPagos = destino.startsWith(pagos + sep);
        assert.doesNotMatch(destino, /[\\/]test-m08[\\/]/);
        if (enPagos && accesosR2B.get(archivo)?.includes(destino)) continue;
        if (enPagos && esComposicionA4 && permitidosComposicion.has(destino)) continue;
        assert.equal(enPagos, false,
          "Importación M08 fuera de la composición autorizada");
      }
      continue;
    }

    const vecinos = [];
    for (const imp of imports) {
      const nombre = imp.fileName;
      if (nombre === "node:crypto" && archivo === resolve(pagos, "infraestructura", "seguridad-preferencias.ts")) continue;
      if (nombre === "node:sqlite" && capa === "infraestructura") continue;
      assert.ok(nombre.startsWith("."), `${archivo} importa ${nombre}`);
      const destino = resolve(dirname(archivo), nombre.replace(/\.js$/, ".ts"));
      assert.ok(destino.startsWith(pagos + sep), `${archivo} importa módulo ajeno`);
      const capaDestino = relative(pagos, destino).split(sep)[0];
      // R2B: Presentación depende de Aplicación; solo la raíz de composición modular ve Presentación.
      assert.ok(capaDestino === capa || capaDestino === "dominio" ||
        (capa === "infraestructura" && capaDestino === "aplicacion") ||
        (capa === "presentacion" && capaDestino === "aplicacion") ||
        (archivo === resolve(pagos, "infraestructura", "composicion-preferencias.ts") && capaDestino === "presentacion"),
        `${archivo} cruza capas hacia ${destino}`);
      vecinos.push(destino);
    }
    grafo.set(archivo, vecinos);
  }
  assert.ok(grafo.size >= 5);
  const visitados = new Set<string>();
  const pendientes = new Set<string>();
  function recorrer(archivo: string): void {
    assert.equal(pendientes.has(archivo), false, `Ciclo en ${archivo}`);
    if (visitados.has(archivo)) return;
    pendientes.add(archivo);
    const destinos = grafo.get(archivo);
    assert.ok(destinos, `Import no resuelto: ${archivo}`);
    destinos.forEach(recorrer);
    pendientes.delete(archivo);
    visitados.add(archivo);
  }
  grafo.forEach((_v, archivo) => recorrer(archivo));
});
