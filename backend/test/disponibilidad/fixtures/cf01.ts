import { randomBytes, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { GestionOcupacionCf01 } from "../../../src/disponibilidad/aplicacion/gestion-ocupacion-cf01.js";
import { AutoridadCf01 } from "../../../src/disponibilidad/infraestructura/autoridad-cf01.js";
import { AutoridadPilotoM04 } from "../../../src/disponibilidad/infraestructura/autoridad-piloto-m04.js";
import { huellaJson } from "../../../src/disponibilidad/infraestructura/identidad-base-disponibilidad.js";
import { RepositorioOcupacionCf01 } from "../../../src/disponibilidad/infraestructura/repositorio-ocupacion-cf01.js";
import { canonizarPropuestaEspacial } from "../../../src/recursos/aplicacion/configuracion-cf01.js";
import { RepositorioEspacioCf01 } from "../../../src/recursos/infraestructura/repositorio-espacio-cf01.js";
import { GestionEstablecimientos } from "../../../src/establecimientos/aplicacion/gestion-https.js";
import { RepositorioEstablecimientosHttps } from "../../../src/establecimientos/infraestructura/repositorio-establecimientos-https.js";
import { AccesoUsuarios } from "../../../src/usuarios/aplicacion/acceso-usuarios.js";
import { RepositorioAccesoSql } from "../../../src/usuarios/infraestructura/repositorio-acceso-sql.js";
import { SecretosUsuarios } from "../../../src/usuarios/infraestructura/secretos-acceso.js";
import { periodoOperativo } from "../../../src/disponibilidad/dominio/periodo-operativo-cf01.js";

export const hoy = Date.parse("2033-01-01T12:00:00Z");
export const operador = "operador-temporal";
export const politica = () => ({ entorno: "temporal-cf01", revisionOperativa: "revision-uno",
  operadores: [{ principal: operador, referencia: "registro-sintetico-operador" }] });

export function componerCf01(db: DatabaseSync, reloj = () => hoy) {
  const m04 = new AutoridadPilotoM04(db, "composicion-temporal-cf01", politica, reloj);
  const autoridad = new AutoridadCf01(db, m04, politica, reloj);
  const acceso = new AccesoUsuarios(new RepositorioAccesoSql(db), new SecretosUsuarios(), randomUUID, reloj, 3_600_000);
  const establecimientos = new RepositorioEstablecimientosHttps(db);
  const espacio = new RepositorioEspacioCf01(db);
  const ocupaciones = new RepositorioOcupacionCf01(db);
  const gestion = new GestionOcupacionCf01(acceso, establecimientos, espacio, ocupaciones,
    (id, alcance, ahora) => autoridad.autoriza(id, alcance, ahora), randomUUID, reloj);
  return { m04, autoridad, acceso, establecimientos, espacio, ocupaciones, gestion };
}

export const propuesta = {
  revisionEsperada: null, vigenciaDesde: "2033-01-02T00:00:00", altasUnidades: ["a", "b", "d"],
  asignaciones: [{ recursoId: "A", unidades: ["a"] }, { recursoId: "B", unidades: ["b"] },
    { recursoId: "C", unidades: ["a", "b"] }, { recursoId: "D", unidades: ["d"] }],
};

export function evidencia(instancia: string, establecimientoId: string) {
  return { instancia, establecimientoId, entorno: politica().entorno,
    desde: propuesta.vigenciaDesde, hasta: "2033-02-01T00:00:00", zona: "America/Lima", venceEn: hoy + 700_000,
    revisionEspacial: 1, aislamientoFisico: "plano-sintetico", conciliacionHistorica: "inventario-historico-temporal",
    huellaPropuesta: huellaJson(canonizarPropuestaEspacial(propuesta)),
    fuentes: ["presencial", "telefono", "whatsapp", "otro"].map(canal => ({ canal, estado: "conciliada", evidencia: "ensayo-" + canal })),
  };
}

export async function prepararCf01(db: DatabaseSync, reloj = () => hoy) {
  const servicios = componerCf01(db, reloj);
  const cuenta = { correo: "titular-cf01@example.test", contrasena: randomBytes(24).toString("base64url") };
  await servicios.acceso.aprovisionar(cuenta, "propietario", "ensayo");
  const sesion = (await servicios.acceso.iniciar(cuenta))!;
  const id = new GestionEstablecimientos(servicios.acceso, servicios.establecimientos, randomUUID, reloj)
    .alta(sesion.token, { nombrePublico: "Cancha CF01 temporal", categoria: "cancha",
      ubicacion: { distrito: "ayacucho", direccionCivil: "Fixture de pruebas" } }).establecimientoId;
  for (const recurso of ["A", "B", "C", "D"]) {
    db.prepare("INSERT INTO recursos (id,establecimiento_id,nombre,modalidad,activo) VALUES (?,?,?,?,1)")
      .run(recurso, id, recurso, "gras_sintetico");
  }
  return { ...servicios, id, token: sesion.token, evidencia: evidencia(servicios.m04.identidad().instancia, id) };
}

export function altaPrueba(recursoId: string, desde = "2033-01-02T09:20:00", hasta = "2033-01-02T10:20:00") {
  return { tipo: "restriccion", categoria: "limpieza", recursoId, revisionEspacialEsperada: 1,
    periodo: periodoOperativo(desde, hasta, "America/Lima")! } as const;
}
