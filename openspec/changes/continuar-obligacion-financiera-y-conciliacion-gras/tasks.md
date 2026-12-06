# Tasks

## 1. Revisión humana y corte interno con simulación aislada

- [x] 1.1 Obtener aprobación explícita de la revisión interna, contrato M05/M08 y alcance de implementación. Cotejar destino, transacción, migración/escritores y límites de conciliación contra la base integrada.
- [x] 1.2 Adaptar la raíz operativa al contexto A3, reutilizando las guardas y las reglas monetarias. Verificar ausencia de una segunda obligación, replay tras reapertura y rechazo neutro de acceso ajeno.
- [x] 1.3 Reutilizar guarda y recuperación R2A con persistencia dependiente de A3. Verificar consulta fuera de SQLite, caída antes y después de emisión, reentrega, contradicción, identificación cruzada e incertidumbre sin redisparo.
- [x] 1.4 Probar aplicación participante al destino autorizado mediante doble, con dos conexiones, competencia y rollback coordinado. Verificar aprobado tardío, conservación histórica y ausencia de confirmación.
- [x] 1.5 Ejecutar typecheck, suites M08 y preservación, Verify, OpenSpec estricto y revisión Git. Si se ratifican cambios compartidos, probar v6 en copias, migración, restauración, actualización de OBS01 y paridad OpenAPI/Swagger con exclusión demo. Mantener dobles fuera de perfiles operativos.

## 2. R2B condicionado a autorización separada

- [ ] 2.1 Completar SB01 sin creación de órdenes. Acreditar ambiente financiero, vínculo de A/B, renovación/consulta histórica y controles de seguridad. Registrar evidencia saneada y verificación humana de puertas.
- [ ] 2.2 Ratificar variante peruana y contrato del adaptador. Cotejar Split, comisión, receptor, moneda, tópico, recuperación por referencia y sandbox. Si producto/cuenta o método sigue sin evidencia, mantener la función respectiva bloqueada.
- [ ] 2.3 Solo con autorización posterior para implementar y operar sandbox, aplicar adaptador al puerto y ejecutar SB02–SB10 conforme a la matriz. Verificar que incertidumbre, firma, duplicación y eventos tardíos no duplican efectos.
- [ ] 2.4 Acreditar SB11/SB12 con las capacidades y políticas aprobadas del sandbox. Registrar resultados por caso y distinguirlos de cobros, conciliación o liquidación de producción.
