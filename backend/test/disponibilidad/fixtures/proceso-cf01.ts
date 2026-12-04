import { DatabaseSync } from "node:sqlite";
import { ErrorCf01 } from "../../../src/disponibilidad/aplicacion/gestion-ocupacion-cf01.js";
import { ContencionCf01 } from "../../../src/disponibilidad/aplicacion/puerto-ocupacion-cf01.js";
import { altaPrueba, componerCf01 } from "./cf01.js";

const db = new DatabaseSync(process.argv[2], { timeout: Number(process.argv[3]), enableForeignKeyConstraints: true });
const { gestion } = componerCf01(db);
process.send!("preparado");
process.once("message", (m: { id: string; token: string; clave: string; recurso: string; desde: string; hasta: string }) => {
  try {
    const resultado = gestion.alta(m.token, m.id, m.clave, altaPrueba(m.recurso, m.desde, m.hasta));
    process.send!({ estado: resultado.estado, dato: resultado.dato });
  } catch (error) {
    if (error instanceof ErrorCf01) process.send!({ estado: error.estado, codigo: error.codigo });
    else if (error instanceof ContencionCf01) process.send!({ estado: 503, codigo: "contencion_temporal" });
    else process.send!({ estado: 503, codigo: "tecnico", sqlite: (error as { errcode?: number }).errcode });
  } finally {
    db.close();
    process.disconnect();
  }
});
