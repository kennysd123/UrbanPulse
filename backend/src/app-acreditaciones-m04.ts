import { readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { AutoridadPilotoM04 } from "./disponibilidad/infraestructura/autoridad-piloto-m04.js";
import { AutoridadCf01 } from "./disponibilidad/infraestructura/autoridad-cf01.js";
import { canonizarPropuestaEspacial } from "./recursos/aplicacion/configuracion-cf01.js";
import { propuestaCf01 } from "./disponibilidad/presentacion/dto-cf01.js";
import { huellaJson } from "./disponibilidad/infraestructura/identidad-base-disponibilidad.js";
import { huellaComposicionPiloto, leerPoliticaPiloto, principalOperativo } from "./disponibilidad/infraestructura/politica-operativa-piloto.js";

function ejecutar(): void {
  const [, , accion, argumento, motivo, ...extra] = process.argv;
  const leer = (ruta: string): unknown => {
    if (statSync(ruta).size > 64 * 1024) throw new Error("Manifiesto excedido");
    const archivo = readFileSync(ruta);
    if (archivo.length > 64 * 1024) throw new Error("Manifiesto excedido");
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(archivo));
  };
  if (extra.length || !(
    (accion === "emitir" && argumento && !motivo) ||
    (accion === "emitir-instancia" && argumento && !motivo) ||
    (accion === "emitir-cf01" && argumento && !motivo) ||
    (accion === "huella-propuesta-cf01" && argumento && !motivo) ||
    (accion === "consultar" && !motivo) ||
    ((accion === "revocar" || accion === "revocar-cf01" || accion === "revocar-instancia") && argumento && motivo)
  )) throw new Error("Operación inválida");
  const ruta = process.env.URBANPULSE_USUARIOS_SQLITE;
  if (!ruta || !isAbsolute(ruta)) throw new Error("Ruta inválida");
  const base = realpathSync(ruta);
  if (base !== resolve(ruta) || !statSync(base).isFile()) throw new Error("Base redirigida");
  const principal = principalOperativo();
  const politica = () => leerPoliticaPiloto(base);
  if (!politica().operadores.some(o => o.principal === principal)) throw new Error("Operador no autorizado");
  const db = new DatabaseSync(base, { timeout: 1000,
    readOnly: accion === "consultar" || accion === "huella-propuesta-cf01", enableForeignKeyConstraints: true });
  try {
    const autoridad = new AutoridadPilotoM04(db, huellaComposicionPiloto(), politica);
    autoridad.identidad();
    const cf01 = new AutoridadCf01(db, autoridad, politica);
    if (accion === "huella-propuesta-cf01") console.info(huellaJson(canonizarPropuestaEspacial(propuestaCf01(leer(argumento)))));
    if (accion === "emitir-cf01") console.info(JSON.stringify({ id: cf01.emitir(principal, leer(argumento)) }));
    if (accion === "revocar-cf01") {
      cf01.revocar(principal, argumento, motivo);
      console.info(JSON.stringify({ id: argumento, estado: "revocada" }));
    }
    if (accion === "consultar") console.info(JSON.stringify(autoridad.consultar(principal, argumento)));
    if (accion === "emitir") {
      const id = autoridad.emitir(principal, leer(argumento));
      console.info(JSON.stringify({ id }));
    }
    // D-05 (ADM01): acreditación técnica de ámbito de instancia, solo por el operador inscrito.
    if (accion === "emitir-instancia") console.info(JSON.stringify({ id: autoridad.emitirInstancia(principal, leer(argumento)) }));
    if (accion === "revocar-instancia") {
      autoridad.revocarInstancia(principal, argumento, motivo);
      console.info(JSON.stringify({ id: argumento, estado: "revocada" }));
    }
    if (accion === "revocar") {
      autoridad.revocar(principal, argumento, motivo);
      console.info(JSON.stringify({ id: argumento, estado: "revocada" }));
    }
  } finally {
    db.close();
  }
}
try {
  ejecutar();
} catch {
  console.error("Operación de acreditación M04 denegada o inválida.");
  process.exitCode = 1;
}
