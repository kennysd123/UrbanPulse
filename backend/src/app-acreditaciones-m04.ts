import { readFileSync, realpathSync, statSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { AutoridadPilotoM04 } from "./disponibilidad/infraestructura/autoridad-piloto-m04.js";
import { huellaComposicionPiloto, leerPoliticaPiloto, principalOperativo } from "./disponibilidad/infraestructura/politica-operativa-piloto.js";

function ejecutar(): void {
  const [, , accion, argumento, motivo, ...extra] = process.argv;
  if (extra.length || !(
    (accion === "emitir" && argumento && !motivo) ||
    (accion === "consultar" && !motivo) ||
    (accion === "revocar" && argumento && motivo)
  )) throw new Error("Operación inválida");
  const ruta = process.env.URBANPULSE_USUARIOS_SQLITE;
  if (!ruta || !isAbsolute(ruta)) throw new Error("Ruta inválida");
  const base = realpathSync(ruta);
  if (base !== resolve(ruta) || !statSync(base).isFile()) throw new Error("Base redirigida");
  const principal = principalOperativo();
  const politica = () => leerPoliticaPiloto(base);
  if (!politica().operadores.some(o => o.principal === principal)) throw new Error("Operador no autorizado");
  const db = new DatabaseSync(base, { timeout: 1000, readOnly: accion === "consultar", enableForeignKeyConstraints: true });
  try {
    const autoridad = new AutoridadPilotoM04(db, huellaComposicionPiloto(), politica);
    autoridad.identidad();
    if (accion === "consultar") console.info(JSON.stringify(autoridad.consultar(principal, argumento)));
    if (accion === "emitir") {
      const archivo = readFileSync(argumento);
      if (archivo.length > 64 * 1024) throw new Error("Manifiesto excedido");
      const id = autoridad.emitir(principal, JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(archivo)));
      console.info(JSON.stringify({ id }));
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
