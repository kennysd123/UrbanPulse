# Design

## Context

El lector SQLite G7-F10 agrupa todas las filas de configuración por revisión y trata revisiones múltiples como indeterminación. Agregar una fila a ese conjunto sin resolver la vigencia rompería RF09-C y R3. G7-F13 y los testigos de R3 pertenecen a un corte sintético. El cambio de bloques tampoco puede extender la vigencia de un corte, la cobertura de ocupaciones ni los testigos espaciales.

## Goals / Non-Goals

**Goals:** demostrar una revisión diaria registrada por el propietario, con protección de compromisos y lectura posterior por RF09-C y R3 en un perfil aislado.

**Non-Goals:** crear restricciones u ocupaciones, alterar horarios comerciales o abrir un flujo de reserva. La política general de solapamientos, la fuente operativa de compromisos y la comunicación en tiempo real requieren decisiones separadas.

## Decisions

### Contrato REST candidato

`POST /api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/revisiones-bloques`. Bearer de propietario demo y `application/json`. Sin query. El cuerpo cerrado contiene `fecha` (YYYY-MM-DD), `revisionEsperada` (cadena opaca no vacía obtenida del GET privado) y `bloques` (lista completa y no vacía). Cada bloque tiene `inicio` y `fin`, ambos con `fecha` ISO civil y `hora` HH:mm. El inicio debe pertenecer a `fecha`, y el fin explícito debe ser posterior. El backend identifica `America/Lima`. La adyacencia se permite con intervalos semiabiertos. Se rechazan solapamientos dentro de la lista y con cualquier bloque vigente de la misma cancha iniciado en otra fecha cuyo intervalo cruce la propuesta. Se incluye el arrastre previo y el cruce hacia días posteriores según los extremos, sin suponer un único día anterior. Las lecturas existentes conservan los solapamientos históricos.

```json
{
  "fecha": "2026-12-10",
  "revisionEsperada": "r1",
  "bloques": [
    {"inicio": {"fecha": "2026-12-10", "hora": "19:00"}, "fin": {"fecha": "2026-12-10", "hora": "20:30"}},
    {"inicio": {"fecha": "2026-12-10", "hora": "23:00"}, "fin": {"fecha": "2026-12-11", "hora": "01:00"}}
  ]
}
```

`201 {recursoId, establecimientoId, fecha, revisionConfiguracion, referenciaTemporal, cambioAplicado: true}` al registrar. `200` con el mismo DTO y `cambioAplicado: false` si la revisión esperada coincide y el conjunto canónico es idéntico, tras verificar elegibilidad. El backend genera IDs y determina identidad, titularidad y vigencia. Una repetición con revisión antigua obtiene `409 revision_desactualizada`.

P12 parte de `GET /api/v1/propietario/establecimientos/{establecimientoId}/recursos/{recursoId}/bloques?fecha=YYYY-MM-DD`. Habilita la propuesta de edición solo con `estadoConfiguracion: "registrada"` y una cancha elegible. Copia `revisionConfiguracion` a `revisionEsperada` y convierte los extremos civiles del GET al formato de entrada sin pasar por UTC. El POST aplica la decisión definitiva de elegibilidad. Ante `revision_desactualizada`, P12 conserva el borrador, relee el GET y pide al propietario revisar su propuesta frente a la versión vigente antes de otro envío. Ante 201, relee ese GET para cargar los bloques y su revisión. Ante 409 por guardas, conserva los datos del formulario y muestra el motivo permitido. Un error o respuesta perdida exige releer antes de reenviar.

| HTTP | Casos candidatos |
| --- | --- |
| 400 | Cuerpo ajeno al contrato, fecha o periodo inválido, lista vacía, duplicados |
| 401 / 403 / 404 | Credencial inválida, rol incorrecto, par inexistente o ajeno con respuesta neutral, respectivamente |
| 409 | `revision_no_determinable`, `revision_desactualizada`, `recurso_no_elegible`, `solapamiento_configuracion`, `compromiso_pertinente`, `cobertura_insuficiente` o `fuente_incoherente` |
| 503 | `lectura_no_acreditada` ante fuente inaccesible o estructura ilegible. `escritura_no_confirmada` ante fallo transaccional |

Los errores de dominio usan `{error,mensaje}` y preservan privacidad. Swagger/OpenAPI debe describir ejemplos, bearer, estados y errores. Las rutas públicas y privadas actuales conservan sus DTO.

### Fuente sintética de compromisos y alcance

El puerto se alimenta de una SQLite externa y sintética por escenario. Su sembrado controlado declara un universo cerrado por identificador y versión de corte. Enumera canchas, espacios y relaciones, ventanas civiles cubiertas, clases, identificadores esperados de hechos y referencias, y vigencia de cada cobertura `[desde,hasta)`. Se proponen las cinco clases de G7-F13 para el piloto: compromiso confirmado sintético, compromiso externo sintético, restricción operativa sintética, efecto de recurso relacionado y tiempo operativo. Las referencias son una dimensión adicional y se inventarían por separado, con destino compuesto a recurso, fecha y revisión, y bloque cuando exista.

El manifiesto del escenario se define antes del sembrado a partir de los casos sintéticos aprobados, de forma independiente de la consulta de filas. El sembrador materializa ese universo y sus inventarios. El puerto verifica la correspondencia exacta de miembros por ámbito y clase, incluso inventarios explícitamente vacíos, la cobertura de referencias, las FK y la procedencia de todos los datos. Los fixtures de compromisos quedan inmutables durante el piloto. El caso de uso solo escribe configuración. Una fuente ausente, vencida o fuera del ámbito declarado no puede acreditar ausencia. Dos cortes incompatibles, miembros adicionales o ausentes respecto al manifiesto, o versiones cruzadas bloquean como incoherencia. Una avería de SQLite o datos ilegibles dan fallo técnico. Esta autoridad existe únicamente para el universo sintético del piloto.

La ventana examinada es la unión de todos los intervalos de la revisión anterior y propuesta, conservando cada fecha final. La cobertura declarada debe responder por **todo efecto que intersecte** esa unión, incluidos los que empezaron antes de ella. La selección aplica cruce semiabierto sobre extremos completos. La guarda incorpora los espacios potencialmente compartidos de un inventario espacial exhaustivo y solo descarta relaciones con independencia acreditada. Una relación pertinente incierta deja la cobertura indeterminada. También consulta referencias directas al conjunto anterior y a sus bloques, aunque los intervalos del compromiso queden fuera. La respuesta pública R3 no forma parte de esta comprobación.

Manifiesto representativo para revisión. Usar dos canchas sintéticas A y B, fecha base D, referencia `America/Lima` y un reloj de prueba dentro de la vigencia. El manifiesto cubre efectos que intersecten la ventana `[D−1 00:00, D+2 00:00)`. A tiene revisión inicial `r1` con bloques D 00:00–00:30, 19:00–20:00 y D 23:00–D+1 01:00. La propuesta cambia 19:00–20:00 a 19:00–20:30 y conserva los otros extremos. El manifiesto básico declara las cinco clases y el universo de referencias para A y B, inventarios vacíos explícitos e independencia espacial acreditada. En las variantes se incorpora el miembro sintético a su inventario o se altera el respaldo indicado en la tabla. Cada variante vive en una SQLite distinta.

| Fixture independiente | Resultado esperado |
| --- | --- |
| Ausencia acreditada | Todos los ámbitos, clases y referencias tienen cobertura vigente. Los inventarios aplicables están declarados y reconciliados, sin efecto ni referencia pertinente. La escritura puede continuar. |
| Conflicto temporal | Un efecto de A entre D−1 23:45 y D 00:15 intersecta un arrastre del ámbito examinado. Probar también un efecto de A en D+1 00:30–00:45 y un efecto que solo cruce el tramo añadido D 20:00–20:30. 409 `compromiso_pertinente`. |
| Referencia persistida | Un hecho de D 12:00–12:30 referencia `r1` o uno de sus bloques aunque quede fuera del cruce temporal. 409 `compromiso_pertinente`. |
| Conflicto espacial | B comparte espacio con A y tiene un efecto en D 19:30–19:45. El vínculo está acreditado. 409 `compromiso_pertinente`. |
| Cobertura insuficiente | Falta inventario, vigencia, tramo, clase, ámbito, referencia o una relación pertinente es indeterminada. 409 `cobertura_insuficiente`. |
| Fuente incoherente | Corte o versiones incompatibles o inventario que difiere del manifiesto. 409 `fuente_incoherente`. |
| Fallo técnico | Error de lectura, datos ilegibles o fallo durante la escritura. 503. Se conserva la revisión anterior. |

### Unidad de trabajo, vigencia y lecturas

1. Presentación valida el contrato y delega. Aplicación abre una transacción de escritura SQLite serializada, candidata a `BEGIN IMMEDIATE`, con FK habilitadas y lee identidad, rol, titularidad, par, elegibilidad, revisión y fuente dentro de esa unidad. Dominio aplica validación temporal y decide protección. Infraestructura materializa los puertos. Una comprobación fuera de la transacción carece de autoridad.
2. La entidad de vigencia tiene una única clave `(recursoId, fecha)` y FK compuesta a la revisión del mismo par. Se inserta una revisión inmutable y sus bloques, y se cambia la selección con la precondición `revisionEsperada` en la misma transacción. Cualquier fallo revierte ambos pasos. Nunca se borran las revisiones previas ni los destinos de sus referencias. Dos peticiones con el mismo valor esperado admiten a lo sumo un cambio.
3. En el perfil piloto, el adaptador resuelve y lee la selección explícita dentro de la misma instantánea. Entrega a G7-F10 la única revisión seleccionada o el resultado de ausencia, ambigüedad o fallo previsto por el lector. No elige por fecha de creación ni pasa el historial como revisiones simultáneas. RF09-C conserva el DTO y muestra la nueva revisión. Fuera del piloto se mantienen los lectores actuales.
4. R2 conserva su ruta y resultados según su propia evidencia. R3 consulta el adaptador del piloto y proyecta la nueva configuración solo si su corte acredita esa revisión. El testigo de configuración debe proceder de una fuente autorizada para esa dimensión y referenciar exactamente la revisión seleccionada. La escritura no copia ni renueva el corte de ocupaciones, vigencias, testigos espaciales o atribuciones. Si falta respaldo de configuración, R3 devuelve configuración no-determinable. Si la configuración está acreditada y faltan otras evidencias, conserva la indeterminación de los bloques que corresponda. Los GET ven un estado completo anterior o posterior.

### Autoridad de configuración aprobada para el piloto

El registro transaccional de configuración del backend piloto emite el testigo después de acreditar las guardas. El sembrado declara una concesión G7 inicial explícita para una fuente de configuración por par recurso y fecha y delimita emisor, ámbito y permisos de configuración e inventario. Para cada revisión exacta, el adaptador usa una concesión G7 con esa misma autoridad y alcance, sin habilitar identidad u ocupaciones. Registra la versión de esa fuente en el corte, su testigo explícito y el inventario de bloques bajo las claves de la revisión nueva. G7 exige coincidencia entre la revisión de configuración, la revisión de procedencia y la versión en el corte. La versión de configuración es la única entrada del corte que se cambia.

La revisión, sus bloques, el selector, la concesión correspondiente y el testigo se registran en una transacción. El lector del piloto aplica el selector en la lectura SQLite directa dentro de la instantánea de G7. Así mantiene el testigo exacto y conserva las evidencias de ocupación y espacio con sus versiones y vigencias independientes. El manifiesto de compromisos respalda exclusivamente la guarda de escritura. Un emisor, testigo o corte incompatible conserva los resultados conservadores de G7. Un fallo al persistir el respaldo revierte la operación completa.

## Risks / Trade-offs

- La decisión humana autoriza el ajuste de autoridad y el Apply exclusivo del piloto en la misma instrucción. La demo 30211 queda independiente. Un entorno sin cobertura admisible permanece en lectura.
- El piloto limita vigencia, solapamientos y permisos para su propia operación. Las reglas generales sobre PC-04, P04-05, PC-05 y PC-11, y la coordinación con futuros escritores operativos de compromisos, permanecen pendientes.
