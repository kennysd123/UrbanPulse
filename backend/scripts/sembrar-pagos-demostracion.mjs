import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { abrirBaseHttps, MIGRACIONES_HTTPS_VIGENTES, respaldarAntesDeMigrar } from "../dist/urbanpulse/src/piloto/infraestructura/base-https.js";
import { AccesoUsuarios } from "../dist/urbanpulse/src/usuarios/aplicacion/acceso-usuarios.js";
import { RepositorioAccesoSql } from "../dist/urbanpulse/src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../dist/urbanpulse/src/usuarios/infraestructura/secretos-acceso.js";
import { AutoridadPilotoM04 } from "../dist/urbanpulse/src/disponibilidad/infraestructura/autoridad-piloto-m04.js";
import { huellaComposicionPiloto, principalOperativo } from "../dist/urbanpulse/src/disponibilidad/infraestructura/politica-operativa-piloto.js";
import { huellaJson } from "../dist/urbanpulse/src/disponibilidad/infraestructura/identidad-base-disponibilidad.js";
import { revisionTitularDe } from "../dist/urbanpulse/src/establecimientos/infraestructura/repositorio-politica-comercial-gras-sql.js";

const ruta = process.env.URBANPULSE_USUARIOS_SQLITE;
// UX02: decisión explícita del operador de la demostración (manifiesto OBS01). Por defecto se conserva `false`.
const incluirNuevosRecursos = process.argv.includes("--incluir-nuevos-recursos");
// D-09 (ADM01): copia consistente antes de migrar una base existente; nunca se restaura automáticamente.
const copia = respaldarAntesDeMigrar(ruta, MIGRACIONES_HTTPS_VIGENTES);
if (copia) console.log(JSON.stringify({ copiaPrevia: copia }));
const db = abrirBaseHttps(ruta, MIGRACIONES_HTTPS_VIGENTES);
try {
  const { instancia, entorno } = db.prepare("SELECT instancia, entorno FROM disponibilidad_instancia WHERE unica=1").get();
  const estId = "huamanga-demo";
  const recId = "cancha-demo";
  const ahoraMs = Date.now();
  const principal = principalOperativo();
  const politica = { entorno: "demostracion-m08", revisionOperativa: "datos-sinteticos-r2", operadores: [
    { principal, referencia: "equipamiento-y-datos-sinteticos-locales" },
  ] };
  const autoridad = new AutoridadPilotoM04(db, huellaComposicionPiloto(), () => politica);
  if (entorno !== null && entorno !== politica.entorno) throw new Error("Base de otro entorno");

  if (entorno === null) {
    if (db.prepare("SELECT 1 FROM usuarios_cuenta LIMIT 1").get()) throw new Error("Se requiere una base demo vacía");
    const repo = new RepositorioAccesoSql(db);
    const acceso = new AccesoUsuarios(repo, new SecretosUsuarios(), randomUUID, Date.now, 3_600_000);
    const propietario = { correo: "propietario@urbanpulse.test", contrasena: "DemoUrbanPulse2026!" };
    const cliente = { correo: "cliente@urbanpulse.test", contrasena: "DemoUrbanPulse2026!" };
    // D-10 (ADM01): cuenta administrativa sintética de la demostración, por el aprovisionamiento oficial del operador.
    const administrador = { correo: "administrador@urbanpulse.test", contrasena: "DemoUrbanPulse2026!" };
    if (!await acceso.aprovisionar(propietario, "propietario", principal)) throw new Error("Provisión demo fallida");
    if (!await acceso.aprovisionar(administrador, "administrador", principal)) throw new Error("Provisión demo fallida");
    await acceso.registrar(cliente);
    const propId = repo.buscarCredencial(propietario.correo).id;
    db.prepare(`INSERT INTO establecimientos (id, nombre, categoria, distrito, direccion, latitud, longitud, estado, numero, autoriza)
      VALUES (?, 'Complejo Deportivo Huamanga', 'cancha', 'ayacucho', 'Av. Independencia 240', -13.16, -74.22, 'publicado', NULL, 0)`).run(estId);
    db.prepare(`INSERT INTO establecimientos_titularidad (establecimiento_id, titular_id, referencia, origen, actor, fecha)
      VALUES (?, ?, ?, 'alta-https', ?, ?)`).run(estId, propId, estId, propId, ahoraMs);
    db.prepare(`INSERT INTO recursos (id, establecimiento_id, nombre, modalidad, activo) VALUES (?, ?, 'Cancha Principal', 'gras_sintetico', 1)`).run(recId, estId);

    const semana = JSON.stringify([1, 2, 3, 4, 5, 6, 7].map((d) => ({
      diaSemana: d,
      intervalos: [{ horaApertura: "06:00", horaCierre: "23:00", diaSiguiente: false }],
    })));
    db.prepare(`INSERT INTO disponibilidad_horarios (id, establecimiento_id, desde, semana, actor, registrada_en, antecedente)
      VALUES ('hor-e2e-1', ?, '2020-01-01', ?, ?, ?, NULL)`).run(estId, semana, propId, ahoraMs);
    db.prepare(`INSERT INTO disponibilidad_selector (establecimiento_id, revision) VALUES (?, 'hor-e2e-1')`).run(estId);
    db.prepare(`INSERT INTO cf01_unidades (id, establecimiento_id) VALUES ('unidad-e2e-1', ?)`).run(estId);
    const asignaciones = JSON.stringify([{ recursoId: recId, unidades: ["unidad-e2e-1"] }]);
    db.prepare(`INSERT INTO cf01_espacio (establecimiento_id, revision, desde, asignaciones, huella_propuesta, actor, registrada_en)
      VALUES (?, 1, ?, ?, ?, ?, ?)`).run(estId, ahoraMs - 86_400_000, asignaciones, huellaJson(asignaciones), propId, ahoraMs);

    const revTit = revisionTitularDe({ establecimiento_id: estId, titular_id: propId, referencia: estId, origen: "alta-https", actor: propId, fecha: ahoraMs });
    db.prepare(`INSERT INTO m02_a_politicas_gras (establecimiento_id, revision, desde_ms, hasta_ms, politica_json, actor_id, registrada_en_ms)
      VALUES (?, 1, ?, NULL, ?, ?, ?)`).run(estId, ahoraMs - 86_400_000, JSON.stringify({
        v: 1, revisionTitular: revTit, modalidadPago: "eleccion", adelanto: { tipo: "porcentaje_pb", valor: 3000 },
        franjas: [
          { tipo: "diurna", inicioHora: "06:00", finHora: "18:00", cruceMedianoche: false, tarifaCentimos: 8000 },
          { tipo: "nocturna", inicioHora: "18:00", finHora: "23:00", cruceMedianoche: false, tarifaCentimos: 10000 },
        ],
      }), propId, ahoraMs);
    db.prepare(`INSERT INTO m03_a_configuraciones_gras (recurso_id, revision, desde_ms, hasta_ms, especificos_json, actor_id, registrada_en_ms)
      VALUES (?, 1, ?, NULL, ?, ?, ?)`).run(recId, ahoraMs - 86_400_000, JSON.stringify({ v: 1, modalidadPago: null, adelanto: null, franjas: null }), propId, ahoraMs);

    // La malla de la cancha la obtiene M04 de su horario y configuración publicados.
  }
  writeFileSync(ruta + ".operadores-m04.json", JSON.stringify(politica), { mode: 0o600 });
  const id = autoridad.emitir(principal, {
    instancia, entorno: politica.entorno, establecimientoId: estId, incluirNuevosRecursos,
    venceEn: ahoraMs + 7 * 86_400_000, alcanceTemporal: "todo-el-ambito-afectado",
    alcanceEspacial: "todas-las-unidades", aislamiento: "archivo-sqlite-local",
    evidenciaImportaciones: "sin-importaciones", inventarioFuentes: "CF01, M04, M05, M08",
    fuentesExternas: [{ id: "reservas-confirmadas-comerciales", estado: "cubierta",
      evidencia: "consulta-de-reservas-confirmadas-en-la-misma-base" }],
  });
  const lectura = autoridad.consultar(principal, id);
  if (lectura.estado !== "vigente") throw new Error("OBS01 de la demostración no está vigente");
  // D-05 (ADM01): acreditación técnica de ámbito de instancia (7 días), emitida por el mismo operador. Cubre los
  // establecimientos sin acreditación propia cuya procedencia es verificable; la disponibilidad pública exige además
  // la declaración vigente de cada propietario.
  const instanciaId = autoridad.emitirInstancia(principal, {
    ambito: "instancia", instancia, entorno: politica.entorno, venceEn: ahoraMs + 7 * 86_400_000,
    alcanceTemporal: "todo-el-ambito-afectado", alcanceEspacial: "todas-las-unidades", aislamiento: "archivo-sqlite-local",
    evidenciaImportaciones: "sin-importaciones", inventarioFuentes: "CF01, M04, M05, M08",
    fuentesExternas: [{ id: "reservas-confirmadas-comerciales", estado: "cubierta",
      evidencia: "consulta-de-reservas-confirmadas-en-la-misma-base" }],
  });
  const instanciaLectura = autoridad.consultar(principal, instanciaId);
  if (instanciaLectura.estado !== "vigente") throw new Error("La acreditación de instancia no está vigente");
  console.log(JSON.stringify({ obs01: id, instancia: instanciaId, esquema: autoridad.identidad().esquema, estado: lectura.estado }));
} finally {
  db.close();
}
