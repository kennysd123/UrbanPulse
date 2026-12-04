# Tasks

Cada tarea corresponde a una fase futura. La puerta de [revisión](approval.md) exige ratificación de los contratos candidatos y aprobación explícita de la revisión exacta antes de Apply.

## 1. Puertas y fronteras

- [x] 1.1 Cotejar SHA efectivo y dependencias M03/M04/M05/M06, verificar ratificación y registrar el acuerdo de coordinación sobre orden y responsable de futuras migraciones, sin asignar versión global en R1.
- [x] 1.2 Implementar fronteras de Dominio, Aplicación, Infraestructura y futura Presentación. Verificar ausencia de ciclos, importaciones a tablas ajenas, montaje HTTP y proveedores de prueba en perfiles de producto.

## 2. Núcleo financiero

- [x] 2.1 Implementar dinero exacto en PEN, política de total/adelanto y copia económica fijada. Probar montos mínimo y máximo, desbordamiento de suma y producto, redondeo, valor fijo superior al total, modalidad sin política y cambios posteriores.
- [x] 2.2 Implementar obligación, operación, intentos, resultados y aplicación con transiciones separadas. Probar rechazo acreditado, incertidumbre, conflicto de terminales y aplicación concurrente o para otro destino.
- [x] 2.3 Implementar comandos y consultas internas con principal M01 y autoridades de contexto. Probar ausencia de autoridad, rol ajeno, titularidad válida, cambios de autorización en reintento y falta de aceptación de evento.
- [x] 2.4 Definir puertos del proveedor y evidencias normalizadas, con dobles exclusivos de pruebas. Verificar resultado no autenticado, importe, moneda, receptor, correlación e indisponibilidad que conserva la incertidumbre.

## 3. Persistencia y recuperación

- [x] 3.1 Preparar esquema y adaptador M08 en SQLite temporal con constraints, índices y llaves foráneas. Probar creación limpia, copia sintética v4 actualizada con el esquema candidato, repetición, rechazo de base incompatible y preservación de datos existentes.
- [x] 3.2 Implementar idempotencia, historial y unidad de trabajo. Probar duplicados con misma o distinta clave, misma clave con entrada distinta, actores distintos, carrera entre conexiones, rollback inducido y recuperación después de commit perdido y reinicio.
- [x] 3.3 Verificar que el pago aprobado sin aplicación o sin disponibilidad conserva evidencia y que ninguna prueba declara una reserva confirmada. Registrar que los casos N04 S08/S09 siguen pendientes para R3.

## 4. Verificación de R1

- [x] 4.1 Ejecutar pruebas unitarias y relacionales, compilación, regresión backend, pruebas de fronteras y comprobaciones de Swagger/OpenAPI en los perfiles HTTPS y demo. Comparar las operaciones vigentes y ausencia de M08, sin usar bases operativas.
- [x] 4.2 Ejecutar Verify contra proposal/design/spec/tasks y documentar resultados, cobertura real y casos reservados a R2/R3. Antes de cierre de fase revisar diferencial e índice; las operaciones de la Fase 3 se autorizan de manera agrupada y explícita después de Verify.
