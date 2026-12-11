# Design — UX02 por bloques cohesivos

## Contexto y fronteras

- **Base:** `6981153` (commit `69811537e24aa7cde9dab41cf8d19f1a04b00430`, tree `bb32c4d2…`).
- **Ramas y worktrees:**

  | Rol | Rama | Worktree |
  |---|---|---|
  | Backend (Claude) | `claude/sprint03-ux02-backend` | `D:/UrbanPulse-Worktrees/Sprint03-UX02-Claude` |
  | Frontend (Antigravity) | `antigravity/sprint03-ux02-frontend` | `D:/UrbanPulse-Worktrees/Sprint03-UX02-Antigravity` |
  | Integración | `integration/sprint03-ux02` | diferido |

- **Arquitectura:** monolito modular con cuatro capas (ADR-001/002) y REST (ADR-005). Las dependencias apuntan hacia el núcleo. No se crea una segunda autoridad de disponibilidad ni de reservas.
- **Autoridades reutilizadas:**
  - M04: horario y malla.
  - CF01: composición espacial, ocupaciones y acreditaciones de cobertura.
  - CF02: resolución de condiciones.
  - M05: retenciones y Reservas.
  - M08: resumen financiero.
  - OBS01: validación técnica del entorno, que sigue siendo del operador.

## Decisiones

### D1 · Dos garantías distintas: OBS01 y la declaración del propietario (DH-UX02-01)

| Garantía | Emisor | Qué vincula | Quién la exige |
|---|---|---|---|
| OBS01 (`disponibilidad_acreditaciones`) | Operador inscrito, mediante CLI | Instancia, esquema, huella de composición del código, escritores, procedencia, recursos y fuentes técnicas | Escrituras de horario M04, CF02 (`Libre`), retención M05 y confirmación |
| Cobertura CF01 del operador (`cf01_acreditaciones`, sin `origen`) | Operador inscrito, mediante CLI | Contexto OBS01, horario, revisión espacial, periodo y fuentes externas | Escrituras CF01 |
| **Declaración del propietario** (`cf01_acreditaciones`, `origen: "declaracion-propietario"`) | Titular autenticado, por HTTPS | Instancia, procedencia (titular y ubicación), horario, revisión espacial y huella de la propuesta, ventana y tipo | Escrituras CF01 y cobertura informada |

Para la declaración, `AutoridadCf01.autoriza` comprueba:

- la integridad (huella);
- el contexto vigente;
- la revisión y la huella de la propuesta;
- la ventana y el vencimiento;
- que el tipo sea `sin_compromisos_pendientes` o `compromisos_registrados`.

La declaración no lleva la huella de composición del código, porque declara hechos del negocio y no del despliegue. Un despliegue sigue exigiendo reacreditar OBS01. Sin OBS01, CF02 sigue degradando a «Por verificar». Así se cumple la separación exigida: la declaración no emite ni falsifica OBS01.

El tipo (B) exige que exista al menos un compromiso externo CF01 vigente en la ventana. El backend no puede verificar la inexistencia de reservas externas no registradas, y ninguna respuesta lo afirma.

Cuando el contexto cambia, no se mantiene artificialmente la cobertura: la consulta de estado devuelve `siguientePaso: "declarar_compromisos"`, y la renovación es un POST desde la interfaz.

### D2 · Operación compuesta `configuracion-canchas` (DH-UX02-02)

La operación se ejecuta en un único `BEGIN IMMEDIATE`, la frontera `escribir` del repositorio de ocupaciones CF01, sobre la misma conexión. Si cualquier excepción ocurre en una etapa, se ejecuta `ROLLBACK` y no queda ninguna fila parcial. Pasos:

1. Revalidar la sesión, el rol, la titularidad y el origen (`comprobar` CF01). Consultar la idempotencia con la clave del actor, el establecimiento, el comando `configuracion-canchas` y la clave recibida.
2. Comprobar la vigencia (si se omite `vigenciaDesde`, el servidor elige el primer segundo seguro) y la `revisionEsperada`.
3. Validar los nombres sin duplicados (sin distinguir mayúsculas y minúsculas) y la estructura de las divisiones.
4. Crear las canchas nuevas: recurso M03 `gras_sintetico` inactivo. El disparador M04 registra su procedencia.
5. Componer las asignaciones con estas reglas:
   - una cancha ya asignada conserva sus unidades;
   - una cancha nueva o sin asignar recibe una unidad nueva (independiente por defecto);
   - una división existente con una unidad exclusiva la conserva;
   - la principal ocupa la unión de sus divisiones;
   - no se reorganizan divisiones existentes (`409 division_invalida`).
6. Calcular los recursos afectados, es decir, aquellos cuyas unidades cambian. Rechazar con `409 ocupacion_incompatible` si hay compromisos sobre sus unidades anteriores que terminan después de `desde`: ocupaciones CF01 vigentes, Reservas o retenciones activas. Rechazar también si cualquier compromiso del ámbito abarca `desde`. Con `vigenciaDesde` omitida, el servidor desplaza `desde` al final del compromiso que lo abarca, como máximo 12 veces.
7. Registrar la revisión espacial (`cf01_unidades`, `cf01_espacio`) con la huella de la propuesta canónica.
8. Registrar la declaración del propietario para la revisión nueva.
9. Registrar los compromisos externos declarados, con las mismas guardas de alta CF01 de exclusión espacial y temporal, cobertura y compromisos comerciales.
10. Comprobar la coherencia del tipo (B).
11. Comprobar la cobertura de la revisión nueva con `autoriza`.
12. Activar las canchas solicitadas que cumplan los requisitos: horario M04 registrado y política M02 registrada. Las demás quedan inactivas con sus pendientes.
13. Registrar el resultado idempotente.

**Concurrencia.** La retención M05 y la confirmación usan `BEGIN IMMEDIATE` sobre el mismo archivo. Por eso la operación compuesta y la creación de reservas se serializan. Si la retención entra antes, el paso 6 la observa. Si entra después, CF02 resuelve las unidades nuevas. Una contención agotada responde `503 contencion_temporal` sin efectos. Esta frontera no cierra PC-05: acredita la serialización en un solo archivo SQLite.

**Revisión espacial protegida.** Hasta ahora, cualquier compromiso futuro del establecimiento bloqueaba toda revisión. La regla se refina a «compromisos de los recursos afectados o que abarcan `desde`». La regla anterior impedía añadir una cancha a un negocio en marcha. La nueva conserva el invariante del requisito: no cambia la vigencia ni las unidades efectivas de un compromiso. La PUT CF01 de bajo nivel aplica la misma regla.

### D3 · Estado de configuración de canchas

`GET configuracion-canchas` deriva el papel de cada recurso de la **última revisión registrada**, ya sea la vigente o una programada con `desde` futuro. Así, una configuración recién aplicada cuyo `desde` se desplazó tras un compromiso (D2, paso 6) se muestra de inmediato. `vigenteDesde` informa del instante de efecto. La cobertura de la declaración se evalúa sobre esa misma revisión.

**Vigente y programada (OBS-UX02-BE-01).** La respuesta distingue de forma explícita:

- `estadoRevision`: `vigente` o `programada` (`null` sin revisiones). Indica el estado de la revisión administrada, que es la última.
- `revisionVigente`: `{ revisionEspacial, vigenteDesde }` de la revisión en vigor en `consultadaEn` (`null` si no hay ninguna).
- `canchas[].papelVigente`: el papel en la revisión en vigor (`null` si la cancha solo figura en una revisión programada).
- El pendiente `vigencia_programada`, junto con `publicable: false`, en esas canchas.

La disponibilidad (CF02, `horarios-tarifas` y retenciones) se resuelve bloque a bloque con la revisión en vigor en el inicio del bloque y nunca anticipa una revisión programada. `siguientePaso` solo refleja las acciones pendientes del titular.

El papel de cada recurso es:

- `divisible`: su conjunto de unidades contiene estrictamente el de otro recurso;
- `division`: su conjunto está contenido estrictamente en el de otro recurso;
- `independiente`: en los demás casos.

Los pendientes y el siguiente paso siguen este orden de prioridad:

1. `registrar_horario`
2. `registrar_politica_comercial`
3. `configurar_canchas`
4. `declarar_compromisos`
5. `activar_canchas`
6. `validacion_tecnica_pendiente`
7. `listo`

### D4 · `horarios-tarifas` (DH-UX02-03)

El servicio de aplicación abre un corte de lectura del coordinador A4 y, dentro de él:

1. comprueba que el recurso sea público (M03 activo, `gras_sintetico`, y ficha M02 de cancha publicada);
2. genera la jornada M04;
3. invoca `cf02.consultar(corte, …)` con una selección de un bloque por cada bloque.

CF02 añade internamente a «No disponible» la lista `impedimentos` (`reserva`, `ocupacion`, `retencion`). La vista HTTP de `condiciones-gras` no la expone, y la versión canónica no cambia.

**Atribución.** Una Reserva confirmada conserva su retención hasta que esta vence (600 s). Para no contarla dos veces, una retención activa con el mismo intervalo y las mismas unidades que una Reserva confirmada incompatible se atribuye a esa Reserva y no añade el impedimento `retencion`. La disponibilidad no cambia: el bloque sigue siendo «No disponible». Solo cambia qué impedimento se informa.

| Resultado CF02 | Estado del bloque |
|---|---|
| `Libre` | `libre`, con tarifa y franja |
| «No disponible» por una sola Reserva | `reservado` |
| «No disponible» por una sola ocupación CF01 | `bloqueado` |
| «No disponible» por una sola retención | `no_disponible` con motivo `en_proceso` |
| «No disponible» por varios impedimentos | `no_disponible` con motivo `ocupado` |
| `SELECCION_INCOMPATIBLE`: inicio pasado o fuera del horizonte | `no_disponible` con motivo `fuera_de_ventana` |
| Otros casos | `por_verificar` |

### D5 · Filtros de reservas del propietario (DH-UX02-04)

El SQL añade un `JOIN` a `m05_a_inicios_gras` para `recurso_id` y aplica estas condiciones antes de `ORDER BY` y `LIMIT`:

```sql
ret.inicio_uso_ms < :finRango AND ret.fin_uso_ms > :inicioRango AND ini.recurso_id = :recursoId
```

Los límites del rango se calculan así:

- `inicioRango = civilLimaAMs(desde, 0)`;
- `finRango = civilLimaAMs(hasta + 1, 0)`.

Lima tiene un desfase fijo de −05:00. El ámbito del cursor añade la huella de los filtros (`f=desde|hasta|recursoId`). Un cursor emitido con otros filtros no se decodifica y responde `400`.

### Códigos de conflicto

`conflictosCf01Base` conserva los siete códigos históricos y alimenta el contrato OpenAPI de CF01, que no cambia. `conflictosCf01` añade los cuatro de UX02 (`nombre_duplicado`, `division_invalida`, `declaracion_incompleta`, `declaracion_inactiva`), que se documentan solo en las operaciones UX02.

### D6 · Correo del principal (DH-UX02-05)

`consultarPrincipalPorHuella` lee `usuarios_cuenta.correo` de la cuenta de la sesión. `PrincipalAutenticado.correo` es opcional en el tipo para no romper otras identidades, y siempre está presente en el piloto HTTPS.

Es el único cambio sobre un contrato histórico. Las pruebas de huella OpenAPI de M04 y M08 comprueban exactamente ese delta: `Principal.required` y sus propiedades son `usuarioId`, `correo` y `roles`. Después retiran `correo` y verifican que la huella histórica no cambia. Las rutas y esquemas `UX02*` se inventarían aparte.

## Contratos HTTP

Todas las rutas privadas usan la cookie de sesión M01. Las mutaciones exigen `Origin` exacto, `Idempotency-Key` (`^[A-Za-z0-9_-]{1,64}$`), JSON UTF-8 de hasta 64 KiB y `Cache-Control: no-store`.

### `GET /api/v1/propietario/establecimientos/{id}/configuracion-canchas` → 200

```json
{
  "establecimientoId": "huamanga-demo",
  "consultadaEn": "2026-12-09T20:00:00.000Z",
  "revisionEspacial": 2,
  "vigenteDesde": "2026-12-09T15:00:00",
  "estadoRevision": "vigente",
  "revisionVigente": { "revisionEspacial": 2, "vigenteDesde": "2026-12-09T15:00:00" },
  "horario": "registrado",
  "politicaComercial": "registrada",
  "validacionTecnica": "vigente",
  "cobertura": "acreditada",
  "declaracion": {
    "estado": "vigente",
    "declaracionId": "…",
    "tipo": "sin_compromisos_pendientes",
    "revisionEspacial": 2,
    "ventana": { "inicio": "2026-12-09T15:00:00", "fin": "2027-01-08T00:00:00", "zona": "America/Lima" },
    "emitidaEn": "2026-12-09T20:00:00.000Z"
  },
  "canchas": [
    {
      "recursoId": "cancha-demo",
      "nombre": "Cancha Principal",
      "activo": true,
      "tipo": "divisible",
      "divisiones": ["…a", "…b"],
      "configuracionComercial": "heredada",
      "publicable": true,
      "pendientes": []
    },
    {
      "recursoId": "…a",
      "nombre": "Cancha A",
      "activo": true,
      "tipo": "division",
      "principalId": "cancha-demo",
      "configuracionComercial": "heredada",
      "publicable": true,
      "pendientes": []
    }
  ],
  "siguientePaso": "listo"
}
```

Valores admitidos:

- `declaracion.estado`: `vigente`, `ausente`, `vencida`, `revocada`, `invalidada` o `requiere_revision`. Con `ausente`, el objeto se reduce a `{ "estado": "ausente" }`.
- `pendientes`: `asignacion_espacial`, `horario`, `politica_comercial`, `activacion`, `declaracion_propietario`, `validacion_tecnica` y `vigencia_programada`.
- `papelVigente`: `independiente`, `divisible`, `division` o `null`. Cada cancha lo incluye en el DTO, aunque el ejemplo lo omita.
- `validacionTecnica` (OBS01): `vigente` o `pendiente`.

### `POST /api/v1/propietario/establecimientos/{id}/configuracion-canchas` → 201 (200 en una repetición equivalente)

Petición:

```json
{
  "revisionEsperada": 1,
  "vigenciaDesde": "2026-12-09T15:30:00",
  "altas": [
    { "ref": "c2", "nombre": "Cancha 2" },
    { "ref": "a", "nombre": "Cancha A" },
    { "ref": "b", "nombre": "Cancha B" }
  ],
  "divisiones": [
    { "principal": "cancha-demo", "partes": ["a", "b"] }
  ],
  "activar": ["c2", "a", "b"],
  "declaracion": {
    "tipo": "compromisos_registrados",
    "hasta": "2027-01-07",
    "compromisos": [
      {
        "cancha": "c2",
        "periodo": { "inicio": "2026-12-10T18:00:00", "fin": "2026-12-10T20:00:00", "zona": "America/Lima" },
        "canal": "presencial",
        "motivo": "Reserva en caja"
      }
    ]
  }
}
```

Reglas de la petición:

- `vigenciaDesde`, `altas`, `divisiones`, `activar` y `declaracion.hasta` son opcionales.
- Las referencias (`principal`, `partes`, `activar`, `cancha`) admiten un `recursoId` existente del establecimiento o un `ref` de `altas`.
- `declaracion.tipo` admite `sin_compromisos_pendientes` o `compromisos_registrados`. El tipo `requiere_revision` solo se admite en el endpoint de declaraciones, porque no concede cobertura.
- Como máximo se admiten 20 altas, 10 divisiones y 50 compromisos.

Respuesta:

```json
{
  "resultado": {
    "revisionEspacial": 2,
    "vigenteDesde": "2026-12-09T15:30:00",
    "recursosCreados": [{ "ref": "c2", "recursoId": "…", "nombre": "Cancha 2" }],
    "activados": ["…"],
    "noActivados": [{ "recursoId": "…", "pendientes": ["politica_comercial"] }],
    "declaracionId": "…",
    "compromisosRegistrados": ["…"]
  },
  "estado": { "…": "mismo DTO que el GET" }
}
```

Errores:

- `400`: DTO, referencia o clave inválidos.
- `401`, `403` o `404`: sesión, origen o rol, y titularidad.
- `409` con un `error` de esta lista:
  - `revision_desactualizada`
  - `vigencia_invalida`
  - `establecimiento_retirado`
  - `modalidad_incompatible`
  - `nombre_duplicado`
  - `division_invalida`
  - `ocupacion_incompatible`
  - `compromisos_no_acreditados`
  - `declaracion_incompleta`
  - `clave_idempotencia_reutilizada`
- `413` y `415`: tamaño y tipo de contenido.
- `503`: fallo técnico o `contencion_temporal`.

### Declaraciones

- **`GET …/declaraciones-compromisos` → 200:** `{ "establecimientoId", "vigente": Declaracion | null, "historial": Declaracion[] }`, con las 50 más recientes.
- **`POST …/declaraciones-compromisos` → 201:** `{ "tipo", "revisionEspacial", "hasta"? }` → `Declaracion`. Errores: `409 revision_desactualizada` (la revisión no existe), `declaracion_incompleta`, `compromisos_no_acreditados` (contexto no acreditable) y `clave_idempotencia_reutilizada`.
- **`POST …/declaraciones-compromisos/{declaracionId}/revocacion` → 200:** `{ "motivo" }` → `Declaracion`. Errores: `404` y `409 declaracion_inactiva`.
- **`Declaracion`:** `{ declaracionId, origen: "declaracion-propietario", tipo, revisionEspacial, ventana, emitidaEn, estado, revocadaEn?, motivoRevocacion? }`. Nunca expone el identificador del declarante ni las huellas.

### `GET /api/v1/canchas/{recursoId}/horarios-tarifas?fecha=YYYY-MM-DD` → 200 (público)

```json
{
  "establecimientoId": "huamanga-demo",
  "recursoId": "cancha-demo",
  "fecha": "2026-12-10",
  "referenciaTemporal": "America/Lima",
  "consultadaEn": "2026-12-09T20:00:00.000Z",
  "estadoConfiguracion": "generada",
  "moneda": "PEN",
  "condicionesPago": { "modalidadPago": "eleccion", "adelanto": { "tipo": "porcentaje_pb", "valor": 3000 } },
  "bloques": [
    {
      "bloqueId": "g1.cancha-demo.2026-12-10.18",
      "inicio": { "fecha": "2026-12-10", "hora": "18:00" },
      "fin": { "fecha": "2026-12-10", "hora": "19:00" },
      "estado": "libre",
      "franja": "nocturna",
      "tarifaCentimos": 10000
    },
    {
      "bloqueId": "g1.cancha-demo.2026-12-10.19",
      "inicio": { "fecha": "2026-12-10", "hora": "19:00" },
      "fin": { "fecha": "2026-12-10", "hora": "20:00" },
      "estado": "reservado",
      "franja": null,
      "tarifaCentimos": null
    }
  ]
}
```

- **Campos condicionales:** `motivoConfiguracion` solo aparece con `indeterminada`, y `motivo` solo con `no_disponible`.
- **Errores:** `400` (recurso, fecha o parámetros), `404` `cancha_no_encontrada`, `405` y `503`.

### `GET /api/v1/establecimientos/{id}/reservas-gras`

Admite `?desde=&hasta=&recursoId=&limite=&cursor=`. El DTO no cambia. Ver el delta `consulta-reservas-gras`.

### Sesión

El principal pasa a ser `{ "usuarioId": "…", "correo": "cliente@urbanpulse.test", "roles": ["cliente"] }`.

## SQLite v8

Se verificó que la v8 basta y que no hace falta migración:

- `cf01_acreditaciones.registro` es JSON con `CHECK (json_valid(registro))`. Admite el origen `declaracion-propietario`, el declarante, el tipo, la revisión, el contexto, la huella de la propuesta, la ventana, la emisión, el vencimiento y la lista de compromisos asociados.
- La huella de integridad ya tiene columna propia (`huella`).
- La revocación ya existe: `revocada_en`, `revocada_por` y `motivo_revocacion`.
- El índice `cf01_acreditaciones_ambito(establecimiento_id, revocada_en)` cubre la lectura.
- La operación compuesta solo escribe tablas existentes: `recursos` (con el disparador de procedencia), `cf01_unidades`, `cf01_espacio`, `cf01_ocupaciones`, `cf01_ocupacion_unidades` y `cf01_idempotencia`. Todas tienen ya sus CHECK, sus FK y su unicidad.
- Los filtros de reservas usan columnas existentes (`m05_a_retenciones_gras.inicio_uso_ms` y `fin_uso_ms`, `m05_a_inicios_gras.recurso_id`).
- El correo ya está en `usuarios_cuenta.correo`.
- `PRAGMA user_version` sigue en 8 y no se tocan migraciones históricas.
- La huella de esquema no cambia. La de composición del código sí, como en cualquier entrega, y exige reacreditar OBS01 en cada base. El sembrador UX02 lo hace.

## Seguridad y privacidad

- Ningún DTO nuevo expone el identificador del cliente, el canal, el motivo de un compromiso a terceros, huellas ni el identificador del declarante.
- La consulta pública solo devuelve estados y tarifas.
- Las mutaciones conservan las cabeceras de suplantación prohibidas (`x-propietario-id` y similares, que se rechazan con `400`).
- No se desactivan validaciones TLS.

## B5 · DH-UX02-07: CA local de desarrollo

El script `scripts/certificados-desarrollo.ps1` ofrece las acciones `-Generar`, `-Renovar`, `-Verificar`, `-Instalar`, `-Desinstalar` y `-Eliminar`:

- **Ubicación:** genera la CA y la hoja fuera del repositorio, por defecto en `D:/UrbanPulse-Worktrees/_runtime/UX02/tls-desarrollo`. Rechaza una ruta dentro del repositorio o una carpeta del laboratorio de Mercado Pago.
- **CA:** EC P-256, `basicConstraints critical, CA:TRUE, pathlen:0`, `keyUsage critical, keyCertSign, cRLSign`, vigencia de 90 días como máximo y CN «UrbanPulse UX02 CA local de desarrollo».
- **Hoja:** EC P-256, `CA:FALSE`, SAN `DNS:localhost, IP:127.0.0.1`, EKU `serverAuth`, `keyUsage digitalSignature, keyEncipherment` y vigencia de 30 días como máximo. Se comprueba con `openssl verify -purpose sslserver`.
- **Configuración:** usa un `openssl.cnf` mínimo propio durante la ejecución y restaura `OPENSSL_CONF`. No modifica el archivo del sistema.
- **Verificación (`-Verificar`):** muestra, para la CA y la hoja, el sujeto, el emisor, el algoritmo, la firma, la vigencia, Basic Constraints, Key Usage, EKU, SAN y la huella SHA-256. Muestra además la cadena (`verify -purpose sslserver`), la ACL de las claves y el estado en `Cert:\CurrentUser\Root`.
- **Claves privadas:** sin herencia de ACL y con control total solo para el SID del usuario actual (`icacls /inheritance:r`).
- **Instalación (`-Instalar -HuellaSha256 <h>`):** solo tras la confirmación expresa del responsable para esa huella. Exige que coincida la huella SHA-256 del DER y que el sujeto y el emisor sean los de la CA UX02. Actúa únicamente sobre `Cert:\CurrentUser\Root`, nunca sobre LocalMachine, y Windows pide además su propia confirmación interactiva.
- **Retirada (`-Desinstalar -HuellaSha256 <h>`):** retira exclusivamente el certificado cuya huella SHA-256 coincide. `-Eliminar` se niega a borrar los archivos mientras la CA siga instalada.
- **Integración con la demo:** `demo-pagos.ps1` acepta `-CertificadoHoja`, `-ClaveHoja` y `-CaDesarrollo`. La CA es el ancla de confianza de la sonda de arranque y del proxy Vite (`URBANPULSE_API_TLS_CA`). La sonda usa Node con el ancla exacta: verifica la cadena, el nombre y la vigencia. `curl.exe` (Schannel) exige además la revocación, imposible con una CA local sin CRL, y no se usa `--ssl-no-revoke`. También acepta `-PuertoApi`, `-PuertoWeb` y `-Runtime` para separar entornos, e `-IncluirNuevosRecursos` para la decisión explícita del operador en el manifiesto OBS01 de la demo. Sin parámetros, el comportamiento histórico no cambia.
- **Independencia:** no reutiliza la CA del laboratorio Mercado Pago.
- **Lanzador UX02:** `scripts/demo-ux02.ps1` compone `demo-pagos.ps1` con:
  - puertos 5543/5288 por defecto y rechazo de 5443/5188 (joint-r2);
  - base y registros en `_runtime/UX02/demo-<worktree>`, fuera del repositorio;
  - la CA de `_runtime/UX02/tls-desarrollo`;
  - Node 24.22.3 si está disponible;
  - `-IncluirNuevosRecursos`: decisión 3 de `approval.md`, para que el titular cree canchas sin una reacreditación manual del operador (OBS-UX02-BE-02);
  - `-RegistroClientes` (opcional y desactivado por defecto): habilita el autorregistro de clientes solo en esa instancia local, para probar reservas simultáneas con varias cuentas.

## Reproducibilidad de `test-m05b`

**Causa raíz.** Los blobs de Git de `backend/test-m05b/contractual-m08/migracion-continuidad-gras.ts` y del anexo `contrato-comun-m05-m08-r1.md` son LF, y sus huellas son `1158316a…` y `f1dc0d8c…`. Con `core.autocrlf=true`, Windows los materializa como CRLF y la prueba de huella falla (29/30).

**Corrección.** Se añaden dos reglas `eol=lf` en `.gitattributes`, una por ruta, y se vuelven a materializar solo esos dos archivos. No hay renormalización: el índice ya es LF, así que el blob no cambia y la huella esperada tampoco. Se acredita en Windows y con una materialización LF.

## Continuidad con `codex/cd02-ux02-ux04-simplificar-navegacion`

La rama (3 commits sobre `1e44a09`) es exclusivamente frontend y añade dos specs web archivadas en esa rama: `navegacion-contextual-propietario-web` y `gestion-establecimientos-tarjetas-web`. No forman parte de `openspec/specs` en la base.

Antigravity reutiliza archivo por archivo, sin cherry-pick, estas piezas:

- `OwnerEstablishmentContext.tsx`;
- `OwnerEstablishmentSelector.tsx`;
- `ownerEstablishmentContextState.ts`;
- la vista de tarjetas de `OwnerHttpsListPage`;
- `tests/ux02-ux04.test.ts`.

El requisito antiguo «sin habilitar reservas ni pagos» de esas specs no se importa: es incompatible con M05/M08 integrados. La formalización normativa de la navegación contextual queda pendiente de una actualización posterior del change, cuando el frontend la consolide.

## B6 · Evolución futura: reservas manuales multicanal

**Candidato futuro, no implementado.** El propietario crearía reservas propias para centralizar las que llegan de UrbanPulse, de atención presencial, de WhatsApp, de teléfono y de otros canales.

- **Datos mínimos:** establecimiento, recurso, fecha de uso, horario y duración; información mínima del cliente y canal de origen; importe total, adelanto recibido y saldo; estado de la reserva y estado financiero; historial y trazabilidad.
- **Distinción financiera obligatoria:**
  - pago electrónico acreditado por el proveedor (M08);
  - pago declarado por el propietario, que nunca se presenta como una transacción verificada por Mercado Pago;
  - saldo pendiente.
- **Evolución sin reconstruir M05:**
  1. **Hoy:** el compromiso externo CF01, con canal y motivo, mantiene la ocupación autoritativa y bloquea las reservas digitales incompatibles.
  2. **Futuro:** un origen nuevo de Reserva M05 (`origen: "propietario"`) reutilizaría la instantánea, la ocupación por unidades y la consulta del propietario, con un registro financiero declarado separado de M08 (HU14/RF20).
  3. **Migración:** los compromisos externos podrían convertirse en Reservas manuales mediante una operación explícita y trazable, sin duplicar la ocupación.

  Antes de implementarla hacen falta: HU/RF formales, PC-02 (relaciones Reserva/Pago), PC-06 (precisión y saldo cero), datos personales mínimos y su base legal, y un diseño de corrección con historial.
- **No se crean ahora** tablas, endpoints ni formularios especulativos.

## FINAL-REMEDIATION-M05-01 · Operación pendiente por cliente

**Decisión del responsable.** La retención de un proceso con Reserva confirmada y persistida por M05 deja de contar en `RETENCION_ACTIVA_EXISTENTE`. El cliente puede iniciar otra reserva compatible en cuanto se confirma la anterior. Requisito: delta `specs/confirmacion-consistente/spec.md`, que sustituye la formulación «Una retención activa por cliente» de DF-A02.

**Mecanismo.**

- **Repositorio:** `RepositorioInicioGras.procesosConRetencionActivaCliente` devuelve los procesos con retención vigente del cliente. Sustituye a `tieneRetencionActivaCliente`, que devolvía solo un booleano.
- **Caso de uso:** `crearIniciarOperacionGras` descarta los procesos con Reserva confirmada mediante el puerto opcional `ConfirmacionPersistidaM05`. La composición lo implementa con `RepositorioReservasGras.reservaPorProceso`, sobre la tabla inmutable `m05_b_reservas_gras`, que solo admite `estado = 'confirmada'`.
- **Atomicidad:** la lectura ocurre en el mismo ámbito `BEGIN IMMEDIATE` que crea la nueva retención (`I4`), así que dos inicios concurrentes no pueden dejar dos operaciones pendientes.
- **Sin tramo M05-B:** la composición no pasa el puerto, no hay Reservas posibles y la regla coincide con la anterior.

**Qué no cambia.**

- **Ocupación:** CF02 sigue leyendo la ocupación durable de la Reserva (`reservasConfirmadas`) y las retenciones vigentes, así que la cancha, su cancha completa y sus divisiones siguen protegidas.
- **Retención:** no se libera, no se acorta y conserva su historial.
- **Pagos:** un pago aprobado o aplicado sin Reserva sigue contando, al igual que uno en proceso o incierto. M08, los importes, la confirmación única y la idempotencia no cambian.
- **Cuota:** se mantiene la de cinco adquisiciones por cliente en 60 s.

**Contrato.**

- **OpenAPI:** la descripción del `409` de `POST /operaciones-gras` documenta la semántica.
- **Mensaje HTTP:** «Ya existe una operación pendiente para este cliente (retención vigente sin Reserva confirmada).»
- **Frontend:** el aviso deja de prometer una hora de espera cuando la operación de la pestaña ya está confirmada, porque en ese caso el bloqueo procede de otra operación pendiente.

**Sin migración.** SQLite sigue en la versión 8.

## FINAL-REMEDIATION-M05-01 · Detención de la demo (OBS-VP-13)

**Causa.** `-Detener` solo creaba la señal `detener` y devolvía éxito. Los servidores se lanzan con `Start-Process` y no dependen de la consola, así que solo el bucle del lanzador original podía detenerlos. Si esa consola desaparecía sin ejecutar su `finally` (por ejemplo, al cerrar la ventana), quedaban huérfanos escuchando. Además, `demo-ux02.ps1 -Detener` descartaba los puertos.

**Corrección** en `scripts/demo-pagos.ps1` y `scripts/demo-ux02.ps1`:

- **Registro:** el lanzador escribe `demo-procesos.json` en el runtime, con el PID y el instante de inicio de cada proceso, su patrón de línea de órdenes, los puertos y el lanzador. Rechaza un segundo arranque mientras el anterior sigue activo.
- **Cierre ordenado:** `-Detener` primero emite la señal y espera al lanzador vivo.
- **Detención verificada:** si siguen procesos, los detiene solo con la identidad verificada (PID, instante de inicio, ejecutable, línea de órdenes y usuario actual).
- **Demo sin registro** (iniciada antes de la corrección), solo con puertos indicados:
  - el servidor web se vincula a este proyecto por el bloqueo de Vite (`node_modules/.vite/lock`, con raíz, PID, inicio y URL);
  - la API, por compartir proceso padre con ese servidor web;
  - sin vínculo verificable, no se detiene nada.
- **Comprobación final:** exige que no quede ningún proceso de la demo y que los puertos se liberen. Si no, falla con salida distinta de 0 e identifica los procesos.
- **Procesos ajenos:** uno ajeno en el puerto se advierte y no se detiene. Un segundo `-Detener` informa de que la demo ya estaba detenida.
- **Datos:** no se tocan bases SQLite ni archivos WAL.

## FINAL-REMEDIATION-M05-01 · Detalle desde la agenda

No existe una vista individual de Reserva para el propietario: `/reservas-gras/{id}` es del cliente. Desde la agenda, «Ver esta reserva en Reservas» abre el listado autorizado del establecimiento con `?fecha=…&recurso=…&reserva=…`:

- el listado aplica esos filtros con los controles existentes, resalta la Reserva y la lleva a la vista;
- si no aparece, lo dice;
- un enfoque con formato inválido se ignora.

No hay endpoints, permisos ni datos nuevos.

## Riesgos y límites

- **Garantías:** la declaración del propietario es una manifestación, no una prueba de la ausencia de reservas externas. La interfaz debe rotularla como tal.
- **Divisiones:** deshacer una división y reorganizar divisiones existentes no están soportados y responden `409 division_invalida`. Quedan pendientes.
- **Horario con compromisos:** el cambio de horario con compromisos futuros sigue bloqueado por la guarda M04 vigente. Refinarla queda pendiente y fuera de UX02.
- **Pendientes sin cerrar:** PC-05 (la garantía general de concurrencia), RF13 y ADR-012 siguen abiertos. Las tareas 2.21 y 2.26 de M08 siguen abiertas.
