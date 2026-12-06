# Matriz de dependencias · R3

| Dependencia | Naturaleza / clasificación | Evidencia para desacoplar o cerrar |
|---|---|---|
| Revisión R3 y autorización exacta → todos | Metodológica / bloqueante para Apply | Manifiesto, decisiones y autorización humana explícita. |
| M02/M03 → CF02 → M05 | Autoridad y cálculo / coordinación. Bloqueante para aceptar inicio real. | Puertos y DTO estables, dobles de revisión y titularidad, pruebas de contrato. |
| M05 → lectura de cobertura CF02 | Retenciones y prueba de alcance / coordinación. | Puerto de solo lectura y fixture; sin referencia al orquestador de M05. |
| M04/CF01 y OBS01 → A1/A2 | Cobertura/espacio/base coherente / coordinación para pruebas y bloqueante para Libre e inicio integrado. | Dobles para trabajo modular; autoridad real vigente en A4. |
| M01 → A1/A2 | Sesión y rol / coordinación, base reutilizable. | Usar actor backend verificado; dobles para pruebas aisladas. |
| M02 + M05 provisional → A3 | Titularidad, sujeto, instantánea y scope / coordinación, bloqueante para aceptación integrada. | Fixture de padres más lector simulado; A4 monta conexión común. |
| A3 → resultado M05 | Obligación/operación y FK / coordinación. | A2 prueba con respuesta participante simulada; A4 acredita coherencia durable. |
| A1, A2, A3 → A4 | DDL, rutas, escritores y pruebas / bloqueante para Verify integrado. | Orden A1 → A2 → A3 → composición A4; un único dueño del registro. |
| A4 y tarea 5.1 → A5 | OpenAPI/Swagger, sesión y proxy HTTPS / coordinación y bloqueante para aceptación web real. | Dobles solo tras congelación y aprobación de alcance; Verify contra HTTPS y preservación P16/P18. |
| A3 → PSP, A5 → cambios en P16/P18 | No bloqueantes para backend; fuera del alcance candidato. | Preservar fundamentos, perfiles y exclusiones. |
