# Tareas — M04 R1 revisado

## 1. Revisión y fronteras

- [x] 1.1 Registrar la ratificación de los 60 minutos para gras sintético y formalizar RN-02, RF03/RF04/RF09 y trazabilidad HU03/HU07 para HTTPS.
- [x] 1.2 Implementar la CLI de emisión, consulta y revocación ratificada en OBS01. Verificar registros, frontera de operador, procedencia, vigencia, cobertura y evento de invalidación antes de un efecto.
- [x] 1.3 Componer los puertos M01/M02/M03 y verificar permisos efectivos, sesión revocada, par cruzado, titular ajeno, administrador aislado, origen y retirada.

## 2. Horario, generación y persistencia

- [x] 2.1 Preparar v4 aditiva en el coordinador único. Verificar creación, migración v3, FK, preservación M01–M03, rechazo de bases demo, rollback y respaldo/restauración.
- [x] 2.2 Implementar semana versionada, ausencia explícita y vigencia. Probar cierre, rangos múltiples, desalineación, adyacencia, solapamiento, cruce domingo–lunes y borde de vigencia. Usar reloj controlable para primera configuración de hoy, futura pendiente y rechazo de corrección retrospectiva.
- [x] 2.3 Generar vista previa por fecha y clave estable. Probar 16 y 17 bloques, hora exacta, madrugada, fecha bisiesta, modalidad incompatible, estados de configuración y snapshot con cambios concurrentes.
- [x] 2.4 Proteger inicialización y corrección. Probar sustitución futura con la misma fecha, no-op y recuperación por GET; altas y correcciones concurrentes, cobertura insuficiente, compromiso invalidado y pérdida de autoridad durante escritura.

## 3. Contrato y Verify

- [x] 3.1 Documentar y probar las tres operaciones privadas en HTTPS y Swagger/OpenAPI. Cotejar DTO, errores, desafío, Location, no-store, 18/19 operaciones base y 21/22 finales, separación de perfiles y ausencia de POST manual.
- [x] 3.2 Compilar y ejecutar pruebas dirigidas de dominio, persistencia y HTTP. Verificar que la consulta privada no produce agenda ni efectos públicos. Registrar Verify, OpenSpec strict, check-sdd y revisión Git. Cierre Git por autorización separada.
