# Delta — Documentación de la operación privada

## MODIFIED Requirements

### Requirement: Compatibilidad y alcance local

La integración SHALL preservar el enlace a `127.0.0.1`, las respuestas y validaciones de los endpoints existentes y la configuración de persistencia externa al checkout. SHALL servir únicamente los recursos documentales previstos, sin exponer archivos arbitrarios. El componente documental SHALL describir exclusivamente las operaciones habilitadas por la composición de la instancia. El POST de registro privado SHALL figurar en OpenAPI y Swagger UI únicamente cuando esa composición lo habilite. Consultar la documentación SHALL NOT producir altas.

#### Scenario: Ruta de recurso no admitida
- **WHEN** se solicita bajo `/docs/` un archivo no incluido entre los recursos de documentación
- **THEN** no se entrega contenido del sistema de archivos ajeno a dichos recursos.

#### Scenario: Regresión de contratos
- **WHEN** se ejecutan las pruebas HTTP existentes tras integrar la documentación
- **THEN** permanecen los resultados, errores, cabeceras y restricciones previamente comprobados.

#### Scenario: Exposición condicionada de la documentación privada

- **WHEN** se compara la documentación de una instancia con el registro privado y otra sin el registro habilitado
- **THEN** Swagger UI y OpenAPI muestran el POST solo en la primera. Consultar la documentación no crea establecimientos y las rutas previas siguen operativas.
