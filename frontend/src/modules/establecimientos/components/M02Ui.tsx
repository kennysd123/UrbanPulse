import { useEffect, useRef, type ReactNode } from "react";
import "./m02.css";
import canchasGlass from "../../../assets/icons/categories/glass/canchas.svg";
import karaokesGlass from "../../../assets/icons/categories/glass/karaokes.svg";
import recreosGlass from "../../../assets/icons/categories/glass/recreos.svg";
import salonesGlass from "../../../assets/icons/categories/glass/salones.svg";
import {
  formatM02Categoria,
  type M02Categoria,
  type M02EstadoPublicacion,
  type M02Navegacion,
} from "../types/establecimiento.https";

const glassByCategory: Record<M02Categoria, string> = {
  cancha: canchasGlass,
  karaoke: karaokesGlass,
  salon: salonesGlass,
  recreo: recreosGlass,
};

export function M02Icon({
  kind,
  size = 18,
}: {
  kind: "dashboard" | "places" | "add" | "account" | "check" | "ban" | "edit" | "warn" | "whatsapp" | "pin";
  size?: number;
}) {
  const common = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  switch (kind) {
    case "dashboard":
      return <svg {...common}><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></svg>;
    case "places":
      return <svg {...common}><path d="M3 21h18" /><path d="M5 21V7l7-4 7 4v14" /><path d="M9 21v-6h6v6" /></svg>;
    case "add":
      return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 8v8M8 12h8" /></svg>;
    case "account":
      return <svg {...common}><circle cx="12" cy="8" r="4" /><path d="M4 20c1.8-3.5 5-5 8-5s6.2 1.5 8 5" /></svg>;
    case "check":
      return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="m9 12 2 2 4-4" /></svg>;
    case "ban":
      return <svg {...common}><circle cx="12" cy="12" r="9" /><path d="M8 12h8" /></svg>;
    case "edit":
      return <svg {...common}><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>;
    case "warn":
      return <svg {...common}><path d="M12 9v4" /><path d="M12 17h.01" /><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z" /></svg>;
    case "whatsapp":
      return <svg {...common}><path d="M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20l1.2-5.1A8.5 8.5 0 1 1 21 11.5Z" /></svg>;
    case "pin":
      return <svg {...common}><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11Z" /><circle cx="12" cy="10" r="2.5" /></svg>;
  }
}

export function EstablishmentStatusBadge({ estado }: { estado: M02EstadoPublicacion }) {
  if (estado === "publicado") {
    return (
      <span className="m02-badge is-publicado">
        <M02Icon kind="check" size={14} />
        <span>Publicado</span>
      </span>
    );
  }
  if (estado === "retirado") {
    return (
      <span className="m02-badge is-retirado">
        <M02Icon kind="ban" size={14} />
        <span>Retirado</span>
      </span>
    );
  }
  return (
    <span className="m02-badge is-borrador">
      <M02Icon kind="edit" size={14} />
      <span>Borrador</span>
    </span>
  );
}

export function CategoryPlaceholderArt({ categoria }: { categoria: M02Categoria }) {
  return (
    <div className="m02-cat-art" aria-hidden="true">
      <img src={glassByCategory[categoria]} alt="" width="56" height="56" />
      <span>Ilustración referencial · {formatM02Categoria(categoria)}</span>
    </div>
  );
}

export const M02_FORM_STEPS = [
  "Información general",
  "Ubicación",
  "Contacto",
  "Fotografías",
  "Vista previa",
  "Confirmación",
] as const;

export function EstablishmentFormStepper({
  currentStep,
  onSelectStep,
}: {
  currentStep: number;
  onSelectStep: (step: number) => void;
}) {
  return (
    <>
    <nav className="m02-stepper" aria-label="Pasos del formulario">
      {M02_FORM_STEPS.map((label, index) => {
        const active = index === currentStep;
        const done = index < currentStep;
        return (
          <button
            key={label}
            type="button"
            className={`m02-step-btn${active ? " is-active" : ""}${done ? " is-done" : ""}`}
            aria-current={active ? "step" : undefined}
            aria-label={`Paso ${index + 1}: ${label}`}
            onClick={() => onSelectStep(index)}
          >
            <span className="m02-step-num">{index + 1}</span>
            <span className="m02-step-label">{label}</span>
          </button>
        );
      })}
    </nav>
    {/* ADM01-E §8.4: en móvil las etiquetas se ocultan; se muestra el contexto del paso actual. */}
    <p className="m02-step-context" aria-live="polite">
      {pasoActualTexto(currentStep)}
    </p>
    </>
  );
}

export function pasoActualTexto(currentStep: number): string {
  const indice = Math.min(Math.max(currentStep, 0), M02_FORM_STEPS.length - 1);
  return `Paso ${indice + 1} de ${M02_FORM_STEPS.length} · ${M02_FORM_STEPS[indice]}`;
}

export function ConfirmModal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const target = dialogRef.current;
    const focusable = target?.querySelector<HTMLElement>("button, input, textarea, [tabindex]:not([tabindex='-1'])");
    (focusable ?? target)?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="m02-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        ref={dialogRef}
        className="m02-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="m02-modal-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="m02-modal-title" style={{ margin: 0, fontSize: "1.15rem" }}>{title}</h2>
        {children}
      </div>
    </div>
  );
}

export function computeLoadedIndicators<T extends { estadoPublicacion: M02EstadoPublicacion }>(
  items: T[],
  navegacion: M02Navegacion | null,
) {
  const isCompleteCollection = Boolean(
    navegacion &&
      navegacion.desplazamiento === 0 &&
      !navegacion.hayMas &&
      !navegacion.limiteNavegacionAlcanzado,
  );
  const borradores = items.filter((i) => i.estadoPublicacion === "borrador").length;
  const publicados = items.filter((i) => i.estadoPublicacion === "publicado").length;
  const retirados = items.filter((i) => i.estadoPublicacion === "retirado").length;
  return {
    isCompleteCollection,
    scopeLabel: isCompleteCollection ? "Colección completa" : "Resultados cargados",
    totalLabel: isCompleteCollection ? String(items.length) : `${items.length} (en página)`,
    borradores,
    publicados,
    retirados,
  };
}
