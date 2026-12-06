# Contratos de Aplicación candidatos · A1, A2 y A3 (R4)

Los tipos describen el intercambio. Cada productor conserva su autoridad. Los puertos acceden a un corte de lectura o escritura ligado por A4; Dominio recibe valores verificados y carece de referencias a HTTP o SQLite.

## Tipos compartidos

| Tipo | Forma e invariantes |
|---|---|
| Identidad | ID opaco emitido por la autoridad, sin inferirlo desde correo, sesión o recurso. M01 aporta actor/rol verificados y A4 vincula la huella de sesión por petición (`WeakMap<Actor, string>`). |
| Instante y vigencia | Instante persistido UTC en milisegundos enteros; vigencia `[desde, hasta)` con `hasta` opcional. Entrada comercial civil `America/Lima` con fecha completa; vigencias ambiguas se rechazan. Elegibilidad temporal `DF-A02` en `CF02` (`consultar` y `reevaluar`) y `M05`: `inicioMs > ahoraMs` y fecha civil de inicio en `[hoy, hoy+29]` Lima (`D3`). M04-R2 permanece fuera de esta restricción. |
| Bloque y cota | `claveDeBloque` estable de M04 (`g1.<recursoId>.<AAAA-MM-DD>.<HH>`), recurso, inicio y fin UTC, revisión de malla; `inicio < fin`. Mínimo 1, **máximo 24 bloques consecutivos** por operación comercial Gras (`D2`), garantizado por backend en CF02 y M05 (cruce de medianoche permitido si es compatible; M04-R2 no queda limitada a 24 bloques). |
| Unidades | IDs físicos acreditados por M03/CF01, no vacíos, únicos, orden determinista y del mismo establecimiento. Una incompatibilidad exige intersección de unidades y del intervalo semiabierto. |
| PEN | Céntimos enteros; positivo para obligación, hasta `9007199254740991`. Adelanto fijo en céntimos o porcentual en puntos básicos `1–10000`. Tarifa individual por bloque según su revisión vigente sin prorrateo (`D4`); cálculo intermedio entero ampliado (`BigInt`) y adelanto único mitad hacia arriba según DF-M08. |
| Revisión | Entero positivo y referencia a la autoridad (`I1`: historial solo anexión, no retroactivo). `null` en `revisionEsperada` significa alta inicial; una revisión desactualizada se rechaza. En `Revisiones`, `politica` y `configuracion` representan las revisiones aplicables al último bloque de la selección (`D4` mínima), sujeto a las 10 garantías. |
| Cobertura | `Libre` / `No disponible` / `Por verificar`. Cada productor aporta revisión, ámbito, ventana y evidencia vigente o exclusión acreditada (`BLQ-A4-02`: exclusión de confirmadas solo para perfil aislado con inventario completo, manteniendo CF01 y retenciones M05 como impedimentos). |
| CondicionesVersion | Identificador opaco derivado de SHA-256 de la tupla v2 (`canonCondiciones`), que incluye `rÚlt` y el desglose por bloque (`D4` mínima). No incluye reloj de respuesta ni la opción elegible. A2 reevalúa con el mismo algoritmo. |
| Opción | Modalidad `total`/`adelanto`/`eleccion`. Opción efectiva `total`/`adelanto`. Modalidad y par de adelanto deben ser **idénticos** en todos los bloques de la selección (`D4`: `compatible = idéntico`). |

## Puertos, resultados y dobles

| Productor → consumidor | Entrada → salida | Fallos e invariantes | Doble dirigido |
|---|---|---|---|
| M02 → CF02, M05, M08 | corte + establecimiento → titular opaco, revisión de titularidad y prueba de vigencia. Para CF02, política general y restricciones por campo. | Ausencia o cambio de titular obliga a revalidar. Edición ajena se enmascara. Nunca aceptar propietario/receptor aportado por cliente. | Titular P1 en lectura, P2 en escritura; política vigente, ausente y obsoleta. |
| M03 → CF02 y M05 | corte + recurso + bloques → relación recurso/establecimiento, específicos, vigencias, unidades y sus revisiones. | Recurso ajeno, unidad ajena, ambigüedad y override prohibido se rechazan. `null` elimina el override del campo o conjunto documentado; prevalecen restricciones M02. | Herencia parcial, cambio de unidades a mitad de la selección y override inválido. |
| M04/CF01 → CF02 y M05 | corte + recurso + ventana → malla, horarios, ocupaciones/restricciones y evidencia por productor. | Corte incompleto o sin exclusión OBS01 acreditada degrada a `Por verificar`. Impedimento conocido permite `No disponible` aunque falten otros productores. | Huecos, medianoche, ventana vencida, exclusión acreditada y ocupación incompatible. |
| M05 (puerto de lectura) → CF02 | corte + establecimiento/unidades + intervalo + reloj de corte → retenciones activas pertinentes y evidencia del alcance de inventarios. | Una tabla vacía no prueba cobertura. Expirada a igualdad con `venceEn`; nunca renovar. Sin escritura ni llamada al caso de uso que inicia. | Lista vacía acreditada, lista vacía sin cobertura, intervalos adyacentes y retención expirada. |
| CF02 → M05 y lectura HTTP A1 | corte + recurso + fecha civil + `1..24` bloques + opción opcional → selección y desglose exactos, cobertura, versión y política; importe requerido cuando puede determinarse. | Bloque pasado (`inicioMs <= ahoraMs`), fuera de `[hoy, hoy+29]` Lima, >24 bloques, discontinuo, duplicado o modalidad/adelanto dispar: `SELECCION_INCOMPATIBLE` (sin oferta `Libre`). Ausencia material: `Por verificar`. Sin escritura en GET. | Total/adelanto/elección, multirrevisión compatible e incompatible, past/horizon, 24/25 bloques, cambio de versión y cambio de titular. |
| M05 → M08 | sujeto M05 + instantánea provisional autenticada por el ámbito y su huella. | El navegador no suministra importes ni titular. M08 comprueba consistencia/DF-M08, sin repetir precedencia, franja ni cobertura (`I5`). | Instantánea válida, ausente, de otro sujeto, huella distinta y vínculo histórico tras cambio de dueño. |

La precedencia por campo se conserva en la [matriz de autoridades](matriz-autoridades.md).
