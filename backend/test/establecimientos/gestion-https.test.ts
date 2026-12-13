import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { createHash, randomBytes, randomUUID, X509Certificate } from "node:crypto";
import { once } from "node:events";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { request } from "node:https";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { test, type TestContext } from "node:test";
import { setTimeout as esperar } from "node:timers/promises";
import { AccesoUsuarios } from "../../src/usuarios/aplicacion/acceso-usuarios.js";
import { MIGRACION_USUARIOS } from "../../src/usuarios/infraestructura/migracion-usuarios.js";
import { MIGRACION_ESTABLECIMIENTOS } from "../../src/establecimientos/infraestructura/migracion-establecimientos.js";
import { RepositorioAccesoSql } from "../../src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../../src/usuarios/infraestructura/secretos-acceso.js";
import { abrirBaseHttps } from "../../src/piloto/infraestructura/base-https.js";
import { GestionEstablecimientos, ErrorGestion } from "../../src/establecimientos/aplicacion/gestion-https.js";
import { RepositorioEstablecimientosHttps } from "../../src/establecimientos/infraestructura/repositorio-establecimientos-https.js";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

function temporal(t: TestContext) {
  const dir = mkdtempSync(join(tmpdir(), "urbanpulse-m02-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const datos = {
  nombrePublico: "Cancha Álamo", categoria: "cancha", ubicacionConfirmada: true,
  ubicacion: { distrito: "ayacucho", direccionCivil: "Jirón Sol", coordenadas: { latitud: -13.1, longitud: -74.2 } },
  contactoWhatsApp: { numero: "+51 (900) 000-001", autorizarPublicacion: true },
};
const credenciales = (nombre: string) => ({
  correo: nombre + "@example.test", contrasena: randomBytes(24).toString("base64url"),
});
function usuarios(db: DatabaseSync) {
  return new AccesoUsuarios(new RepositorioAccesoSql(db), new SecretosUsuarios(), randomUUID, Date.now, 3_600_000);
}

test("SQLite v2: nueva, actualización v1, copia consistente, rollback y rechazo de bases incompatibles", async t => {
  const dir = temporal(t);
  const v1 = join(dir, "usuarios.sqlite");
  const copia = join(dir, "respaldo.sqlite");
  let db = abrirBaseHttps(v1, [MIGRACION_USUARIOS]);
  const propietario = credenciales("propietario");
  const acceso = usuarios(db);
  await acceso.aprovisionar(propietario, "propietario", "operador");
  const sesion = await acceso.iniciar(propietario);
  assert.ok(sesion);
  db.close();
  const lectura = new DatabaseSync(v1, { readOnly: true });
  try { await backup(lectura, copia); } finally { lectura.close(); }
  assert.throws(() => abrirBaseHttps(v1, [MIGRACION_USUARIOS, "CREATE TABLE sobrevive(x); SELECT * FROM inexistente"]));
  db = abrirBaseHttps(v1, [MIGRACION_USUARIOS]);
  assert.equal(db.prepare("SELECT 1 FROM sqlite_master WHERE name='sobrevive'").get(), undefined);
  assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 1);
  db.close();

  db = abrirBaseHttps(v1, [MIGRACION_USUARIOS, MIGRACION_ESTABLECIMIENTOS]);
  assert.equal(db.prepare("PRAGMA user_version").get()?.user_version, 2);
  assert.equal(db.prepare("PRAGMA foreign_keys").get()?.foreign_keys, 1);
  assert.deepEqual(usuarios(db).resolverPrincipal(sesion.token), { estado: "autenticado", principal: sesion.principal });
  assert.throws(() => db.exec("INSERT INTO establecimientos_titularidad VALUES ('no','no','r','o','no',1)"));
  db.close();
  assert.throws(() => abrirBaseHttps(v1, [MIGRACION_USUARIOS]), /Versión/);
  copyFileSync(copia, v1);
  db = abrirBaseHttps(v1, [MIGRACION_USUARIOS]);
  assert.equal(usuarios(db).resolverPrincipal(sesion.token).estado, "autenticado");
  db.close();

  const nueva = abrirBaseHttps(join(dir, "nueva.sqlite"), [MIGRACION_USUARIOS, MIGRACION_ESTABLECIMIENTOS]);
  assert.equal(nueva.prepare("PRAGMA user_version").get()?.user_version, 2);
  nueva.close();
  const ajena = join(dir, "demo.sqlite");
  const demo = new DatabaseSync(ajena);
  demo.exec("CREATE TABLE demo_usuarios(id TEXT)");
  demo.close();
  const antes = readFileSync(ajena);
  assert.throws(() => abrirBaseHttps(ajena), /ajena/);
  assert.deepEqual(readFileSync(ajena), antes);
});

test("Transacciones revierten alta y registro de estado, y revalidan sesión o permiso al ejecutar", async t => {
  const dir = temporal(t);
  const db = abrirBaseHttps(join(dir,"base.sqlite"));
  t.after(() => { if (db.isOpen) db.close(); });
  // La limpieza de Windows necesita cerrar las conexiones antes de eliminar la carpeta.
  try {
    const acceso = usuarios(db);
    const a = credenciales("titular"), admin = credenciales("admin");
    await acceso.aprovisionar(a,"propietario","operador");
    await acceso.aprovisionar(admin,"administrador","operador");
    const s = await acceso.iniciar(a), sAdmin = await acceso.iniciar(admin);
    assert.ok(s && sAdmin);
    const repo = new RepositorioEstablecimientosHttps(db);
    const gestion = new GestionEstablecimientos(acceso,repo,randomUUID);
    db.exec(`CREATE TRIGGER falla_vinculo BEFORE INSERT ON establecimientos_titularidad
      BEGIN SELECT RAISE(ABORT,'fixture'); END`);
    assert.throws(() => gestion.alta(s.token,datos));
    for (const tabla of ["establecimientos","establecimientos_titularidad","establecimientos_historial_estado"]) {
      assert.equal(db.prepare("SELECT count(*) AS n FROM " + tabla).get()?.n,0);
    }
    db.exec("DROP TRIGGER falla_vinculo");
    const ficha = gestion.alta(s.token,datos);
    assert.throws(() => db.prepare("INSERT INTO establecimientos_titularidad VALUES (?, ?, 'otro', 'test', ?, 1)")
      .run(ficha.establecimientoId,s.principal.usuarioId,s.principal.usuarioId));
    db.exec(`CREATE TRIGGER falla_estado BEFORE INSERT ON establecimientos_historial_estado
      WHEN NEW.nuevo='publicado' BEGIN SELECT RAISE(ABORT,'fixture'); END`);
    const publicar = () => gestion.transicion(sAdmin.token,ficha.establecimientoId,{
      estadoEsperado:"borrador",estadoPublicacion:"publicado",
    });
    assert.throws(publicar);
    assert.equal(gestion.revision(ficha.establecimientoId).estadoPublicacion,"borrador");
    db.exec("DROP TRIGGER falla_estado");
    // Intercalación determinista equivalente a una petición cuyo cuerpo aún estaba pendiente.
    assert.equal(gestion.autorizar(s.token,"edicion"),s.principal.usuarioId);
    acceso.cerrar(s.token);
    assert.throws(() => gestion.editar(s.token,ficha.establecimientoId,{ nombrePublico:"No aplicado" }),
      { estado:401 } satisfies Partial<ErrorGestion>);
    assert.equal(gestion.autorizar(sAdmin.token,"publicar"),sAdmin.principal.usuarioId);
    db.prepare("DELETE FROM usuarios_rol WHERE cuenta_id=?").run(sAdmin.principal.usuarioId);
    assert.throws(publicar,{ estado:403 } satisfies Partial<ErrorGestion>);
    db.prepare("INSERT INTO usuarios_rol VALUES (?, 'administrador')").run(sAdmin.principal.usuarioId);
    db.prepare("DELETE FROM usuarios_rol WHERE cuenta_id=?").run(s.principal.usuarioId);
    assert.throws(publicar,{ estado:409 } satisfies Partial<ErrorGestion>);
    assert.equal(gestion.revision(ficha.establecimientoId).nombrePublico,datos.nombrePublico);
  } finally { db.close(); }
});

test("HTTPS real: alta, edición, revisión, publicación, contacto revocado, retirada y 404", async t => {
  const dir = temporal(t);
  const ruta = join(dir,"piloto.sqlite"), clave = join(dir,"key.pem"), cert = join(dir,"cert.pem");
  const config = join(dir,"openssl.cnf");
  writeFileSync(config, "[req]\ndistinguished_name = dn\n[dn]\n");
  assert.equal(spawnSync("openssl",["req","-config",config,"-x509","-newkey","rsa:2048","-nodes","-days","1",
    "-subj","/CN=127.0.0.1","-addext","subjectAltName=IP:127.0.0.1","-keyout",clave,"-out",cert],
  { stdio:"ignore",windowsHide:true }).status,0);
  const reserva = createServer().listen(0,"127.0.0.1");
  await once(reserva,"listening");
  const addr = reserva.address();
  if (!addr || typeof addr === "string") throw new Error("Puerto ausente");
  const port = addr.port;
  await new Promise<void>(ok => reserva.close(() => ok()));
  const origen = "https://127.0.0.1:" + port;
  const ca = readFileSync(cert);
  const app = fileURLToPath(new URL("../../src/main.js",import.meta.url));
  const env = { ...process.env, URBANPULSE_USUARIOS_SQLITE:ruta, URBANPULSE_USUARIOS_DOCS:"1",
    URBANPULSE_USUARIOS_ORIGEN:origen, URBANPULSE_USUARIOS_TLS_CLAVE:clave,
    URBANPULSE_USUARIOS_TLS_CERT:cert, URBANPULSE_USUARIOS_PUERTO:String(port) };
  delete (env as NodeJS.ProcessEnv).URBANPULSE_USUARIOS_REGISTRO;
  const cuentas = [credenciales("a"),credenciales("b"),credenciales("admin")];
  cuentas.forEach(({ correo,contrasena },i) => {
    const p = spawnSync(process.execPath,[app,"--aprovisionar",i===2?"administrador":"propietario",correo],
      { env,input:contrasena,encoding:"utf8",windowsHide:true });
    assert.equal(p.status,0);
    assert.equal(p.stdout.trim(),"Cuenta aprovisionada.");
  });
  const proceso = spawn(process.execPath,[app],{ env,windowsHide:true,stdio:["ignore","pipe","pipe"] });
  const salida = once(proceso,"exit");
  let listo = false;
  proceso.stdout.setEncoding("utf8").on("data", s => { if (s.includes(origen)) listo = true; });
  proceso.stderr.resume();
  const enviar = (method: string,path: string,cookie?: string,body?: unknown,
    origin = origen, tipo = "application/json") =>
    new Promise<{ status: number | undefined; headers: import("node:http").IncomingHttpHeaders; data: string }>((ok,fail) => {
      const req = request(origen+path,{ method,ca,agent:false,headers:{
        ...(cookie ? {Cookie:cookie} : {}), ...(origin ? {Origin:origin} : {}),
        ...(body!==undefined ? {"Content-Type":tipo} : {}),
      } },res => {
        let data="";
        res.setEncoding("utf8").on("data",s=>{data+=s});
        res.on("end",()=>ok({status:res.statusCode,headers:res.headers,data}));
        res.on("error",fail);
      });
      req.on("error",fail);
      req.setTimeout(8000,()=>req.destroy(new Error("Plazo HTTPS")));
      req.end(body===undefined?undefined:JSON.stringify(body));
    });
  try {
    for (let i=0;i<120&&!listo&&proceso.exitCode===null;i++) await esperar(50);
    assert.ok(listo,"Servidor HTTPS disponible");
    const publica="/api/v1/establecimientos", propia="/api/v1/propietario/establecimientos", admin="/api/v1/admin/establecimientos";
    const inicio="/api/v1/usuarios/sesion";
    const cookies = [];
    for (const cuenta of cuentas) {
      const login=await enviar("POST",inicio,undefined,cuenta);
      assert.equal(login.status,200);
      const cookie=login.headers["set-cookie"]?.[0] ?? "";
      assert.ok(cookie.includes("; Secure; HttpOnly; SameSite=Lax;"));
      cookies.push(cookie.split(";")[0]);
    }
    const [a,b,administrador]=cookies;
    assert.equal((await enviar("POST","/api/v1/usuarios/registro",undefined,cuentas[0])).status,404);
    assert.equal((await enviar("GET","/api/v1/demo/establecimientos")).status,404);
    assert.equal((await enviar("GET","/api/v1/solicitudes-evento")).status,404);
    assert.equal((await enviar("GET",propia+"/?x=1")).status,401);
    assert.equal((await enviar("GET",propia+"/?x=1",administrador)).status,403);
    assert.equal((await enviar("GET",admin,a)).status,403);
    assert.equal((await enviar("POST",propia,a,datos,"https://ajeno.example.test")).status,403);
    assert.equal((await enviar("POST",propia,a,datos,"")).status,403);
    assert.equal((await enviar("POST",propia,a,datos,origen,"text/plain")).status,415);
    assert.equal((await enviar("POST",propia,a,{...datos,descripcionPublica:"x".repeat(65536)})).status,413);
    assert.equal((await enviar("POST",propia,a,{...datos,titularId:"otro"})).status,400);
    assert.equal((await enviar("POST",propia,a,{...datos,ubicacion:{...datos.ubicacion,coordenadas:{latitud:1}}})).status,400);
    assert.equal((await enviar("POST",propia,a,{...datos,contactoWhatsApp:{numero:"https://example.test",autorizarPublicacion:true}})).status,400);

    const alta=await enviar("POST",propia,a,datos);
    assert.equal(alta.status,201);
    assert.equal(alta.headers["cache-control"],"no-store");
    const id=JSON.parse(alta.data).establecimientoId;
    assert.equal(alta.headers.location,propia+"/"+id);
    assert.deepEqual(JSON.parse(alta.data).contactoWhatsApp,{numero:"+51900000001",autorizarPublicacion:true});
    const ajeno=await enviar("PATCH",propia+"/"+id,b,{categoria:"recreo"});
    const ausente=await enviar("GET",propia+"/ausente",b);
    assert.equal(ajeno.status,404);
    assert.equal(ajeno.data,ausente.data);
    const listaB=JSON.parse((await enviar("GET",propia,b)).data);
    assert.deepEqual(listaB.establecimientos,[]);
    const vacio=await enviar("GET",publica+"/"+id);
    assert.equal(vacio.status,404);
    assert.deepEqual(JSON.parse((await enviar("GET",publica)).data).establecimientos,[]);
    assert.equal((await enviar("PATCH",propia+"/"+id,a,{categoria:"recreo"})).status,400);
    assert.equal((await enviar("PATCH",propia+"/"+id,a,{descripcionPublica:"Ficha informativa"})).status,200);

    const revision=await enviar("GET",admin+"/"+id,administrador);
    assert.equal(revision.status,200);
    assert.equal(JSON.parse(revision.data).titularidadAcreditada,true);
    assert.equal(Object.hasOwn(JSON.parse(revision.data),"contactoWhatsApp"),false);
    assert.equal((await enviar("GET",admin,administrador)).status,200);
    const estado=admin+"/"+id+"/estado-publicacion";
    const cambio={ estadoEsperado:"borrador",estadoPublicacion:"publicado" };
    const carrera=await Promise.all([enviar("PATCH",estado,administrador,cambio),enviar("PATCH",estado,administrador,cambio)]);
    assert.deepEqual(carrera.map(r=>r.status).sort(),[200,409]);
    const publicado=await enviar("GET",publica+"/"+id);
    assert.equal(publicado.status,200);
    const ficha=JSON.parse(publicado.data).establecimiento;
    assert.equal(ficha.enlaceWhatsApp,"https://wa.me/51900000001");
    assert.deepEqual(ficha.recursos,[]);
    const catalogo=await enviar("GET",publica+"?q=%C3%A1lamo&ubicacion=jir%C3%B3n&categoria=cancha&distrito=ayacucho&limite=1");
    assert.equal(catalogo.status,200);
    assert.equal(JSON.parse(catalogo.data).establecimientos[0].establecimientoId,id);
    assert.deepEqual(JSON.parse((await enviar("GET",publica+"?desplazamiento=1")).data).establecimientos,[]);
    assert.equal((await enviar("GET",publica+"?limite=0")).status,400);
    // D-12 (ADM01): en la ficha publicada el nombre es editable; la dirección sigue bloqueada y la mezcla con la
    // revocación del contacto se rechaza completa.
    assert.equal((await enviar("PATCH",propia+"/"+id,a,{contactoWhatsApp:null,ubicacion:{direccionCivil:"Jr. Otro 1"}})).status,409);
    assert.equal((await enviar("PATCH",propia+"/"+id,a,{contactoWhatsApp:{numero:"+51900000002",autorizarPublicacion:false}})).status,409);
    const revocacion=await enviar("PATCH",propia+"/"+id,a,{contactoWhatsApp:null});
    assert.equal(revocacion.status,200);
    assert.equal(JSON.parse(revocacion.data).estadoPublicacion,"publicado");
    assert.equal(Object.hasOwn(JSON.parse(revocacion.data),"contactoWhatsApp"),false);
    assert.equal((await enviar("PATCH",propia+"/"+id,a,{contactoWhatsApp:null})).status,200);
    assert.equal(Object.hasOwn(JSON.parse((await enviar("GET",publica+"/"+id)).data).establecimiento,"enlaceWhatsApp"),false);
    const retirar={estadoEsperado:"publicado",estadoPublicacion:"retirado"};
    assert.equal((await enviar("PATCH",estado,administrador,retirar)).status,400);
    assert.equal((await enviar("PATCH",estado,administrador,{...retirar,motivo:"Fin de la oferta"})).status,200);
    assert.equal((await enviar("PATCH",propia+"/"+id,a,{contactoWhatsApp:null})).status,409);
    assert.deepEqual(JSON.parse((await enviar("GET",publica+"?limite=1")).data).establecimientos,[]);
    const retirada=await enviar("GET",publica+"/"+id);
    assert.equal(retirada.status,404);
    assert.equal(retirada.data,vacio.data);
    assert.equal(JSON.parse((await enviar("GET",propia+"/"+id,a)).data).estadoPublicacion,"retirado");
    assert.equal((await enviar("GET",inicio,a)).status,200);
    assert.equal((await enviar("DELETE",inicio,a)).status,204);
    assert.equal((await enviar("GET",propia,a)).status,401);

    const historial = new DatabaseSync(ruta,{readOnly:true});
    try {
      assert.equal(historial.prepare("SELECT count(*) AS n FROM establecimientos_historial_estado").get()?.n,3);
      assert.equal(historial.prepare("SELECT count(*) AS n FROM establecimientos_historial_contacto").get()?.n,2);
    } finally { historial.close(); }
    const documento=await enviar("GET","/openapi.json");
    const api=JSON.parse(documento.data);
    assert.equal(documento.status,200);
    assert.equal((await enviar("GET","/docs")).status,200);
    const operacionesM02 = Object.values(api.paths as Record<string, Record<string, { tags?: string[] }>>)
      .flatMap(ruta => Object.values(ruta)).filter(operacion => operacion.tags?.includes("Establecimientos"));
    assert.equal(operacionesM02.length, 10);
    assert.ok(api.paths[propia].post.responses[201].headers.Location);
    assert.equal(api.paths[publica+"/{establecimientoId}"].get.responses[404].content["application/json"].example.error,
      JSON.parse(retirada.data).error);
    assert.match(api.components.schemas.M02Edicion.description, /contactoWhatsApp/);
    assert.equal(Object.hasOwn(api.paths,"/api/v1/usuarios/registro"),false);
    const playwright = process.env.URBANPULSE_M02_PLAYWRIGHT;
    if (playwright) {
      const { chromium } = createRequire(import.meta.url)(playwright);
      const llave = new X509Certificate(ca).publicKey.export({ format:"der",type:"spki" });
      const pin = createHash("sha256").update(llave).digest("base64");
      const browser = await chromium.launch({ executablePath:process.env.URBANPULSE_M02_CHROME, headless:true,
        args:["--ignore-certificate-errors-spki-list=" + pin] });
      try {
        const page = await browser.newPage();
        await page.goto(origen + "/docs");
        assert.equal(await page.evaluate("window.isSecureContext"),true);
        const op = page.locator('[id$="-catalogoEstablecimientos"]');
        await op.locator("button.opblock-summary-control").click();
        await op.locator("button.try-out__btn").click();
        const respuesta = page.waitForResponse((r: { url(): string }) => new URL(r.url()).pathname === publica);
        await op.locator("button.execute").click();
        assert.equal((await respuesta).status(),200);
        const codigo = op.locator(".live-responses-table tbody td.response-col_status");
        assert.match(await codigo.innerText(),/^200/);
        t.diagnostic("Swagger UI en Chromium ejecutó catálogo M02 sobre HTTPS y observó 200.");
      } finally { await browser.close(); }
    }
    const evidencia=process.env.URBANPULSE_M02_EVIDENCIA;
    if (evidencia) writeFileSync(join(evidencia,"openapi-m02-https.json"),documento.data);
  } finally {
    if (proceso.exitCode === null) proceso.kill();
    await salida;
  }
});
