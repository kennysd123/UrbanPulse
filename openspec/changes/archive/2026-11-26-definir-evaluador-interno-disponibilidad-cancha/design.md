# Design

## Context

**R4 CANDIDATA — no aprobada.** Encargo documental `G7-F9-R4-SPATIAL-BACKING-REFINEMENT-01`. Solo precisa B4: asociación entre los respaldos de asignaciones espaciales y la comprobación de independencia. Se conservan D1–D6 y B1/B2/B3 en lo no precisado por B4. Véanse [proposal R1 preservada](proposal.md), [spec candidata](specs/evaluacion-interna-disponibilidad-cancha/spec.md) y [aprobaciones históricas R1/R2/R3](approval.md), vinculadas exclusivamente a sus huellas originales; no aprueban R4. Las expresiones históricas de candidata en las secciones conservadas se interpretan mediante esos asientos. Este encargo no autoriza Apply ni registrar aprobación R4. HEAD: `64b17ecf006ea8ae7cee4c71c8e44de4855e0153`. Las 346 pruebas históricas (342 aprobadas, 4 omitidas) no se ejecutan en esta preparación.

## Goals / Non-Goals

**Goals:** evaluador puro, determinista y sintético; contrato interno de evidencia; adquisición y validación runtime en Aplicación; preservación del mínimo temporal vigente. El diseño es necesario por las fronteras entre Recursos, Disponibilidad y Reservas y las ambigüedades de suficiencia/coherencia.

**Non-Goals:** fuentes operativas, autenticación, validación real de autoridad, configuración administrativa, otras modalidades, recursos compuestos, espacios compartidos operativos, HTTP, reservas, pagos, retención, cancelación, nuevas dependencias o motor definitivo. No se modifican los ocho archivos de implementación en la preparación documental.

## Decisions

La nueva precisión B4 es candidata. D1–D6 y B1/B2/B3 conservan las aprobaciones R1/R2/R3 sobre sus bytes originales, junto con G5/G6-B y A-01–A-05. No se modifica el propósito de proposal.md ni se extienden las aprobaciones a R4.

### 1. Responsabilidades y alternativa seleccionada para revisión

| Frontera | Responsabilidad propuesta |
|---|---|
| Dominio de Disponibilidad | Validaciones semánticas puras y conclusión sobre datos suministrados; sin reloj, I/O, aleatoriedad, persistencia ni mutación. |
| Aplicación de Disponibilidad | Validar entrada antes de leer; adquirir un paquete compuesto; validar estructura; preparar valores temporales; traducir fallos e invocar Dominio. |
| Recursos | Fuente futura de identidad, configuración y respaldo espacial bajo permisos aprobados. |
| Reservas | Fuente futura de efectos mínimos de compromisos confirmados; no exponer reservas completas. |
| Infraestructura futura | Procedencia auténtica, cobertura real y mecanismo verificable de lectura coherente. |

Se propone un puerto compuesto para evitar ensamblar lecturas independientes sin garantía. No implica que Disponibilidad posea todos los datos ni que el puerto acredite coherencia por su nombre. Se descarta reutilizar `PuertoLecturaRecursosPublicos`: transporta información de catálogo, no ocupaciones privadas. Un evaluador con I/O mezclaría reglas con adquisición y dificultaría distinguir fallo técnico de incertidumbre.

### 2. Reutilización temporal real

Desde los nuevos archivos de Dominio, importar de `./periodo-temporal.js` los tipos y las funciones `evaluarPeriodo` y `compararExtremos`; de `./referencia-temporal.js`, `REFERENCIA_FUNCIONAL` y `causaDeComparabilidad`; de `./interseccion-temporal.js`, `interseccionTemporal`.

Los archivos existentes están en [Dominio temporal](../../../backend/src/disponibilidad/dominio/periodo-temporal.ts), [referencia](../../../backend/src/disponibilidad/dominio/referencia-temporal.ts) e [intersección](../../../backend/src/disponibilidad/dominio/interseccion-temporal.ts). Validez civil y construcción de PeriodoValidado se obtienen de evaluarPeriodo. Sus helpers civiles privados no se copian ni exportan. Adyacencia se deriva de extremos comunes y ausencia de cruce; medianoche usa ambas fechas explícitas. No se crea otro algoritmo temporal.

### 3. Contratos TypeScript candidatos

Notación documental sin cuerpos ni implementación; no declara stack definitivo. Los tipos genéricos separan periodos recibidos de periodos validados. Readonly y uniones discriminadas no sustituyen comprobaciones runtime.

```ts
import type { FechaCivil, EntradaPeriodo, PeriodoValidado, CausaPeriodo }
  from "./periodo-temporal.js";

type NoVacia<T> = readonly [T, ...T[]];
type ReferenciaBloque = Readonly<{
  bloqueId: string;
  revisionSeleccionada: string;
}>;
type EntradaEvaluacionCancha = Readonly<{
  recursoId: string;
  fecha: FechaCivil;
  bloque: ReferenciaBloque;
  periodoSeleccionado: EntradaPeriodo;
}>;
type Ambito<P> = Readonly<{
  recursoId: string; uso: "cancha"; fecha: FechaCivil; periodo: P;
}>;
type Respaldo = Readonly<{
  evidenciaId: string; fuenteId: string; revision: string;
  hechoId: string;
  criterioRef: string; acreditacionRef: string; vigenciaRef: string;
}>;
type ReferenciaResuelta<P> = Readonly<{
  ref: string;
  ambito: Ambito<P>;
  procedencia: ProcedenciaSintetica;
  nota?: string; // Informativa: nunca participa en la decisión.
}> & Afirmacion;
type Evidencia<T> =
  | Readonly<{ estado: "conocida"; respaldo: Respaldo; contenido: T }>
  | Readonly<{ estado: "desconocida"; causa:
      "ausente" | "no-inicializada" | "sin-acreditacion" | "vigencia-no-acreditada" }>
  | Readonly<{ estado: "contradictoria"; referencias: NoVacia<string> }>;
type ConfiguracionCancha<P> = Readonly<{
  recursoId: string; fecha: FechaCivil; revisionConfiguracion: string;
  cobertura:
    | Readonly<{ estado: "completa"; fundamentoRef: string }>
    | Readonly<{ estado: "parcial"; faltantes: NoVacia<Faltante<P>> }>;
  bloques: readonly Readonly<{ bloqueId: string; periodo: P }>[];
}>;
type EvidenciaEspacial<P> = Readonly<{
  ambito: Ambito<P>; espacioEvaluadoRef: string;
  coberturaRelaciones:
    | Readonly<{ estado: "completa"; delimitacionRef: string }>
    | Readonly<{ estado: "parcial"; relacionesPendientes: NoVacia<Faltante<P>> }>;
  relaciones: readonly Readonly<{
    otroRecursoId: string; alcanceRef: string; respaldo: Respaldo;
    relacion: "independencia-acreditada" | "interferencia-acreditada";
  }>[];
}>;
type ClaseEfecto = "compromiso-confirmado" | "compromiso-externo"
  | "restriccion-operativa" | "efecto-de-recurso-relacionado" | "tiempo-operativo";
type CoberturaClase<P> =
  | Readonly<{ estado: "completa" | "no-aplicable"; respaldo: Respaldo }>
  | Readonly<{ estado: "parcial"; faltantes: NoVacia<Faltante<P>> }>
  | Readonly<{ estado: "desconocida" | "no-inicializada" }>;
type EvidenciaOcupaciones<P> = Readonly<{
  ambito: Ambito<P>;
  cobertura: Readonly<Record<ClaseEfecto, CoberturaClase<P>>>;
  efectos: readonly Evidencia<Readonly<{
    efectoId: string; clase: ClaseEfecto; recursoAfectadoId: string;
    periodo: P; fundamentoIncompatibilidadRef: string;
  }>>[];
}>;
type CoherenciaEvidencia =
  | Readonly<{ estado: "acreditada"; visionId: string; mecanismoRef: string;
      revisiones: NoVacia<Readonly<{ fuenteId: string; revision: string }>>;
      respaldoRef: string }>
  | Readonly<{ estado: "no-acreditada"; causa: "cambio-detectado"
      | "revisiones-incompatibles" | "cobertura-de-revisiones-insuficiente" }>;
type PaqueteEvidencias<P> = Readonly<{
  naturaleza: "sintetica" | "operativa";
  baseSintetica: BaseSintetica<P>;
  referencias: readonly ReferenciaResuelta<P>[];
  recurso: Evidencia<Readonly<{ recursoId: string; establecimientoId: string;
    modalidad: "cancha" | "karaoke" | "salon" | "recreo" }>>;
  configuracion: Evidencia<ConfiguracionCancha<P>>;
  espacial: Evidencia<EvidenciaEspacial<P>>;
  ocupaciones: Evidencia<EvidenciaOcupaciones<P>>;
  coherencia: CoherenciaEvidencia;
}>;
type PeriodoPreparado =
  | Readonly<{ estado: "valido"; periodo: PeriodoValidado }>
  | Readonly<{ estado: "no-acreditado"; causas: readonly CausaPeriodo[] }>;
type MotivoIndeterminado = "recurso-sin-acreditar" | "configuracion-desconocida"
  | "seleccion-desactualizada" | "evidencia-espacial-insuficiente"
  | "dependencia-fuera-del-alcance" | "cobertura-de-ocupaciones-insuficiente"
  | "evidencia-contradictoria" | "vision-no-coherente";
type ResultadoPuroCancha =
  | Readonly<{ tipo: "entrada-invalida"; causas: NoVacia<CausaPeriodo
      | "estructura" | "identificador" | "fecha-distinta-del-inicio"
      | "seleccion-no-corresponde-al-bloque"> }>
  | Readonly<{ tipo: "fuera-de-alcance"; motivo: "modalidad-no-incluida" }>
  | Readonly<{ tipo: "no-determinable"; motivos: NoVacia<MotivoIndeterminado> }>
  | Readonly<{ tipo: "impedido"; motivo: "bloque-no-configurado" | "uso-incompatible" }>
  | Readonly<{ tipo: "compatible-segun-evidencia"; recursoId: string; bloqueId: string }>;
type FalloTecnico = Readonly<{ tipo: "fallo-tecnico";
  causa: "lectura-fallida" | "contrato-de-evidencia-invalido" }>;
interface PuertoEvidenciasDisponibilidadCancha {
  obtener(entrada: EntradaEvaluacionCancha): Promise<
    | Readonly<{ tipo: "obtenida"; paquete: PaqueteEvidencias<EntradaPeriodo> }>
    | FalloTecnico
  >;
}
```

La firma estática no valida el valor recibido: Aplicación lo trata como desconocido hasta comprobar su estructura. El paquete preparado para Dominio usa `PaqueteEvidencias<PeriodoPreparado>`; conserva periodos legibles no acreditados como incertidumbre/contradicción semántica, en vez de forzar un cast o perder evidencia. La entrada seleccionada se valida antes de adquirir. Los fallos técnicos y el puerto pertenecen a Aplicación, no al contrato puro de Dominio. No hay importaciones de Dominio hacia Aplicación. Los tipos B1/B2 siguientes completan este contrato, sin archivos de implementación adicionales.

### 3.1. B1 — alternativa y base estructurada propuesta

| Alternativa | Evaluación |
|---|---|
| Texto, referencias y marcas de acreditación | Descartada: localizar un string no demuestra el contenido afirmado. |
| Lenguaje de reglas o certificados ejecutables | Descartada: introduce intérprete, reglas extensibles y alcance innecesario. |
| Catálogo cerrado de afirmaciones y testigos sintéticos tipados | Seleccionada como propuesta: comparaciones de identidad, conjuntos, ámbito, revisión y periodos; sin código recibido ni interpretación de prosa. |

La base es un **testigo de entrada sintético**, no otra fuente consultada ni un repositorio. Permite contrastar una afirmación con registros tipados del mismo paquete. Es raíz declarada de la prueba: su correspondencia con el mundo físico no es demostrable aquí. No se llama «autenticación» a esta consistencia interna. Un productor malicioso puede fabricar un paquete internamente consistente; operación real continúa excluida. Naturaleza operativa o mezcla de procedencias no acredita la evidencia para este evaluador sintético y produce no determinable en la etapa semántica pertinente.

```ts
type ProcedenciaSintetica = Readonly<{
  naturaleza: "sintetica" | "operativa"; conjuntoId: string; visionId: string;
  fuenteId: string; revision: string;
}>;
type ClaseHecho = "identidad" | "configuracion" | "espacio"
  | "efecto" | "limite-faltante" | "inventario";
type ClaseConsulta = "bloques" | "relaciones" | ClaseEfecto;
type Afirmacion =
  | Readonly<{ clase: "criterio"; regla: "igualdad-con-testigo"
      | "proyeccion-exhaustiva" | "huellas-disjuntas" | "cruce-mismo-uso" }>
  | Readonly<{ clase: "acreditacion"; hechoId: string; concesionId: string }>
  | Readonly<{ clase: "vigencia"; hechoId: string }>
  | Readonly<{ clase: "cobertura"; inventarioId: string;
      consulta: ClaseConsulta; elementosIds: readonly string[];
      respaldoInventario?: Respaldo }>
  | Readonly<{ clase: "espacio"; hechoId: string }>
  | Readonly<{ clase: "alcance"; hechosEspaciales: readonly [string, string] }>
  | Readonly<{ clase: "incompatibilidad"; hechoId: string; efectoId: string }>
  | Readonly<{ clase: "coherencia" | "mecanismo"; corteId: string }>;
type Objetivo =
  | Readonly<{ tipo: "seleccion" }>
  | Readonly<{ tipo: "hecho" | "referencia" | "fuente"; id: string }>;
type LimiteFaltante<P> = Readonly<{
  faltanteId: string; clase: "configuracion" | "espacial" | ClaseEfecto;
  afectados: NoVacia<Ambito<P>>;
  objetivosAfectados: readonly Objetivo[];
}>;
type DatosHecho<P> =
  | Readonly<{ clase: "identidad"; recursoId: string;
      establecimientoId: string; modalidad: "cancha" | "karaoke" | "salon" | "recreo" }>
  | Readonly<{ clase: "configuracion"; revisionConfiguracion: string;
      bloques: readonly Readonly<{ bloqueId: string; periodo: P }>[] }>
  | Readonly<{ clase: "espacio"; unidadesUso: NoVacia<string> }>
  | Readonly<{ clase: "efecto"; efectoId: string; claseEfecto: ClaseEfecto;
      recursoAfectadoId: string; periodo: P }>
  | Readonly<{ clase: "limite-faltante"; limite: LimiteFaltante<P> }>
  | Readonly<{ clase: "inventario"; consulta: ClaseConsulta;
      estado: "enumerado" | "no-aplicable";
      miembros: readonly string[]; universoRef: string }>;
type HechoSintetico<P> = Readonly<{
  hechoId: string; procedencia: ProcedenciaSintetica;
  ambito: Ambito<P>; emisorId: string;
  vigencia: Readonly<{ estado: "vigente" | "retirado"; periodo: P }>;
  datos: DatosHecho<P>;
}>;
type BaseSintetica<P> = Readonly<{
  conjuntoId: string;
  corte: Readonly<{ corteId: string; visionId: string;
    versiones: NoVacia<Readonly<{ fuenteId: string; revision: string }>> }>;
  concesiones: readonly Readonly<{ concesionId: string; emisorId: string;
    fuenteId: string; revision: string; clases: NoVacia<ClaseHecho>;
    ambito: Ambito<P>; estado: "habilitada" | "retirada" }>[];
  universos: readonly Readonly<{ universoId: string;
    procedencia: ProcedenciaSintetica; ambito: Ambito<P>;
    consulta: ClaseConsulta; aplicabilidad: "aplica" | "no-aplica";
    miembros: readonly string[] }>[];
  hechos: readonly HechoSintetico<P>[];
}>;
type Faltante<P> = Readonly<{
  faltanteId: string; clase: LimiteFaltante<P>["clase"];
  delimitacion:
    | Readonly<{ estado: "desconocida" }>
    | Readonly<{ estado: "acotada"; limite: LimiteFaltante<P>; respaldo: Respaldo }>;
}>;
```

Los arrays son conjuntos sin duplicados, salvo listas de bloques cuya duplicidad se rechaza expresamente, incluso idéntica. Las igualdades de datos son estructurales y las de conjuntos no dependen de su orden. No se comparan textos narrativos, serializaciones ni hashes como prueba de verdad. `Objetivo` describe posibles efectos del faltante, no una expresión ejecutable ni un grafo extensible de reglas. Las unidades de uso son símbolos de un fixture exhaustivo de espacio; no seleccionan geometría, esquema físico ni reglas operativas de espacios compartidos. La etiqueta conocida `operativa` se admite en la forma recibida solo para detectar semánticamente procedencia fuera del alcance o mezclada; nunca permite acreditar el testigo. Una etiqueta desconocida sí es discriminante estructural inválido.

**Reglas cerradas de comprobación B1 (propuestas):**

| Regla | Condición verificable y consecuencia de incumplimiento |
|---|---|
| B1.1 — vínculo | Cada respaldo resuelve un único `hechoId` y sus tres referencias con las clases esperadas. `evidenciaId` identifica al elemento respaldado; fuente/revisión coinciden con el hecho y el corte. Para recurso, configuración, efecto o límite de faltante, sus campos afirmados coinciden con `datos` del hecho correspondiente. Para respaldo de colección de ocupaciones, el hecho es un inventario y su comprobación se aplica a la proyección de esa colección. Ausencia: sin acreditar; duplicidad o desacuerdo: contradicción. |
| B1.2 — ámbito | Recurso y uso coinciden; fecha corresponde al inicio de su periodo. El periodo del testigo y de su vigencia contiene el tramo que pretende respaldar, usando compararExtremos; no se recorta la selección. Un testigo de efecto cubre el periodo completo del efecto; cobertura/configuración/espacio cubren el periodo completo seleccionado. Un límite cubre todos los afectados declarados. Periodo no acreditado impide usar el testigo; discordancia legible no es un fallo técnico. |
| B1.3 — acreditación y vigencia | `acreditacion` resuelve el mismo hecho y una concesión habilitada para su emisor, fuente, revisión, clase y ámbito; `vigencia` apunta al mismo hecho vigente en el corte. La concesión debe abarcar su periodo. Otra referencia o testigo que retire ese mismo hecho en ese corte es contradicción, no se elige la versión favorable. Esto acredita autoridad solo dentro del fixture, nunca roles o permisos operativos. |
| B1.4 — contenido y criterio | `igualdad-con-testigo` sirve para identidad/configuración/límite/espacio; `proyeccion-exhaustiva`, para cobertura; `huellas-disjuntas`, para independencia; `cruce-mismo-uso`, para incompatibilidad. Otra combinación no acredita la afirmación. Cada referencia también debe pertenecer al mismo conjunto/corte y fuente/revisión que su testigo; las de coherencia/mecanismo se vinculan al corte y a una de sus fuentes. |
| B1.5 — cobertura | Un inventario resuelve exactamente un universo con igual fuente/revisión, consulta, ámbito y aplicabilidad. Sus miembros deben ser exactamente los del universo; la afirmación y la colección deben ser la proyección exacta de esos miembros. Bloques: IDs de la configuración testigo; relaciones: IDs de hechos espaciales de todos los recursos del universo; efectos: IDs de hechos de la clase consultada, incluidos externos. Cada miembro resuelve y valida su contenido. Se rechazan miembros extra, omitidos, duplicados o de clase distinta. `no-aplicable` exige universo `no-aplica` y ambos conjuntos vacíos; universo `aplica` vacío significa vacío enumerado, no no aplicabilidad. Sin universo no hay prueba de completitud. |
| B1.6 — espacio | `espacio` resuelve la asignación completa de unidades de uso del recurso en el periodo seleccionado. `alcance` resuelve ambas asignaciones vigentes, incluida la seleccionada, cubiertas por el inventario de relaciones. Independencia requiere intersección vacía de sus conjuntos de unidades, no IDs de recursos distintos. Intersección no vacía no autoriza resolver recursos compartidos: dependencia fuera del alcance. Unidades vacías, asignación ausente o cobertura parcial no prueban independencia. |
| B1.7 — incompatibilidad | La referencia identifica exactamente el efecto y su testigo, acreditados y vigentes. Recurso afectado igual al seleccionado, uso cancha y cruce semiabierto no vacío, calculado por interseccionTemporal, sustentan `uso-incompatible`. Las cinco clases de efecto conservan su identidad; una restricción exige la concesión para hecho de efecto y ámbito correspondiente. Efecto de otro recurso requiere B1.6 para excluirlo; una dependencia compartida no se convierte en impedimento resuelto. Adyacencia o ausencia de cruce no es impedimento. |
| B1.8 — coherencia | `coherencia` y `mecanismo` resuelven el único corte sintético. `CoherenciaEvidencia.revisiones` coincide exactamente con sus versiones, sin fuentes duplicadas. Todos los testigos, universos y referencias utilizados, incluidos inventarios vacíos, límites y pruebas de separación, deben tener esa visión y revisión de su fuente. Una fuente usada ausente o una revisión incompatible impide acreditar la visión; no se admite elegir una parte favorable. Un corte es un testigo sintético de lectura conjunta, no un protocolo de producción. |

La base de universos es el límite explícito de conocimiento del fixture. Comprobar enumeración contra ella no descubre hechos omitidos en el mundo real. Los universos no se infieren de los efectos devueltos; se suministran también para fuentes vacías. Cada consulta pertinente tiene un único universo para su ámbito y fuente; registros incompatibles para la misma clave son contradicción. Para efectos, la proyección incluye todos los miembros de esa consulta en el ámbito suministrado, aun cuando luego no crucen la selección; un miembro sin cruce no se descarta antes de validar su respaldo. `fundamentoIncompatibilidadRef` y `espacioEvaluadoRef` conservan sus papeles, ahora con contenido tipado. `fundamentoRef` y `delimitacionRef` resuelven cobertura; los respaldos de `CoberturaClase` usan el hecho inventario y criterio de proyección. La evidencia espacial conocida se respalda en el hecho de espacio seleccionado y la de ocupaciones en un inventario de una de sus clases; **eso no acredita las demás clases**, cuyos respaldos se comprueban individualmente.

Resolución cerrada de miembros: para `bloques`, cada ID localiza un bloque dentro del único hecho de configuración aplicable, y sus extremos se comparan completos; no se exige un hecho adicional por bloque. Para `relaciones`, el universo enumera el hecho espacial seleccionado y los de todos los otros recursos pertinentes; la proyección compara el seleccionado con `espacioEvaluadoRef` y los demás con las relaciones por otroRecursoId/alcanceRef. Para las cinco clases de efecto, cada miembro es un hecho de efecto de esa clase y se compara con su efectoId/contenido. Inventarios y universos llevan el ámbito de consulta; el periodo propio de un efecto puede extenderse fuera de la selección y no se recorta. Un miembro con tiempo disjunto puede estar presente y no impide por sí solo; los ámbitos de sus referencias cubren ese efecto, no se exige que su fecha inicial sea la de la selección. En todos los casos se conservan y validan las revisiones de las fuentes, también cuando el conjunto está vacío.

Un valor legible sin concesión, referencia o universo necesario es insuficiente; un vínculo que contradice identidad, revisión, vigencia o contenido es contradictorio. Ambos impiden acreditar ese fundamento. Aplicación clasifica como fallo técnico únicamente estructura inválida (tipo de campo, discriminante o colección ilegibles), prepara todos los periodos con el núcleo temporal y conserva la insuficiencia/contradicción para Dominio. No hay caída implícita al contrato textual R1.

### 3.2. B2 — faltantes y prueba de ajenidad propuesta

`Faltante` sustituye únicamente los strings de faltantes y relaciones pendientes. Un faltante acotado debe coincidir exactamente con un hecho `limite-faltante` acreditado por B1.1–B1.4/B1.8. El hecho enumera exhaustivamente recursos/usos/periodos y objetivos que **podría afectar**, incluso selección, fuente, referencia o hecho; no enumera solo los efectos conocidos. Si esa exhaustividad no puede suministrarse como testigo sintético, se usa delimitación desconocida. Desconocida/no inicializada en CoberturaClase y evidencia desconocida conservan su estado y cuentan como faltante de ámbito desconocido, siempre pertinente; no se convierten en listas vacías.

Para cada candidato de impedimento `i`, Dominio deriva `F(i)`, sin aceptar una lista de dependencias ofrecida por el productor: selección, identidad, configuración y bloque elegidos, hecho del efecto, sus respaldos, concesiones, vigencia, referencias, corte y versiones usados. Para `bloque-no-configurado`, incluye configuración, universo e inventario que demuestran ausencia en vez del efecto. Incluye además todos los testigos de separación usados para juzgar faltantes. La derivación recorre campos de estos tipos cerrados; no ejecuta reglas externas ni acepta ciclos como prueba.

Las fuentes dependientes de `F(i)` son las de esos testigos concretos y pruebas de separación. Figurar en la lista global del corte no convierte por sí solo a una fuente ajena en dependencia del impedimento; sí obliga a respetar su revisión si se usa. Para probar múltiples faltantes se incluye la unión de sus límites y testigos de separación en F(i) antes de evaluar objetivos, evitando que uno invalide la prueba de otro. Concesiones y universos se vinculan por la fuente de su testigo; un faltante que pueda afectar esa fuente siempre se considera pertinente.

Un faltante `f` es **demostrablemente ajeno a i** solo si se cumplen conjuntamente:

1. Su delimitación es acotada y validada por B1; todos sus periodos están acreditados y su fuente pertenece al corte coherente. Su identidad/clase coincide con el testigo. Una descripción libre o clase de efecto distinta no basta.
2. Ningún objetivo afectado es la selección, un hecho o referencia de `F(i)`, ni una fuente usada por `F(i)`; la comparación de fuentes es conservadora incluso si una nota alega otro registro. Ningún faltante puede acreditar su propio límite ni la evidencia de su separación: si afecta esos testigos, fracasa la prueba. Un objetivo sin resolución o un posible impacto no delimitado es pertinente.
3. Para **cada** ámbito afectado, se demuestra separación respecto de la selección completa y del tramo del impedimento que la sustenta: o bien no hay cruce temporal con ninguno, o bien las asignaciones completas B1.6 del recurso afectado y del seleccionado tienen unidades disjuntas y cubren los periodos comparados. Un recurso diferente sin esas asignaciones no demuestra separación. Mismo recurso con periodos disjuntos solo sirve si también se cumple el punto 2; una retirada de vigencia no se ignora por su fecha narrativa.
4. Ninguna contradicción invalida el límite o los testigos de separación. Se comprueban todos los faltantes frente al mismo fundamento y sus pruebas, no solo el primero. Si alguno no supera los tres puntos anteriores, ese candidato no es concluyente.

Las contradicciones ya representadas por referencias conservan ese contrato: las referencias permiten localizar los hechos/ámbitos en conflicto. Una contradicción que toca `F(i)`, usa una fuente incompatible con el corte o no permite delimitar su alcance es pertinente. Solo puede excluirse una contradicción ajena mediante los mismos controles de objetivos y separación sobre **todos** sus testigos; no se agrega un booleano de irrelevancia. Duplicidad de bloqueId aplicable, revisión incompatible del corte o retirada del efecto nunca se excluyen así.

Con varios efectos, se comprueba cada candidato sin depender del orden. `impedido` requiere al menos uno íntegramente concluyente frente a todos los faltantes y contradicciones pertinentes; si ninguno lo es, no determinable. Esta regla no elimina etapas previas: identidad/configuración/visión inválidas se resuelven antes, conforme a la tabla de precedencia. Sin candidato concluyente, un faltante sigue impidiendo **compatibilidad**, aunque se haya demostrado ajeno a otro efecto: la excepción solo prueba un impedimento, no cobertura global.

### 3.3. Ejemplos A–J para revisión y pruebas futuras

Base común: selección cancha C1, uso cancha, 18/11/2026 09:00–10:30 America/Lima, bloque B1/revisión r1; identidad, configuración, corte, concesiones y coberturas coherentes, salvo la variación expresada. C1 usa {u1}, C2 usa {u2}; asignaciones solo válidas si están respaldadas y enumeradas. Cada variante es independiente y globalmente sintética. «Compatible» significa exclusivamente `compatible-segun-evidencia`. Son casos diseñados, no pruebas ejecutadas.

| Caso | Variante positiva | Variante negativa o control | Regla |
|---|---|---|---|
| A — misma cancha | E1 de C1 09:30–10:00, activo en el corte, testigo y concesión pertinentes: `impedido`. | E1 sin acreditación resoluble: `no-determinable`, no se usa como prueba de ocupación ni se elimina para dar compatible. | B1.1–B1.3/B1.7 |
| B — otro recurso | E2 de C2 coincidente; asignaciones completas {u1}/{u2} disjuntas y resto suficiente: compatible. | Sin asignación de C2: `no-determinable`; con unidad compartida: `no-determinable` por dependencia fuera del alcance. | B1.5–B1.6 |
| C — independencia desconocida | Añadir el testigo espacial válido a un faltante de C2 y demostrar objetivos disjuntos permite considerarlo ajeno a E1 y devolver `impedido`. | Faltante de C2 coincidente sin independencia acreditada, aun con E1 aparente: `no-determinable`. Sin E1 tampoco hay compatible. | B2.1–B2.4 |
| D — faltante ajeno | E1 válido; faltante acotado de C2, testigo espacial disjunto y objetivos solo de una fuente externa ajena a F(E1): `impedido`, sin cobertura completa global. | El mismo faltante afecta la vigencia de E1 o su fuente: `no-determinable`, aunque C2 sea independiente. | B2.2 y B2.3 conjuntamente |
| E — vigencia | E1 con vigencia única acreditada que contiene su periodo: `impedido`. | Otro testigo del mismo hecho/corte lo retira: `no-determinable`, sin elegir el vigente. | B1.3; etapa 10 |
| F — cobertura | Universo aplica vacío, inventario vacío y proyección vacía coincidentes, demás clases completas: compatible. | Marca completa sin universo, o universo con E1 omitido por la proyección: `no-determinable`. | B1.5 |
| G — restricción | Restricción de C1 coincidente, concesión sintética habilitada para emisor/fuente/clase/ámbito y vigencia: `impedido`. | Concesión ausente, retirada o para otro ámbito: `no-determinable`; no se autovalida al propietario real. | B1.2–B1.3/B1.7 |
| H — solo sintético | Paquete completo consistente, sin efectos: compatible interno; no acredita autenticidad ni disponibilidad operativa. | Estructura correcta con referencia colgante: `no-determinable`; campo de tipo incorrecto: `fallo-tecnico`. | B1; validación runtime previa |
| I — revisión | Corte y todas las fuentes usadas, incluidos vacíos, en revisión r1: se evalúan las demás condiciones. | E1/testigo en r2 mientras el corte declara r1: `no-determinable` por visión no coherente, aunque haya cruce. | B1.8; etapa 5/10 |
| J — sin cruce | E1 válido de C1 10:30–11:00, resto suficiente: compatible por adyacencia semiabierta. | Cambiar inicio a 10:29, sin otra variación: `impedido`; periodo sin acreditar: `no-determinable`. | B1.7 y núcleo temporal |

Estos casos complementan los 29 escenarios R1. No cambian modalidades, resultados, A-01–A-05, unicidad estricta de bloqueId ni las ocho rutas futuras.

### 3.4. B3 — respaldo explícito del inventario (R3 candidata)

**Diagnóstico:** en R2, fundamentoRef/delimitacionRef seleccionan una afirmación de cobertura y esta identifica un inventario, pero no selecciona las referencias de criterio, acreditación y vigencia que respaldan ese inventario. El respaldo exterior de configuración o espacio acredita otro hecho; no se hereda para el inventario.

| Alternativa | Decisión candidata |
|---|---|
| Buscar acreditaciones por hechoId | Descartada: exige otra política de selección y cardinalidad y puede depender del orden. |
| Añadir un registro de respaldos y un respaldoId | Descartada: añade colección e indirección sin necesidad en este contrato. |
| Incluir respaldoInventario en Afirmacion de cobertura | Seleccionada: reutiliza Respaldo, selecciona directamente sus tres referencias y no añade un sistema de acreditaciones. |

El campo opcional del tipo recibido distingue **ausencia representable** de **cobertura acreditada**, para la cual su presencia y validez son obligatorias. Omitirlo produce insuficiencia semántica; no se completa por búsqueda. Un valor presente null, un array u otro tipo incorrecto es fallo técnico de estructura. Un objeto Respaldo completo con referencia no resoluble es legible y se evalúa semánticamente, sin convertirlo automáticamente en fallo técnico. Campos obligatorios ausentes dentro de un respaldo presente constituyen estructura inválida. No se infiere respaldo desde otro hecho o desde notas.

**Ruta seleccionada:** fundamentoRef/delimitacionRef → referencia de clase cobertura → inventarioId + respaldoInventario → hecho de inventario + criterioRef/acreditacionRef/vigenciaRef → concesión y corte. Para CoberturaClase y el respaldo exterior de ocupaciones, que ya contienen Respaldo explícito a un inventario, se conserva esa selección directa: no se añade otro campo ni se obliga a crear una afirmación de cobertura redundante. Sus comprobaciones y conflictos con afirmaciones sobre el mismo inventario son los mismos.

**B3.1 — identidad, criterio y contenido.** inventarioId debe resolver exactamente un hecho de clase inventario. respaldoInventario.hechoId debe ser exactamente ese inventarioId; evidenciaId conserva su papel de identificación de evidencia del inventario, no sustituye hechoId ni selecciona entre acreditaciones. fuenteId/revision del respaldo coinciden con el hecho y con la procedencia de la afirmación. Su criterioRef resuelve una referencia criterio con regla proyeccion-exhaustiva; acreditacionRef y vigenciaRef tienen las clases y hechoId esperados. Igualdad-con-testigo de la configuración exterior no reemplaza este criterio. Consulta, ámbito y elementosIds deben coincidir con la proyección de B1.5, sin sustituir universoRef, unir inventarios ni corregir datos.

**B3.2 — ámbito, autoridad, vigencia y corte.** La afirmación, el inventario y el universo describen el mismo ámbito de consulta (recurso, uso, fecha y extremos), que abarca la selección completa. Las referencias del respaldo, la vigencia del hecho y la concesión deben abarcar ese ámbito conforme a B1.2/B1.3. La concesión explícitamente seleccionada está habilitada para el emisor y fuente/revisión del hecho, incluye la clase inventario y cubre su ámbito. Hecho y referencias pertenecen al mismo conjunto/visión y versiones del corte B1.8. Una concesión retirada o para otra clase/ámbito no acredita cobertura; una revisión incompatible impide acreditar coherencia. Un respaldo correcto no demuestra por sí solo que universo, inventario y proyección coincidan: esa comprobación B1.5 se realiza también.

**B3.3 — cardinalidad y conflictos.** La selección inicial usa exclusivamente el ref solicitado y su respaldo explícito. Después se inspecciona el conjunto pertinente para detectar conflictos; esto no selecciona un respaldo alternativo. El conjunto pertinente al inventario I comprende: todas las afirmaciones cobertura con inventarioId I; todos los respaldos presentes en los campos tipados del paquete cuyo hechoId sea I; las referencias acreditacion/vigencia que apunten a I; los hechos de ID I y las concesiones, universos y referencias que esos elementos seleccionan. También incluye el respaldo de una afirmación dirigida a I aunque erróneamente apunte a otro hecho. No se recorren strings de notas ni se ejecutan reglas. Una afirmación o respaldo referido a I no es irrelevante solo por no ser el elegido.

| Situación | Regla candidata y efecto sobre la cobertura de I |
|---|---|
| Un respaldo explícito válido | Se comprueban B3.1/B3.2, B1.5 y ausencia de conflictos; puede acreditar cobertura. |
| Sin respaldo o con referencia colgante legible | Insuficiencia. No buscar sustituto ni usar otra afirmación para reparar la elegida. |
| Dos respaldos distintos compatibles | Pueden coexistir como evidencias identificadas de forma distinta. Cada uno cumple B1 y respalda el mismo hecho/corte/ámbito, sin afirmaciones incompatibles; pueden seleccionar concesiones distintas si ambas están habilitadas y cubren el mismo hecho. La afirmación elegida sigue usando su propio respaldo. No hay votación ni preferencia temporal. |
| Respaldo válido y otro pertinente insuficiente | No se demuestra la consistencia del conjunto pertinente: cobertura sin acreditar. No se elimina silenciosamente el insuficiente. |
| Dos respaldos incompatibles | Contradicción si discrepan en hecho, fuente/revisión, vigencia, ámbito o contenido afirmado. Una concesión seleccionada retirada/no aplicable impide considerar compatible ese respaldo; otro válido no lo oculta. No se elige el favorable. |
| Dos afirmaciones de cobertura para I | Con ref distintos, pueden coexistir si ambas tienen respaldo válido, igual consulta/ámbito/procedencia y conjuntos elementosIds iguales al mismo inventario/universo; notas y orden no importan. Diferencia sustantiva: contradicción. Ausencia de respaldo en una: insuficiencia del conjunto pertinente. |
| Ref duplicado o hechoId de inventario duplicado | Duplicación inválida, incluso con contenido idéntico. No deduplicar ni elegir por posición. Mantiene la unicidad de R2. |
| evidenciaId repetido en respaldos embebidos | Repetir exactamente el mismo valor Respaldo en contextos distintos representa la misma evidencia, no una selección adicional. Reutilizar evidenciaId con campos distintos es colisión semántica. No permite duplicar entradas con igual ref o hechoId en sus colecciones. |
| Respaldo de otra revisión u otro inventario | Revisión incompatible: visión no coherente. hechoId distinto de inventarioId: contradicción del vínculo. Nunca se redirige la afirmación. |
| Universo distinto del declarado | universoRef debe resolver el universo exacto y coincidir con fuente/revisión/consulta/ámbito/aplicabilidad y miembros. Si no resuelve: insuficiencia; si discrepa: contradicción. No se busca otro universo equivalente. |
| Inventario vacío legítimo | Respaldo válido, universo e inventario enumerados vacíos y proyección vacía pueden acreditar vacío. No-aplicable conserva las condiciones adicionales B1.5; cero miembros no elimina controles. |

Una concesión retirada que no es seleccionada por ninguna evidencia pertinente no retira automáticamente otras concesiones independientes; no se introduce una política nueva de revocación. En cambio, una acreditación pertinente que la selecciona no se ignora. Una referencia vigencia que apunta al mismo hecho retirado, una fuente incompatible con el corte o la duplicación del hecho son siempre pertinentes. No hay prioridad por fecha, orden, cantidad o texto.

**B3.4 — dependencias y precedencia.** F(i) de B2 incorpora la afirmación de cobertura utilizada, su inventario, respaldo explícito, tres referencias, concesión, universo y fuentes/versión, además de las evidencias pertinentes examinadas para acreditar que no existen conflictos. Esto incluye la prueba de bloque-no-configurado. Objetivo conserva sus variantes R2: afectar un respaldo se expresa mediante el hecho de inventario, la referencia de cobertura o alguna referencia/fuente que lo sustenta; no se agrega un objetivo respaldo ni una regla noRelevante. Un faltante sobre cualquiera de estas dependencias es pertinente aun con separación espacial. Inventario/respaldo sin acreditar impide usar una ausencia como impedimento concluyente.

No cambia el orden de resultados de la sección 5. Fallo estructural sigue en etapa 2; incoherencia de revisión en la etapa de visión correspondiente; insuficiencia o contradicción de cobertura se resuelve antes de usarla como fundamento. En etapa 8 solo se emite bloque-no-configurado si la prueba de ausencia, incluidas sus dependencias y faltantes B2, es concluyente. Esto explicita la condición ya establecida de que los resultados tempranos requieren evidencia válida; no adelanta una ausencia no acreditada ni convierte una cobertura insuficiente en reserva disponible.

**Casos B3 A–J:** se incorporan a D3 de la spec como escenarios nuevos. Para A–I se supone que la cobertura examinada es necesaria para la conclusión y no existe otro impedimento concluyente. A/F/H pueden sustentar compatible-segun-evidencia si todas las demás condiciones son suficientes; B/C/D/E/G/I dan no-determinable. J afecta la cobertura de bloques utilizada para demostrar bloque-no-configurado y da no-determinable. Las variantes estructurales ilegibles siguen dando fallo-tecnico. Son pruebas futuras, no resultados ejecutados.

### 3.5. B4 — asociación de respaldos espaciales e independencia (R4 candidata)

**Decisión documental propuesta:** separar la acreditación de cada asignación de la comparación entre ambas. Se reutilizan exclusivamente `Respaldo`, las afirmaciones `espacio`, `alcance` y `criterio`, y el inventario de relaciones existente. No se añaden campos, clases de afirmación, registros de respaldos ni búsquedas implícitas de acreditaciones.

| Asociación | Identidad, criterio y comprobación |
|---|---|
| B4.1 — asignación seleccionada | El respaldo exterior de `Evidencia<EvidenciaEspacial<P>>` apunta al hecho espacial del recurso seleccionado. `espacioEvaluadoRef` resuelve una afirmación `espacio` cuyo `hechoId` es exactamente el del respaldo exterior. El recurso del ámbito del hecho coincide con el seleccionado. `criterioRef` del respaldo resuelve `criterio` con regla `igualdad-con-testigo`. |
| B4.2 — asignación del otro recurso | `relacion.respaldo.hechoId` apunta al hecho espacial cuyo ámbito identifica exactamente `relacion.otroRecursoId`. Su `criterioRef` también resuelve `criterio` con regla `igualdad-con-testigo`, no `huellas-disjuntas`. No se hereda la acreditación del recurso seleccionado ni se sustituye el hecho por otro encontrado por recurso. |
| B4.3 — alcance e independencia | `relacion.alcanceRef` resuelve una afirmación de clase `alcance`. Sus dos `hechosEspaciales` son exactamente los dos hechos acreditados por B4.1/B4.2, sin duplicados y sin importar el orden. La clase `alcance` tiene el criterio semántico fijo `huellas-disjuntas` de B1.4: compara los conjuntos completos de unidades de uso de esos hechos. No necesita un campo `criterioRef` adicional ni seleccionar una referencia `criterio` suelta. La referencia de alcance conserva los controles de ámbito/procedencia de B1; cada asignación conserva los de su propio respaldo. |
| B4.4 — suficiencia conjunta | Ambas asignaciones requieren sus respectivas referencias de acreditación/vigencia, concesión sintética pertinente al emisor/fuente/revisión/clase/ámbito y periodos que cubran los tramos pertinentes de B1.2/B1.6 y, cuando corresponda, B2. Las fuentes usadas deben ser coherentes con el corte B1.8. La cobertura del inventario de relaciones se acredita separadamente mediante B1.5 y B3; dos asignaciones válidas no demuestran que no falten relaciones. |

**Representabilidad y criterio incorrecto de alcance.** El tipo existente `Afirmacion` no admite un criterio configurable dentro de `alcance`; su discriminante determina la operación cerrada. Por tanto, el control negativo de criterio de alcance usa un `alcanceRef` que resuelve una afirmación de clase `criterio` (por ejemplo, `igualdad-con-testigo`), en vez de una de clase `alcance`. Aunque esa referencia sea legible, no acredita independencia: contradice la clase esperada. Tampoco bastaría apuntar a un `criterio` suelto con regla `huellas-disjuntas`, porque no identifica la pareja. Un discriminante desconocido o `hechosEspaciales` de tipo/cardinalidad ilegibles es estructura inválida; no se agrega una variante de tipo para representar un criterio configurable. Notas o campos ajenos al contrato no seleccionan criterios ni acreditan independencia.

**Resultados y límites.** Con ambos respaldos válidos, pareja exacta, ámbitos/periodos pertinentes, corte coherente, inventario suficiente y conjuntos disjuntos, la independencia puede sustentar compatibilidad si todas las demás condiciones se cumplen. Unidades compartidas impiden afirmar independencia y conservan `no-determinable` por `dependencia-fuera-del-alcance`; no se resuelven recursos compartidos. Ausencia o referencia colgante legible de un respaldo es insuficiencia semántica, no prueba de independencia. Identidad, clase resuelta o contenido discordantes son contradicción semántica; revisiones incompatibles impiden acreditar visión coherente. No se elige una versión favorable. Tipos o discriminantes ilegibles siguen produciendo `fallo-tecnico` antes de Dominio.

**Compatibilidad con B1/B2/B3 y precedencia.** B1.4 conserva `igualdad-con-testigo` para cada asignación y `huellas-disjuntas` para independencia; B1.6 compara unidades completas y B1.8 exige el corte. B2 conserva su derivación cerrada: si usa esta separación, su fundamento incluye ambos hechos, sus respaldos/referencias/concesiones, el alcance y la cobertura necesaria B3, junto con sus fuentes y revisiones. B4 no cambia el tratamiento de faltantes, conflictos del inventario ni el orden D5. No incorpora autoridad operativa real, fuentes reales o una garantía de concurrencia.

**Escenarios documentales B4 A–J:** se añaden a D2 de la spec; los 59 previos se conservan. Base común: ocupación de otro recurso coincidente con la selección, independencia necesaria para la conclusión y ningún otro impedimento concluyente. A puede dar `compatible-segun-evidencia`; B–J dan `no-determinable` en sus variantes legibles; las variantes estructurales expresamente señaladas dan `fallo-tecnico`. Son casos para pruebas futuras, no pruebas ejecutadas. Se conservan seis requisitos, diez tareas pendientes y las ocho rutas de implementación futura.

### 4. Reglas de ejecución y evidencia

- Identificadores y referencias: strings no vacíos, sin imponer patrón de producto. Referencias únicas en el registro; repeticiones o resoluciones incompatibles constituyen contradicción semántica si la estructura es legible.
- Fecha de entrada: fecha civil de inicio del bloque. Compararla con el inicio del periodo validado, sin duplicar calendario. Final explícito en medianoche. Una fecha diferente es entrada inválida antes del puerto.
- Configuración: recurso/fecha/revisión aplicables. Misma revisión y extremos distintos implican selección no correspondiente; revisión diferente implica selección desactualizada antes de buscar equivalencias.
- **D6 conservada de R1:** bloqueId único dentro de una revisión de configuración de recurso y fecha. Rechazar cualquier repetición, idéntica o no, como contradicción semántica; no deduplicar ni elegir una entrada.
- Respaldo: resolver criterio, acreditación, vigencia, cobertura y coherencia en el registro interno. El contenido y ámbito deben sustentar la afirmación; un string no vacío no basta. La función no consulta fuentes para resolver referencias.
- Naturaleza global: todos los respaldos pertenecen al paquete sintético u operativo identificado. El productor debe preservar procedencia homogénea; una mezcla detectada invalida la evidencia. Este incremento usa únicamente fixtures sintéticos. Etiquetar operativo no autentica los hechos ni habilita operación real.
- Autoridad: R2 sustituye autoridadRef libre por concesiones sintéticas tipadas de B1.3. La autoridad operativa, criterios y permisos siguen pendientes PC-11; no se concede autovalidación a ningún actor.
- Cobertura: cada clase pertinente debe estar completa o justificadamente no aplicable. Lista de efectos vacía, marca de completitud o no aplicabilidad aisladas no bastan. Cubrir compromisos externos cuando sean relevantes; su omisión impide compatibilidad, sin crear proceso de carga.
- Ausencias: cobertura y revisión deben abarcar consultas vacías, relaciones y bloques ausentes, no solo filas presentes. Una configuración completa vacía acredita bloque no configurado; parcial vacía no.
- Ámbito: identidad, espacio, uso, periodo y revisión deben corresponder. Datos legibles con discordancias son contradicción semántica; estructuras ilegibles, discriminantes desconocidos o campos de tipo incorrecto son fallo técnico del contrato.
- Una contradicción se considera relevante salvo prueba explícita de ámbito disjunto que no afecte selección ni fundamento decisivo; no se admite booleano aislado de irrelevancia. Si no se puede demostrar, no determinable.
- Un efecto solo es concluyente con periodo acreditado, recurso/uso afectado, respaldo vigente, fundamento de incompatibilidad y cruce temporal pertinente. No toda fila es ocupación válida. Interferencia compartida pendiente no se resuelve en este alcance.
- Readonly no congela objetos: ninguna función debe mutar entradas. Probar con entradas congeladas. No usar reloj; vigencia se interpreta respecto de visión suministrada. No generar identificadores ni persistir la consulta.
- Privacidad: puertos minimizan datos; resultados no contienen IDs ajenos, autores, importes, adjuntos, respaldos ni excepciones de infraestructura. No hay respuesta HTTP en este change.

### 5. Precedencia revisada

Aplicación valida entrada, adquiere una vez y valida estructura completa antes de Dominio. No se introduce reintento automático. Después se aplica este orden; los resultados tempranos requieren las evidencias que los fundamentan.

| Orden | Condición | Resultado |
|---|---|---|
| 1 | Forma/identificador/periodo de entrada inválido o fecha distinta del inicio | Entrada inválida; no llamar al puerto. |
| 2 | Puerto falla, excepción o paquete estructuralmente mal formado | Fallo técnico; no evaluar datos parciales. |
| 3 | Identidad del recurso no acreditada o contradictoria | No determinable; no inferir modalidad. |
| 4 | Identidad acreditada de otra modalidad | Fuera de alcance. |
| 5 | Configuración desconocida, ámbito contradictorio o visión necesaria incoherente | No determinable. |
| 6 | Revisión seleccionada diferente de la aplicable acreditada | Selección desactualizada; sin buscar o sustituir bloque. |
| 7 | IDs de bloque repetidos en la configuración aplicable | No determinable por contradicción, incluso repetición idéntica. |
| 8 | Misma revisión y bloque ausente | Completa y coherente: impedido por bloque no configurado. Parcial: no determinable. |
| 9 | Bloque existente y extremos seleccionados distintos | Entrada inválida por selección no correspondiente. |
| 10 | Contradicción pertinente o incoherencia del fundamento | No determinable; invalida aparente impedimento. |
| 11 | Impedimento concluyente coherente | Impedido, aun con faltante demostrado ajeno al fundamento. |
| 12 | Sin impedimento concluyente pero cobertura espacial/ocupaciones insuficiente | No determinable. |
| 13 | Evidencia suficiente, coherente y sin impedimentos | Compatible según evidencia; sin garantía futura. |

Fecha inválida prevalece sobre revisión desactualizada porque no requiere adquisición. Revisión desactualizada prevalece sobre bloque ausente en otra revisión. Paquete mal formado prevalece sobre aparente impedimento. Coherencia no acreditada no se degrada a falta de relaciones ignorables. En no determinable pueden acumularse motivos pertinentes de la etapa sin exponer referencias privadas.

### 6. Coherencia y frontera PC-05

| Alternativa futura | Condición de validez | Límite |
|---|---|---|
| Lectura transaccional coherente | Todas las fuentes necesarias participan de una visión con las garantías requeridas, incluidas ausencias. | Una transacción por sí sola no demuestra la garantía; sin motor o aislamiento elegido. |
| Revisiones verificables | Protocolo demuestra compatibilidad conjunta y detecta inserciones, retiradas y cambios relevantes. | Comparar números aislados o timestamps no basta. |

Ambas se difieren: el sintético suministra explícitamente coherencia o su ausencia. Todos los escritores futuros de configuración, relaciones, restricciones, compromisos y recuperación deberán participar en el mecanismo. La consulta no protege el tiempo posterior. Confirmar requiere reevaluar y satisfacer N03/N04, aplicación financiera única y PC-05; pago aprobado no confirma. No se diseña el flujo financiero ni se usan Redis/RabbitMQ.

### 7. Inventario y aceptación futuros

Rutas relativas a la raíz del repositorio, exclusivamente para futuro Apply autorizado:

| Archivo | Acción y responsabilidad |
|---|---|
| backend/src/disponibilidad/dominio/contrato-evaluacion-cancha.ts | Nuevo: tipos de Dominio y evidencia preparada. |
| backend/src/disponibilidad/dominio/evaluar-disponibilidad-cancha.ts | Nuevo: validaciones y evaluador puro. |
| backend/src/disponibilidad/aplicacion/puerto-evidencias-disponibilidad-cancha.ts | Nuevo: adquisición, representación recibida y fallos técnicos. |
| backend/src/disponibilidad/aplicacion/consultar-disponibilidad-cancha.ts | Nuevo: runtime estructural, preparación temporal y orquestación. |
| backend/test/disponibilidad/dominio/evaluar-disponibilidad-cancha.test.ts | Nuevo: fixtures sintéticos y pruebas puras. |
| backend/test/disponibilidad/aplicacion/consultar-disponibilidad-cancha.test.ts | Nuevo: dobles, errores, privacidad y llamadas. |
| backend/tsconfig.json | Incluir explícitamente los seis archivos en files, conservando configuración y entradas. |
| backend/README.md | Documentar alcance sintético interno; no anunciar endpoint o disponibilidad real. |

Pruebas futuras: bloque exacto/inexistente; cobertura completa/parcial; duraciones distintas; adyacencia, cruce, contención y medianoche mediante núcleo vigente; referencia ambigua; configuración desconocida; revisión desactualizada; extremos discordantes; bloqueId repetido idéntico/diferente; espacio acreditado/desconocido; vacío acreditado; canal externo no cubierto; contradicción relevante; impedimento con faltante ajeno; manifiesto incoherente; respaldo no resoluble; fallo de puerto; estructura mal formada; dato legible semánticamente inválido; naturaleza sintética; no mutación ni I/O en Dominio; salida sin datos privados; entrada inválida sin llamada; determinismo. Pruebas de adaptadores reales, escrituras concurrentes y autenticidad operativa quedan fuera.

## Risks / Trade-offs

- Marca de acreditación confundida con verdad física → referencias resolubles y límite explícito de fixtures; operación real necesita autoridad y proceso aprobados.
- Cobertura incompleta o canales externos omitidos → no concluir compatibilidad por vacío.
- Coherencia aparente → probar reacción pura ahora solo en futuro Apply; mecanismo real requiere pruebas propias posteriores.
- Falta declarada ajena sin prueba → tratar como relevante.
- Tipos interpretados como validación runtime → verificar estructura y preparar periodos sin casts.
- Crecimiento de alcance → solo ocho rutas futuras, sin nuevos servicios o dependencias; cambios de contrato requieren revisión renovada.
- Desfase de cabeceras históricas → referenciar asientos G5/G6-B sin editar antecedentes ni heredar su aprobación.

## Migration Plan

No hay migración de datos, despliegue o rollback de producto en esta fase documental. Tras autorización propia: revisar spec/design/tasks exactos y sus huellas, aprobar y registrar la revisión con permiso, autorizar Apply separado, implementar únicamente ocho rutas, ejecutar pruebas y Verify, revisar Git. Staging/commit/push y Sync/Archive requieren autorizaciones propias. No tocar specs principales ahora.

## Open Questions

Pendiente de aprobación humana R4: asociación espacial B4.1–B4.4, criterio fijo de alcance y escenarios B4 A–J. D1–D6 y B1/B2/B3 conservan sus aprobaciones R1/R2/R3 sobre las huellas históricas; no se reabren reglas ajenas a B4. Para operación posterior siguen pendientes autoridad y permisos (PC-11), fuentes completas y canales externos, criterios espaciales y tiempos operativos (PC-04/P04-05), mecanismo de lectura y motor, cambios de configuración sobre compromisos, concurrencia PC-05 e integración financiera ADR-012. No se acredita disponibilidad operativa ni confirmación. R4 requiere revisión y aprobación de sus huellas y permiso Apply separado; este encargo no registra aprobación ni reanuda Apply.
