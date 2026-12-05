import { useId } from "react";
import { joinCivilDateTime, splitCivilDateTime } from "../utils/civilDateTime";

export type Cf01IconKind =
  | "space"
  | "calendar"
  | "coverage"
  | "maintenance"
  | "cleaning"
  | "repair"
  | "closure"
  | "other"
  | "commitment"
  | "history"
  | "plus"
  | "refresh"
  | "save"
  | "info"
  | "edit"
  | "clock";

export function Cf01Icon({ kind, size = 18 }: { kind: Cf01IconKind; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.9,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  switch (kind) {
    case "space":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="16" rx="2.5" />
          <path d="M12 4v16" />
          <circle cx="12" cy="12" r="2.2" />
        </svg>
      );
    case "calendar":
      return (
        <svg {...common}>
          <rect x="3" y="4" width="18" height="17" rx="2.5" />
          <path d="M8 2v4M16 2v4M3 10h18" />
        </svg>
      );
    case "coverage":
      return (
        <svg {...common}>
          <path d="M12 3 4.5 6.2V11.8c0 4.6 3.2 8.2 7.5 9.2 4.3-1 7.5-4.6 7.5-9.2V6.2L12 3Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
      );
    case "maintenance":
      return (
        <svg {...common}>
          <path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17l3 3 5.3-5.3a4 4 0 0 0 5.4-5.4l-2.2 2.2-2.8-2.8 2-2.4Z" />
        </svg>
      );
    case "cleaning":
      return (
        <svg {...common}>
          <path d="M12 3v4M5 10h14l-1.5 10h-11L5 10Z" />
          <path d="M9 14v3M15 14v3" />
        </svg>
      );
    case "repair":
      return (
        <svg {...common}>
          <path d="M4 20 14 10" />
          <path d="M12.5 6.5 17.5 11.5l2.5-2.5-5-5-2.5 2.5Z" />
        </svg>
      );
    case "closure":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="m7.5 7.5 9 9" />
        </svg>
      );
    case "other":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M8 12h.01M12 12h.01M16 12h.01" />
        </svg>
      );
    case "commitment":
      return (
        <svg {...common}>
          <path d="M8 12.5 10.5 15l4-4" />
          <rect x="4" y="5" width="16" height="14" rx="2.5" />
        </svg>
      );
    case "history":
      return (
        <svg {...common}>
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "plus":
      return (
        <svg {...common}>
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M12 8v8M8 12h8" />
        </svg>
      );
    case "refresh":
      return (
        <svg {...common}>
          <path d="M20 11a8 8 0 0 0-14.6-4.5L3 9" />
          <path d="M3 4v5h5" />
          <path d="M4 13a8 8 0 0 0 14.6 4.5L21 15" />
          <path d="M21 20v-5h-5" />
        </svg>
      );
    case "save":
      return (
        <svg {...common}>
          <path d="M5 4h11l3 3v13H5V4Z" />
          <path d="M8 4v5h7V4M8 20v-6h8v6" />
        </svg>
      );
    case "info":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 11v5M12 8h.01" />
        </svg>
      );
    case "edit":
      return (
        <svg {...common}>
          <path d="M12 20h9" />
          <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z" />
        </svg>
      );
    case "clock":
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
  }
}

export function CivilDateTimePicker({
  label,
  value,
  onChange,
  required,
  idPrefix,
}: {
  label: string;
  value: string;
  onChange: (nextIso: string) => void;
  required?: boolean;
  idPrefix?: string;
}) {
  const autoId = useId();
  const baseId = idPrefix ?? autoId;
  const { date, time } = splitCivilDateTime(value);

  function handleDateChange(nextDate: string) {
    if (!nextDate) {
      onChange("");
      return;
    }
    onChange(joinCivilDateTime(nextDate, time || "00:00:00"));
  }

  function handleTimeChange(nextTime: string) {
    const baseDate = date || new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Lima",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    if (!nextTime) {
      onChange(joinCivilDateTime(baseDate, "00:00:00"));
      return;
    }
    onChange(joinCivilDateTime(baseDate, nextTime));
  }

  return (
    <div className="cf01-dt-field">
      <span className="cf01-dt-label">
        {label}
        {required ? <span className="cf01-req" aria-hidden="true"> *</span> : null}
      </span>
      <div className="cf01-dt-inputs">
        <input
          id={`${baseId}-date`}
          type="date"
          aria-label={`${label} (fecha)`}
          value={date}
          onChange={(e) => handleDateChange(e.target.value)}
        />
        <input
          id={`${baseId}-time`}
          type="time"
          step={1}
          aria-label={`${label} (hora con segundos)`}
          value={time}
          onChange={(e) => handleTimeChange(e.target.value)}
        />
      </div>
    </div>
  );
}
