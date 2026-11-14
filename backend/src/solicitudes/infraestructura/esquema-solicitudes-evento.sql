-- Esquema DDL para registro local de solicitudes iniciales de salon y recreo (UrbanPulse)
-- Demostracion funcional aislada (A-04-REST)
-- No almacena reservas confirmadas, pagos, credenciales ni tokens de sesion.

CREATE TABLE IF NOT EXISTS solicitudes_evento (
  solicitud_id TEXT PRIMARY KEY NOT NULL,
  cliente_id TEXT NOT NULL,
  unidad_id TEXT NOT NULL,
  modalidad TEXT NOT NULL CHECK(modalidad IN ('salon', 'recreo')),
  fecha_evento_anio INTEGER NOT NULL,
  fecha_evento_mes INTEGER NOT NULL,
  fecha_evento_dia INTEGER NOT NULL,
  cantidad_personas INTEGER NOT NULL CHECK(cantidad_personas > 0),
  servicios_solicitados TEXT NOT NULL,
  hora_inicio_hora INTEGER NULL,
  hora_inicio_minuto INTEGER NULL,
  hora_fin_hora INTEGER NULL,
  hora_fin_minuto INTEGER NULL,
  fecha_fin_anio INTEGER NULL,
  fecha_fin_mes INTEGER NULL,
  fecha_fin_dia INTEGER NULL,
  creado_en TEXT NOT NULL DEFAULT (CURRENT_TIMESTAMP)
);
