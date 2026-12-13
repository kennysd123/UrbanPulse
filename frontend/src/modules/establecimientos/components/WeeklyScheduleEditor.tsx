import { formatearHora } from "../../../shared/format/fechaHora";
import {
  UX03_DIAS_SEMANA,
  UX03_HORAS_EXACTAS,
  aplicarADiasLaborablesUx03,
  aplicarAFinDeSemanaUx03,
  aplicarHorarioADias,
  esDiaAtencionContinua24h,
  formatearLineaDiaUx03,
  intervalosAtencionContinua24h,
  validarSemanaUx03,
  type Ux03DiaHorario,
  type Ux03DiaSemanaIso,
} from "../utils/ux03HorarioAtencion";

export function WeeklyScheduleEditor({
  dias,
  onChange,
  disabled = false,
  idPrefix = "ux03-sched",
  mostrarResumen = true,
}: {
  dias: Ux03DiaHorario[];
  onChange: (next: Ux03DiaHorario[]) => void;
  disabled?: boolean;
  idPrefix?: string;
  mostrarResumen?: boolean;
}) {
  const errores = validarSemanaUx03(dias);
  const diasAbiertos = dias.filter((d) => d.intervalos.length > 0).length;

  function actualizarDia(dia: Ux03DiaSemanaIso, transform: (prev: Ux03DiaHorario) => Ux03DiaHorario) {
    onChange(
      UX03_DIAS_SEMANA.map(({ dia: iso }) => {
        const actual = dias.find((d) => d.diaSemana === iso) ?? { diaSemana: iso, intervalos: [] };
        return iso === dia ? transform(actual) : actual;
      }),
    );
  }

  return (
    <div style={{ display: "grid", gap: 14 }} data-testid={`${idPrefix}-editor`}>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
        }}
      >
        <div style={{ display: "grid", gap: 2 }}>
          <strong style={{ fontSize: "0.96rem" }}>
            Días con atención: {diasAbiertos} de 7 · Zona horaria de Lima (formato 12 h AM/PM)
          </strong>
          <span className="m02-hint">
            Marca los días abiertos, elige hora de apertura y cierre, o copia un día a días laborables o al fin de semana.
          </span>
        </div>

        {!disabled && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            <button
              type="button"
              className="m02-btn m02-btn-secondary m02-btn-sm"
              style={{ minHeight: 40 }}
              onClick={() => onChange(aplicarADiasLaborablesUx03(dias, 1))}
            >
              Aplicar lunes a días laborables
            </button>
            <button
              type="button"
              className="m02-btn m02-btn-secondary m02-btn-sm"
              style={{ minHeight: 40 }}
              onClick={() => onChange(aplicarAFinDeSemanaUx03(dias, 6))}
            >
              Aplicar sábado al fin de semana
            </button>
            <button
              type="button"
              className="m02-btn m02-btn-secondary m02-btn-sm"
              style={{ minHeight: 40 }}
              onClick={() => {
                const fuente = dias.find((d) => d.diaSemana === 1)?.intervalos ?? [];
                onChange(aplicarHorarioADias(dias, fuente, () => true));
              }}
            >
              Copiar lunes a toda la semana
            </button>
          </div>
        )}
      </div>

      <div style={{ display: "grid", gap: 10 }}>
        {UX03_DIAS_SEMANA.map(({ dia, nombre }) => {
          const dayObj = dias.find((d) => d.diaSemana === dia) ?? { diaSemana: dia, intervalos: [] };
          const abierto = dayObj.intervalos.length > 0;
          const es24h = esDiaAtencionContinua24h(dayObj.intervalos);

          return (
            <div
              key={dia}
              style={{
                padding: "12px 14px",
                borderRadius: 14,
                border: "1px solid var(--m02-glass-border)",
                background: abierto ? "#ffffff" : "#f8fafc",
                display: "grid",
                gap: 10,
              }}
              data-testid={`${idPrefix}-dia-${dia}`}
            >
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
                  <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 700, cursor: disabled ? "default" : "pointer" }}>
                    <input
                      type="checkbox"
                      checked={abierto}
                      disabled={disabled}
                      style={{ width: 18, height: 18, accentColor: "#7c3aed" }}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        actualizarDia(dia, () => ({
                          diaSemana: dia,
                          intervalos: checked
                            ? [{ horaApertura: "08:00", horaCierre: "22:00", diaSiguiente: false }]
                            : [],
                        }));
                      }}
                    />
                    <span>{nombre}</span>
                  </label>
                  <span className={abierto ? "m02-badge is-ok" : "m02-badge is-neutral"}>
                    {abierto ? (es24h ? "Atención continua (24 h)" : "Abierto") : "Cerrado"}
                  </span>
                </div>

                {abierto && !disabled && (
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
                    <label
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 6,
                        fontSize: "0.85rem",
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={es24h}
                        style={{ width: 16, height: 16, accentColor: "#7c3aed" }}
                        onChange={(e) => {
                          const activar24 = e.target.checked;
                          actualizarDia(dia, () => ({
                            diaSemana: dia,
                            intervalos: activar24
                              ? intervalosAtencionContinua24h()
                              : [{ horaApertura: "08:00", horaCierre: "22:00", diaSiguiente: false }],
                          }));
                        }}
                      />
                      <span>Atención 24 horas</span>
                    </label>

                    {!es24h && (
                      <button
                        type="button"
                        className="m02-btn m02-btn-secondary m02-btn-sm"
                        disabled={dayObj.intervalos.length >= 4}
                        onClick={() =>
                          actualizarDia(dia, (prev) => ({
                            ...prev,
                            intervalos: [
                              ...prev.intervalos,
                              { horaApertura: "15:00", horaCierre: "22:00", diaSiguiente: false },
                            ],
                          }))
                        }
                      >
                        + Añadir tramo
                      </button>
                    )}

                    <select
                      aria-label={`Copiar horario de ${nombre} a otros días`}
                      className="m02-select"
                      style={{ width: "auto", padding: "6px 10px", fontSize: "0.83rem" }}
                      value=""
                      onChange={(e) => {
                        const target = e.target.value;
                        if (!target) return;
                        if (target === "laborables") {
                          onChange(aplicarADiasLaborablesUx03(dias, dia));
                        } else if (target === "finde") {
                          onChange(aplicarAFinDeSemanaUx03(dias, dia));
                        } else if (target === "todos") {
                          onChange(aplicarHorarioADias(dias, dayObj.intervalos, () => true));
                        } else {
                          const targetDia = Number.parseInt(target, 10) as Ux03DiaSemanaIso;
                          onChange(aplicarHorarioADias(dias, dayObj.intervalos, (d) => d === targetDia));
                        }
                      }}
                    >
                      <option value="">Copiar {nombre.toLowerCase()} a…</option>
                      <option value="laborables">Lunes a viernes</option>
                      <option value="finde">Sábado y domingo</option>
                      <option value="todos">Toda la semana</option>
                      {UX03_DIAS_SEMANA.filter((d) => d.dia !== dia).map((d) => (
                        <option key={d.dia} value={String(d.dia)}>
                          Solo {d.nombre.toLowerCase()}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {abierto && !es24h && (
                <div style={{ display: "grid", gap: 8 }}>
                  {dayObj.intervalos.map((it, idx) => (
                    <div
                      key={idx}
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <label className="sr-only" htmlFor={`${idPrefix}-${dia}-${idx}-ini`}>
                        Hora de apertura {nombre} tramo {idx + 1}
                      </label>
                      <select
                        id={`${idPrefix}-${dia}-${idx}-ini`}
                        aria-label={`${nombre} tramo ${idx + 1} apertura`}
                        className="m02-select"
                        style={{ width: "auto", minWidth: 118 }}
                        disabled={disabled}
                        value={it.horaApertura}
                        onChange={(e) =>
                          actualizarDia(dia, (prev) => ({
                            ...prev,
                            intervalos: prev.intervalos.map((row, i) =>
                              i === idx ? { ...row, horaApertura: e.target.value } : row,
                            ),
                          }))
                        }
                      >
                        {UX03_HORAS_EXACTAS.map((h) => (
                          <option key={h} value={h}>
                            {formatearHora(h)}
                          </option>
                        ))}
                      </select>

                      <span aria-hidden="true" style={{ fontWeight: 700 }}>
                        –
                      </span>

                      <label className="sr-only" htmlFor={`${idPrefix}-${dia}-${idx}-fin`}>
                        Hora de cierre {nombre} tramo {idx + 1}
                      </label>
                      <select
                        id={`${idPrefix}-${dia}-${idx}-fin`}
                        aria-label={`${nombre} tramo ${idx + 1} cierre`}
                        className="m02-select"
                        style={{ width: "auto", minWidth: 118 }}
                        disabled={disabled}
                        value={it.horaCierre}
                        onChange={(e) =>
                          actualizarDia(dia, (prev) => ({
                            ...prev,
                            intervalos: prev.intervalos.map((row, i) =>
                              i === idx ? { ...row, horaCierre: e.target.value } : row,
                            ),
                          }))
                        }
                      >
                        {UX03_HORAS_EXACTAS.map((h) => (
                          <option key={h} value={h}>
                            {formatearHora(h)}
                          </option>
                        ))}
                      </select>

                      <label
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 6,
                          fontSize: "0.88rem",
                          fontWeight: 600,
                          cursor: disabled ? "default" : "pointer",
                        }}
                      >
                        <input
                          type="checkbox"
                          disabled={disabled}
                          checked={it.diaSiguiente}
                          style={{ width: 16, height: 16, accentColor: "#7c3aed" }}
                          onChange={(e) =>
                            actualizarDia(dia, (prev) => ({
                              ...prev,
                              intervalos: prev.intervalos.map((row, i) =>
                                i === idx ? { ...row, diaSiguiente: e.target.checked } : row,
                              ),
                            }))
                          }
                        />
                        <span>Termina al día siguiente</span>
                      </label>

                      {!disabled && dayObj.intervalos.length > 1 && (
                        <button
                          type="button"
                          className="m02-btn m02-btn-secondary m02-btn-sm"
                          aria-label={`Quitar tramo ${idx + 1} de ${nombre}`}
                          onClick={() =>
                            actualizarDia(dia, (prev) => ({
                              ...prev,
                              intervalos: prev.intervalos.filter((_, i) => i !== idx),
                            }))
                          }
                        >
                          Quitar tramo
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="m02-hint" style={{ fontWeight: 600, color: "var(--m02-ink)" }}>
                {formatearLineaDiaUx03(dayObj)}
              </div>
            </div>
          );
        })}
      </div>

      {errores.length > 0 && (
        <div className="m02-alert m02-alert-error" role="alert">
          <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 4 }}>
            {errores.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {mostrarResumen && errores.length === 0 && (
        <div
          style={{
            padding: "12px 14px",
            borderRadius: 12,
            background: "rgba(124, 58, 237, 0.05)",
            border: "1px solid var(--m02-glass-border)",
            display: "grid",
            gap: 6,
          }}
        >
          <strong style={{ fontSize: "0.9rem", color: "var(--m02-violet-deep)" }}>
            Vista previa semanal
          </strong>
          <ul style={{ margin: 0, paddingLeft: 18, fontSize: "0.88rem", display: "grid", gap: 3 }}>
            {UX03_DIAS_SEMANA.map(({ dia }) => {
              const d = dias.find((item) => item.diaSemana === dia) ?? { diaSemana: dia, intervalos: [] };
              return <li key={dia}>{formatearLineaDiaUx03(d)}</li>;
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
