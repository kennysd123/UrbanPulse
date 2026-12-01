# Design

## Context

La ficha publica recursos activos de establecimientos publicados. La disponibilidad de cancha y el registro contextual de eventos dependen de esa proyección. La tabla demo ya contiene nombre, modalidad, capacidad, tarifa, actividad y FK de establecimiento. La FK compuesta de Panel R1 protege el par recurso/establecimiento.

## Goals / Non-Goals

**Goals:** Añadir cuatro operaciones demo para el inventario propio y sus datos referenciales. Usar el vínculo de titularidad persistido y preservar la visibilidad y las asociaciones existentes.

**Non-Goals:** Activación, desactivación, publicación, retiro, reasignación, eliminación física, cobros, adelantos, programación de horarios o bloques, cambios de estado de solicitudes, cotizaciones y confirmaciones.

## Decisions

### Modalidad y estado

| Categoría persistida | Modalidad de alta |
| --- | --- |
| `cancha` | `gras_sintetico` |
| `karaoke` | `karaoke_box` |
| `salon` | `salon` |
| `recreo` | `recreo` |

El backend deriva la modalidad y la fija en el alta. Puede mostrar modalidades históricas tal como están almacenadas. Su edición exige compatibilidad con la categoría actual. `activo` es booleano de solo lectura. El alta fija `false` y el PATCH conserva el valor persistido. Los establecimientos propios en borrador y publicados admiten alta y edición. Los retirados permanecen consultables por el titular, con escritura denegada. Esta matriz es candidata a aprobación.

### Contratos REST candidatos

Base `/api/v1/propietario/establecimientos/{establecimientoId}/recursos`. Todas las operaciones requieren el bearer propietario de demo.

| Método | Sufijo | Entrada | Salida |
| --- | --- | --- | --- |
| GET | — | `limite` 1–50, defecto 20 y `desplazamiento` 0–10000, defecto 0. Decimales canónicos sin duplicados ni parámetros ajenos. | 200 `{recursos: RecursoPrivado[], navegacion}` |
| POST | — | JSON cerrado `{nombre, capacidadReferencial?, tarifaReferencial?}` | 201 `{recurso: RecursoPrivado}` y `Location` del detalle |
| GET | `/{recursoId}` | ID de recurso | 200 `{recurso: RecursoPrivado}` |
| PATCH | `/{recursoId}` | JSON cerrado con al menos un campo de `{nombre?, capacidadReferencial?, tarifaReferencial?}` | 200 `{recurso: RecursoPrivado}` |

- `RecursoPrivado` lleva `recursoId`, `establecimientoId`, `nombre`, `modalidad`, `activo` y los campos referenciales presentes. Sin datos de titularidad, clientes ni credenciales. La navegación reutiliza `{limite, desplazamiento, hayMas, siguienteDesplazamiento, limiteNavegacionAlcanzado}`.
- Nombre obligatorio al crear, texto recortado y no vacío. Una capacidad presente es un entero seguro positivo. La tarifa es un objeto cerrado que se reemplaza completo, con `{concepto, montoCentimos, moneda: "PEN", criterio}`. El concepto es texto recortado y no vacío. El importe referencial admite enteros seguros no negativos. Se reutilizan `por_hora`, `por_evento` y `por_persona` sin reglas adicionales por modalidad.
- POST puede omitir capacidad y tarifa. PATCH conserva los campos omitidos y acepta `null` exclusivamente para limpiar capacidad o tarifa. Se rechazan `recursoId`, `establecimientoId`, `modalidad`, `activo`, identidad, titularidad y campos desconocidos en POST y PATCH. Las rutas de escritura exigen JSON.
- Errores JSON `{error,mensaje}`. 400 entrada inválida, 401 credencial no válida, 403 rol incorrecto, 404 neutral por ficha o par inaccesible, 405 método incorrecto con `Allow`, 409 estado retirado o modalidad histórica incompatible al editar, 500 error inesperado y 503 identidad o persistencia no acreditadas. `Cache-Control: no-store`. Swagger documenta cuerpos, paginación, transiciones permitidas y ejemplos sin credenciales.

Ejemplo de alta:

```json
{
  "nombre": "Cancha auxiliar",
  "capacidadReferencial": 12,
  "tarifaReferencial": {
    "concepto": "Alquiler referencial",
    "montoCentimos": 8000,
    "moneda": "PEN",
    "criterio": "por_hora"
  }
}
```

### Casos de uso y SQLite

- Los casos de listar, registrar, consultar y editar quedan en Recursos. Presentación resuelve rutas y contrato. Aplicación coordina puertos y las guardas de alcance. Infraestructura reutiliza `demo_recursos_establecimiento`, `demo_establecimientos`, `demo_establecimientos_titularidad` y la autoridad de Usuarios de demo. El servidor despacha las rutas de recursos antes del prefijo de ficha privada RF08.
- Cada operación resuelve la identidad de la credencial y verifica titularidad y pertenencia en la misma unidad de trabajo. Las escrituras validan también la categoría y el estado persistido dentro de la transacción. La edición actualiza solo campos admitidos. Listado por `recurso_id COLLATE BINARY` y `limite + 1`, con la misma regla de navegación que la bandeja.
- Usar la FK existente y conservar la FK compuesta de Panel R1. Insertar explícitamente `activo = 0` aunque el esquema demo tenga valor por defecto distinto. El ID nuevo se genera en backend. No se propone migrar registros anteriores ni modificar el esquema para publicar, retirar o transferir.
- El perfil demo de propietario habilita las rutas y sus operaciones en OpenAPI, con bearer de propietario vigente. Mantener la protección de Swagger para que las credenciales privadas queden fuera de fragmentos de solicitud y persistencia del navegador.

### Efectos sobre fichas públicas y solicitudes

El recurso nuevo aparece en el inventario privado. La ficha pública, la disponibilidad y el alta contextual siguen excluyendo recursos inactivos. Editar un recurso que ya es visible cambia su proyección referencial en la próxima consulta de catálogo o ficha, con el criterio de proyección vigente. La capacidad referencial no impone validación adicional al registrar una solicitud. La tarifa referencial no altera condiciones pactadas ni importes fijados. Las referencias históricas conservan los mismos IDs. La demo sigue leyendo SQLite y el alcance de ADR-010/011 conserva sus decisiones pendientes.

## Risks / Trade-offs

La fuente HU07/RF09 también cubre horarios y adelantos. Este incremento solo cubre inventario. Activación, transiciones operativas y edición de horarios necesitan una propuesta posterior que precise PC-04, P04-05 y la evidencia de disponibilidad. PC-05, PC-06 y PC-11 siguen abiertos.
