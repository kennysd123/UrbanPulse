import { useEffect, useState } from "react";
import { CourtAgendaPage, CourtAvailabilityPanel, courtAgendaRoute } from "../modules/disponibilidad";
import { CatalogPage, HomePage, PlaceDetailPage } from "../modules/establecimientos";
import { EventRequestPage, RequestDetailPage } from "../modules/solicitudes";
import {
  AccountPage,
  accountRoute,
  LoginPage,
  loginRoute,
  RegisterPage,
  registerRoute,
} from "../modules/usuarios";
import { OwnerLayout } from "./layouts/OwnerLayout";
import { PublicLayout } from "./layouts/PublicLayout";

function segment(value: string) {
  try { return decodeURIComponent(value); }
  catch { return value; }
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

  const path = url.split("?")[0].replace(/\/+$/, "") || "/";
  if (path === "/propietario" || path.startsWith("/propietario/")) return <OwnerLayout />;
  if (path === loginRoute) return <LoginPage onNavigate={navigate} />;
  if (path === registerRoute) return <RegisterPage onNavigate={navigate} />;
  if (path === accountRoute) return <AccountPage onNavigate={navigate} />;

  const catalogActive = path === "/establecimientos" || path.startsWith("/establecimientos/");
  const eventActive = path.startsWith("/solicitudes/");
  const courtAgenda = path.match(/^\/establecimientos\/([^/]+)\/recursos\/([^/]+)$/);
  const detail = path.match(/^\/establecimientos\/([^/]+)$/);
  const request = path.match(/^\/solicitudes\/([^/]+)$/);
  const catalogQuery = new URLSearchParams(location.search).get("catalogo");
  const backUrl = "/establecimientos" + (catalogQuery ? "?" + new URLSearchParams(catalogQuery).toString() : "");

  let page = null;
  if (path === "/") page = <HomePage />;
  else if (path === "/establecimientos") page = <CatalogPage />;
  else if (path === "/solicitudes/nueva") page = <EventRequestPage />;
  else if (courtAgenda) page = <CourtAgendaPage establishmentId={segment(courtAgenda[1])} resourceId={segment(courtAgenda[2])} />;
  else if (detail) {
    page = (
      <PlaceDetailPage
        id={segment(detail[1])}
        backUrl={backUrl}
        getCourtAgendaUrl={courtAgendaRoute}
        renderFallbackAvailability={(resources) => <CourtAvailabilityPanel resources={resources} />}
      />
    );
  }
  else if (request) page = <RequestDetailPage id={segment(request[1])} />;
  else page = <div className="state"><h1>Página no encontrada</h1><a className="text-link" href="/">Volver al inicio</a></div>;

  return (
    <PublicLayout
      path={path}
      catalogActive={catalogActive}
      detail={Boolean(detail)}
      eventActive={eventActive}
    >
      {page}
    </PublicLayout>
  );
}
