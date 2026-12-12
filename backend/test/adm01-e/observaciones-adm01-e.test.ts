// ADM01-E §24: observaciones pendientes de la aceptación de ADM01 verificables en el backend.

import assert from "node:assert/strict";
import test from "node:test";
import { fixtureAdm01 } from "../adm01/fixture-adm01.js";

test("24.4: el listado administrativo de usuarios pagina más de 20 cuentas sin omisiones ni duplicados", async t => {
  const f = await fixtureAdm01(t);
  const insertar = f.db.prepare("INSERT INTO usuarios_cuenta (id, correo, habilitada, creada_en) VALUES (?, ?, 1, ?)");
  const rol = f.db.prepare("INSERT INTO usuarios_rol (cuenta_id, rol) VALUES (?, 'cliente')");
  const sinteticas: string[] = [];
  for (let i = 1; i <= 27; i++) {
    const id = `pag-adm01e-${String(i).padStart(2, "0")}`;
    insertar.run(id, `${id}@urbanpulse.test`, Date.UTC(2026, 11, 1) + i);
    rol.run(id);
    sinteticas.push(id);
  }
  const base = "/api/v1/admin/usuarios";
  const vistos: string[] = [];
  let desplazamiento: number | null = 0;
  let paginas = 0;
  while (desplazamiento !== null) {
    const ruta: string = `${base}?q=pag-adm01e${desplazamiento ? `&desplazamiento=${desplazamiento}` : ""}`;
    const r = await f.adm("GET", ruta, f.tokens.admin);
    assert.equal(r.estado, 200, r.texto);
    assert.equal(r.cuerpo.navegacion.limite, 20, "tamaño de página por defecto");
    assert.ok(r.cuerpo.usuarios.length <= 20);
    vistos.push(...r.cuerpo.usuarios.map((u: { usuarioId?: string; id?: string }) => u.usuarioId ?? u.id));
    desplazamiento = r.cuerpo.navegacion.siguienteDesplazamiento;
    paginas++;
  }
  assert.equal(paginas, 2);
  assert.equal(vistos.length, 27);
  assert.equal(new Set(vistos).size, 27, "sin duplicados entre páginas");
  assert.deepEqual([...vistos].sort(), sinteticas, "sin omisiones; orden estable por correo");
  // Página explícita de 50: todas en una; el resto del universo (cuentas de la base) sigue paginando sin filtro.
  const todas = await f.adm("GET", `${base}?q=pag-adm01e&limite=50`, f.tokens.admin);
  assert.equal(todas.cuerpo.usuarios.length, 27);
  assert.equal(todas.cuerpo.navegacion.hayMas, false);
  const sinFiltro = await f.adm("GET", base, f.tokens.admin);
  assert.equal(sinFiltro.cuerpo.usuarios.length, 20);
  assert.equal(sinFiltro.cuerpo.navegacion.hayMas, true);
  assert.equal(sinFiltro.cuerpo.navegacion.siguienteDesplazamiento, 20);
});
