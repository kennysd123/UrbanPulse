import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { appProfile } from "../shared/api/httpClient";
import { ChunkErrorBoundary } from "../shared/components/ChunkErrorBoundary";
import {
  availabilityEntryHttpsRoute,
  CourtAgendaHttpsPage,
  CourtAgendaPage,
  CourtAvailabilityPanel,
  courtAgendaRoute,
  OperacionGrasHttpsPage,
  OwnerAvailabilityEntryPage,
  OwnerBlocksPreviewHttpsPage,
  OwnerOccupationsEntryPage,
  OwnerOccupationsHttpsPage,
  OwnerScheduleHttpsPage,
  occupationsEntryHttpsRoute,
  ownerOccupationsHttpsRoute,
  ownerScheduleHttpsRoute,
} from "../modules/disponibilidad";
import {
  AdminEstablishmentsPage,
  AdminReviewDetailPage,
  CatalogPage,
  HomePage,
  M02Icon,
  OwnerEstablishmentProvider,
  OwnerEstablishmentSelector,
  OwnerHttpsDetailPage,
  OwnerHttpsFormPage,
  OwnerHttpsListPage,
  PlaceDetailPage,
  PublicCatalogPage,
  PublicPlaceDetailPage,
} from "../modules/establecimientos";
import { EventRequestPage, RequestDetailPage } from "../modules/solicitudes";
import {
  OwnerResourceHttpsDetailPage,
  OwnerResourceHttpsFormPage,
  OwnerResourcesEntryPage,
  OwnerResourcesHttpsListPage,
  OwnerSpatialConfigHttpsPage,
  OwnerSpatialEntryPage,
  ownerResourcesEntryHttpsRoute,
  ownerResourcesHttpsRoute,
  ownerSpatialHttpsRoute,
  spatialEntryHttpsRoute,
} from "../modules/recursos";
import {
  CheckoutPagosPanel,
  isM08PaymentsFeatureEnabled,
  OwnerVinculoFinancieroPanel,
} from "../modules/pagos";
import {
  DetalleReservaGrasHttpsPage,
  MisReservasGrasHttpsPage,
  misReservasGrasRoute,
  OwnerReservasGrasEntryPage,
  ResumenReservaAgenda,
  ownerReservasGrasEntryRoute,
  OwnerReservasGrasHttpsPage,
  ownerReservasGrasRoute,
  leerEnfoqueReservaPropietario,
} from "../modules/reservas";
import {
  AccountPage,
  accountRoute,
  adminHomeRoute,
  AdminOwnerRequestDetailPage,
  adminOwnerRequestsRoute,
  AdminOwnerRequestsPage,
  AdminSummaryPage,
  AdminUserDetailPage,
  adminUsersRoute,
  AdminUsersPage,
  LoginPage,
  loginRoute,
  RegisterPage,
  registerRoute,
  type UserRole,
} from "../modules/usuarios";
import { PortalShellLayout, type PortalNavItem } from "./layouts/PortalShellLayout";
import { EntradaEstablecimientoActivo } from "./EntradaEstablecimientoActivo";
import { PublicLayout } from "./layouts/PublicLayout";

declare const __URBANPULSE_PROFILE__: "https" | "demo";

const OwnerLayout = __URBANPULSE_PROFILE__ === "demo"
  ? lazy(() => import("./layouts/OwnerLayout").then((m) => ({ default: m.OwnerLayout })))
  : null;

function segment(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function App() {
  const [url, setUrl] = useState(() => location.pathname + location.search);

  useEffect(() => {
    const onPop = () => setUrl(location.pathname + location.search);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const navigate = (to: string) => {
    if (to !== url) history.pushState(null, "", to);
    setUrl(to);
  };
  // UX02 R3 (OBS-VP-12): sustituye la entrada actual del historial (redirección a la sección del establecimiento activo).
  const replaceNavigate = useCallback((to: string) => {
    history.replaceState(null, "", to);
    setUrl(to);
  }, []);

  const path = url.split("?")[0].replace(/\/+$/, "") || "/";

  if ((path === "/propietario" || path.startsWith("/propietario/")) && OwnerLayout) {
    return (
      <ChunkErrorBoundary resetKey={url}>
        <OwnerLayout />
      </ChunkErrorBoundary>
    );
  }
  if (path === loginRoute) {
    return (
      <ChunkErrorBoundary resetKey={url}>
        <LoginPage onNavigate={navigate} />
      </ChunkErrorBoundary>
    );
  }
  if (path === registerRoute) {
    return (
      <ChunkErrorBoundary resetKey={url}>
        <RegisterPage onNavigate={navigate} />
      </ChunkErrorBoundary>
    );
  }
  if (path === accountRoute) {
    const renderRoleActions = (roles: UserRole[]) => (
      <>
        {roles.includes("cliente") && (
          <>
            <a
              href="/establecimientos"
              className="m02-btn m02-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                navigate("/establecimientos");
              }}
            >
              Explorar establecimientos
            </a>
            <a
              href={misReservasGrasRoute}
              className="m02-btn m02-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                navigate(misReservasGrasRoute);
              }}
            >
              Mis reservas
            </a>
          </>
        )}
        {roles.includes("propietario") && (
          <>
            <a
              href="/cuenta/establecimientos"
              className="m02-btn m02-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                navigate("/cuenta/establecimientos");
              }}
            >
              Mis establecimientos
            </a>
            <a
              href={ownerReservasGrasEntryRoute}
              className="m02-btn m02-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                navigate(ownerReservasGrasEntryRoute);
              }}
            >
              Reservas
            </a>
            {appProfile === "https" && isM08PaymentsFeatureEnabled() && (
              <a
                href="/cuenta/pagos"
                className="m02-btn m02-btn-secondary"
                onClick={(e) => {
                  e.preventDefault();
                  navigate("/cuenta/pagos");
                }}
              >
                Cobros electrónicos
              </a>
            )}
          </>
        )}
        {roles.includes("administrador") && (
          <a
            href="/admin"
            className="m02-btn m02-btn-secondary"
            onClick={(e) => {
              e.preventDefault();
              navigate("/admin");
            }}
          >
            Panel administrativo
          </a>
        )}
      </>
    );
    return (
      <ChunkErrorBoundary resetKey={url}>
        <AccountPage onNavigate={navigate} renderRoleActions={renderRoleActions} />
      </ChunkErrorBoundary>
    );
  }

  // Propietario HTTPS (/cuenta/establecimientos/**, /cuenta/recursos, /cuenta/disponibilidad, /cuenta/espacio y /cuenta/ocupaciones) — static & M03/M04/CF01 routes before dynamic :id
  const allowCf01Https = appProfile === "https";
  if (
    (allowCf01Https && (path === spatialEntryHttpsRoute || path === occupationsEntryHttpsRoute)) ||
    (allowCf01Https && path === ownerReservasGrasEntryRoute) ||
    path === ownerResourcesEntryHttpsRoute ||
    path === availabilityEntryHttpsRoute ||
    path === "/cuenta/establecimientos" ||
    path.startsWith("/cuenta/establecimientos/")
  ) {
    const isSpatialEntry = allowCf01Https && path === spatialEntryHttpsRoute;
    const isOccupationsEntry = allowCf01Https && path === occupationsEntryHttpsRoute;
    const isOwnerReservasEntry = allowCf01Https && path === ownerReservasGrasEntryRoute;
    const spatialDetailMatch = allowCf01Https
      ? path.match(/^\/cuenta\/establecimientos\/([^/]+)\/espacio$/)
      : null;
    const occupationsDetailMatch = allowCf01Https
      ? path.match(/^\/cuenta\/establecimientos\/([^/]+)\/ocupaciones$/)
      : null;
    const ownerReservasDetailMatch = allowCf01Https
      ? path.match(/^\/cuenta\/establecimientos\/([^/]+)\/reservas-gras$/)
      : null;
    const ownerPagosMatch =
      allowCf01Https && isM08PaymentsFeatureEnabled()
        ? path.match(/^\/cuenta\/pagos$/)
        : null;
    const isSpatialRoute = Boolean(isSpatialEntry || spatialDetailMatch);
    const isOccupationsRoute = Boolean(isOccupationsEntry || occupationsDetailMatch);
    const isOwnerReservasRoute = Boolean(isOwnerReservasEntry || ownerReservasDetailMatch);
    const isOwnerPagosRoute = Boolean(ownerPagosMatch);

    const isResourcesEntry = path === ownerResourcesEntryHttpsRoute;
    const isAvailabilityEntry = path === availabilityEntryHttpsRoute;
    const dispBlocksMatch = path.match(/^\/cuenta\/establecimientos\/([^/]+)\/disponibilidad\/bloques$/);
    const dispSchedMatch = !dispBlocksMatch
      ? path.match(/^\/cuenta\/establecimientos\/([^/]+)\/disponibilidad$/)
      : null;
    const isAvailabilityRoute = Boolean(isAvailabilityEntry || dispBlocksMatch || dispSchedMatch);

    const resListMatch = path.match(/^\/cuenta\/establecimientos\/([^/]+)\/recursos$/);
    const resNewMatch = path.match(/^\/cuenta\/establecimientos\/([^/]+)\/recursos\/nuevo$/);
    const resEditMatch = path.match(/^\/cuenta\/establecimientos\/([^/]+)\/recursos\/([^/]+)\/editar$/);
    const resDetailMatch =
      !resNewMatch && !resEditMatch
        ? path.match(/^\/cuenta\/establecimientos\/([^/]+)\/recursos\/([^/]+)$/)
        : null;
    const isResourcesRoute = Boolean(
      isResourcesEntry || resListMatch || resNewMatch || resEditMatch || resDetailMatch,
    );

    const ownerEditMatch =
      !isResourcesRoute && !isAvailabilityRoute && !isSpatialRoute && !isOccupationsRoute && !isOwnerReservasRoute && !isOwnerPagosRoute
        ? path.match(/^\/cuenta\/establecimientos\/([^/]+)\/editar$/)
        : null;
    const ownerDetailMatch =
      !isResourcesRoute &&
      !isAvailabilityRoute &&
      !isSpatialRoute &&
      !isOccupationsRoute &&
      !isOwnerReservasRoute &&
      !isOwnerPagosRoute &&
      path !== "/cuenta/establecimientos/nuevo" &&
      !ownerEditMatch
        ? path.match(/^\/cuenta\/establecimientos\/([^/]+)$/)
        : null;

    const activeEstId =
      spatialDetailMatch?.[1] ??
      occupationsDetailMatch?.[1] ??
      ownerReservasDetailMatch?.[1] ??
      dispBlocksMatch?.[1] ??
      dispSchedMatch?.[1] ??
      resListMatch?.[1] ??
      resNewMatch?.[1] ??
      resEditMatch?.[1] ??
      resDetailMatch?.[1] ??
      ownerEditMatch?.[1] ??
      ownerDetailMatch?.[1];

    const ownerNav: PortalNavItem[] = [
      {
        id: "owner-list",
        label: "Mis establecimientos",
        mobileLabel: "Establec.",
        href: "/cuenta/establecimientos",
        active: path === "/cuenta/establecimientos",
        icon: <M02Icon kind="places" size={18} />,
      },
      {
        id: "owner-new",
        label: "Nuevo establecimiento",
        mobileLabel: "Nuevo",
        href: "/cuenta/establecimientos/nuevo",
        active: path === "/cuenta/establecimientos/nuevo",
        icon: <M02Icon kind="add" size={18} />,
      },
      {
        id: "owner-resources",
        label: "Recursos",
        mobileLabel: "Recursos",
        href: activeEstId ? ownerResourcesHttpsRoute(segment(activeEstId)) : ownerResourcesEntryHttpsRoute,
        active: isResourcesRoute,
        icon: <M02Icon kind="places" size={18} />,
      },
      {
        id: "owner-availability",
        label: "Disponibilidad",
        mobileLabel: "Horarios",
        href: activeEstId ? ownerScheduleHttpsRoute(segment(activeEstId)) : availabilityEntryHttpsRoute,
        active: isAvailabilityRoute,
        icon: <M02Icon kind="dashboard" size={18} />,
      },
      ...(allowCf01Https
        ? [
            {
              id: "owner-spatial",
              label: "Configuración de canchas",
              mobileLabel: "Canchas",
              href: activeEstId ? ownerSpatialHttpsRoute(segment(activeEstId)) : spatialEntryHttpsRoute,
              active: isSpatialRoute,
              icon: <M02Icon kind="places" size={18} />,
            },
            {
              id: "owner-occupations",
              label: "Agenda operativa",
              mobileLabel: "Agenda",
              href: activeEstId ? ownerOccupationsHttpsRoute(segment(activeEstId)) : occupationsEntryHttpsRoute,
              active: isOccupationsRoute,
              icon: <M02Icon kind="dashboard" size={18} />,
            },
            {
              id: "owner-reservas",
              label: "Reservas",
              mobileLabel: "Reservas",
              href: activeEstId ? ownerReservasGrasRoute(segment(activeEstId)) : ownerReservasGrasEntryRoute,
              active: isOwnerReservasRoute,
              icon: <M02Icon kind="dashboard" size={18} />,
            },
          ]
        : []),
      {
        id: "owner-account",
        label: "Mi cuenta",
        mobileLabel: "Cuenta",
        href: accountRoute,
        active: false,
        icon: <M02Icon kind="account" size={18} />,
      },
    ];

    let ownerPage = <OwnerHttpsListPage onNavigate={navigate} />;
    let breadcrumb = "Propietario / Mis establecimientos";
    if (ownerPagosMatch) {
      ownerPage = <OwnerVinculoFinancieroPanel onNavigate={navigate} />;
      breadcrumb = "Propietario / Pagos / Vínculo financiero";
    } else if (isOwnerReservasEntry) {
      ownerPage = (
        <EntradaEstablecimientoActivo rutaDe={ownerReservasGrasRoute} onReplace={replaceNavigate}>
          <OwnerReservasGrasEntryPage onNavigate={navigate} />
        </EntradaEstablecimientoActivo>
      );
      breadcrumb = "Propietario / Reservas de gras";
    } else if (ownerReservasDetailMatch) {
      ownerPage = (
        <OwnerReservasGrasHttpsPage
          establecimientoId={segment(ownerReservasDetailMatch[1])}
          onNavigate={navigate}
          enfoque={leerEnfoqueReservaPropietario(url.split("?")[1] ?? "")}
        />
      );
      breadcrumb = "Propietario / Reservas de gras / Listado";
    } else if (isSpatialEntry) {
      ownerPage = (
        <EntradaEstablecimientoActivo rutaDe={ownerSpatialHttpsRoute} onReplace={replaceNavigate}>
          <OwnerSpatialEntryPage onNavigate={navigate} />
        </EntradaEstablecimientoActivo>
      );
      breadcrumb = "Propietario / Configuración de canchas";
    } else if (spatialDetailMatch) {
      ownerPage = (
        <OwnerSpatialConfigHttpsPage
          establecimientoId={segment(spatialDetailMatch[1])}
          onNavigate={navigate}
        />
      );
      breadcrumb = "Propietario / Configuración de canchas";
    } else if (isOccupationsEntry) {
      ownerPage = (
        <EntradaEstablecimientoActivo rutaDe={ownerOccupationsHttpsRoute} onReplace={replaceNavigate}>
          <OwnerOccupationsEntryPage onNavigate={navigate} />
        </EntradaEstablecimientoActivo>
      );
      breadcrumb = "Propietario / Agenda operativa";
    } else if (occupationsDetailMatch) {
      ownerPage = (
        <OwnerOccupationsHttpsPage
          establecimientoId={segment(occupationsDetailMatch[1])}
          onNavigate={navigate}
          renderDetalleReserva={(props) => (
            <Suspense fallback={null}>
              <ResumenReservaAgenda {...props} onNavigate={navigate} />
            </Suspense>
          )}
        />
      );
      breadcrumb = "Propietario / Agenda operativa / Ocupaciones";
    } else if (isAvailabilityEntry) {
      ownerPage = (
        <EntradaEstablecimientoActivo rutaDe={ownerScheduleHttpsRoute} onReplace={replaceNavigate}>
          <OwnerAvailabilityEntryPage onNavigate={navigate} />
        </EntradaEstablecimientoActivo>
      );
      breadcrumb = "Propietario / Disponibilidad";
    } else if (dispBlocksMatch) {
      ownerPage = (
        <OwnerBlocksPreviewHttpsPage
          establecimientoId={segment(dispBlocksMatch[1])}
          onNavigate={navigate}
        />
      );
      breadcrumb = "Propietario / Disponibilidad / Bloques generados";
    } else if (dispSchedMatch) {
      ownerPage = (
        <OwnerScheduleHttpsPage
          establecimientoId={segment(dispSchedMatch[1])}
          onNavigate={navigate}
        />
      );
      breadcrumb = "Propietario / Disponibilidad / Horario semanal";
    } else if (isResourcesEntry) {
      ownerPage = (
        <EntradaEstablecimientoActivo rutaDe={ownerResourcesHttpsRoute} onReplace={replaceNavigate}>
          <OwnerResourcesEntryPage onNavigate={navigate} />
        </EntradaEstablecimientoActivo>
      );
      breadcrumb = "Propietario / Recursos";
    } else if (resNewMatch) {
      ownerPage = (
        <OwnerResourceHttpsFormPage
          mode="create"
          establecimientoId={segment(resNewMatch[1])}
          onNavigate={navigate}
        />
      );
      breadcrumb = "Propietario / Recursos / Registrar recurso";
    } else if (resEditMatch) {
      ownerPage = (
        <OwnerResourceHttpsFormPage
          mode="edit"
          establecimientoId={segment(resEditMatch[1])}
          recursoId={segment(resEditMatch[2])}
          onNavigate={navigate}
        />
      );
      breadcrumb = "Propietario / Recursos / Editar recurso";
    } else if (resDetailMatch) {
      ownerPage = (
        <OwnerResourceHttpsDetailPage
          establecimientoId={segment(resDetailMatch[1])}
          recursoId={segment(resDetailMatch[2])}
          onNavigate={navigate}
        />
      );
      breadcrumb = "Propietario / Recursos / Detalle del recurso";
    } else if (resListMatch) {
      ownerPage = (
        <OwnerResourcesHttpsListPage
          establecimientoId={segment(resListMatch[1])}
          onNavigate={navigate}
        />
      );
      breadcrumb = "Propietario / Recursos / Inventario";
    } else if (path === "/cuenta/establecimientos/nuevo") {
      ownerPage = <OwnerHttpsFormPage mode="create" onNavigate={navigate} />;
      breadcrumb = "Propietario / Mis establecimientos / Nuevo establecimiento";
    } else if (ownerEditMatch) {
      ownerPage = (
        <OwnerHttpsFormPage mode="edit" establecimientoId={segment(ownerEditMatch[1])} onNavigate={navigate} />
      );
      breadcrumb = "Propietario / Mis establecimientos / Editar";
    } else if (ownerDetailMatch) {
      ownerPage = <OwnerHttpsDetailPage establecimientoId={segment(ownerDetailMatch[1])} onNavigate={navigate} />;
      breadcrumb = "Propietario / Mis establecimientos / Detalle";
    } else if (path !== "/cuenta/establecimientos") {
      ownerPage = (
        <div className="m02-glass-card">
          <h1>Página no encontrada</h1>
          <a
            href="/cuenta/establecimientos"
            className="text-link"
            onClick={(e) => {
              e.preventDefault();
              navigate("/cuenta/establecimientos");
            }}
          >
            Volver a mis establecimientos
          </a>
        </div>
      );
    }

    return (
      <OwnerEstablishmentProvider urlEstId={activeEstId ? segment(activeEstId) : null}>
        <PortalShellLayout roleBadge="Propietario" breadcrumb={breadcrumb} navItems={ownerNav} onNavigate={navigate}>
          <OwnerEstablishmentSelector currentPath={path} onNavigate={navigate} />
          <ChunkErrorBoundary resetKey={url}>
            {ownerPage}
          </ChunkErrorBoundary>
        </PortalShellLayout>
      </OwnerEstablishmentProvider>
    );
  }

  // Administrador HTTPS (/admin/**) — compuesto en app/ sin 9.º módulo (ADR-001)
  if (path === adminHomeRoute || path.startsWith("/admin/")) {
    const adminUserDetailMatch = path.match(/^\/admin\/usuarios\/([^/]+)$/);
    const adminOwnerReqDetailMatch = path.match(/^\/admin\/solicitudes\/([^/]+)$/);
    const adminDetailMatch = path.match(/^\/admin\/establecimientos\/([^/]+)$/);
    const adminNav: PortalNavItem[] = [
      {
        id: "admin-home",
        label: "Inicio",
        mobileLabel: "Inicio",
        href: adminHomeRoute,
        active: path === adminHomeRoute,
        icon: <M02Icon kind="dashboard" size={18} />,
      },
      {
        id: "admin-users",
        label: "Usuarios",
        mobileLabel: "Usuarios",
        href: adminUsersRoute,
        active: path === adminUsersRoute || Boolean(adminUserDetailMatch),
        icon: <M02Icon kind="account" size={18} />,
      },
      {
        id: "admin-owner-requests",
        label: "Solicitudes de propietarios",
        mobileLabel: "Solicitudes",
        href: adminOwnerRequestsRoute,
        active: path === adminOwnerRequestsRoute || Boolean(adminOwnerReqDetailMatch),
        icon: <M02Icon kind="check" size={18} />,
      },
      {
        id: "admin-inbox",
        label: "Establecimientos",
        mobileLabel: "Establec.",
        href: "/admin/establecimientos",
        active: path === "/admin/establecimientos" || Boolean(adminDetailMatch),
        icon: <M02Icon kind="places" size={18} />,
      },
      {
        id: "admin-account",
        label: "Mi cuenta",
        mobileLabel: "Cuenta",
        href: accountRoute,
        active: false,
        icon: <M02Icon kind="account" size={18} />,
      },
    ];

    let adminPage = <AdminSummaryPage onNavigate={navigate} />;
    let breadcrumb = "Administrador / Inicio";
    if (path === adminUsersRoute) {
      adminPage = <AdminUsersPage onNavigate={navigate} />;
      breadcrumb = "Administrador / Usuarios";
    } else if (adminUserDetailMatch) {
      adminPage = <AdminUserDetailPage usuarioId={segment(adminUserDetailMatch[1])} onNavigate={navigate} />;
      breadcrumb = "Administrador / Usuarios / Detalle de cuenta";
    } else if (path === adminOwnerRequestsRoute) {
      adminPage = <AdminOwnerRequestsPage onNavigate={navigate} />;
      breadcrumb = "Administrador / Solicitudes de propietarios";
    } else if (adminOwnerReqDetailMatch) {
      adminPage = (
        <AdminOwnerRequestDetailPage solicitudId={segment(adminOwnerReqDetailMatch[1])} onNavigate={navigate} />
      );
      breadcrumb = "Administrador / Solicitudes de propietarios / Revisión";
    } else if (path === "/admin/establecimientos") {
      adminPage = <AdminEstablishmentsPage mode="inbox" onNavigate={navigate} />;
      breadcrumb = "Administrador / Establecimientos";
    } else if (adminDetailMatch) {
      adminPage = <AdminReviewDetailPage establecimientoId={segment(adminDetailMatch[1])} onNavigate={navigate} />;
      breadcrumb = "Administrador / Establecimientos / Revisión y detalle";
    } else if (path !== adminHomeRoute) {
      adminPage = (
        <div className="m02-glass-card">
          <h1>Página no encontrada</h1>
          <a
            href={adminHomeRoute}
            className="text-link"
            onClick={(e) => {
              e.preventDefault();
              navigate(adminHomeRoute);
            }}
          >
            Volver al inicio administrativo
          </a>
        </div>
      );
    }

    return (
      <PortalShellLayout roleBadge="Administrador" breadcrumb={breadcrumb} navItems={adminNav} onNavigate={navigate}>
        <ChunkErrorBoundary resetKey={url}>
          {adminPage}
        </ChunkErrorBoundary>
      </PortalShellLayout>
    );
  }

  const catalogActive = path === "/establecimientos" || path.startsWith("/establecimientos/");
  const eventActive = path.startsWith("/solicitudes/");
  const courtAgenda = path.match(/^\/establecimientos\/([^/]+)\/recursos\/([^/]+)$/);
  const operacionGras = path.match(/^\/operaciones-gras\/([^/]+)$/);
  const reservaGrasDetail = path.match(/^\/reservas-gras\/([^/]+)$/);
  const detail = path.match(/^\/establecimientos\/([^/]+)$/);
  const request = path.match(/^\/solicitudes\/([^/]+)$/);
  const catalogQuery = new URLSearchParams(location.search).get("catalogo");
  const backUrl = "/establecimientos" + (catalogQuery ? "?" + new URLSearchParams(catalogQuery).toString() : "");
  const useHttpsPublic = appProfile === "https";

  let page = null;
  if (path === "/") page = <HomePage />;
  else if (path === "/establecimientos") {
    page = useHttpsPublic || !CatalogPage ? <PublicCatalogPage onNavigate={navigate} /> : <CatalogPage />;
  } else if (path === "/solicitudes/nueva" && EventRequestPage) page = <EventRequestPage />;
  else if (path === misReservasGrasRoute && useHttpsPublic) {
    page = <MisReservasGrasHttpsPage onNavigate={navigate} />;
  } else if (reservaGrasDetail && useHttpsPublic) {
    page = <DetalleReservaGrasHttpsPage reservaId={segment(reservaGrasDetail[1])} onNavigate={navigate} />;
  } else if (operacionGras && useHttpsPublic) {
    const paymentsEnabled = isM08PaymentsFeatureEnabled();
    page = (
      <OperacionGrasHttpsPage
        procesoId={segment(operacionGras[1])}
        onNavigate={navigate}
        renderCheckoutPanel={
          paymentsEnabled
            ? (op, _onReload, resumen) =>
                ["retenida", "confirmada", "expirada"].includes(op.estado) ? (
                  <CheckoutPagosPanel
                    procesoId={op.procesoId}
                    reservaConfirmadaId={op.estado === "confirmada" ? op.reservaId ?? undefined : undefined}
                    onNavigate={navigate}
                    reservaResumen={resumen}

                  />
                ) : null
            : undefined
        }
      />
    );
  } else if (courtAgenda) {
    page = useHttpsPublic || !CourtAgendaPage ? (
      <CourtAgendaHttpsPage
        establishmentId={segment(courtAgenda[1])}
        resourceId={segment(courtAgenda[2])}
        onNavigate={navigate}
      />
    ) : (
      <CourtAgendaPage establishmentId={segment(courtAgenda[1])} resourceId={segment(courtAgenda[2])} />
    );
  } else if (detail) {
    page = useHttpsPublic || !PlaceDetailPage ? (
      <PublicPlaceDetailPage
        id={segment(detail[1])}
        onNavigate={navigate}
        getCourtAgendaUrl={courtAgendaRoute}
      />
    ) : (
      <PlaceDetailPage
        id={segment(detail[1])}
        backUrl={backUrl}
        getCourtAgendaUrl={courtAgendaRoute}
        renderFallbackAvailability={(resources) =>
          CourtAvailabilityPanel ? <CourtAvailabilityPanel resources={resources} /> : null
        }
      />
    );
  } else if (request && RequestDetailPage) page = <RequestDetailPage id={segment(request[1])} />;
  else {
    page = (
      <div className="state">
        <h1>Página no encontrada</h1>
        <a className="text-link" href="/">
          Volver al inicio
        </a>
      </div>
    );
  }

  return (
    <PublicLayout path={path} catalogActive={catalogActive} detail={Boolean(detail)} eventActive={eventActive}>
      <ChunkErrorBoundary resetKey={url}>
        {page}
      </ChunkErrorBoundary>
    </PublicLayout>
  );
}
