# Registro de aprobación · Agenda pública de gras HTTPS R2

## Propose original · Historial

- **Estado metodológico.** Propose presentado para revisión. Apply pendiente de autorización explícita.
- **Base.** `integration/sprint03-m03-m04-r1` en `8f21bea21258d1a5ef73c3123a2861a6b071a546`, tree `2e7efbf760950c5d80294be70c034b0851ce90fe`. Rama de trabajo `codex/sprint03-m04-agenda-publica-gras`.
- **Autorización recibida.** El encargo habilita exclusivamente Propose. Se conserva lo ratificado para gras sintético en R1, incluidos 60 minutos a horas exactas, semana versionada, jornada completa, identidad estable, cruces de medianoche y America/Lima. Se preservan SQLite v4, el perfil demo y los contratos privados.
- **Decisión A pendiente.** Ratificar la entrega conservadora sin fuentes operativas (todos los bloques generados como indeterminados), la reserva de los cinco valores en el esquema y la precedencia de D04. Una fuente futura debe ratificarse individualmente con su autoridad, vigencia y cobertura temporal, espacial y de ocupación. OBS01 mantiene su alcance de escritura.
- **Decisión B pendiente.** Ratificar la proyección dentro de la ficha M02 con identificador, nombre, modalidad y datos referenciales opcionales permitidos. Confirmar que la categoría y el recurso activo en ficha publicada autorizan el subconjunto expuesto, incluso si no puede acreditarse configuración operativa.
- **Decisión C pendiente.** Ratificar ruta, neutralidad de 404, DTO y cache no-store para consulta pública. La propuesta agrega una operación a HTTPS y mantiene autorregistro deshabilitado por defecto.
- **Límites.** PC-05 y N04 permanecen pendientes de mecanismo y evidencia de confirmación. DF-KARAOKE-01 conserva su estado candidato. Ausencia de cambios de código. Tests funcionales y Verify permanecen pendientes para una fase autorizada.
- **Revisión exacta.** [Manifiesto SHA-256](SHA256SUMS.txt) de los seis artefactos del expediente. El estado de CLI acredita que existen los artefactos, con aprobación humana aún pendiente.

## Ratificación funcional y autorización de Apply

El responsable ratificó A, B y C en «M04-GRAS-AGENDA-PUBLICA-BACKEND — RATIFICATION-APPLY-VERIFY-R2». Se cotejaron las seis entradas y el SHA-256 775398be4ac13c5d399a7ed344a5e008b74ab9500f2ea7c0c8732d14f204095e. El manifiesto Propose y la revisión previa se preservan byte a byte. El dictamen autoriza las precisiones, Apply, Tests y Verify técnico.

- A (D01/D04): todos los bloques generados nacen indeterminados. Se aprueban los cinco valores del esquema y la precedencia documentada para habilitaciones posteriores. Las fuentes futuras requieren ratificación individual (B02). OBS01 conserva su ámbito de escritura.
- B (D02/D03): ficha y agenda solo para publicación de cancha y recurso propio activo de gras. Se reutiliza SQLite v4 y una lectura coherente (B04). Se distingue el inventario legado visible de la configuración sin procedencia (B05).
- B01: el DTO HTTPS admite listas no vacías y los opcionales. PublicPlaceDetailPage consume la ficha HTTPS y no interpreta la lista para habilitar agenda, reserva o tarifas. Los consumidores históricos de agenda y calendario usan el catalogPath demo, separado del endpoint M02 HTTPS. Las especificaciones vigentes admiten datos referenciales, pero no acreditan una política para publicar capacidad y tarifa del recurso por activación. Se omiten ambos opcionales.
- C (D05): se ratifica la consulta GET pública canónica, los errores neutrales, el DTO cerrado, no-store, rango civil y conservación de extremos (B03), Swagger 22/23 operaciones con un solo GET nuevo (B06). No se habilitan reservas, retenciones, pagos ni fuentes nuevas.

## Apply, Tests y Verify técnico

- 10/10 tareas R2. 7 requisitos y 19 escenarios: 15 acreditados en la composición o las verificaciones operativas de R2, 2 con parte futura diferida y 2 enteramente diferidos por falta de autoridades ratificadas. Las pruebas demo con fuentes sintéticas se ejecutaron solo para preservar sus contratos. Ningún resultado acredita una fuente operativa futura.
- Node 24.22.3, npm 11.19.1 y compilación TypeScript. La corrida final registró 27 pruebas dirigidas aprobadas, 0 fallidas, 0 omitidas. Se ajustó el conteo de M02 para excluir las rutas privadas de M04-R1.
- B01 acreditada por inspección del consumidor HTTPS y cotejo de DTO: recursoId, nombre, modalidad; se omiten los campos opcionales. Ficha publicada, inventario vacío real, fallo técnico 503 y rechazo de recursos fuera de alcance probados.
- B02 documentada y preservada. Las consultas reales con OBS01 vigente y revocada devolvieron bloques indeterminados. B03 acreditada con fecha bisiesta, extremos civiles, jornada de 24 bloques, cierres, arrastre y revisiones. B04 acreditada con dos conexiones para retirada, actividad y revisión; consulta sin escrituras. B05 acreditada con recurso de v3 migrado a v4 sin fabricar su procedencia.
- B06 acreditada con Swagger real en Chrome, certificado validado y CA temporal retirada. OpenAPI deshabilitado 22 operaciones, SHA-256 567e895a0edf84e87608f0851dea4f3687e5cfb5814cbdcf91490a7ecde9a43c. Habilitado 23, SHA-256 4a1e4a65592ca4957d68f396e87555cc240d6bd6271b8c77e6af6888f95a7e4b. Coincidencia estructural del resto de rutas, esquemas y seguridad con la base. Se conservó la demo histórica.
- OpenSpec strict y check-sdd conformes. No hubo staging. [Manifiesto final](SHA256SUMS-RATIFICATION-APPLY-VERIFY-R2.txt).


## Aceptación técnica y autorización de staging · 2026-12-03

- El responsable aceptó Apply, Tests y Verify técnico según el alcance ratificado y autorizó la selección de 12 rutas técnicas y 8 artefactos del expediente. Base 8f21bea21258d1a5ef73c3123a2861a6b071a546, tree 2e7efbf760950c5d80294be70c034b0851ce90fe. El manifiesto recibido de 23 entradas se cotejó con SHA-256 2388ee2236fc9510519c1e675cc6df5ebd971a605c305db7ce2a221f053d0655. El original se conserva fuera del índice.
- Aceptadas 10/10 tareas, 7 requisitos y 19 escenarios, de los cuales 15 están acreditados, 2 parcialmente acreditados y 2 diferidos. La evidencia aceptada registra 27/27 pruebas dirigidas, 0 fallidas, 0 omitidas y OpenSpec strict 38/38.
- Se preservan las capturas OpenAPI 22/23 y las evidencias locales. Este dictamen deja el candidato preparado para revisión de commit. Commit, Sync, Archive, merge y push requieren una autorización posterior.

## Autorización de cierre formal local · 2026-12-03

- El responsable ratificó la aceptación técnica de Apply, Tests y Verify y declaró conforme el staging de 20 archivos, con tree 123ccd295fb83e4c99c73f75c9e4ce0d5fde83bd y manifiesto SHA-256 63108e0cab7ed9be72d58dd12f1dd278ab736aa47035be6bb883aefd9efb46c9.
- Se autorizaron commit técnico, Sync exclusivo de consulta-agenda-publica-gras y Archive. El cierre incluye el ajuste focalizado del Plan Maestro y el handoff. Integración y publicación quedan pendientes.
- El manifiesto documental previo, SHA-256 cf8fd025949ec4aff36ceb026a19d1d6dd2350318873850459548dd99c8cd022, se conserva fuera del índice. Se actualiza únicamente la huella del registro de aprobación.
