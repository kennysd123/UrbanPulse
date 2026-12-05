/** Siembra la base v5 recién creada. No acredita horarios, disponibilidad ni ocupaciones. */
export function sembrarSqliteDemo(db) {
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(`INSERT INTO establecimientos
      (id, nombre, categoria, descripcion, distrito, direccion, estado, autoriza)
      VALUES (?, ?, 'cancha', ?, 'ayacucho', ?, 'publicado', 0)`)
      .run('demo-cancha-ayacucho', 'Cancha sintética DEMO', 'Establecimiento ficticio', 'Dirección ficticia DEMO');
    db.prepare(`INSERT INTO recursos (id, establecimiento_id, nombre, modalidad, activo)
      VALUES (?, ?, ?, 'gras_sintetico', 1)`)
      .run('demo-gras-01', 'demo-cancha-ayacucho', 'Cancha DEMO 1');
    db.exec('COMMIT');
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw error;
  }
}
