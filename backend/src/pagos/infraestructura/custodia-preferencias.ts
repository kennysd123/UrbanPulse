import type { DatabaseSync } from "node:sqlite";
import type { Escritura } from "../aplicacion/obligacion-inicio-gras.js";
import { exigir } from "../aplicacion/preferencias.js";
import type { AlmacenAutorizaciones, AutorizacionPendiente } from "../aplicacion/vinculos-preferencias.js";
import { abrir, aleatorioOpaco, sellar, type BovedaSecretos, type ClaseSecreto,
  type ClavesCustodia } from "./seguridad-preferencias.js";

const asociado = (ref: string, clase: string) => `m08_mp_custodia|${ref}|${clase}`;
const LIMITE_SECRETO_BYTES = 16_000;

// Custodia OAuth durable sobre m08_mp_custodia. Bóveda y almacén comparten conexión: cuando se
// invocan dentro de una escritura del coordinador participan en ella; fuera de ella se confirman
// solas. Ningún método devuelve ni registra texto secreto salvo leer.
export class CustodiaOAuthSql implements BovedaSecretos, AlmacenAutorizaciones {
  constructor(private readonly db: DatabaseSync, private readonly resolver: (s: object, escritura: boolean) => DatabaseSync,
    private readonly claves: ClavesCustodia, private readonly reloj: () => number) {}

  private escritura(scope: Escritura) {
    exigir(this.resolver(scope, true) === this.db && this.db.isTransaction);
    return this.db;
  }

  guardar(valor: string, clase: ClaseSecreto = "credencial"): string {
    exigir(typeof valor === "string" && valor.length > 0 && Buffer.byteLength(valor, "utf8") <= LIMITE_SECRETO_BYTES &&
      (clase === "verificador" || clase === "credencial"));
    const ref = aleatorioOpaco(24);
    const s = sellar(this.claves, asociado(ref, clase), valor);
    this.db.prepare(`INSERT INTO m08_mp_custodia (ref, clase, clave_version, nonce, cifrado, creado)
      VALUES (?,?,?,?,?,?)`).run(ref, clase, s.version, s.nonce, s.cifrado, this.reloj());
    return ref;
  }

  // Un texto alterado, una fila ajena o una clave retirada fallan con custodia_ilegible.
  leer(ref: string): string | null {
    const f = this.db.prepare(`SELECT clase, clave_version, nonce, cifrado FROM m08_mp_custodia
      WHERE ref=? AND descartado IS NULL`).get(ref);
    if (!f) return null;
    return abrir(this.claves, asociado(ref, String(f.clase)), { version: Number(f.clave_version),
      nonce: Buffer.from(f.nonce as Uint8Array), cifrado: Buffer.from(f.cifrado as Uint8Array) });
  }

  descartar(ref: string): void {
    this.db.prepare(`UPDATE m08_mp_custodia SET descartado=max(?,creado), nonce=NULL, cifrado=NULL
      WHERE ref=? AND descartado IS NULL`).run(this.reloj(), ref);
  }

  emitir(scope: Escritura, a: AutorizacionPendiente): void {
    const db = this.escritura(scope);
    exigir(a.proposito === "vinculo-mp" && /^[0-9a-f]{64}$/.test(a.estadoHash));
    exigir(db.prepare(`UPDATE m08_mp_custodia SET estado_hash=?, actor_id=?, receptor_id=?, propietario_id=?, app=?,
      redirect_uri=?, vence=? WHERE ref=? AND clase='verificador' AND estado_hash IS NULL AND descartado IS NULL`)
      .run(a.estadoHash, a.actor, a.receptor, a.propietario, a.app, a.redirectUri, a.vence, a.verificadorRef)
      .changes === 1);
  }

  // Lectura y marca en la misma escritura IMMEDIATE: el segundo consumidor ve consumido y recibe null.
  consumir(scope: Escritura, estadoHash: string, ahora: number): AutorizacionPendiente | null {
    const db = this.escritura(scope);
    if (!/^[0-9a-f]{64}$/.test(estadoHash)) return null;
    const f = db.prepare(`SELECT ref, actor_id, receptor_id, propietario_id, app, redirect_uri, vence, creado
      FROM m08_mp_custodia WHERE estado_hash=? AND clase='verificador' AND consumido IS NULL
      AND descartado IS NULL`).get(estadoHash);
    if (!f) return null;
    if (db.prepare(`UPDATE m08_mp_custodia SET consumido=max(?,creado) WHERE ref=? AND consumido IS NULL
      AND descartado IS NULL`).run(ahora, f.ref).changes !== 1) return null;
    return { estadoHash, actor: String(f.actor_id), receptor: String(f.receptor_id),
      propietario: String(f.propietario_id), app: String(f.app), redirectUri: String(f.redirect_uri),
      verificadorRef: String(f.ref), vence: Number(f.vence), proposito: "vinculo-mp" };
  }

  // Recuperación tras reinicios o caídas: descarta verifiers consumidos, vencidos o huérfanos y
  // credenciales que ya no respaldan un vínculo vigente. La gracia protege operaciones en vuelo.
  depurar(scope: Escritura, ahora: number, graciaMs: number, limite = 200): Readonly<{ verificadores: number;
      credenciales: number }> {
    const db = this.escritura(scope);
    exigir(Number.isSafeInteger(graciaMs) && graciaMs >= 0 && Number.isSafeInteger(limite) && limite > 0);
    const corte = ahora - graciaMs;
    const verificadores = db.prepare(`SELECT ref FROM m08_mp_custodia WHERE clase='verificador' AND descartado IS NULL
      AND ((consumido IS NOT NULL AND consumido<=?) OR (vence IS NOT NULL AND vence<=?)
        OR (estado_hash IS NULL AND creado<=?)) ORDER BY creado LIMIT ?`).all(corte, ahora, corte, limite);
    const credenciales = db.prepare(`SELECT ref FROM m08_mp_custodia c WHERE clase='credencial' AND descartado IS NULL
      AND creado<=? AND NOT EXISTS (SELECT 1 FROM m08_mp_vinculos v WHERE v.secreto_ref=c.ref
        AND v.estado IN ('activo','renovando','suspendido')) ORDER BY creado LIMIT ?`).all(corte, limite);
    const borrar = db.prepare(`UPDATE m08_mp_custodia SET descartado=max(?,creado), nonce=NULL, cifrado=NULL
      WHERE ref=? AND descartado IS NULL`);
    for (const f of [...verificadores, ...credenciales]) borrar.run(ahora, f.ref);
    return { verificadores: verificadores.length, credenciales: credenciales.length };
  }
}
