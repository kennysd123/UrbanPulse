import assert from "node:assert/strict";
import test from "node:test";
import {
  decideAdminOwnerRequestHttps,
  describeAdm01HttpError,
  getAdminUserHttps,
  isUncertainAdm01Error,
  patchAdminUserStateHttps,
} from "../src/modules/usuarios/api/adm01Usuarios.https.api";
import { Adm01HttpError } from "../src/modules/usuarios/types/adm01.https";
import {
  getAdminEstablishmentHttps,
  isUncertainM02MutationError,
  M02HttpError,
  patchAdminEstablishmentAdminStateHttps,
} from "../src/modules/establecimientos/api/establecimientos.https.api";
import {
  isUncertainOwnerCanchasError,
  postConfiguracionCanchasHttps,
  UX02ConfiguracionConflictError,
} from "../src/modules/recursos/api/canchasUx02.https.api";
import {
  isUncertainM04Error,
  M04ScheduleConflictError,
  putOwnerScheduleHttps,
} from "../src/modules/disponibilidad/api/disponibilidad.https.api";

test("ADM01 HTTP 409: todos los módulos interpretan exclusivamente `error` y nunca `codigo`", async () => {
  const originalFetch = globalThis.fetch;

  try {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.includes("/admin/usuarios/")) {
        return new Response(
          JSON.stringify({
            error: "operaciones_en_curso",
            codigo: "CODIGO_TRAMPA_IGNORADO",
            mensaje: "Operaciones activas.",
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/admin/solicitudes-propietario/")) {
        // Si un cuerpo solo trajera `codigo` sin `error`, `code` debe quedar undefined (no usar `codigo`)
        return new Response(
          JSON.stringify({
            codigo: "NO_USAR_CODIGO",
            mensaje: "Conflicto sin campo error",
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/admin/establecimientos/")) {
        return new Response(
          JSON.stringify({
            error: "conflicto_estado",
            codigo: "OTRO_CODIGO_IGNORADO",
            estadoActual: "suspendido",
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.includes("/configuracion-canchas")) {
        return new Response(
          JSON.stringify({
            error: "ocupacion_incompatible",
            codigo: "IGNORAR_CODIGO",
            mensaje: "Existen reservas posteriores.",
            conflictos: [],
            totalConflictos: 0,
            hayMasConflictos: false,
            vigenciaSugerida: "2026-12-20T08:00:00",
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response(
        JSON.stringify({
          error: "horario_incompatible",
          codigo: "IGNORAR_CODIGO",
          mensaje: "El horario afecta reservas.",
          conflictos: [],
          totalConflictos: 0,
          hayMasConflictos: false,
          vigenciaSugerida: "2026-12-19",
        }),
        { status: 409, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    await assert.rejects(
      () =>
        patchAdminUserStateHttps("usr-1", {
          estadoEsperado: "habilitada",
          estado: "suspendida",
          motivo: "Revisión",
        }),
      (err: unknown) => {
        assert.ok(err instanceof Adm01HttpError);
        assert.equal(err.status, 409);
        assert.equal(err.code, "operaciones_en_curso");
        const msg = describeAdm01HttpError(err);
        assert.match(msg, /reserva o un pago pendiente/i);
        assert.doesNotMatch(msg, /cancelar pago|liberar retenci/i);
        return true;
      },
    );

    await assert.rejects(
      () => decideAdminOwnerRequestHttps("sol-1", { estado: "aprobada" }),
      (err: unknown) => {
        assert.ok(err instanceof Adm01HttpError);
        assert.equal(err.status, 409);
        assert.equal(err.code, undefined, "jamás debe leer `codigo` cuando `error` no está presente");
        return true;
      },
    );

    await assert.rejects(
      () =>
        patchAdminEstablishmentAdminStateHttps("est-1", {
          estadoEsperado: "activo",
          estado: "suspendido",
          motivo: "Incumplimiento",
        }),
      (err: unknown) => {
        assert.ok(err instanceof M02HttpError);
        assert.equal(err.code, "conflicto_estado");
        return true;
      },
    );

    await assert.rejects(
      () =>
        postConfiguracionCanchasHttps(
          "est-1",
          {
            revisionEsperada: 1,
            retiros: ["rec-1"],
            vigenciaDesde: "2026-12-15T08:00:00",
            declaracion: { tipo: "sin_compromisos_pendientes", compromisos: [] },
          },
          "idem-adm01-0001",
        ),
      (err: unknown) => {
        assert.ok(err instanceof UX02ConfiguracionConflictError);
        assert.equal(err.code, "ocupacion_incompatible");
        assert.equal(err.detalleConflictos?.vigenciaSugerida, "2026-12-20T08:00:00");
        return true;
      },
    );

    await assert.rejects(
      () =>
        putOwnerScheduleHttps("est-1", {
          revisionEsperada: 1,
          vigenteDesde: "2026-12-15",
          dias: [{ diaSemana: 1, intervalos: [{ horaApertura: "08:00", horaCierre: "20:00", diaSiguiente: false }] }],
        }),
      (err: unknown) => {
        assert.ok(err instanceof M04ScheduleConflictError);
        assert.equal(err.code, "horario_incompatible");
        assert.equal(err.detalleConflictos?.vigenciaSugerida, "2026-12-19");
        return true;
      },
    );
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("ADM01 409 conflicto_estado y operaciones_en_curso: reconsulta el recurso y nunca simula suspensión exitosa", async () => {
  const originalFetch = globalThis.fetch;
  const calls: Array<{ method: string; url: string }> = [];

  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      calls.push({ method, url });

      if (method === "PATCH") {
        return new Response(
          JSON.stringify({
            error: "conflicto_estado",
            mensaje: "El establecimiento ya cambió de estado.",
          }),
          { status: 409, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({
          establecimientoId: "est-1",
          nombrePublico: "Complejo San Cristóbal",
          categoria: "cancha",
          ubicacion: { distrito: "ayacucho", direccionCivil: "Av. Mariscal Cáceres 400" },
          estadoPublicacion: "publicado",
          titularidadAcreditada: true,
          estadoAdministrativo: "suspendido",
          administracion: {
            estado: "suspendido",
            motivo: "Suspendido previamente por otro administrador",
            desde: "2026-12-11T12:00:00.000Z",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    let observedState: string = "activo";
    try {
      await patchAdminEstablishmentAdminStateHttps("est-1", {
        estadoEsperado: "activo",
        estado: "suspendido",
        motivo: "Intento concurrente",
      });
    } catch (err) {
      if (err instanceof M02HttpError && err.status === 409 && err.code === "conflicto_estado") {
        const refreshed = await getAdminEstablishmentHttps("est-1");
        observedState = refreshed.estadoAdministrativo ?? "activo";
      }
    }

    assert.equal(observedState, "suspendido");
    assert.deepEqual(calls, [
      { method: "PATCH", url: "/api/v1/admin/establecimientos/est-1/estado-administrativo" },
      { method: "GET", url: "/api/v1/admin/establecimientos/est-1" },
    ]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("ADM01 estados inciertos (503, red, timeout): clasificación homogénea y ausencia absoluta de reenvío automático de mutaciones", async () => {
  const err503 = new Adm01HttpError(503, "servicio_no_disponible");
  const errNet = new TypeError("Failed to fetch");
  const errTimeout = new DOMException("The operation timed out.", "TimeoutError");
  const err409 = new Adm01HttpError(409, "conflicto_estado");

  assert.equal(isUncertainAdm01Error(err503), true);
  assert.equal(isUncertainAdm01Error(errNet), true);
  assert.equal(isUncertainAdm01Error(errTimeout), true);
  assert.equal(isUncertainAdm01Error(err409), false);

  assert.equal(isUncertainM02MutationError(err503), true);
  assert.equal(isUncertainM02MutationError(errNet), true);
  assert.equal(isUncertainM02MutationError(errTimeout), true);

  assert.equal(isUncertainOwnerCanchasError(err503), true);
  assert.equal(isUncertainOwnerCanchasError(errNet), true);
  assert.equal(isUncertainOwnerCanchasError(errTimeout), true);

  assert.equal(isUncertainM04Error(err503), true);
  assert.equal(isUncertainM04Error(errNet), true);
  assert.equal(isUncertainM04Error(errTimeout), true);

  // Simula fallo 503 en PATCH seguido de fallo 503 en GET de verificación:
  // 1 sola mutación PATCH, 1 sola consulta GET, estado incierto conservado para reconsulta manual.
  const originalFetch = globalThis.fetch;
  const sequence: Array<{ method: string; url: string }> = [];

  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const method = init?.method ?? "GET";
      sequence.push({ method, url });
      return new Response(
        JSON.stringify({ error: "servicio_no_disponible", mensaje: "Temporalmente no disponible" }),
        { status: 503, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    let uncertainBanner: string | null = null;
    try {
      await patchAdminUserStateHttps("usr-7", {
        estadoEsperado: "habilitada",
        estado: "suspendida",
        motivo: "Verificación de identidad",
      });
    } catch (err) {
      if (isUncertainAdm01Error(err)) {
        try {
          await getAdminUserHttps("usr-7");
        } catch {
          uncertainBanner = "No pudimos confirmar el resultado";
        }
      }
    }

    assert.equal(sequence.filter((c) => c.method === "PATCH").length, 1, "jamás reenvía automáticamente el PATCH");
    assert.equal(sequence.filter((c) => c.method === "GET").length, 1, "solo realiza una consulta GET de verificación");
    assert.match(uncertainBanner ?? "", /No pudimos confirmar el resultado/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
