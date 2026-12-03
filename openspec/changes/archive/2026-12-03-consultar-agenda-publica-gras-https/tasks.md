# Tareas · Agenda pública de gras HTTPS R2

## 1. Aprobación y trazabilidad

- [x] 1.1 Obtener del responsable la ratificación de D01, D02 y D04 sobre degradación, exposición y autoridad, junto con ruta/DTO/errores de D05. Vincular el dictamen al manifiesto; actualizar el expediente si cambia el alcance. Mantener Apply detenido hasta la autorización explícita.

## 2. Implementación ratificada

- [x] 2.1 Incorporar los puertos de lectura de M02/M03 y la proyección pública en el campo existente. Preservar esquema, autoridad M02, tarifa referencial y aislamiento de módulos. Probar ficha publicada, recurso propio activo, otros recursos, retiro, fallo y lista vacía.
- [x] 2.2 Componer la agenda HTTPS por recurso y fecha. Probar entrada canónica, neutralidad de 404, método, cuerpo, errores y cache no-store sin sesión ni rutas demo.
- [x] 2.3 Reutilizar el generador y la persistencia R1 en SQLite v4. Probar 16/17 bloques, intervalos disjuntos, arrastres, cambio de vigencia, identificadores estables, cierre, horario ausente y procedencia insuficiente. Acreditar que no se materializan calendarios ni se necesita una migración.
- [x] 2.4 Proyectar indeterminado para todos los bloques de la composición inicial. Probar que una OBS01 vigente, ausencia de M05 y una tabla vacía no acreditan libre. Verificar que el contrato describe los cinco estados y que los estados futuros quedan documentados como casos diferidos. Los casos sintéticos históricos se prueban solo para preservar la demo.
- [x] 2.5 Garantizar una unidad de lectura coherente y saneamiento del DTO. Probar con dos conexiones cambios de retirada, actividad y revisión, fallos parciales y ausencia de mutaciones o filtración de datos privados.
- [x] 2.6 Documentar la única operación nueva y el cambio de proyección de la ficha en OpenAPI. Comprobar Swagger real, `security: []`, esquemas, ejemplos, cabeceras y 22/23 operaciones, con autorregistro deshabilitado por defecto.

## 3. Tests y Verify

- [x] 3.1 Compilar con Node 24.22.3 y npm 11.19.1. Ejecutar suites dirigidas de generación, publicación, degradación y coherencia. Usar datos sintéticos solo en una SQLite v4 aislada y HTTPS con certificado temporal validado.
- [x] 3.2 Cotejar el OpenAPI real de la base en ambos modos con el candidato. Preservar operaciones M01–M03 salvo el cambio de proyección ratificado, M04-R1 privado y los contratos demo. Confirmar ausencia de rutas M05, reservas, bloqueos de escritura y tiempo real HTTPS.
- [x] 3.3 Completar Verify limpio y revisión Git. Guardar evidencias, resultado de OpenSpec strict, check-sdd, contratos y límites. Dejar cualquier staging, commit, Sync o Archive para autorización separada.
