# Diseño R1 — Registro privado de establecimientos en la demo

## Context

El [cierre R2](../archive/2026-11-30-formalizar-identidad-autorizacion-propietario-rf08/referencias-historicas.md) acreditó identidad y titularidad en SQLite con datos sintéticos. El catálogo actual filtra publicados y la ficha devuelve 404 para borradores. El [DDL de Establecimientos](../../../backend/src/establecimientos/infraestructura/esquema-establecimientos-sql.ts) ya distingue los estados y admite los datos aquí propuestos. El change conserva el Monolito Modular, sus cuatro capas y la independencia de los puertos del motor definitivo.

## Goals / Non-Goals

Dar de alta un borrador que nace con el vínculo de su propietario autenticado y con una respuesta privada documentada. Cerrar H02 para esa escritura y acreditar O01 en la demo al verificar el incremento. El alcance se limita al alta y a la autoridad que deriva de ella. Condiciones financieras, contacto sin contrato de alta, horarios, servicios, recursos, publicación, gestión posterior y seguridad productiva quedan en sus alcances respectivos.

## Decisions

### 1. Entrada y salida de la operación

Se propone `POST /api/v1/propietario/establecimientos` en la variante local que habilite el puerto de registro. `/api/v1` sigue el contrato REST existente y `/propietario` distingue la capacidad privada. El catálogo y ficha públicos conservan `/api/v1/demo/establecimientos`. El método actual de referencia para creación es `POST /api/v1/solicitudes-evento`. [Rutas vigentes](../../../backend/README.md)

| Campo JSON | Regla candidata | Evidencia de origen |
| --- | --- | --- |
| `nombrePublico` | Obligatorio, cadena no vacía tras recortar extremos. | Nombre en HU06 y columna obligatoria. |
| `categoria` | Obligatoria, uno de `cancha`, `karaoke`, `salon`, `recreo`. | Categorías del catálogo y del DDL. |
| `ubicacion.distrito` | Obligatorio. `ayacucho`, `san_juan_bautista`, `carmen_alto`, `jesus_nazareno`, `quinua` y `andres_avelino_caceres`. | Usar exclusivamente la enumeración vigente del DDL. |
| `ubicacion.direccionCivil` | Obligatoria, cadena no vacía tras recortar extremos. | Dirección en HU06 y columna obligatoria. |
| `descripcionPublica`, `ubicacion.referencia` | Opcionales. Cuando están presentes, cadenas no vacías tras recortar extremos. | Columnas anulables y proyección de ficha. |
| `ubicacion.coordenadas` | Opcionales como par numérico completo `latitud` y `longitud`. Valores finitos en −90 a 90 y −180 a 180, inclusive. Se omitirá el objeto cuando no haya par. | Representación de ficha y restricción de integridad del DDL. |

La lista positiva se aplica al objeto raíz y a los anidados. Se rechazan claves desconocidas, valores nulos y campos de autoridad o sistema, como `establecimientoId`, `propietarioId`, `titularId`, roles, estado de publicación, origen, autor, fecha, credenciales, recursos y datos de pago. No hay parámetros de ruta ni consulta, ni cabeceras que declaren identidad aparte del bearer. Se propone un ID generado en el backend como `demo-est-<UUID>`, reutilizando el prefijo de los registros sembrados y la clave textual opaca. Un nombre coincidente por sí solo carece de una regla de unicidad en RF08. [Tipos vigentes de Establecimientos](../../../backend/src/establecimientos/dominio/establecimiento.ts)

El `201` de la demo se emite después de confirmar e incluye `establecimientoId`, `estadoPublicacion: "borrador"` y los campos básicos normalizados. Los opcionales ausentes se omiten. La salida es privada, con `Cache-Control: no-store`, y excluye credencial, huella, rol y metadatos de evidencia. El identificador permite referir el registro. La futura ruta de consulta privada tendrá su propio contrato.

| Resultado | Criterio |
| --- | --- |
| `401` con `WWW-Authenticate: Bearer` | Credencial ausente, inválida, revocada, vencida o cuenta deshabilitada. |
| `403` | Identidad válida y rol o permiso de registro insuficiente. |
| `415` / `413` | Media type distinto de JSON o cuerpo sobre el límite de 64 KiB ya usado por el servidor para solicitudes JSON, tras verificar identidad y permiso. |
| `400` | JSON inválido, campo ausente o fuera de contrato, coordenadas incompletas o valores inválidos. |
| `409` | Colisión confirmada de la clave de establecimiento al insertar. El error es genérico y la operación carece de efectos. |
| `503` | Fallo de autoridad, vínculo, composición transaccional o persistencia, incluido rollback fallido. Respuesta genérica sin datos privados. |
| `405` | Otro método dirigido a la ruta habilitada. `Allow: POST`. |

Presentación reconoce la ruta y el método. Para POST acredita credencial y permiso antes de validar el cuerpo. Aplicación invoca el registro y mapea el resultado. El fallo de elegibilidad revalidada dentro de la transacción deniega el alta con 403 y cero efectos. Este POST carece de identificador de recurso previo. Los GET públicos conservan su 404 neutral para borradores. [Controles de entrada de la demo](../../../backend/src/solicitudes/presentacion/controlador-solicitud-evento.ts)

Ejemplos candidatos para OpenAPI:

```json
{
  "nombrePublico": "Cancha Norte",
  "categoria": "cancha",
  "ubicacion": {"distrito": "ayacucho", "direccionCivil": "Av. Demostración 101"}
}
```

```json
{
  "establecimientoId": "demo-est-00000000-0000-4000-8000-000000000001",
  "estadoPublicacion": "borrador",
  "nombrePublico": "Cancha Norte",
  "categoria": "cancha",
  "ubicacion": {"distrito": "ayacucho", "direccionCivil": "Av. Demostración 101"}
}
```

El error JSON seguirá la convención de la demo con un código estable y mensaje genérico. Los ejemplos incluyen `credencial_invalida`, `operacion_denegada`, `entrada_invalida`, `id_duplicado` y `servicio_no_disponible`. Un ejemplo inválido de entrada incluye `estadoPublicacion` declarado por el cliente y produce 400. Los ejemplos omiten cabeceras de credenciales.

### 2. Autoridad del vínculo inicial

Usuarios acredita el principal y los roles efectivos. Aplicación de Establecimientos autoriza la operación específica de registrar para el rol propietario, usando una política interna de permiso separada de los atributos HTTP. El caso de uso autenticado es la autoridad para crear el vínculo de ese establecimiento nuevo y únicamente para el `usuarioId` acreditado. El origen lo fija el backend como registro autenticado, la referencia se deriva del identificador generado y el autor corresponde al principal. El instante se fija en el backend. La evidencia y el vínculo se guardan en la misma transacción que el borrador. Su función es acreditar la titularidad en el alcance sintético de la demo.

La operación interna de asignación sintética y su operador de R2 conservan su alcance. El nuevo caso de uso tiene una entrada y una autoridad propias. Un cliente HTTP carece de acceso a la asignación de legados, a un segundo vínculo o a identificadores de otros propietarios. La delta de titularidad conserva T01 y T02 para su vía original.

### 3. Puerto de escritura y límite transaccional para H02

Aplicación invoca un puerto específico de registro que recibe los datos validados y la decisión de titularidad derivada del principal. Infraestructura de Establecimientos implementa ese puerto sobre la unidad de trabajo de la demo. La operación de escritura es determinada por el puerto. El transporte HTTP, los DTO y el llamador de Aplicación carecen de acceso a una conexión SQLite o a una función arbitraria que escriba.

1. La composición garantiza los participantes esperados y habilita y comprueba claves foráneas por conexión. El adaptador abre `BEGIN IMMEDIATE` sobre una conexión apta.
2. La unidad vincula los repositorios de borrador y titularidad a su conexión e invoca el puerto público de Usuarios con su participante verificado. La comprobación interna compara la identidad del handle y la unidad activa. Un participante externo se rechaza antes de escribir. Los módulos leen y escriben sus propias tablas.
3. Revalidar elegibilidad dentro del límite, insertar el establecimiento en borrador e insertar su vínculo de titularidad con la misma clave. La FK local y la unicidad del vínculo permanecen vigentes. Los repositorios solo escriben con la unidad activa y no pueden confirmar por sí mismos.
4. Confirmar ambos cambios y construir el resultado privado. La composición retira el acceso de escritura al cerrar la unidad. Un fallo de validación de infraestructura, inserción o confirmación revierte la operación. Si la reversión falla, reutilizar H01 y cerrar de forma efectiva la conexión compartida; ambos módulos deniegan operaciones posteriores en ese handle. Una conexión independiente permanece utilizable.

Se propone extraer solo el control transaccional que ya se use en el registro si hace falta compartirlo. No se contempla un framework de transacciones. Las pruebas deberán inyectar un participante con otro handle y uno sin unidad activa, demostrar que el puerto los rechaza sin efectos y verificar con otra conexión los recuentos finales. Otras garantías de revocación concurrente y el motor productivo quedan fuera de esta revisión. [Repositorio R2 y H01](../../../backend/src/establecimientos/infraestructura/repositorio-titularidad-demo-sql.ts)

### 4. Swagger y credencial sintética

La variante de demo con registro se habilita explícitamente en la composición local, con base sintética externa al checkout y escucha en `127.0.0.1`. El POST y su OpenAPI deben estar presentes u omitidos juntos. En OpenAPI 3.0.3 se declarará bearer HTTP opaco a nivel de la operación, sin parámetro manual de Authorization. Documentar ruta, ausencia de parámetros, esquema JSON, respuestas y ejemplos sintéticos de alta y errores sin valores de credenciales.

Para la prueba interactiva, el operador local invocará el mecanismo interno R2 para emitir una credencial temporal de una cuenta sintética habilitada en la misma base. El mecanismo de demo entregará el valor una sola vez mediante una sesión local interactiva privada del operador, con salida exclusiva al operador y separada de registros de aplicación, salidas capturadas y archivos. La emisión manual deniega el modo no interactivo o redirigido. El operador lo introducirá en **Authorize** sin pasarlo por argumentos de consola ni escribirlo en el historial. La UI conservará la autorización en memoria y la revocación cerrará el ensayo. La demo excluirá rutas públicas de emisión, registro de cuentas y renovación.

La configuración mantendrá recursos locales, solicitudes del mismo origen y `persistAuthorization: false`. La variante que habilite el registro suprimirá o redactará los comandos y fragmentos de solicitud visibles para esa operación privada sin quitar el bearer de la solicitud de red. La verificación comprobará el contenido visible de Swagger y evitará capturas o exportaciones de red con secretos. La UI deberá mostrar el `201`, `401` y `403` reales desde **Execute**. Usar la versión empaquetada de Swagger UI y verificar la configuración elegida durante Apply. [Configuración de Swagger UI](https://github.com/swagger-api/swagger-ui/blob/v5.35.0/docs/usage/configuration.md)

### 5. Superficies compartidas e integración posterior

Se prevé código nuevo de aplicación, infraestructura y presentación de Establecimientos. Las posibles superficies comunes son `backend/tsconfig.json`, composición de demo, generación de OpenAPI, inicializador Swagger, documentación de arranque y pruebas HTTP. Preferir una composición optativa y cambios aditivos en contratos compartidos. No cambiar el DDL vigente si admite la operación y la autoridad de evidencia con el esquema existente. No cambiar las pruebas de correspondencia vigentes salvo que el inventario aprobado lo requiera.

Antigravity cerró localmente G7-F13. Su rama conserva avances propios de disponibilidad y dos entradas de compilación de ocupaciones sintéticas. En la inspección pasiva también figura un change local de consulta pública de disponibilidad de cancha. Durante una futura integración autorizada, volver a inventariar las superficies y conservar las entradas válidas de compilación sin duplicados. Este Propose se apoya en la rama RF08 publicada y carece de cambios en el checkout de Antigravity.

## Risks / Trade-offs

- Un retry del cliente después de perder una respuesta puede originar otro borrador. RF08 carece de una clave de idempotencia aprobada para el alta. La propuesta conserva ese límite y solo devuelve 409 ante una colisión real de clave.
- Un participante mal vinculado puede romper la atomicidad si el puerto aceptara escrituras externas. Las comprobaciones se fijan antes de escribir y dentro de la transacción.
- El bearer se custodia en un entorno local sintético. Registrar únicamente resultados saneados y omitir valores de credenciales de ejemplos, diagnósticos, fragmentos y evidencias. La seguridad productiva sigue abierta.

## Migration Plan

Usar una base sintética con los DDL actuales de Establecimientos y R2. La composición habilitada opera sobre esa base aislada. La regresión cubre una instancia pública sin registro y una instancia con registro. Cualquier cambio de esquema, capacidad compartida no prevista o nuevo mecanismo de entrega de credenciales fuera de la sesión local requerirá revisión de alcance antes de Apply.
