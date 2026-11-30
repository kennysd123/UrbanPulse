import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { once } from "node:events";
import {
  createServer,
  request,
  type IncomingHttpHeaders,
  type IncomingMessage,
  type OutgoingHttpHeaders,
  type ServerResponse,
} from "node:http";
import { DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { AutorizacionPropietario } from "../../../src/establecimientos/aplicacion/autorizacion-propietario.js";
import { DDL_ESTABLECIMIENTOS } from "../../../src/establecimientos/infraestructura/esquema-establecimientos-sql.js";
import { RepositorioCatalogoEstablecimientosSql } from "../../../src/establecimientos/infraestructura/repositorio-catalogo-establecimientos-sql.js";
import { RepositorioFichaEstablecimientoSql } from "../../../src/establecimientos/infraestructura/repositorio-ficha-establecimiento-sql.js";
import {
  DDL_TITULARIDAD_DEMO,
  RepositorioTitularidadDemoSql,
} from "../../../src/establecimientos/infraestructura/repositorio-titularidad-demo-sql.js";
import { ControladorCatalogoEstablecimientos } from "../../../src/establecimientos/presentacion/controlador-catalogo-establecimientos.js";
import { ControladorFichaEstablecimiento } from "../../../src/establecimientos/presentacion/controlador-ficha-establecimiento.js";
import { RepositorioRecursosPublicosSql } from "../../../src/recursos/infraestructura/repositorio-recursos-publicos-sql.js";
import { ServidorDemoSolicitudesHttp } from "../../../src/solicitudes/presentacion/servidor-demo-solicitudes-http.js";
import { ServicioIdentidadDemo } from "../../../src/usuarios/aplicacion/servicio-identidad-demo.js";
import {
  DDL_IDENTIDAD_DEMO,
  RepositorioIdentidadDemoSql,
} from "../../../src/usuarios/infraestructura/repositorio-identidad-demo-sql.js";

const RUTA_PRUEBA = "/verificacion-rf08/";
const MAX_CUERPO = 1024;
const CABECERAS_ADMITIDAS = new Set([
  "authorization", "host", "connection", "content-length", "content-type", "transfer-encoding",
]);

async function leerCuerpo(req: IncomingMessage): Promise<string | undefined> {
  let limiteSuperado = false;
  let total = 0;
  const fragmentos: Buffer[] = [];
  for await (const bloque of req) {
    const datos = Buffer.from(bloque);
    total += datos.length;
    if (total > MAX_CUERPO) {
      limiteSuperado = true;
      continue;
    }
    fragmentos.push(datos);
  }
  return limiteSuperado ? undefined : Buffer.concat(fragmentos).toString("utf8");
}

function identificador(segmento: string): string | undefined {
  try {
    return decodeURIComponent(segmento);
  } catch {
    return undefined;
  }
}

function contenidoPermitido(
  req: IncomingMessage,
  consulta: string | undefined,
  cuerpo: string | undefined,
): boolean {
  if (consulta !== undefined || cuerpo === undefined
    || Object.keys(req.headers).some((nombre) => !CABECERAS_ADMITIDAS.has(nombre))) {
    return false;
  }
  if (req.method === "GET") return cuerpo === "";
  try {
    const entrada: unknown = JSON.parse(cuerpo);
    return typeof entrada === "object" && entrada !== null && !Array.isArray(entrada)
      && Object.keys(entrada).length === 0;
  } catch {
    return false;
  }
}

function iniciarFixture(t: TestContext) {
  const db = new DatabaseSync(":memory:");
  db.exec(DDL_ESTABLECIMIENTOS);
  db.exec(DDL_IDENTIDAD_DEMO);
  db.exec(DDL_TITULARIDAD_DEMO);
  db.exec(`
    INSERT INTO demo_usuarios VALUES ('a', 1), ('b', 1), ('cliente', 1), ('administrador', 1);
    INSERT INTO demo_usuarios_roles VALUES
      ('a', 'propietario'), ('b', 'propietario'), ('cliente', 'cliente'), ('administrador', 'administrador');
    INSERT INTO demo_establecimientos
      (establecimiento_id, nombre_publico, categoria, distrito, direccion_civil, estado_publicacion)
    VALUES ('propio', 'Cancha Norte', 'cancha', 'ayacucho', 'Av. Parque Sintético', 'publicado'),
      ('segundo', 'Cancha Sur', 'cancha', 'ayacucho', 'Av. Parque Sintético', 'borrador'),
      ('ajeno', 'Dato reservado de prueba', 'cancha', 'ayacucho', 'Av. Parque Sintético', 'retirado'),
      ('legado', 'Cancha Legado', 'cancha', 'ayacucho', 'Av. Parque Sintético', 'publicado');
    CREATE TABLE efecto_http_fixture (establecimiento_id TEXT NOT NULL);
  `);
  const operador = { autoridad: Symbol("operación sintética"), autor: "operador-local" };
  let ahora = 1_000;
  const repoUsuarios = new RepositorioIdentidadDemoSql(db);
  const usuarios = new ServicioIdentidadDemo(repoUsuarios, operador.autoridad, () => ahora);
  const titularidad = new RepositorioTitularidadDemoSql(db, (conexion) => {
    repoUsuarios.verificarParticipacion(conexion);
    return usuarios;
  });
  let consultas = 0;
  let permitirEscritura = false;
  let fallo: string | undefined;
  const politica = new AutorizacionPropietario(usuarios, {
    buscarPropio(id, titular) {
      consultas++;
      if (fallo) throw new Error(fallo);
      return titularidad.buscarPropio(id, titular);
    },
    existeEstablecimiento: (id) => titularidad.existeEstablecimiento(id),
    insertarVinculoInicial: (vinculo) => titularidad.insertarVinculoInicial(vinculo),
  }, titularidad, operador, (operacion) => operacion === "leer" || permitirEscritura);

  for (const [establecimientoId, titularId] of [["propio", "a"], ["segundo", "a"], ["ajeno", "b"]]) {
    assert.equal(politica.asignarInicial(operador.autoridad, establecimientoId, titularId, {
      establecimientoId, titularId, referencia: "acta-fixture", origen: "fixture",
    }), "asignada");
  }
  function emitir(usuarioId: string) {
    const resultado = usuarios.emitir(operador.autoridad, usuarioId);
    assert.equal(resultado.estado, "emitida");
    if (resultado.estado !== "emitida") throw new Error("Emisión sintética ausente");
    return resultado;
  }

  const diagnosticos: number[] = [];
  function responder(res: ServerResponse, estado: number, contenido: object) {
    diagnosticos.push(estado);
    const cuerpo = JSON.stringify(contenido);
    res.writeHead(estado, {
      "content-type": "application/json; charset=utf-8",
      "content-length": Buffer.byteLength(cuerpo),
      "cache-control": "no-store",
      ...(estado === 401 ? { "www-authenticate": "Bearer" } : {}),
    });
    res.end(cuerpo);
  }
  const denegaciones = {
    "sin-credencial": [401, "credencial_invalida"],
    prohibida: [403, "operacion_denegada"],
    "entrada-invalida": [400, "entrada_invalida"],
    "no-encontrada": [404, "recurso_no_encontrado"],
    "fallo-tecnico": [503, "servicio_no_disponible"],
  } as const;

  async function atender(req: IncomingMessage, res: ServerResponse) {
    const [ruta, consulta] = (req.url ?? "").split("?", 2);
    if (!ruta.startsWith(RUTA_PRUEBA) || (req.method !== "GET" && req.method !== "POST")) {
      responder(res, 404, { error: "recurso_no_encontrado" });
      return;
    }

    const valores = req.headersDistinct.authorization;
    const credencial = valores?.length === 1 ? /^Bearer ([^\s]+)$/i.exec(valores[0])?.[1] : undefined;
    const cuerpo = await leerCuerpo(req);
    const resultado = politica.autorizar({
      credencial,
      operacion: req.method === "GET" ? "leer" : "escribir",
      leerIdentificador: () => identificador(ruta.slice(RUTA_PRUEBA.length)),
      validarContenido: () => contenidoPermitido(req, consulta, cuerpo),
    });
    if (resultado.estado !== "permitida") {
      const [estado, error] = denegaciones[resultado.estado];
      responder(res, estado, { error });
      return;
    }

    if (resultado.operacion === "escribir") {
      const efecto = politica.ejecutarEfectoAutorizado(resultado, ({ establecimientoId }) => {
        db.prepare("INSERT INTO efecto_http_fixture VALUES (?)").run(establecimientoId);
        return undefined;
      });
      if (efecto !== "ejecutado") {
        const [estado, error] = denegaciones[efecto];
        responder(res, estado, { error });
        return;
      }
    }
    responder(res, 200, resultado.recurso);
  }

  const servidor = createServer((req, res) => {
    void atender(req, res).catch(() => {
      if (!res.headersSent) responder(res, 503, { error: "servicio_no_disponible" });
      else res.destroy();
    });
  });
  t.after(async () => {
    try {
      if (servidor.listening) {
        const cierre = new Promise<void>((resolve, reject) => {
          servidor.close((error) => error ? reject(error) : resolve());
        });
        servidor.closeAllConnections();
        await cierre;
      }
    } finally {
      db.close();
    }
  });
  servidor.listen(0, "127.0.0.1");

  return {
    db, emitir, diagnosticos,
    async puerto() {
      await once(servidor, "listening");
      const direccion = servidor.address();
      assert.ok(direccion && typeof direccion === "object" && direccion.address === "127.0.0.1");
      return direccion.port;
    },
    consultas: () => consultas,
    efectos: () => db.prepare("SELECT count(*) AS total FROM efecto_http_fixture").get()?.total,
    permitirEscritura: () => { permitirEscritura = true; },
    simularFallo: (mensaje: string) => { fallo = mensaje; },
    fijarAhora: (instante: number) => { ahora = instante; },
    revocar: (id: string) => usuarios.revocar(operador.autoridad, id),
  };
}

interface OpcionesPeticion {
  readonly token?: string;
  readonly metodo?: string;
  readonly cuerpo?: string;
  readonly headers?: OutgoingHttpHeaders | string[];
}

function solicitar(
  puerto: number, path: string, opciones: OpcionesPeticion = {},
): Promise<{ estado: number; cuerpo: string; headers: IncomingHttpHeaders }> {
  const headers = opciones.headers ?? (opciones.token ? { authorization: "Bearer " + opciones.token } : {});
  return new Promise((resolve, reject) => {
    const req = request({
      host: "127.0.0.1", port: puerto, path, method: opciones.metodo ?? "GET", headers, agent: false,
    }, (res) => {
      const partes: Buffer[] = [];
      res.on("data", (datos) => partes.push(Buffer.from(datos)));
      res.on("end", () => resolve({
        estado: res.statusCode ?? 0, cuerpo: Buffer.concat(partes).toString("utf8"), headers: res.headers,
      }));
      res.on("error", reject);
    });
    req.on("error", reject);
    req.end(opciones.cuerpo);
  });
}

function cabecerasFuncionales(headers: IncomingHttpHeaders): IncomingHttpHeaders {
  const { date, ...funcionales } = headers;
  return funcionales;
}

test("I01/I02: 401 genérico para ausencia, duplicados, formato inválido, expiración y revocación", async (t) => {
  const f = iniciarFixture(t);
  const puerto = await f.puerto();
  const credencial = f.emitir("a");
  const ruta = RUTA_PRUEBA + "%";
  const ausente = await solicitar(puerto, ruta);
  assert.equal(ausente.estado, 401);
  assert.equal(ausente.headers["www-authenticate"], "Bearer");

  const duplicada = "Bearer " + credencial.credencial;
  const peticiones = [
    await solicitar(puerto, ruta, { token: credencial.credencial + "=" }),
    await solicitar(puerto, ruta, { token: randomBytes(32).toString("base64url") }),
    await solicitar(puerto, ruta, { headers: [
      "Host", "127.0.0.1", "Authorization", duplicada, "Authorization", duplicada,
    ] }),
  ];
  assert.equal(f.revocar(credencial.credencialId), "revocada");
  peticiones.push(await solicitar(puerto, ruta, { token: credencial.credencial }));
  const vencida = f.emitir("a");
  f.fijarAhora(vencida.venceEn);
  peticiones.push(await solicitar(puerto, ruta, { token: vencida.credencial }));
  const deshabilitada = f.emitir("a");
  f.db.exec("UPDATE demo_usuarios SET habilitada = 0 WHERE usuario_id = 'a'");
  peticiones.push(await solicitar(puerto, ruta, { token: deshabilitada.credencial }));

  for (const respuesta of peticiones) {
    assert.equal(respuesta.estado, 401);
    assert.equal(respuesta.cuerpo, ausente.cuerpo);
    assert.deepEqual(cabecerasFuncionales(respuesta.headers), cabecerasFuncionales(ausente.headers));
  }
  assert.equal(f.consultas(), 0);
  assert.equal(f.efectos(), 0);
});

test("I03/A01: 403 antes del identificador, contenido y acceso al repositorio", async (t) => {
  const f = iniciarFixture(t);
  const puerto = await f.puerto();
  for (const cuenta of ["cliente", "administrador"]) {
    assert.equal((await solicitar(puerto, RUTA_PRUEBA + "%", {
      token: f.emitir(cuenta).credencial,
    })).estado, 403);
  }
  const token = f.emitir("a").credencial;
  assert.equal((await solicitar(puerto, RUTA_PRUEBA + "%", {
    token, metodo: "POST", cuerpo: "{",
  })).estado, 403);
  f.db.exec("DELETE FROM demo_usuarios_roles WHERE usuario_id = 'a'");
  assert.equal((await solicitar(puerto, RUTA_PRUEBA + "%", { token })).estado, 403);
  assert.equal(f.consultas(), 0);
  assert.equal(f.efectos(), 0);
});

test("A02/A03: permite dos propios y equipara ajeno, ausente y legado, incluso con contenido inválido", async (t) => {
  const f = iniciarFixture(t);
  const puerto = await f.puerto();
  const token = f.emitir("a").credencial;
  const ininterpretable = await solicitar(puerto, RUTA_PRUEBA + "%", { token });
  assert.equal(ininterpretable.estado, 400);
  assert.equal(f.consultas(), 0);
  for (const [id, nombre] of [["propio", "Cancha Norte"], ["segundo", "Cancha Sur"]]) {
    const respuesta = await solicitar(puerto, RUTA_PRUEBA + id, { token });
    assert.equal(respuesta.estado, 200);
    assert.deepEqual(JSON.parse(respuesta.cuerpo), { establecimientoId: id, nombrePublico: nombre });
  }

  f.permitirEscritura();
  const rechazos = await Promise.all(["ajeno", "inexistente", "legado"].map((id) =>
    solicitar(puerto, RUTA_PRUEBA + id, { token, metodo: "POST", cuerpo: "{" }),
  ));
  for (const respuesta of rechazos) {
    assert.equal(respuesta.estado, 404);
    assert.equal(respuesta.cuerpo, rechazos[0].cuerpo);
    assert.deepEqual(cabecerasFuncionales(respuesta.headers), cabecerasFuncionales(rechazos[0].headers));
  }
  assert.equal(f.efectos(), 0);
});

test("P01/P02: datos manipulados reciben 400 sin efectos y la asignación carece de ruta", async (t) => {
  const f = iniciarFixture(t);
  const puerto = await f.puerto();
  const token = f.emitir("a").credencial;
  f.permitirEscritura();
  const antes = {
    roles: f.db.prepare("SELECT * FROM demo_usuarios_roles ORDER BY usuario_id, rol").all(),
    vinculos: f.db.prepare("SELECT * FROM demo_establecimientos_titularidad ORDER BY establecimiento_id").all(),
    establecimientos: f.db.prepare("SELECT * FROM demo_establecimientos ORDER BY establecimiento_id").all(),
  };
  const intentos = [
    solicitar(puerto, RUTA_PRUEBA + "propio?propietarioId=intruso-fixture", { token }),
    solicitar(puerto, RUTA_PRUEBA + "propio", {
      headers: { authorization: "Bearer " + token, "x-propietario-id": "intruso-fixture" },
    }),
    ...["propietarioId", "rol", "titularId", "privilegios"].map((campo) =>
      solicitar(puerto, RUTA_PRUEBA + "propio", {
        token, metodo: "POST", cuerpo: JSON.stringify({ [campo]: "intruso-fixture" }),
      })),
  ];
  for (const respuesta of await Promise.all(intentos)) {
    assert.equal(respuesta.estado, 400);
    assert.ok(!respuesta.cuerpo.includes("intruso-fixture"), "El error refleja datos manipulados");
  }
  assert.equal((await solicitar(puerto, "/asignacion-inicial", {
    token, metodo: "POST", cuerpo: "{}",
  })).estado, 404);
  assert.equal(f.efectos(), 0);
  assert.deepEqual(f.db.prepare("SELECT * FROM demo_usuarios_roles ORDER BY usuario_id, rol").all(), antes.roles);
  assert.deepEqual(f.db.prepare("SELECT * FROM demo_establecimientos_titularidad ORDER BY establecimiento_id").all(),
    antes.vinculos);
  assert.deepEqual(f.db.prepare("SELECT * FROM demo_establecimientos ORDER BY establecimiento_id").all(),
    antes.establecimientos);

  assert.equal((await solicitar(puerto, RUTA_PRUEBA + "propio", {
    token, metodo: "POST", cuerpo: "{}",
  })).estado, 200);
  assert.equal(f.efectos(), 1);
});

test("S01: el catálogo y la ficha existentes preservan visibilidad, filtro y proyección", async (t) => {
  const f = iniciarFixture(t);
  await f.puerto();
  const recursos = new RepositorioRecursosPublicosSql(f.db);
  const catalogo = new RepositorioCatalogoEstablecimientosSql(f.db, recursos);
  const ficha = new RepositorioFichaEstablecimientoSql(f.db);
  const publico = new ServidorDemoSolicitudesHttp({
    registro: { async guardarNueva() { assert.fail("La consulta pública no debe guardar"); } },
    catalogoEstablecimientos: new ControladorCatalogoEstablecimientos(catalogo),
    fichaEstablecimiento: new ControladorFichaEstablecimiento(ficha, recursos, ficha),
    conEstablecimientos: true,
  });
  const { puerto } = await publico.iniciar(0);
  try {
    const ruta = "/api/v1/demo/establecimientos";
    const resultado = await solicitar(puerto, ruta + "?ubicacion=parque");
    assert.equal(resultado.estado, 200);
    const items = JSON.parse(resultado.cuerpo).establecimientos as Array<{ establecimientoId: string }>;
    assert.deepEqual(items.map((item) => item.establecimientoId), ["legado", "propio"]);
    for (const id of ["legado", "propio"]) {
      const resultadoFicha = await solicitar(puerto, ruta + "/" + id);
      assert.equal(resultadoFicha.estado, 200);
      for (const campo of ["titularId", "roles", "operador-local", "acta-fixture"]) {
        assert.ok(!resultado.cuerpo.includes(campo) && !resultadoFicha.cuerpo.includes(campo));
      }
    }
    for (const id of ["segundo", "ajeno"]) {
      assert.equal((await solicitar(puerto, ruta + "/" + id)).estado, 404);
    }
  } finally {
    await publico.detener();
  }
});

test("S02: fallos técnicos 503 y diagnósticos sin token, huella, cabecera ni contenido privado", async (t) => {
  const f = iniciarFixture(t);
  const puerto = await f.puerto();
  const ruta = RUTA_PRUEBA + "propio";
  const { credencial: token } = f.emitir("a");
  const huella = createHash("sha256").update(Buffer.from(token, "base64url")).digest("hex");
  const contenidoPrivado = "Dato reservado de prueba";
  const correcto = await solicitar(puerto, ruta, { token });
  const denegado = await solicitar(puerto, ruta, { token: token + "=" });
  f.simularFallo("Authorization: Bearer " + token + " " + huella + " " + contenidoPrivado);
  const fallido = await solicitar(puerto, ruta, { token });
  f.db.exec("DROP TABLE demo_usuarios_credenciales");
  const falloIdentidad = await solicitar(puerto, ruta, { token });

  assert.deepEqual([correcto.estado, denegado.estado, fallido.estado, falloIdentidad.estado], [200, 401, 503, 503]);
  assert.equal(fallido.cuerpo, '{"error":"servicio_no_disponible"}');
  assert.equal(falloIdentidad.cuerpo, fallido.cuerpo);
  assert.equal(f.efectos(), 0);
  const salidas = JSON.stringify([correcto, denegado, fallido, falloIdentidad, f.diagnosticos]);
  assert.ok(!salidas.toLowerCase().includes("authorization"), "Se divulgó la cabecera");
  for (const dato of [token, huella, contenidoPrivado]) {
    assert.ok(!salidas.includes(dato), "Se divulgó contenido protegido");
  }
});
