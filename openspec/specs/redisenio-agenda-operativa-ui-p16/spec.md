# redisenio-agenda-operativa-ui-p16 Specification

## Purpose
Rediseñar la interfaz funcional UI-P16 (Agenda operativa) del propietario en perfil HTTPS para ofrecer un calendario/timeline operativo proporcional como vista principal y un formulario lateral de registro, preservando filtros, precisión temporal en `America/Lima`, diferenciación de compromisos externos y controles CF01.

## Requirements

### Requirement: Layout principal de calendario operativo y formulario lateral en UI-P16
La interfaz UI-P16 SHALL organizarse en escritorio en dos columnas —calendario/timeline operativo principal a la izquierda y formulario lateral de registro a la derecha— y apilarse verticalmente en pantallas estrechas sin desbordamiento horizontal de la página. La cabecera SHALL mostrar el establecimiento, el estado de cobertura (`acreditada` o `indeterminada`), la fecha o rango consultado y el conteo real de registros visibles derivados del backend, sin fijar cifras de maqueta (como `08–22`, `14` bloques o `3` ocupaciones).

#### Scenario: Adaptación responsiva entre escritorio y móvil
- **WHEN** el propietario accede a UI-P16 en un viewport de escritorio (`1440x900`) y posteriormente en un viewport móvil (`390x844`)
- **THEN** en escritorio el calendario/timeline y el formulario lateral se muestran en dos columnas aprovechando el ancho disponible, y en móvil se apilan verticalmente con desplazamiento horizontal controlado solo dentro de la grilla temporal cuando sea necesario.

### Requirement: Timeline diario y multirrecurso proporcional con precisión de segundos
El calendario/timeline operativo SHALL representar las ocupaciones reales dentro de la ventana consultada (`desde` a `hasta` en `America/Lima`), calculando posición y alto/ancho de cada bloque de forma proporcional a su duración real, soportando intervalos parciales, cruces de medianoche y recorte visual al rango visible. Cuando se active la vista multirrecurso/multicancha, SHALL mostrar columnas o carriles por recurso basados exclusivamente en los datos reales del establecimiento y la ventana consultada. Además SHALL ofrecer una lista accesible alternativa con las acciones reales de corrección (`PATCH`) y revocación sobre ocupaciones vigentes en su revisión actual.

#### Scenario: Ocupación parcial y cruce de medianoche recortado al rango visible
- **WHEN** una ocupación vigente inicia antes del límite `desde` o termina después del límite `hasta` (cruce de medianoche o intervalo parcial de minutos/segundos)
- **THEN** el timeline recorta visualmente el bloque al rango visible, conserva en su etiqueta/tooltip/lista alternativa el periodo civil exacto en `America/Lima` con precisión de segundos y mantiene su proporción temporal real respecto a la escala del día.

#### Scenario: Diferenciación entre restricción operativa, compromiso externo y disponibilidad
- **WHEN** la ventana consultada contiene restricciones operativas (`mantenimiento`, `limpieza`, `reparacion`, `cierre_temporal`, `otra`), compromisos externos (`compromiso_externo`) o está vacía
- **THEN** cada categoría se identifica mediante color, etiqueta textual e icono con leyenda visible, los compromisos externos nunca se etiquetan como reservas confirmadas de UrbanPulse, y un periodo sin ocupaciones muestra el aviso explícito de que los espacios vacíos no acreditan disponibilidad libre.

### Requirement: Filtros completos, selectores amigables y manejo de errores CF01
UI-P16 SHALL conservar los filtros de rango `desde`/`hasta` (`America/Lima` con precisión de segundos), recurso, tipo (`restriccion` / `compromiso_externo`), historial de revisiones anteriores y vista multirrecurso/multicancha, así como el formulario lateral de registro con selectores amigables de fecha y hora (conservando segundos), contador del motivo dentro de los límites del contrato actual y bloqueo de doble envío. La interfaz SHALL manejar explícitamente los estados de carga, vacío, error HTTP con reintento, conflicto `409` con recarga, operación incierta con idempotencia y cobertura `indeterminada`, sin habilitar drag-and-drop de escrituras ni ampliar categorías o contratos.

#### Scenario: Conflicto 409 al registrar o corregir una ocupación
- **WHEN** el backend responde con error `409` al registrar, corregir o revocar una ocupación
- **THEN** la interfaz muestra el mensaje saneado del servidor junto con la acción explícita para releer la agenda y resolver el conflicto sin perder la coherencia de la revisión esperada.

### Requirement: Calendario siempre visible, navegación por fechas, selección de celda y lenguaje comercial (R2)
UI-P16 SHALL mostrar el calendario operativo incluso cuando no existan ocupaciones registradas en la ventana consultada (sin representar celdas vacías como disponibilidad confirmada), incorporar navegación rápida por fechas (`Día anterior`, `Hoy`, `Día siguiente`) y permitir seleccionar una celda horaria vacía para abrir/prellenar el formulario lateral de ocupación con el recurso y rango horario correspondiente sin ejecutar escrituras automáticas. Asimismo, SHALL diferenciar claramente en lenguaje comercial `Mantenimiento`, `Limpieza`, `Reparación`, `Cierre temporal` y `Alquiler fuera de UrbanPulse`.

#### Scenario: Selección de celda horaria con agenda vacía y sin escritura automática
- **WHEN** el calendario muestra cero ocupaciones en el periodo consultado y el propietario selecciona una celda horaria en un carril de recurso
- **THEN** el calendario permanece visible con el aviso de que las celdas vacías no acreditan disponibilidad libre, el formulario lateral se prellena con el recurso y el bloque horario seleccionado (`YYYY-MM-DDTHH:mm:ss` en `America/Lima`) y no se envía ninguna petición de escritura hasta confirmación explícita del propietario.
