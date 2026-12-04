# Delta de confirmación consistente para el fundamento de gras

## ADDED Requirements

### Requirement: Fundamento interno de selección de bloques de gras

En el ensayo interno de gras sintético el sistema SHALL comprobar bloques indivisibles de 60 minutos, ordenados en una secuencia continua de un mismo recurso y obtenidos de una programación aplicable bajo un corte acreditado. Los extremos civiles explícitos SHALL compararse en America/Lima. La selección SHALL conservar todos los bloques o rechazar el conjunto completo.

#### Scenario: Selección continua de una, cinco o más horas
- **WHEN** la programación del fixture admite uno, cinco o más bloques consecutivos de la misma cancha
- **THEN** el ensayo reconoce el periodo completo y no introduce un máximo general de cinco horas

#### Scenario: Discontinuidad, duplicación o identidad incorrecta
- **WHEN** la selección contiene un hueco, un duplicado, mezcla recursos o no concuerda con la programación reevaluada
- **THEN** el ensayo rechaza el conjunto sin persistir adquisición

#### Scenario: Cruce de medianoche y adyacencia
- **WHEN** la selección cruza medianoche bajo programación continua y las fechas civiles de ambos extremos están acreditadas
- **THEN** el ensayo conserva un solo periodo semiabierto y permite adyacencia sin solapamiento

#### Scenario: Vigencia insuficiente durante un cruce
- **WHEN** un cambio de revisión deja una parte del periodo sin cobertura verificable
- **THEN** el ensayo rechaza el conjunto sin tratar el hueco como disponibilidad libre

### Requirement: Exclusión experimental por periodo y espacio

El ensayo SHALL adquirir de forma indivisible las unidades físicas acreditadas para el periodo y SHALL impedir adquisiciones incompatibles aun entre conexiones o procesos distintos. Con evidencia suficiente, base saludable y presupuesto adecuado, SHALL comprometer exactamente una adquisición íntegra y rechazar la competidora por incompatibilidad. En competencia compatible SHALL comprometer ambas si cumplen las guardas. Horario, espacio y revisiones SHALL resolverse dentro de la misma frontera de consistencia.

#### Scenario: Competidores sobre la misma cancha
- **WHEN** dos escritores intentan adquirir a la vez periodos solapados del mismo espacio
- **THEN** con evidencia suficiente, base saludable y presupuesto adecuado, queda exactamente una adquisición íntegra comprometida, el otro intento se rechaza por incompatibilidad y ninguna ocupación parcial persiste

#### Scenario: Cancha completa y mitad compartida
- **WHEN** escritores independientes compiten por una superficie compuesta y una de sus unidades en periodos solapados
- **THEN** bajo esas condiciones, se compromete exactamente una adquisición íntegra y la otra se rechaza por incompatibilidad aun con identificadores distintos de recurso

#### Scenario: Recursos independientes o periodos adyacentes
- **WHEN** ambas selecciones están acreditadas y tienen unidades disjuntas o periodos adyacentes
- **THEN** con base saludable y presupuesto adecuado, ambas adquisiciones quedan comprometidas íntegramente si cumplen las demás guardas

#### Scenario: Configuración espacial desconocida
- **WHEN** la autoridad no acredita el recurso, la composición completa, sus unidades, el ámbito, una revisión aplicable única o su cobertura
- **THEN** se rechaza la adquisición y no se comunica una conclusión positiva

### Requirement: Integridad y recuperación del ensayo de adquisición

El ensayo SHALL validar formato, ámbito e identidad experimental, abrir la transacción y comparar por actor y clave la petición canónica antes de evaluar guardas mutables. Solo para una operación nueva SHALL evaluar autoridades vigentes y persistir adquisición, idempotencia y ocupaciones en una unidad de trabajo. Un éxito SHALL corresponder a persistencia íntegra. El ensayo SHALL distinguir colisión de clave, conflicto de negocio e indisponibilidad técnica.

Dos procesos del mismo actor, clave y petición equivalente SHALL converger en un único resultado comprometido. Actores distintos con la misma clave SHALL mantener ámbitos idempotentes independientes y quedan sujetos a la exclusión.

#### Scenario: Fallo en el conjunto antes de commit
- **WHEN** un fallo ocurre después de insertar una parte del conjunto
- **THEN** la transacción revierte operación, idempotencia y ocupaciones. Un fallo que impide comprometer la operación permite cero adquisiciones en el caso inducido, sin filas parciales ni éxitos falsos

#### Scenario: Respuesta perdida y reinicio
- **WHEN** se pierde la respuesta tras el commit y, después de reiniciar, el mismo actor reintenta con la misma clave y petición equivalente, incluso tras un cambio de versión vigente del fixture
- **THEN** el ensayo recupera el resultado histórico sin crear otra adquisición ni afirmar disponibilidad actual

#### Scenario: Clave repetida con selección diferente
- **WHEN** el mismo actor reutiliza una clave para un conjunto distinto
- **THEN** se rechaza la reutilización sin alterar la adquisición anterior.

#### Scenario: Base no disponible
- **WHEN** el presupuesto de reintento ante contención se agota o la base no presenta un estado verificable
- **THEN** el intento afectado comunica indisponibilidad técnica y puede terminar sin adquisición, sin afirmar éxito ni conflicto de negocio

### Requirement: Aislamiento del fundamento de reservas

El comportamiento experimental SHALL permanecer fuera de la composición piloto y la demo. SHALL inicializar exclusivamente archivos propios temporales y verificar familia e identidad del ensayo al reabrirlos. SHALL rechazar bases operativas, demo, de origen desconocido y archivos ajenos sin cambios. SHALL preservar el contrato informativo y las guardas existentes.

#### Scenario: Consulta de la agenda existente
- **WHEN** el perfil HTTPS de la base consulta la agenda de un recurso válido
- **THEN** la composición existente mantiene su respuesta conservadora y no expone el registro experimental como reserva, retención ni estado positivo

#### Scenario: Aplicación aislada del ensayo
- **WHEN** se ejecuta el arnés con las fixtures temporales
- **THEN** solo se abren para escritura archivos acreditados del ensayo. El esquema, sus migraciones y su activación quedan fuera de los entrypoints. SQLite operativo v4, OpenAPI 22/23 y demo se preservan
