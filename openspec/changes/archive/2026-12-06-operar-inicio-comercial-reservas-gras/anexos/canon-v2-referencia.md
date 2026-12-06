# Canon v2 · referencia común de distribución (R4)

Los tres carriles implementan y prueban contra esta referencia de bootstrap. A4 posee la implementación conectada al producto y la inyecta mediante `CanonGrasV2`. Esta referencia no monta rutas ni habilita efectos.

**Portabilidad del fixture (`OBS-A4-01`):** El anexo normativo es [canon-v2-vectores.json](canon-v2-vectores.json) (versión `2`, `12` vectores históricos, `30 417` bytes, SHA-256 `a9c25430ced55a8884cc1e7567d8929c5da3796d01ef5ce70e8cef7d6101f3f5`). Para consumo portátil en backend y CI sin rutas absolutas ni dependencias a repositorios hermanos, se ratifica distribuir una copia exacta byte a byte en `backend/test/fixtures/canon-v2-vectores.json` (sin materializar aún durante la preparación contractual R4), verificada sobre bytes crudos antes de deserializar y acompañada de pruebas ante ausencia, alteración o truncamiento.

**Semántica D4 mínima en `Revisiones`:** Sin modificar la tupla, los bytes ni los 12 vectores históricos del canon v2, `Revisiones.politica` y `Revisiones.configuracion` representan las revisiones M02 y M03 aplicables al **último bloque** de la selección ordenada (`rÚlt`). En selecciones de una sola revisión los bytes canónicos son idénticos a los de R3. Esta representación queda condicionada a demostrar en Verify integrado las diez garantías de historial solo de anexión, reconstrucción determinista por bloque, ausencia de ambigüedad/colisiones, detección de cambios en revisiones intermedias con `desde <= inicio del último bloque`, preservación de identidad e importes históricos y compatibilidad con M05/M08/v2. Si falla alguna garantía, se registra `BLOQUEO-R4-D4-CANON` sin introducir canon v3 automáticamente.

- Validar DTO cerrado, calendario real, formato de IDs, bloque del recurso indicado, arrays densos sin duplicados, enteros seguros y límites PEN antes de codificar. Rechazar NaN, infinito, -0, undefined anidado y objetos ajenos. No convertir strings a números. No recortar, cambiar mayúsculas ni normalizar Unicode. IDs públicos y bloques en ASCII; las versiones opacas internas se conservan byte a byte.
- Un solo objeto de entrada HTTP puede omitir opcion. Campo presente con null en JSON público es inválido. Tras validar, el serializador representa opción ausente con null. En instantánea, configuración heredada y adelanto inexistente se representan con null en sus posiciones fijas. No serializar objetos, nombres de propiedades ni propiedades opcionales en las tuplas. El reloj de respuesta HTTP y las claves de transporte no integran su hash de DTO.
- Codificar los arrays de orden fijo con JSON.stringify y UTF-8 sin BOM, sin espacios extra ni salto final. SHA-256 hexadecimal en minúsculas. El propósito y el entero 2 abren la tupla. Claves HTTP se ordenan léxicamente por unidades UTF-16 sin locale, lo que permite replay aunque haya variado la malla. Instantánea y condiciones ordenan por inicioMs y clave. Unidades por ID y evidencias por productor. Rechazar productores repetidos y empate de instantes entre bloques de una selección válida.
- Cada vector contiene entradas, texto canónico, bytes hexadecimales y SHA-256. La huella de condiciones no usa la opción efectiva, el reloj de consulta ni el importe requerido de la opción. La de instantánea incluye marcas persistidas, opción e importes.

```js
import { createHash } from "node:crypto";

const version = 2;
const prefix = "urbanpulse.gras.";
const http = prefix + "inicio.http";
const snapshot = prefix + "inicio.instantanea";
const key = prefix + "m08.clave-interna";
const fixing = prefix + "m08.fijacion";
const conditions = prefix + "cf02.condiciones";

const cmp = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const sorted = (items, by) => [...items].sort((a, b) => cmp(by(a), by(b)));
const blocks = (items) => [...items].sort((a, b) =>
  cmp(a.inicioMs, b.inicioMs) || cmp(a.clave, b.clave)
);
const scope = (items) => sorted(items, e => e.productor).map(e =>
  [e.productor, e.revision, e.huella, e.estado, e.desdeMs, e.hastaMs]
);
const pricing = (a) => a === null ? null : [a.tipo, a.valor];
const revisions = (r) => [r.titular, r.politica, r.configuracion, r.espacio, r.malla];
const selection = (s) => blocks(s.bloques).map(b =>
  [b.clave, b.inicioMs, b.finMs, b.revisionMalla, b.franja, b.tarifaCentimos]
);

export function encode(purpose, ...fields) {
  const canonical = JSON.stringify([purpose, version, ...fields]);
  return {
    bytes: Buffer.from(canonical, "utf8"),
    sha256: createHash("sha256").update(canonical, "utf8").digest("hex")
  };
}

export const canonHttp = ({ establecimientoId, recursoId, clavesDeBloque, condicionesVersion, opcion }) =>
  encode(http, establecimientoId, recursoId, [...clavesDeBloque].sort(cmp), condicionesVersion, opcion ?? null);

export const canonCondiciones = (c) => encode(conditions, c.establecimientoId, c.recursoId, c.propietarioId,
  revisions(c.revisiones), c.huellaComposicion, scope(c.evidencias), [...c.unidades].sort(cmp),
  selection(c), "PEN", c.modalidad, pricing(c.adelanto), c.totalCentimos, c.adelantoCentimos);

export const canonInstantanea = (s) => encode(snapshot, "M05", s.procesoId, s.clienteId,
  s.establecimientoId, s.recursoId, s.retencionId, s.propietarioId, revisions(s.revisiones),
  s.condicionesVersion, s.huellaComposicion, scope(s.evidencias), selection(s), [...s.unidades].sort(cmp),
  s.inicioUsoMs, s.finUsoMs, s.adquiridaEnMs, s.venceEnMs, "PEN", s.modoPago, s.opcionEfectiva,
  s.totalCentimos, s.adelantoCentimos, s.requeridoCentimos);

export const canonClaveInterna = ({ perfil, procesoId }) =>
  encode(key, perfil, "M05", procesoId, "fijar_obligacion_inicio");

export const canonFijacion = ({ perfil, actorId, procesoId, claveInterna, huellaInstantanea }) =>
  encode(fixing, perfil, actorId, "cliente", "fijar_obligacion_inicio", "M05", procesoId, claveInterna, huellaInstantanea);
```
