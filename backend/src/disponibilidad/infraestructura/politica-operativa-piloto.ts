import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync, realpathSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { formaCerrada } from "../dominio/horarios-https.js";

export type PoliticaPiloto = Readonly<{
  entorno: string;
  revisionOperativa: string;
  operadores: readonly { principal: string; referencia: string }[];
}>;

export function textoOperativo(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 256
    && value.trim() === value && !/[\u0000-\u001f\u007f]/.test(value);
}

export function leerPoliticaPiloto(base: string): PoliticaPiloto {
  const archivo = resolve(base + ".operadores-m04.json");
  const canonica = realpathSync(archivo);
  const coincide = process.platform === "win32" ? canonica.toLowerCase() === archivo.toLowerCase() : canonica === archivo;
  const metadatos = statSync(canonica);
  if (!coincide || !metadatos.isFile() || metadatos.size > 64 * 1024) throw new Error("Política operativa inválida");
  const bytes = readFileSync(archivo);
  if (bytes.length > 64 * 1024) throw new Error("Política excedida");
  const dato: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  if (!formaCerrada(dato, ["entorno", "revisionOperativa", "operadores"])
    || !textoOperativo(dato.entorno) || !textoOperativo(dato.revisionOperativa) || !Array.isArray(dato.operadores)
    || !dato.operadores.length) throw new Error("Política inválida");
  const operadores: { principal: string; referencia: string }[] = [];
  for (const entrada of dato.operadores) {
    if (!formaCerrada(entrada, ["principal", "referencia"]) || !textoOperativo(entrada.principal)
      || !textoOperativo(entrada.referencia) || operadores.some(o => o.principal === entrada.principal)) {
      throw new Error("Operador inválido");
    }
    operadores.push({ principal: entrada.principal, referencia: entrada.referencia });
  }
  return { entorno: dato.entorno, revisionOperativa: dato.revisionOperativa, operadores };
}

export function principalOperativo(): string {
  if (process.platform === "win32") {
    const archivo = join("C:\\Windows", "System32", "whoami.exe");
    const salida = execFileSync(archivo, ["/user", "/fo", "csv", "/nh"], {
      encoding: "utf8", windowsHide: true, timeout: 3000,
    });
    const sid = /"(S-1-[0-9-]+)"\s*$/i.exec(salida)?.[1];
    if (!sid) throw new Error("No se pudo identificar el token operativo");
    return "sid:" + sid.toUpperCase();
  }
  const uid = process.geteuid?.();
  if (uid === undefined) throw new Error("No se pudo identificar el operador");
  return "uid:" + uid;
}

export function huellaComposicionPiloto(): string {
  const raiz = fileURLToPath(new URL("../../", import.meta.url));
  const hash = createHash("sha256");
  const visitar = (directorio: string, prefijo: string) => {
    for (const entrada of readdirSync(directorio, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)) {
      const ruta = join(directorio, entrada.name);
      const nombre = prefijo + entrada.name;
      if (entrada.isSymbolicLink()) throw new Error("Composición redirigida");
      if (entrada.isDirectory()) visitar(ruta, nombre + "/");
      else if (entrada.isFile() && nombre.endsWith(".js")) {
        hash.update(nombre + "\0");
        hash.update(createHash("sha256").update(readFileSync(ruta)).digest());
      }
    }
  };
  visitar(raiz, "");
  return hash.digest("hex");
}
