# Design

## Context

La ficha pública lee `horarios_json` de `demo_establecimientos` y recibe `HorarioAtencionDto` con `dias`, `horaApertura` y `horaCierre` como textos. Las configuraciones de cancha tienen una cabecera por recurso, fecha y revisión, con detalles referenciados por FK compuesta. Los testigos, cortes y ocupaciones de Disponibilidad tienen persistencia separada.

## Goals / Non-Goals

Dar al propietario una lectura temporal privada y consistente con los datos ya registrados. R1 mantiene las fuentes y reglas existentes y excluye insertar, sustituir, eliminar, publicar o seleccionar nuevas revisiones.

## Decisions

### Contratos candidatos de lectura

Base `/api/v1/propietario/establecimientos/{establecimientoId}`. Ambos GET requieren bearer de propietario vigente y titularidad persistida. Horarios se consulta por establecimiento, en cualquier categoría. Bloques exige el par exacto, categoría `cancha` y modalidad `gras_sintetico`. Permitir la lectura propia en borrador, publicado y retirado, con recurso activo o inactivo. Es una consulta privada y conserva todos los estados.

| Método y ruta relativa | Entrada | Respuesta 200 |
| --- | --- | --- |
| GET `/horarios-atencion` | Solo `establecimientoId` | `{establecimientoId, horariosAtencion: HorarioAtencionDto[]}` |
| GET `/recursos/{recursoId}/bloques` | IDs y una única `fecha=YYYY-MM-DD` | `{establecimientoId, recursoId, fecha, referenciaTemporal: "America/Lima", estadoConfiguracion, bloques, ...}` |

Proyectar solo los tres campos del horario en su orden almacenado y preservar sus textos. `[]` describe falta de horarios informados. Bloques registrados usan `estadoConfiguracion: "registrada"`, `revisionConfiguracion` y `bloques: [{bloqueId, inicio:{fecha,hora}, fin:{fecha,hora}}]`. Una revisión sin detalles devuelve la misma forma con `bloques: []`. Sin revisión o con varias, usar `estadoConfiguracion: "indeterminada"`, `motivo: "configuracion_ausente"` o `"revisiones_multiples"`, `bloques: []` y omitir `revisionConfiguracion`. El identificador de bloque forma parte de esta proyección privada. La respuesta pública de disponibilidad sigue omitiéndolo.

`GET …/bloques?fecha=2028-02-29` puede devolver este ejemplo de configuración registrada:

```json
{
  "establecimientoId": "demo-est-cancha-01",
  "recursoId": "demo-rec-cancha-01-a",
  "fecha": "2028-02-29",
  "referenciaTemporal": "America/Lima",
  "estadoConfiguracion": "registrada",
  "revisionConfiguracion": "revision-demo",
  "bloques": [
    {
      "bloqueId": "bloque-demo",
      "inicio": {"fecha": "2028-02-29", "hora": "23:00"},
      "fin": {"fecha": "2028-03-01", "hora": "01:00"}
    }
  ]
}
```

Los errores tienen forma `{error,mensaje}`. Usar `400 entrada_invalida` para ruta, ID, cuerpo o query inválidos, `401 credencial_invalida` con desafío Bearer, `403 operacion_denegada` para rol, `404 recurso_no_encontrado` neutral para ficha o par inexistente, cruzado o ajeno, y `409 modalidad_incompatible` solo después de acreditar alcance. Los métodos ajenos a estas lecturas devuelven `405 metodo_no_permitido` con `Allow: GET`. Usar `503 servicio_no_disponible` para fallos de identidad o lectura y datos inconsistentes, y `500 error_fatal` para fallos inesperados de presentación. Todas las respuestas usan `Cache-Control: no-store`. Documentar variantes en el Swagger/OpenAPI del perfil privado.

### Tiempo civil y calendario

Bloques usa la fecha gregoriana de inicio, años 0001–9999, horas `HH:MM` de 00:00 a 23:59 y referencia funcional fija `America/Lima`. Ambos extremos son explícitos. El fin es posterior y lleva su propia fecha, incluido un cruce de medianoche. Para mostrar arrastres, el calendario puede consultar también las fechas de inicio pertinentes y representar los extremos completos. La vista de un solo día devuelve solo bloques que empiezan en esa fecha.

Reutilizar la validación de G7-F10. Se conservan las duraciones variables y la adyacencia de intervalos semiabiertos. La lectura no añade límites operativos de duración ni interpreta un solapamiento como reserva compatible o incompatible. Preserva bloques solapados válidos, ordenados por inicio y luego por ID binario. Un ID repetido o un periodo inválido provoca un fallo de lectura. Los textos del horario comercial se muestran tal como fueron registrados y quedan fuera de estas validaciones de bloques.

### SQLite, autorización y límites de escritura

Conservar Monolito Modular y Clean Architecture. Presentación valida y proyecta el contrato. Aplicación usa el control de identidad y titularidad persistido del perfil propietario y puertos de lectura. Infraestructura toma una instantánea de lectura SQLite compartida por identidad, alcance y datos, con FK habilitadas. Reutilizar la lectura y decodificación de G7-F10 sobre la misma conexión, extrayendo su parte síncrona si se requiere para la unidad de trabajo. Reutilizar la proyección de horarios desde el repositorio de Establecimientos sin imponer el filtro de publicación de la ficha pública. Conservar las tablas, FK y semántica actuales. La solución carece de migraciones y dependencias nuevas.

Se evaluó `POST …/recursos/{recursoId}/bloques`. Incluso una primera revisión afecta el inventario que lee el evaluador. La demo carece de evidencia completa del historial y de compromisos en las fechas afectadas. Limitar la escritura a borradores, inactivos o filas ausentes tampoco aporta esa prueba. Se difiere POST, así como PATCH, PUT y DELETE sobre bloques y toda escritura de horarios. Una propuesta posterior deberá justificar la fuente y cobertura de compromisos, guardas concurrentes, identidad y repetición de escrituras, vigencia de revisiones y tratamiento de cruces y solapamientos. La repetición de los GET se resuelve sobre otra instantánea de lectura, sin efectos.

## Risks / Trade-offs

La vista privada muestra lo registrado. Una revisión vacía solo acredita que existe esa cabecera sin detalles. La configuración vacía acreditada en disponibilidad pública exige testigos explícitos con cobertura completa. El panel tampoco debe deducir una reserva, retención, pago o compatibilidad de una revisión registrada. Disponibilidad, ocupaciones, restricciones, solicitudes y compromisos se preservan. PC-04, PC-05, PC-06, PC-11 y P04-05 conservan su estado.
