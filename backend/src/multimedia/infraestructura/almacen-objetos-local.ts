import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { ErrorAlmacen, type AlmacenObjetos } from "../aplicacion/puertos.js";

const PATRON_CLAVE = /^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_.-]+)*$/;

/**
 * Almacenamiento local persistente para desarrollo y pruebas (ADM01-E): un archivo por clave bajo un directorio
 * absoluto fuera del repositorio. Escritura atómica (temporal + renombrado); las claves se validan y nunca salen del
 * directorio raíz. Sobrevive al reinicio del proceso.
 */
export class AlmacenObjetosLocal implements AlmacenObjetos {
  readonly proveedor = "local" as const;
  private readonly raiz: string;

  constructor(directorio: string) {
    if (!isAbsolute(directorio)) throw new ErrorAlmacen("configuracion", "el directorio local debe ser absoluto");
    this.raiz = resolve(directorio);
  }

  private ruta(clave: string): string {
    if (!PATRON_CLAVE.test(clave) || clave.split("/").some(p => p === "." || p === "..")) {
      throw new ErrorAlmacen("configuracion", "clave inválida");
    }
    const ruta = resolve(join(this.raiz, ...clave.split("/")));
    const rel = relative(this.raiz, ruta);
    if (!rel || rel.startsWith("..") || isAbsolute(rel) || rel.split(sep).includes("..")) {
      throw new ErrorAlmacen("configuracion", "clave fuera del directorio");
    }
    return ruta;
  }

  async guardar(clave: string, datos: Buffer): Promise<void> {
    const destino = this.ruta(clave);
    const temporal = `${destino}.${randomUUID()}.tmp`;
    try {
      await mkdir(resolve(destino, ".."), { recursive: true });
      await writeFile(temporal, datos, { flag: "wx", mode: 0o600 });
      await rename(temporal, destino);
    } catch {
      await rm(temporal, { force: true }).catch(() => {});
      throw new ErrorAlmacen("no-disponible", "escritura local");
    }
  }

  async leer(clave: string): Promise<Buffer | undefined> {
    try {
      return await readFile(this.ruta(clave));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return undefined;
      throw new ErrorAlmacen("no-disponible", "lectura local");
    }
  }

  async eliminar(clave: string): Promise<void> {
    try {
      await rm(this.ruta(clave), { force: true });
    } catch {
      throw new ErrorAlmacen("no-disponible", "eliminación local");
    }
  }
}
