import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  adminHomeRoute,
  adminOwnerRequestDetailRoute,
  adminOwnerRequestsRoute,
  adminUserDetailRoute,
  adminUsersRoute,
  decideAdminOwnerRequestHttps,
  getAdminOwnerRequestHttps,
  getAdminSummaryHttps,
  getAdminUserHttps,
  isValidAdm01Id,
  listAdminOwnerRequestsHttps,
  listAdminUsersHttps,
  listMyOwnerRoleRequestsHttps,
  patchAdminUserStateHttps,
  postOwnerRoleRequestHttps,
} from "../src/modules/usuarios/api/adm01Usuarios.https.api";
import { AdminActionModal } from "../src/modules/usuarios/components/AdminActionModal";
import {
  debeRefrescarSesionTrasAprobacion,
  validateOwnerRoleRequestDraft,
} from "../src/modules/usuarios/components/OwnerRoleRequestSection";
import { evaluarAccionesCuentaAdmin } from "../src/modules/usuarios/pages/AdminUserDetailPage";
import {
  getAdminEstablishmentHttps,
  listAdminEstablishmentsHttps,
  patchAdminEstablishmentAdminStateHttps,
  postAdminEstablishmentObservationHttps,
  transitionAdminEstablishmentHttps,
} from "../src/modules/establecimientos/api/establecimientos.https.api";

test("ADM01 rutas administrativas e identificadores válidos", () => {
  assert.equal(adminHomeRoute, "/admin");
  assert.equal(adminUsersRoute, "/admin/usuarios");
  assert.equal(adminOwnerRequestsRoute, "/admin/solicitudes");
  assert.equal(adminUserDetailRoute("usr_01"), "/admin/usuarios/usr_01");
  assert.equal(adminOwnerRequestDetailRoute("sol 01"), "/admin/solicitudes/sol%2001");
  assert.equal(isValidAdm01Id("usr_abc-123"), true);
  assert.equal(isValidAdm01Id("../admin"), false);
  assert.equal(isValidAdm01Id(""), false);
});

test("ADM01 permisos por rol y protección de cuentas administrativas y propia cuenta", () => {
  const cuentaOrdinariaConPublicados = evaluarAccionesCuentaAdmin(
    {
      usuarioId: "usr-prop-1",
      roles: ["cliente", "propietario"],
      establecimientos: [
        {
          establecimientoId: "est-1",
          nombrePublico: "Complejo San Juan",
          categoria: "cancha",
          estadoPublicacion: "publicado",
          estadoAdministrativo: "activo",
        },
        {
          establecimientoId: "est-2",
          nombrePublico: "Complejo Borrador",
          categoria: "cancha",
          estadoPublicacion: "borrador",
          estadoAdministrativo: "activo",
        },
      ],
    },
    "usr-admin-1",
  );
  assert.equal(cuentaOrdinariaConPublicados.canChangeState, true);
  assert.equal(cuentaOrdinariaConPublicados.isAdminAccount, false);
  assert.equal(cuentaOrdinariaConPublicados.isSelfAccount, false);
  assert.equal(cuentaOrdinariaConPublicados.publishedActiveCount, 1);

  const otraCuentaAdmin = evaluarAccionesCuentaAdmin(
    {
      usuarioId: "usr-admin-2",
      roles: ["administrador"],
      establecimientos: [],
    },
    "usr-admin-1",
  );
  assert.equal(otraCuentaAdmin.isAdminAccount, true);
  assert.equal(otraCuentaAdmin.canChangeState, false, "no se ofrece suspender cuentas administrativas");

  const propiaCuenta = evaluarAccionesCuentaAdmin(
    {
      usuarioId: "usr-admin-1",
      roles: ["cliente"],
      establecimientos: [],
    },
    "usr-admin-1",
  );
  assert.equal(propiaCuenta.isSelfAccount, true);
  assert.equal(propiaCuenta.canChangeState, false, "no se ofrece auto-suspensión");
});

test("ADM01 N5 PATCH solicitudes de propietario: aprobar OMITE motivo y rechazar EXIGE motivo", async () => {
  const originalFetch = globalThis.fetch;
  const captured: Array<{ url: string; method?: string; body: Record<string, unknown> }> = [];

  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
      captured.push({ url, method: init?.method, body });
      return new Response(
        JSON.stringify({
          solicitudId: "sol-1",
          nombreComercial: "Cancha Los Andes",
          distrito: "ayacucho",
          telefono: "+51966111222",
          estado: body.estado,
          creadaEn: "2026-12-10T10:00:00.000Z",
          decididaEn: "2026-12-11T10:00:00.000Z",
          solicitante: {
            usuarioId: "usr-1",
            correo: "cliente@urbanpulse.test",
            nombre: "Juan Pérez",
            estadoCuenta: "habilitada",
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    await decideAdminOwnerRequestHttps("sol-1", { estado: "aprobada" });
    await decideAdminOwnerRequestHttps("sol-2", {
      estado: "rechazada",
      motivo: "  Falta número de contacto verificable en Huamanga.  ",
    });

    assert.equal(captured.length, 2);

    // 1. Aprobación: confirmación expresa, sin propiedad `motivo` ni siquiera vacía
    assert.equal(captured[0].url, "/api/v1/admin/solicitudes-propietario/sol-1/estado");
    assert.equal(captured[0].method, "PATCH");
    assert.deepEqual(captured[0].body, {
      estadoEsperado: "pendiente",
      estado: "aprobada",
    });
    assert.equal("motivo" in captured[0].body, false, "aprobar jamás debe enviar el campo motivo");

    // 2. Rechazo: motivo recortado obligatorio
    assert.equal(captured[1].url, "/api/v1/admin/solicitudes-propietario/sol-2/estado");
    assert.deepEqual(captured[1].body, {
      estadoEsperado: "pendiente",
      estado: "rechazada",
      motivo: "Falta número de contacto verificable en Huamanga.",
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("ADM01 consumidores HTTP N1–N9 y E1–E6: rutas exactas, omisión de query params vacíos y payloads cerrados", async () => {
  const originalFetch = globalThis.fetch;
  const requests: Array<{ url: string; method?: string; credentials?: RequestCredentials; body?: unknown }> = [];

  try {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input.toString();
      requests.push({
        url,
        method: init?.method,
        credentials: init?.credentials,
        body: init?.body ? JSON.parse(String(init.body)) : undefined,
      });

      if (url === "/api/v1/admin/resumen") {
        return new Response(
          JSON.stringify({
            consultadoEn: "2026-12-11T15:00:00.000Z",
            usuarios: { total: 14, habilitados: 13, suspendidos: 1, propietarios: 4, administradores: 1 },
            solicitudesPropietario: { pendientes: 2 },
            establecimientos: { borrador: 3, publicado: 5, retirado: 1, suspendidos: 1, conObservacionAbierta: 2 },
            acreditacionTecnica: { estado: "activa", venceEn: "2026-12-31T23:59:59.000Z" },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.startsWith("/api/v1/admin/usuarios/usr-1/estado")) {
        return new Response(
          JSON.stringify({
            usuarioId: "usr-1",
            correo: "cliente@urbanpulse.test",
            nombre: "Cliente",
            roles: ["cliente"],
            estado: "suspendida",
            creadoEn: "2026-12-01T10:00:00.000Z",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.startsWith("/api/v1/admin/usuarios/usr-1")) {
        return new Response(
          JSON.stringify({
            usuarioId: "usr-1",
            correo: "cliente@urbanpulse.test",
            nombre: "Cliente",
            roles: ["cliente"],
            estado: "habilitada",
            creadoEn: "2026-12-01T10:00:00.000Z",
            eventos: [],
            establecimientos: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.startsWith("/api/v1/admin/usuarios")) {
        return new Response(
          JSON.stringify({
            usuarios: [],
            navegacion: { limite: 20, desplazamiento: 0, devueltos: 0, hayMas: false },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.startsWith("/api/v1/admin/solicitudes-propietario/sol-9")) {
        return new Response(
          JSON.stringify({
            solicitudId: "sol-9",
            nombreComercial: "Complejo Real",
            distrito: "san_juan_bautista",
            telefono: "+51999000111",
            estado: "pendiente",
            creadaEn: "2026-12-11T12:00:00.000Z",
            solicitante: {
              usuarioId: "usr-1",
              correo: "cliente@urbanpulse.test",
              nombre: "Cliente",
              estadoCuenta: "habilitada",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.startsWith("/api/v1/admin/solicitudes-propietario")) {
        return new Response(
          JSON.stringify({
            solicitudes: [],
            navegacion: { limite: 20, desplazamiento: 0, devueltos: 0, hayMas: false },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url === "/api/v1/usuarios/solicitudes-propietario" && init?.method === "POST") {
        return new Response(
          JSON.stringify({
            solicitudId: "sol-new",
            nombreComercial: "Gras Ayacucho",
            distrito: "ayacucho",
            telefono: "+51 966 222 333",
            estado: "pendiente",
            creadaEn: "2026-12-11T15:10:00.000Z",
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.startsWith("/api/v1/admin/establecimientos/est-1/estado-administrativo")) {
        return new Response(
          JSON.stringify({
            establecimientoId: "est-1",
            estadoAnterior: "activo",
            estadoAdministrativo: "suspendido",
            reservasConfirmadasFuturas: 3,
            cambiado: true,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.startsWith("/api/v1/admin/establecimientos/est-1/estado-publicacion")) {
        return new Response(
          JSON.stringify({
            establecimientoId: "est-1",
            estadoAnterior: "borrador",
            estadoPublicacion: "publicado",
            cambiado: true,
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.startsWith("/api/v1/admin/establecimientos/est-1/observaciones")) {
        return new Response(
          JSON.stringify({
            observacionId: "obs-1",
            mensaje: "Precisar referencia frente a la avenida.",
            creadaEn: "2026-12-11T15:15:00.000Z",
            resueltaEn: null,
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.startsWith("/api/v1/admin/establecimientos/est-1")) {
        return new Response(
          JSON.stringify({
            establecimientoId: "est-1",
            nombrePublico: "Complejo Huamanga",
            categoria: "cancha",
            ubicacion: { distrito: "ayacucho", direccionCivil: "Jr. Asamblea 210" },
            estadoPublicacion: "publicado",
            titularidadAcreditada: true,
            estadoAdministrativo: "activo",
            titular: {
              usuarioId: "usr-prop-1",
              nombre: "María Quispe",
              correo: "maria@urbanpulse.test",
              estadoCuenta: "habilitada",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response(
        JSON.stringify({
          establecimientos: [],
          navegacion: { limite: 20, desplazamiento: 0, devueltos: 0, hayMas: false, limiteNavegacionAlcanzado: false },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }) as typeof fetch;

    const summary = await getAdminSummaryHttps();
    assert.equal(summary.usuarios.total, 14);
    assert.equal(summary.solicitudesPropietario.pendientes, 2);

    // Query params vacíos o solo espacios se omiten para evitar HTTP 400 del backend
    await listAdminUsersHttps({ q: "   ", rol: undefined, estado: "habilitada", limite: 20, desplazamiento: 0 });
    await listAdminOwnerRequestsHttps({ q: "", estado: "pendiente", limite: 20, desplazamiento: 0 });
    await listAdminEstablishmentsHttps({
      q: "  ",
      ubicacion: "",
      estadoAdministrativo: "suspendido",
      observacion: "abierta",
      limite: 20,
      desplazamiento: 0,
    });

    await getAdminUserHttps("usr-1");
    await patchAdminUserStateHttps("usr-1", {
      estadoEsperado: "habilitada",
      estado: "suspendida",
      motivo: "  Uso indebido comprobado.  ",
    });
    await getAdminOwnerRequestHttps("sol-9");
    await postOwnerRoleRequestHttps({
      nombreComercial: "  Gras Ayacucho  ",
      distrito: "ayacucho",
      telefono: "  +51 966 222 333 ",
      mensaje: "   ",
    });

    const est = await getAdminEstablishmentHttps("est-1");
    assert.equal(est.titular?.correo, "maria@urbanpulse.test");

    await transitionAdminEstablishmentHttps("est-1", {
      estadoEsperado: "borrador",
      estadoPublicacion: "publicado",
    });
    const susp = await patchAdminEstablishmentAdminStateHttps("est-1", {
      estadoEsperado: "activo",
      estado: "suspendido",
      motivo: "  Verificación municipal pendiente  ",
    });
    assert.equal(susp.reservasConfirmadasFuturas, 3);

    await postAdminEstablishmentObservationHttps("est-1", "  Precisar referencia frente a la avenida. ");

    const urls = requests.map((r) => r.url);
    assert.ok(urls.includes("/api/v1/admin/usuarios?estado=habilitada&limite=20&desplazamiento=0"));
    assert.ok(urls.includes("/api/v1/admin/solicitudes-propietario?estado=pendiente&limite=20&desplazamiento=0"));
    assert.ok(
      urls.includes(
        "/api/v1/admin/establecimientos?estadoAdministrativo=suspendido&observacion=abierta&limite=20&desplazamiento=0",
      ),
    );
    for (const req of requests) {
      assert.equal(req.credentials, "include");
      assert.doesNotMatch(req.url, /[?&](q|ubicacion)=(&|$)/);
    }

    const postSolReq = requests.find((r) => r.url === "/api/v1/usuarios/solicitudes-propietario");
    assert.deepEqual(postSolReq?.body, {
      nombreComercial: "Gras Ayacucho",
      distrito: "ayacucho",
      telefono: "+51 966 222 333",
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("ADM01 AdminActionModal SSR: confirmaciones con motivo obligatorio vs sin motivo y advertencias operativas", () => {
  const aprobarHtml = renderToStaticMarkup(
    createElement(AdminActionModal, {
      open: true,
      title: "Aprobar solicitud de propietario",
      description: "¿Confirmas otorgar el rol propietario a Juan Pérez?",
      requireMotivo: false,
      confirmLabel: "Confirmar aprobación",
      submittingLabel: "Aprobando…",
      onConfirm: () => {},
      onClose: () => {},
    }),
  );
  assert.match(aprobarHtml, /Aprobar solicitud de propietario/);
  assert.match(aprobarHtml, /Confirmar aprobación/);
  assert.doesNotMatch(aprobarHtml, /<textarea/i, "aprobar no debe pedir campo motivo");

  const suspenderEstHtml = renderToStaticMarkup(
    createElement(AdminActionModal, {
      open: true,
      title: "Suspender establecimiento",
      description: "El establecimiento saldrá temporalmente del catálogo público.",
      warning: "Las reservas confirmadas se mantienen (4 reservas futuras registradas).",
      requireMotivo: true,
      motivoValue: "Revisión de aforo",
      onMotivoChange: () => {},
      confirmLabel: "Confirmar suspensión",
      submittingLabel: "Suspendiendo…",
      danger: true,
      onConfirm: () => {},
      onClose: () => {},
    }),
  );
  assert.match(suspenderEstHtml, /Las reservas confirmadas se mantienen/);
  assert.match(suspenderEstHtml, /4 reservas futuras registradas/);
  assert.match(suspenderEstHtml, /<textarea/i, "suspender exige motivo expreso");

  const suspenderTitularHtml = renderToStaticMarkup(
    createElement(AdminActionModal, {
      open: true,
      title: "Suspender cuenta de usuario",
      description: "Se revocarán las sesiones activas de la cuenta.",
      warning: "Esta cuenta es titular de 2 establecimientos publicados que seguirán publicados salvo suspensión expresa.",
      requireMotivo: true,
      motivoValue: "",
      motivoError: "Ingresa el motivo obligatorio.",
      onMotivoChange: () => {},
      confirmLabel: "Confirmar suspensión",
      submittingLabel: "Suspendiendo…",
      danger: true,
      onConfirm: () => {},
      onClose: () => {},
    }),
  );
  assert.match(suspenderTitularHtml, /seguirán publicados/);
  assert.match(suspenderTitularHtml, /Ingresa el motivo obligatorio/);
});

test("ADM01 Bloque B: validación de solicitud de propietario y refresco de sesión tras aprobación sin cerrar sesión", async () => {
  assert.equal(
    validateOwnerRoleRequestDraft({
      nombreComercial: "Complejo Deportivo Huamanga",
      distrito: "ayacucho",
      telefono: "+51 966 123 456",
      mensaje: "Contamos con dos canchas de gras sintético.",
    }),
    undefined,
  );
  assert.match(
    validateOwnerRoleRequestDraft({
      nombreComercial: "",
      distrito: "ayacucho",
      telefono: "+51 966 123 456",
      mensaje: "",
    }) ?? "",
    /nombre comercial/i,
  );
  assert.match(
    validateOwnerRoleRequestDraft({
      nombreComercial: "Complejo",
      distrito: "ayacucho",
      telefono: "966123456",
      mensaje: "",
    }) ?? "",
    /teléfono válido/i,
  );

  // Cuando la solicitud pasa a `aprobada` y la sesión actual solo tiene `["cliente"]`, dispara refreshSession() una vez
  assert.equal(
    debeRefrescarSesionTrasAprobacion({
      ultimaSolicitud: { solicitudId: "sol-aprobada-1", estado: "aprobada" },
      rolesSesion: ["cliente"],
      ultimaSolicitudRefrescadaId: null,
    }),
    true,
  );

  // No repite indefinidamente para la misma solicitud ni cuando la sesión multirol ya incluye `propietario`
  assert.equal(
    debeRefrescarSesionTrasAprobacion({
      ultimaSolicitud: { solicitudId: "sol-aprobada-1", estado: "aprobada" },
      rolesSesion: ["cliente"],
      ultimaSolicitudRefrescadaId: "sol-aprobada-1",
    }),
    false,
  );
  assert.equal(
    debeRefrescarSesionTrasAprobacion({
      ultimaSolicitud: { solicitudId: "sol-aprobada-1", estado: "aprobada" },
      rolesSesion: ["cliente", "propietario"],
      ultimaSolicitudRefrescadaId: null,
    }),
    false,
  );

  // Verifica el flujo HTTP N2 -> detección de aprobación -> GET /api/v1/usuarios/sesion
  const originalFetch = globalThis.fetch;
  const hitPaths: string[] = [];
  try {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = typeof input === "string" ? input : input.toString();
      hitPaths.push(url);
      if (url === "/api/v1/usuarios/solicitudes-propietario") {
        return new Response(
          JSON.stringify({
            solicitudes: [
              {
                solicitudId: "sol-apr-77",
                nombreComercial: "Cancha Jesús Nazareno",
                distrito: "jesus_nazareno",
                telefono: "+51966777888",
                estado: "aprobada",
                creadaEn: "2026-12-10T10:00:00.000Z",
                decididaEn: "2026-12-11T11:00:00.000Z",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url === "/api/v1/usuarios/sesion") {
        return new Response(
          JSON.stringify({
            autenticado: true,
            usuario: {
              usuarioId: "usr-cli-1",
              correo: "cliente@urbanpulse.test",
              nombre: "Cliente Multirol",
              roles: ["cliente", "propietario"],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return new Response("{}", { status: 404 });
    }) as typeof fetch;

    const propias = await listMyOwnerRoleRequestsHttps();
    let rolesActuales: string[] = ["cliente"];
    if (
      debeRefrescarSesionTrasAprobacion({
        ultimaSolicitud: propias.solicitudes[0],
        rolesSesion: rolesActuales,
        ultimaSolicitudRefrescadaId: null,
      })
    ) {
      const sesionRes = await globalThis.fetch("/api/v1/usuarios/sesion", { credentials: "include" });
      const sesionBody = (await sesionRes.json()) as { usuario: { roles: string[] } };
      rolesActuales = sesionBody.usuario.roles;
    }

    assert.deepEqual(hitPaths, [
      "/api/v1/usuarios/solicitudes-propietario",
      "/api/v1/usuarios/sesion",
    ]);
    assert.deepEqual(rolesActuales, ["cliente", "propietario"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
