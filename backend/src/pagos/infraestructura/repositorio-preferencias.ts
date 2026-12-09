import type { DatabaseSync } from "node:sqlite";
import type { IdentidadA3 } from "../aplicacion/continuidad-gras.js";
import type { DiagnosticoProveedor } from "../aplicacion/diagnostico-proveedor.js";
import type { Corte, Escritura } from "../aplicacion/obligacion-inicio-gras.js";
import { exigir, type Aviso, type AvisoPendiente, type Observaciones, type Recurso, type RegistroPreferencias,
  type Sesion, type Vinculo } from "../aplicacion/preferencias.js";
import type { RegistroVinculos } from "../aplicacion/vinculos-preferencias.js";

const COLUMNAS_VINCULO = `receptor_id receptor, propietario_id propietario, version, app, vendedor,
  secreto_ref secretoRef, vence, estado, ambiente, clave_publica clavePublica`;

function vinculo(fila: Record<string, unknown> | undefined): (Vinculo & { estado: string }) | null {
  if (!fila) return null;
  return { receptor: String(fila.receptor), propietario: String(fila.propietario), version: Number(fila.version),
    app: String(fila.app), vendedor: String(fila.vendedor), secretoRef: String(fila.secretoRef),
    vence: Number(fila.vence), estado: String(fila.estado),
    ambiente: fila.ambiente === "identidad_sintetica" ? "identidad_sintetica" : "sandbox_explicito",
    clavePublica: typeof fila.clavePublica === "string" ? fila.clavePublica : null };
}

export class RegistroPreferenciasSql implements RegistroPreferencias, RegistroVinculos {
  constructor(private readonly db: DatabaseSync, private readonly resolver: (s: object, escritura: boolean) => DatabaseSync) {}

  private conexion(scope: Corte, escritura: boolean) {
    exigir(this.resolver(scope, escritura) === this.db && this.db.isTransaction);
    return this.db;
  }

  vincular(scope: Escritura, v: Omit<Vinculo, "version">, extra: Readonly<{ alcances: string; creado: number }>,
      anterior?: number): Vinculo {
    const db = this.conexion(scope, true);
    exigir(v.app && v.vendedor && v.secretoRef);
    // DH-MP-03: «identidad_sintetica» distingue live_mode ausente acreditado por identidad de false explícito.
    const ambiente = v.ambiente ?? "sandbox_explicito";
    exigir(ambiente === "sandbox_explicito" || ambiente === "identidad_sintetica");
    const clavePublica = v.clavePublica ?? null;
    if (anterior !== undefined) {
      exigir(db.prepare(`UPDATE m08_mp_vinculos SET estado='sustituido' WHERE receptor_id=? AND version=?
        AND estado='renovando' AND app=? AND vendedor=? AND propietario_id=?`)
        .run(v.receptor, anterior, v.app, v.vendedor, v.propietario).changes === 1);
    }
    const fila = db.prepare(`INSERT INTO m08_mp_vinculos
      (receptor_id,propietario_id,version,app,vendedor,ambiente,alcances,secreto_ref,vence,creado_en,estado,clave_publica)
      SELECT ?,?,coalesce(max(version),0)+1,?,?,?,?,?,?,?,'activo',? FROM m08_mp_vinculos
      WHERE receptor_id=? RETURNING version`).get(v.receptor, v.propietario, v.app, v.vendedor, ambiente, extra.alcances,
      v.secretoRef, v.vence, extra.creado, clavePublica, v.receptor);
    return { ...v, ambiente, clavePublica, version: Number(fila!.version) };
  }

  cambiar(scope: Escritura, v: Vinculo, estado: "activo" | "renovando" | "revocado" | "suspendido"): void {
    const db = this.conexion(scope, true);
    const origen = estado === "renovando" ? ["activo"] : estado === "suspendido" || estado === "activo" ? ["renovando"] :
      ["activo", "renovando", "suspendido"];
    exigir(db.prepare(`UPDATE m08_mp_vinculos SET estado=? WHERE receptor_id=? AND version=?
      AND estado IN (${origen.map(() => "?").join(",")})`).run(estado, v.receptor, v.version, ...origen).changes === 1);
  }

  vigente(corte: Corte, receptor: string) {
    return vinculo(this.conexion(corte, false).prepare(`SELECT ${COLUMNAS_VINCULO} FROM m08_mp_vinculos
      WHERE receptor_id=? AND estado IN ('activo','renovando','suspendido')`).get(receptor));
  }

  receptorDe(corte: Corte, propietario: string): string | null {
    const fila = this.conexion(corte, false).prepare(
      "SELECT receptor_id FROM m08_a_receptores WHERE propietario_id=?").get(propietario);
    return fila ? String(fila.receptor_id) : null;
  }

  asegurarReceptor(scope: Escritura, propietario: string, nuevo: string, ahora: number): string {
    const db = this.conexion(scope, true);
    exigir(propietario && nuevo);
    db.prepare(`INSERT INTO m08_a_receptores (receptor_id, propietario_id, emitido_en_ms) VALUES (?,?,?)
      ON CONFLICT DO NOTHING`).run(nuevo, propietario, ahora);
    const receptor = this.receptorDe(scope, propietario);
    exigir(receptor);
    return receptor;
  }

  porVencer(corte: Corte, hasta: number, limite: number): readonly Vinculo[] {
    return this.conexion(corte, false).prepare(`SELECT ${COLUMNAS_VINCULO} FROM m08_mp_vinculos
      WHERE estado='activo' AND vence<=? ORDER BY vence, receptor_id LIMIT ?`).all(hasta, limite).map(f => vinculo(f)!);
  }

  enRenovacion(corte: Corte, limite: number): readonly Vinculo[] {
    return this.conexion(corte, false).prepare(`SELECT ${COLUMNAS_VINCULO} FROM m08_mp_vinculos
      WHERE estado='renovando' ORDER BY receptor_id LIMIT ?`).all(limite).map(f => vinculo(f)!);
  }

  // Intentos con permiso consumido y resultado aún abierto, sin incidencia en su operación. El
  // horizonte posterior al vencimiento cubre pagos tardíos que deben conservarse para conciliación.
  inciertos(corte: Corte, ahora: number, horizonteMs: number, limite: number) {
    return this.conexion(corte, false).prepare(`SELECT c.intento_id intento, a.proceso_id procesoId,
      a.retencion_id retencionId, a.obligacion_id obligacionId, i.operacion_id operacionId
      FROM m08_mp_checkout c JOIN m08_c_intentos i USING(intento_id)
      JOIN m08_a_obligaciones a USING(obligacion_id,proceso_id)
      WHERE c.consumido=1 AND i.estado IN ('preparado','incierto','pendiente') AND c.vence+?>?
      AND NOT EXISTS (SELECT 1 FROM m08_c_intentos j JOIN m08_c_evidencias e USING(intento_id)
        WHERE j.operacion_id=i.operacion_id AND e.incidencia=1)
      ORDER BY c.desde, c.intento_id LIMIT ?`).all(horizonteMs, ahora, limite).map(f => ({ intento: String(f.intento),
      identidad: { procesoId: String(f.procesoId), retencionId: String(f.retencionId),
        obligacionId: String(f.obligacionId), operacionId: String(f.operacionId) } }));
  }

  activo(corte: Corte, receptor: string, ahora: number): Vinculo | null {
    return vinculo(this.conexion(corte, false).prepare(`SELECT ${COLUMNAS_VINCULO} FROM m08_mp_vinculos
      WHERE receptor_id=? AND estado='activo' AND vence>?`).get(receptor, ahora));
  }

  porVendedor(corte: Corte, app: string, vendedor: string, ahora: number): Vinculo | null {
    return vinculo(this.conexion(corte, false).prepare(`SELECT ${COLUMNAS_VINCULO} FROM m08_mp_vinculos
      WHERE app=? AND vendedor=? AND estado='activo' AND vence>?`).get(app, vendedor, ahora));
  }

  // El vencimiento proviene de la autoridad M05 y queda congelado. Se coteja receptor e importe A3.
  fijar(scope: Escritura, s: Sesion): void {
    const db = this.conexion(scope, true);
    exigir(db.prepare(`INSERT INTO m08_mp_checkout(intento_id,proveedor,receptor_id,version,desde,vence,politica,comision)
      SELECT i.intento_id,i.proveedor,a.receptor_id,v.version,?,?,?,? FROM m08_c_intentos i
      JOIN m08_a_obligaciones a USING(obligacion_id,proceso_id)
      JOIN m08_mp_vinculos v ON v.receptor_id=a.receptor_id AND v.propietario_id=a.propietario_id
      WHERE i.intento_id=? AND i.correlacion=? AND i.proveedor IN ('mp-preferencias','mp-payments') AND i.entorno='aislado'
      AND a.receptor_id=? AND a.requerido_centimos=? AND a.moneda='PEN' AND v.version=? AND v.estado='activo'`)
      .run(s.desde, s.vence, s.politica, s.comision, s.intento, s.referencia, s.vinculo.receptor, s.importe,
        s.vinculo.version).changes === 1);
  }

  consumir(scope: Escritura, intento: string): void {
    exigir(this.conexion(scope, true).prepare(`UPDATE m08_mp_checkout SET consumido=1
      WHERE intento_id=? AND consumido=0 AND preferencia IS NULL`).run(intento).changes === 1);
  }

  // El acceso de lectura solo pasa a una generación posterior del mismo sujeto si todas las
  // intermedias fueron sustituidas por renovación. Revocar o suspender corta el acceso.
  sesion(corte: Corte, intento: string, ahora: number): Sesion | null {
    const db = this.conexion(corte, false);
    const fila = db.prepare(`SELECT c.intento_id intento,i.correlacion referencia,
      a.requerido_centimos importe,c.desde,c.vence vence_checkout,c.politica,c.comision,c.preferencia,
      v.receptor_id receptor,v.propietario_id propietario,v.version,v.app,v.vendedor,v.secreto_ref secretoRef,
      v.vence,v.estado FROM m08_mp_checkout c
      JOIN m08_c_intentos i USING(intento_id) JOIN m08_a_obligaciones a USING(obligacion_id,proceso_id)
      JOIN m08_mp_vinculos v ON v.receptor_id=c.receptor_id AND v.version=c.version
      WHERE c.intento_id=? AND a.receptor_id=c.receptor_id`).get(intento);
    const original = vinculo(fila);
    if (!fila || !original) return null;
    let acceso = this.activo(corte, original.receptor, ahora);
    if (acceso && (acceso.app !== original.app || acceso.vendedor !== original.vendedor ||
        acceso.propietario !== original.propietario || db.prepare(`SELECT 1 FROM m08_mp_vinculos
        WHERE receptor_id=? AND version>=? AND version<? AND estado!='sustituido'`)
          .get(original.receptor, original.version, acceso.version))) acceso = null;
    return { intento, referencia: String(fila.referencia), importe: Number(fila.importe), desde: Number(fila.desde),
      vence: Number(fila.vence_checkout), politica: String(fila.politica), comision: fila.comision as number | null,
      preferencia: fila.preferencia as string | null, vinculo: original, acceso };
  }

  identidad(corte: Corte, intento: string): IdentidadA3 | null {
    const fila = this.conexion(corte, false).prepare(`SELECT a.proceso_id procesoId, a.retencion_id retencionId,
      a.obligacion_id obligacionId, i.operacion_id operacionId FROM m08_mp_checkout c
      JOIN m08_c_intentos i USING(intento_id) JOIN m08_a_obligaciones a USING(obligacion_id,proceso_id)
      WHERE c.intento_id=?`).get(intento);
    return fila ? { procesoId: String(fila.procesoId), retencionId: String(fila.retencionId),
      obligacionId: String(fila.obligacionId), operacionId: String(fila.operacionId) } : null;
  }

  porReferencia(corte: Corte, receptor: string, referencia: string): string | null {
    const fila = this.conexion(corte, false).prepare(`SELECT c.intento_id intento FROM m08_mp_checkout c
      JOIN m08_c_intentos i USING(intento_id) WHERE i.correlacion=? AND c.receptor_id=?`).get(referencia, receptor);
    return fila ? String(fila.intento) : null;
  }

  conocidos(corte: Corte, intento: string): readonly Recurso[] {
    return this.conexion(corte, false).prepare(`SELECT tipo, remoto id FROM m08_mp_recursos WHERE intento_id=?
      ORDER BY tipo, remoto`).all(intento).map(f => ({ tipo: f.tipo as Recurso["tipo"], id: String(f.id) }));
  }

  private evidencia(scope: Escritura, intento: string, contenido: string, ahora: number, incidencia: boolean) {
    this.conexion(scope, true).prepare(`INSERT INTO m08_c_evidencias
      (intento_id,contenido,registrada_en_ms,incidencia) VALUES (?,?,?,?)
      ON CONFLICT(intento_id,contenido) DO NOTHING`).run(intento, contenido, ahora, Number(incidencia));
  }

  // Payments: rechazo de la creación. Una sola evidencia por intento; la guarda solo se libera al cerrar el intento.
  registrarRechazo(scope: Escritura, intento: string, estadoHttp: number, local: boolean, ahora: number,
      diagnostico: DiagnosticoProveedor | null = null): void {
    exigir(Number.isSafeInteger(estadoHttp) && this.pagoConsumido(scope, intento));
    if (this.rechazo(scope, intento)) return;
    this.evidencia(scope, intento, JSON.stringify({ rechazoMP: estadoHttp, local,
      ...(diagnostico ? { diagnosticoMP: diagnostico } : {}) }), ahora, false);
  }

  registrarDiagnostico(scope: Escritura, intento: string, diagnostico: DiagnosticoProveedor, ahora: number): void {
    exigir(Number.isSafeInteger(diagnostico.estadoHttp) && this.pagoConsumido(scope, intento));
    this.evidencia(scope, intento, JSON.stringify({ diagnosticoMP: diagnostico }), ahora, false);
  }

  diagnosticos(corte: Corte, intento: string): readonly DiagnosticoProveedor[] {
    return this.conexion(corte, false).prepare(`SELECT json_extract(contenido,'$.diagnosticoMP') d FROM m08_c_evidencias
      WHERE intento_id=? AND json_extract(contenido,'$.diagnosticoMP') IS NOT NULL ORDER BY evidencia_id`).all(intento)
      .map(f => JSON.parse(String(f.d)) as DiagnosticoProveedor);
  }

  private pagoConsumido(scope: Escritura, intento: string): boolean {
    return Boolean(this.conexion(scope, true).prepare(`SELECT 1 FROM m08_mp_checkout
      WHERE intento_id=? AND proveedor='mp-payments' AND consumido=1`).get(intento));
  }

  rechazo(corte: Corte, intento: string) {
    const f = this.conexion(corte, false).prepare(`SELECT json_extract(contenido,'$.rechazoMP') e,
      json_extract(contenido,'$.local') l, registrada_en_ms d FROM m08_c_evidencias WHERE intento_id=?
      AND json_extract(contenido,'$.rechazoMP') IS NOT NULL ORDER BY evidencia_id LIMIT 1`).get(intento);
    return f ? { estadoHttp: Number(f.e), local: Number(f.l) === 1, desdeMs: Number(f.d) } : null;
  }

  incidencia(scope: Escritura, intento: string, motivo: string, ahora: number): void {
    this.evidencia(scope, intento, JSON.stringify({ incidenciaMP: motivo }), ahora, true);
  }

  // Cada observación saneada queda como evidencia propia. Devuelve true ante referencia cruzada
  // entre intentos o contradicción terminal del mismo pago. La multiplicidad la decide Aplicación.
  registrar(scope: Escritura, intento: string, datos: Observaciones, ahora: number): boolean {
    const db = this.conexion(scope, true);
    let conflicto = false;
    const registrar = (tipo: string, id: string, observado: object) => {
      db.prepare(`INSERT INTO m08_mp_recursos(tipo,remoto,intento_id,observado_en) VALUES (?,?,?,?)
        ON CONFLICT(tipo,remoto) DO NOTHING`).run(tipo, id, intento, ahora);
      const previo = db.prepare("SELECT intento_id FROM m08_mp_recursos WHERE tipo=? AND remoto=?").get(tipo, id)!;
      if (previo.intento_id !== intento) {
        conflicto = true;
        this.incidencia(scope, String(previo.intento_id), "referencia_cruzada", ahora);
      }
      this.evidencia(scope, intento, JSON.stringify({ tipo, observado }), ahora, false);
    };
    for (const r of datos.encontrados ?? []) registrar(r.tipo, r.id, { id: r.id, detalle: "no_disponible" });
    for (const p of datos.preferencias) {
      registrar("preferencia", p.id, { id: p.id, referencia: p.referencia, vendedor: p.vendedor,
        importe: p.importe, moneda: p.moneda, vence: p.vence, comision: p.comision });
    }
    for (const p of datos.pagos) {
      const terminales = ["approved", "rejected", "cancelled", "refunded", "charged_back"];
      if (terminales.includes(p.estado) && db.prepare(`SELECT 1 FROM m08_c_evidencias WHERE intento_id=?
        AND json_extract(contenido,'$.tipo')='pago' AND json_extract(contenido,'$.observado.id')=?
        AND json_extract(contenido,'$.observado.estado') IN ('approved','rejected','cancelled')
        AND json_extract(contenido,'$.observado.estado')<>?`).get(intento, p.id, p.estado)) conflicto = true;
      registrar("pago", p.id, { id: p.id, referencia: p.referencia, vendedor: p.vendedor, importe: p.importe,
        moneda: p.moneda, preferencia: p.preferencia, estado: p.estado, prueba: p.prueba,
        ...(p.comisionObservada !== undefined ? { comision: p.comisionObservada } : {}) });
    }
    return conflicto;
  }

  asociar(scope: Escritura, intento: string, preferencia: string): void {
    exigir(this.conexion(scope, true).prepare(`UPDATE m08_mp_checkout SET preferencia=?
      WHERE intento_id=? AND (preferencia IS NULL OR preferencia=?)`).run(preferencia, intento, preferencia).changes === 1);
  }

  intentoDePago(corte: Corte, pago: string): string | null {
    const fila = this.conexion(corte, false).prepare(
      "SELECT intento_id FROM m08_mp_recursos WHERE tipo='pago' AND remoto=?").get(pago);
    return fila ? String(fila.intento_id) : null;
  }

  // Duplicado exacto: acuse idempotente. Misma entrega con contenido distinto: se conserva aparte
  // como contradicción y abre incidencia en los intentos conocidos.
  recibir(scope: Escritura, a: Aviso, intento: string | null, ahora: number) {
    const db = this.conexion(scope, true);
    const previos = db.prepare("SELECT intento_id, huella FROM m08_mp_avisos WHERE app=? AND entrega=?")
      .all(a.app, a.entrega);
    if (previos.some(p => p.huella === a.huella)) return "duplicado" as const;
    const contradictorio = previos.length > 0;
    db.prepare(`INSERT INTO m08_mp_avisos(app,entrega,huella,pago,vendedor,intento_id,recibido,estado)
      VALUES (?,?,?,?,?,?,?,?)`).run(a.app, a.entrega, a.huella, a.pago, a.vendedor, intento, ahora,
      contradictorio ? "contradictorio" : "pendiente");
    if (!contradictorio) return "nuevo" as const;
    for (const destino of new Set([intento, ...previos.map(p => p.intento_id as string | null)])) {
      if (destino) this.incidencia(scope, destino, "aviso_contradictorio", ahora);
    }
    return "contradictorio" as const;
  }

  pendientes(corte: Corte, intento: string): Aviso[] {
    return this.conexion(corte, false).prepare(`SELECT app,entrega,pago,huella,vendedor FROM m08_mp_avisos
      WHERE intento_id=? AND estado='pendiente' ORDER BY recibido,entrega`).all(intento) as Aviso[];
  }

  tomarAvisos(scope: Escritura, ahora: number, leaseMs: number, limite: number): AvisoPendiente[] {
    const db = this.conexion(scope, true);
    const filas = db.prepare(`SELECT app,entrega,pago,huella,vendedor,intento_id intento FROM m08_mp_avisos
      WHERE estado='pendiente' AND lease_hasta<=? ORDER BY lease_hasta,recibido,entrega LIMIT ?`).all(ahora, limite);
    for (const f of filas) {
      db.prepare(`UPDATE m08_mp_avisos SET lease_hasta=? WHERE app=? AND entrega=? AND huella=?`)
        .run(ahora + leaseMs, f.app, f.entrega, f.huella);
    }
    return filas as AvisoPendiente[];
  }

  atribuir(scope: Escritura, a: Aviso, intento: string): void {
    exigir(this.conexion(scope, true).prepare(`UPDATE m08_mp_avisos SET intento_id=?
      WHERE app=? AND entrega=? AND huella=? AND (intento_id IS NULL OR intento_id=?)`)
      .run(intento, a.app, a.entrega, a.huella, intento).changes === 1);
  }

  completar(scope: Escritura, intento: string, a: Aviso): void {
    exigir(this.conexion(scope, true).prepare(`UPDATE m08_mp_avisos SET estado='procesado'
      WHERE intento_id=? AND app=? AND entrega=? AND huella=? AND estado='pendiente'`)
      .run(intento, a.app, a.entrega, a.huella).changes === 1);
  }
}
