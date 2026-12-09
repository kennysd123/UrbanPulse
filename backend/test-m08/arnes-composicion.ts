import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import type { DatabaseSync } from "node:sqlite";
import type { TestContext } from "node:test";
import type { RespuestaHttp, SolicitudHttp, Transporte } from "../src/pagos/infraestructura/adaptador-preferencias-http.js";
import { componerPreferenciasMp, type PuertasPreferencias } from "../src/pagos/infraestructura/composicion-preferencias.js";
import { clavesCustodiaDesdeTexto } from "../src/pagos/infraestructura/seguridad-preferencias.js";
import { APP, CLAVE_FIRMA, clavePrueba, entorno, REDIRECT } from "./arnes-preferencias.js";

export type Actor = Readonly<{ id: string; rol: "cliente" | "propietario" | "servicio" }>;
export const ORIGEN = "https://app.example.test";
export const RETORNO = "https://app.example.test/propietario/pagos";
export const CLAVES = clavesCustodiaDesdeTexto(`1:${Buffer.alloc(32, 7).toString("base64")}`, 1);
// Solo en pruebas con transporte simulado. Los entornos reales mantienen las puertas cerradas.
export const ABIERTAS: PuertasPreferencias = { sandboxConfirmado: true, permitirCreacion: true,
  criterioAmbienteAprobado: true, recibirAvisos: true, campanaIdentidad: null, criterioFinanciero: false };
// Pago con tarjeta (Payments) abierto solo con transporte simulado.
export const ABIERTAS_TARJETA: PuertasPreferencias = { ...ABIERTAS, permitirPagosTarjeta: true };
export const SESIONES: Record<string, Actor> = {
  "tok-cliente": { id: "cliente", rol: "cliente" }, "tok-hist": { id: "hist", rol: "propietario" },
  "tok-nuevo": { id: "nuevo", rol: "propietario" }, "tok-intruso": { id: "intruso", rol: "cliente" },
};
export const HIST = SESIONES["tok-hist"]!;
export const CLIENTE = SESIONES["tok-cliente"]!;
const SERVICIO: Actor = Object.freeze({ id: "servicio-m08", rol: "servicio" });

export function composicion(t: TestContext, opciones: { puertas?: PuertasPreferencias; pagos?: boolean } = {}) {
  const e = entorno(t);
  const control = { limitar: null as string | null, titulares: new Set(["hist", "nuevo"]) };
  const transporte: Transporte = (s: SolicitudHttp) => control.limitar !== null ?
    Promise.resolve<RespuestaHttp>({ estado: 429, cuerpo: "{}", redirigida: false, tipo: "application/json",
      reintentar: control.limitar }) : e.mp.transporte(s);

  function sobre(db: DatabaseSync) {
    const m = e.montar(db);
    const ambito = m.ambito;
    const comp = componerPreferenciasMp<Actor>({
      db, coordinador: { ...m.ambito, resolverDb: (s, w) => m.coordinador.resolverDb(s, w) },
      m05: m.m05,
      autorizarCliente: (_c, a, clienteId) => a.rol === "cliente" && a.id === clienteId ? a.id : null,
      identificarPropietario: (_c, a) => a.rol === "propietario" ? a.id : null,
      titularidad: (_c, p) => control.titulares.has(p),
      servicio: SERVICIO, esServicio: a => a === SERVICIO,
      http: { leerSesion: req => /(?:^|;\s*)sesion=([^;]+)/.exec(String(req.headers.cookie ?? ""))?.[1],
        autenticar: async tok => SESIONES[tok] ?? null, desafio: 'Session realm="UrbanPulse"', origen: ORIGEN,
        retornoVinculo: RETORNO },
      transporte, claves: CLAVES,
      config: { app: APP, integradorId: "9000", redirectUri: REDIRECT, alcancesRequeridos: ["offline_access"],
        ttlEstadoMs: 600_000, secretoApp: () => "secreto-app-sintetico",
        preferencias: { titulo: "Reserva UrbanPulse", limiteMs: 200, limiteBytes: 64 * 1024, maxPaginas: 5, tamanoPagina: 2,
          backUrls: { success: ORIGEN + "/r?ok", pending: ORIGEN + "/r?p", failure: ORIGEN + "/r?f" },
          campoUrl: "init_point", hostsSalida: ["www.mercadopago.com.pe"], toleranciaFirmaMs: 300_000,
          claveFirma: app => app === APP ? CLAVE_FIRMA : "" },
        graciaCustodiaMs: 300_000, margenRenovacionMs: 7 * 86_400_000, leaseAvisoMs: 60_000,
        reconsulta: { baseMs: 10_000, maxMs: 600_000, maxPausaMs: 3_600_000, horizonteMs: 172_800_000, lote: 10, ventana: 200 },
        ...(opciones.pagos ? { pagos: { descripcion: "Reserva UrbanPulse", margenRechazoMs: 30_000,
          hostsDesafio: ["acs.example.test"], tamanoPagina: 2, maxPaginas: 5, notificacion: null } } : {}) },
      ...(opciones.pagos ? { correoPagador: (_c: unknown, a: Actor) => a.rol === "cliente" ? "comprador@example.test" : null } : {}),
      puertas: opciones.puertas, politica: () => e.estado.politica, reloj: () => e.estado.ahora, nuevoId: randomUUID,
      azar: () => 0.5,
    });
    return { ...comp, ambito };
  }
  return { e, control, comp: sobre(e.db), sobre };
}
export type Comp = ReturnType<typeof composicion>;

// Respuestas OAuth sintéticas: cada canje o renovación emite tok-n del vendedor 1001.
export function tokensOAuth(e: Comp["e"], vendedor = "1001") {
  let n = 0;
  e.mp.oauth = () => {
    n++;
    e.mp.tokens.set(`tok-${n}`, vendedor);
    return e.mp.json(200, { access_token: `tok-${n}`, refresh_token: `renov-${n}`, token_type: "bearer",
      expires_in: 15552000, scope: "offline_access payments read write", user_id: Number(vendedor), live_mode: false });
  };
}

// Vínculo sembrado con credencial cifrada en la custodia real, sin pasar por OAuth.
export function vincularDirecto(c: Comp, comp = c.comp, receptor = "receptor-hist", vendedor = "1001", token = "tok-a",
    clavePublica: string | null = clavePrueba(vendedor)) {
  c.e.mp.tokens.set(token, vendedor);
  const secretoRef = comp.custodia.guardar(JSON.stringify({ acceso: token, renovacion: "renov-" + token }), "credencial");
  return comp.ambito.enEscritura((s, ahora) => comp.registro.vincular(s, { receptor,
    propietario: receptor === "receptor-b" ? "nuevo" : "hist", app: APP, vendedor, secretoRef, vence: ahora + 180 * 86_400_000, clavePublica },
  { alcances: "offline_access payments", creado: ahora }));
}

export async function servidor(t: TestContext, atender: (req: IncomingMessage, res: ServerResponse) => Promise<boolean>) {
  const srv = createServer((req, res) => {
    atender(req, res).then(atendida => {
      if (!atendida && !res.headersSent) { res.statusCode = 404; res.end(); }
    }).catch(() => { if (!res.headersSent) { res.statusCode = 599; res.end(); } });
  });
  await new Promise<void>(r => srv.listen(0, "127.0.0.1", r));
  t.after(() => new Promise<void>(r => { srv.closeAllConnections(); srv.close(() => r()); }));
  return `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
}
