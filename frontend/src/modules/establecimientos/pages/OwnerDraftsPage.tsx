import { useEffect, useRef, useState, type FormEvent } from "react";
import { ApiError } from "../../../shared/api/httpClient";
import { OwnerHeading, OwnerLink, type Navigate } from "../../../shared/components/OwnerUi";
import { EmptyState, Loading } from "../../../shared/components/States";
import { useRead } from "../../../shared/hooks/useRead";
import { PrivateError, type OwnerSession } from "../../usuarios";
import {
  draftApiPath,
  draftRoute,
  establishmentResourcesRoute,
  ownerPath,
  ownerRoute,
  writeOwnerDraft,
} from "../api/establecimientos.api";
import { CategoryIcon } from "../components/CategoryIcon";
import {
  categories,
  districts,
  type Category,
  type District,
  type Draft,
  type DraftChanges,
  type DraftInput,
} from "../types/establecimiento";

const missing = "Borrador no encontrado.";

export function DraftCards({ drafts, navigate }: { drafts: Draft[]; navigate: Navigate }) {
  if (!drafts.length) return <EmptyState title="Aún no hay borradores." />;
  return (
    <div className="owner-card-grid">
      {drafts.map((draft) => (
        <article className="panel owner-draft-card" key={draft.establecimientoId}>
          <div className="owner-card-top"><CategoryIcon category={draft.categoria} /><span className="draft-badge">Borrador</span></div>
          <h3>{draft.nombrePublico}</h3>
          <p>{categories[draft.categoria].singular} · {districts[draft.ubicacion.distrito]}</p>
          <p>{draft.ubicacion.direccionCivil}</p>
          <div className="owner-actions">
            <OwnerLink className="button secondary" to={draftRoute(draft.establecimientoId)} navigate={navigate}>Ver detalle</OwnerLink>
            <OwnerLink className="text-link" to={draftRoute(draft.establecimientoId) + "/editar"} navigate={navigate}>Editar</OwnerLink>
          </div>
        </article>
      ))}
    </div>
  );
}

export function DraftEntry({ session, id, edit, notice }: { session: OwnerSession; id?: string; edit?: boolean; notice?: string }) {
  if (!id) return <DraftForm session={session} />;
  return <ExistingDraft session={session} id={id} edit={edit} notice={notice} />;
}

function ExistingDraft({ session, id, edit, notice }: { session: OwnerSession; id: string; edit?: boolean; notice?: string }) {
  const { result, retry } = useRead<Draft>(draftApiPath(id), session.bearer);
  if (result.status === "loading") return <Loading text="Cargando borrador…" />;
  if (result.status === "error") return <PrivateError session={session} retry={retry} error={result.error} missing={missing} />;
  if (edit) return <DraftForm session={session} draft={result.data} />;
  const draft = result.data;
  const { ubicacion, categoria } = draft;
  return (
    <>
      <OwnerLink className="back-link" to={ownerRoute} navigate={session.navigate}>← Mis establecimientos</OwnerLink>
      <OwnerHeading title="Detalle del establecimiento">{draft.nombrePublico}</OwnerHeading>
      {notice && <p className="owner-notice" role="status">{notice}</p>}
      <div className="owner-detail-grid">
        <section className="panel">
          <div className="owner-card-top"><CategoryIcon category={categoria} variant="outline" /><span className="draft-badge">Borrador</span></div>
          <h2>{draft.nombrePublico}</h2>
          <dl className="detail-values">
            <div><dt>Categoría</dt><dd>{categories[categoria].singular}</dd></div>
            {draft.descripcionPublica && <div className="full"><dt>Descripción</dt><dd>{draft.descripcionPublica}</dd></div>}
          </dl>
          <div className="owner-actions">
            <OwnerLink className="button primary" to={draftRoute(id) + "/editar"} navigate={session.navigate}>Editar establecimiento</OwnerLink>
            <OwnerLink className="button secondary" to={establishmentResourcesRoute(id)} navigate={session.navigate}>Gestionar recursos</OwnerLink>
          </div>
        </section>
        <section className="panel">
          <h2>Ubicación</h2>
          <dl className="detail-values">
            <div><dt>Distrito</dt><dd>{districts[ubicacion.distrito]}</dd></div>
            <div><dt>Dirección</dt><dd>{ubicacion.direccionCivil}</dd></div>
            {ubicacion.referencia && <div><dt>Referencia</dt><dd>{ubicacion.referencia}</dd></div>}
            {ubicacion.coordenadas && <div className="full"><dt>Coordenadas</dt><dd>{ubicacion.coordenadas.latitud}, {ubicacion.coordenadas.longitud}</dd></div>}
          </dl>
        </section>
      </div>
    </>
  );
}

function formData(values: FormData, existing?: Draft): DraftInput | undefined {
  const get = (field: string) => String(values.get(field) ?? "").trim();
  const nombrePublico = get("nombre");
  const categoria = existing?.categoria ?? get("categoria");
  const distrito = get("distrito");
  const direccionCivil = get("direccion");
  const descripcionPublica = get("descripcion");
  const referencia = get("referencia");
  const latitude = get("latitud");
  const longitude = get("longitud");
  if (!nombrePublico || !direccionCivil || !Object.hasOwn(categories, categoria) || !Object.hasOwn(districts, distrito)) return;

  let coordenadas: DraftInput["ubicacion"]["coordenadas"];
  if (latitude || longitude) {
    const latitud = Number(latitude);
    const longitud = Number(longitude);
    if (!latitude || !longitude || !Number.isFinite(latitud) || !Number.isFinite(longitud) ||
      Math.abs(latitud) > 90 || Math.abs(longitud) > 180) return;
    coordenadas = { latitud, longitud };
  }

  return {
    nombrePublico,
    categoria: categoria as Category,
    ...(descripcionPublica && { descripcionPublica }),
    ubicacion: { distrito: distrito as District, direccionCivil, ...(referencia && { referencia }), ...(coordenadas && { coordenadas }) },
  };
}

function changesFor(previous: Draft, next: DraftInput): DraftChanges {
  const changes: DraftChanges = {};
  const location: NonNullable<DraftChanges["ubicacion"]> = {};
  if (previous.nombrePublico !== next.nombrePublico) changes.nombrePublico = next.nombrePublico;
  if (previous.descripcionPublica !== next.descripcionPublica) changes.descripcionPublica = next.descripcionPublica ?? null;
  const before = previous.ubicacion;
  const after = next.ubicacion;
  if (before.distrito !== after.distrito) location.distrito = after.distrito;
  if (before.direccionCivil !== after.direccionCivil) location.direccionCivil = after.direccionCivil;
  if (before.referencia !== after.referencia) location.referencia = after.referencia ?? null;
  if (before.coordenadas?.latitud !== after.coordenadas?.latitud || before.coordenadas?.longitud !== after.coordenadas?.longitud) {
    location.coordenadas = after.coordenadas ?? null;
  }
  if (Object.keys(location).length) changes.ubicacion = location;
  return changes;
}

function DraftForm({ session, draft }: { session: OwnerSession; draft?: Draft }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();
  const controller = useRef<AbortController>(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (controller.current) return;
    const input = formData(new FormData(event.currentTarget), draft);
    if (!input) { setMessage("Revisa los campos obligatorios y completa ambas coordenadas si las usas."); return; }
    const body = draft ? changesFor(draft, input) : input;
    if (!Object.keys(body).length) { setMessage("Aún no hay cambios para guardar."); return; }
    const pending = new AbortController();
    controller.current = pending;
    setBusy(true);
    setMessage(undefined);
    try {
      const saved = await writeOwnerDraft<Draft>(draft ? draftApiPath(draft.establecimientoId) : ownerPath, draft ? "PATCH" : "POST",
        session.bearer, body, pending.signal);
      if (!pending.signal.aborted) {
        session.navigate(draftRoute(saved.establecimientoId), draft ? "Cambios guardados." : "Borrador registrado.");
      }
    } catch (error) {
      if (pending.signal.aborted) return;
      const status = error instanceof ApiError ? error.status : 0;
      if (status === 401) { session.expired(); return; }
      if (status === 403) setMessage("Acceso denegado para esta operación.");
      else if (status === 404) setMessage(missing);
      else if (status === 400 || status === 413 || status === 415) setMessage("La API rechazó los datos. Revisa los campos del borrador.");
      else if (status === 503) setMessage("El servicio del propietario no está disponible. Consulta tus borradores antes de repetir el envío.");
      else setMessage("No se pudo confirmar el guardado. Consulta tus borradores antes de repetir el envío.");
    } finally {
      controller.current = null;
      if (!pending.signal.aborted) setBusy(false);
    }
  }

  const back = draft ? draftRoute(draft.establecimientoId) : ownerRoute;
  return (
    <>
      <OwnerLink className="back-link" to={back} navigate={session.navigate}>← {draft ? "Ver detalle" : "Mis establecimientos"}</OwnerLink>
      <OwnerHeading title={draft ? "Editar establecimiento" : "Registrar establecimiento"}>
        {draft ? draft.nombrePublico : "Completa los datos para crear un borrador."}
      </OwnerHeading>
      <form className="panel owner-form" onSubmit={submit}>
        <fieldset disabled={busy}>
          <div className="owner-detail-grid">
            <section>
              <h2>Datos principales</h2>
              <label>Nombre del establecimiento<input name="nombre" required defaultValue={draft?.nombrePublico} /></label>
              <label htmlFor="draft-category">Categoría</label>
              <select id="draft-category" name="categoria" required disabled={Boolean(draft)} defaultValue={draft?.categoria ?? ""}>
                <option value="" disabled>Selecciona una categoría</option>
                {Object.entries(categories).map(([id, label]) => <option key={id} value={id}>{label.singular}</option>)}
              </select>
              <label>Descripción pública <span className="muted">(opcional)</span>
                <textarea name="descripcion" rows={3} defaultValue={draft?.descripcionPublica} />
              </label>
            </section>
            <section>
              <h2>Ubicación y referencia</h2>
              <label htmlFor="draft-district">Distrito</label>
              <select id="draft-district" name="distrito" required defaultValue={draft?.ubicacion.distrito ?? ""}>
                <option value="" disabled>Selecciona un distrito</option>
                {Object.entries(districts).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
              </select>
              <label>Dirección<input name="direccion" required defaultValue={draft?.ubicacion.direccionCivil} /></label>
              <label>Referencia <span className="muted">(opcional)</span><input name="referencia" defaultValue={draft?.ubicacion.referencia} /></label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label>Latitud<input name="latitud" type="number" step="any" min="-90" max="90" defaultValue={draft?.ubicacion.coordenadas?.latitud} /></label>
                <label>Longitud<input name="longitud" type="number" step="any" min="-180" max="180" defaultValue={draft?.ubicacion.coordenadas?.longitud} /></label>
              </div>
            </section>
          </div>
          <div className="owner-actions">
            <button type="submit" className="button primary">{busy ? "Guardando…" : draft ? "Guardar cambios" : "Registrar borrador"}</button>
            <OwnerLink to={back} navigate={session.navigate} className="button secondary">Cancelar</OwnerLink>
          </div>
        </fieldset>
        {busy && <p className="owner-notice" role="status">Enviando datos del borrador…</p>}
        {message && <p className="owner-notice owner-problem" role="alert">{message}</p>}
      </form>
    </>
  );
}
