# Matriz M01–M08 y RF01–RF20

CF01, cerrado e integrado localmente con M08-R1, amplía la cobertura parcial de RF09 con configuración espacial y ocupación operativa privada. RF03 conserva agenda informativa y RF04/RF12 siguen pendientes en su alcance operativo. [Expediente CF01](../../../openspec/changes/archive/2026-12-04-operar-configuracion-espacial-y-ocupacion-reservable/approval.md).

Base `c14680e2916d9a5b9f4e3575297650dd2e950d5c`. Responsable indica quién lidera el backlog del RF. Colaboradores aportan contratos o contexto sin crear una HU, un driver ni un RF nuevo. Ver [RF oficiales](../../01-analisis-de-sistema/03-requisitos-funcionales.md) y el [plan](PLAN-MAESTRO-MODULAR-V2.md).

| RF | HU documentada | Responsable | Colaboradores | Cobertura y salida pendiente |
|---|---|---|---|---|
| RF01 | HU01 | M02 | M03, M04 | Catálogo del piloto HTTPS por búsqueda, categoría y ubicación. Falta filtro por disponibilidad respaldada por M04. |
| RF02 | HU02 | M02 | M03, M07 | Ficha pública HTTPS de establecimientos publicados. Recursos y oferta operativos se integran con M03 y M07. |
| RF03 | HU03 | M04 | M02, M03 | Backend y frontend R1 integrados para vista previa privada de gras. Backend y frontend R2 (`UI-C03 V3`, `UI-C04 V3`) integrados localmente en `integration/sprint03-m04-completo` para agenda pública informativa sin sesión (pendiente de publicación). Evidencia de disponibilidad efectiva y RF03 integral pendientes. RF03 parcial. |
| RF04 | HU03 (contextual) | M05 | M01, M03, M04, M08 | Pendiente reserva directa por bloque con pago aplicado y PC-05/N04. M05 Gras R1 acredita selección y adquisición experimentales, cerrado e integrado localmente. [Expediente M05-R1](../../../openspec/changes/archive/2026-12-04-preparar-reservas-gras-consistencia-disponibilidad/approval.md). |
| RF05 | HU04 | M04 | M02, M03 | Pendiente consulta real por sala, fecha e intervalo. |
| RF06 | HU04 (contextual) | M05 | M01, M03, M04, M08 | Pendiente reserva directa de karaoke con pago y N04. |
| RF07 | HU05 | M06 | M01, M02, M03, M04, M07 | Alta contextual demo. Falta identidad de cliente pública y validación de unidad del evento con datos operativos. |
| RF08 | HU06 | M02 | M01, M07, M08 | Alta con vínculo atómico y gestión de borradores propios en el piloto HTTPS. Condiciones financieras y receptor quedan para M08. |
| RF09 | HU07 | M03 | M01, M02, M04, M08 | M04-R1 aporta horario semanal versionado de gras sintético y generación privada por recurso en el backend HTTPS integrado. El frontend privado R1 está integrado para gras sintético. CF01 aporta espacio versionado y registro privado de restricciones y compromisos. Se preservan los contratos demo. Faltan otras modalidades y adelanto por recurso. |
| RF10 | HU08 | M06 | M01, M02, M05, M07 | Lectura por titular en demo. Falta gestión, revisión y coordinación según DF-02. |
| RF11 | HU09 | M08 | M01, M02, M03, M05, M06 | M08-R1 fija condiciones e idempotencia. M08-R2A verifica despacho durable y elegibilidad experimental del receptor. Integración pendiente. Intento electrónico real y vinculación del receptor siguen pendientes. |
| RF12 | HU08 | M05 | M01, M04, M06, M08 | Precondición temporal parcial. Confirmación consistente operativa pendiente. El ensayo M05 Gras R1 aporta evidencia de exclusión, con S08/S09 de N04 aún pendientes de acreditación operativa. M08-R2A conserva la evidencia del aprobado simulado separado de la confirmación. |
| RF13 | Sin HU | M05 | M01, M04, M08 si se aprueba | Pendiente de decisión funcional. Carril independiente de devolución financiera. |
| RF14 | HU10, HU14 | M05 | M01, M08 | Pendiente consulta autorizada de reservas y resumen de «aplicado», «pendiente» y «recibido». |
| RF15 | HU11 | M02 | M01 | Revisión y transiciones administrativas verificadas en el piloto HTTPS. Alcance limitado a establecimientos. |
| RF16 | HU13 | M02 | — | Par de coordenadas en el piloto HTTPS. RF16 parcial mientras se define el proveedor y se verifica el recorrido de mapa. |
| RF17 | HU12 | M02 | — | Enlace de WhatsApp generado a partir del contacto autorizado en el piloto HTTPS. Revocación verificada en backend y recorrido frontend pendiente. |
| RF18 | HU09 | M08 | M02, M05 | M08-R1 verifica guardas internas con dobles de prueba. M08-R2A añade autenticación y reconsulta de señales simuladas. Verificación externa y webhooks operativos pendientes. |
| RF19 | HU09 | M08 | M05 | M08-R1 verifica evidencia y aplicación única. M08-R2A acredita aplicación única bajo concurrencia y conserva resultados contradictorios para conciliación local. Reflejo en Reserva, conciliación operativa y devolución pendientes. M05 lidera confirmación N04. |
| RF20 | HU14 | M08 | M01, M02, M05 | Pendiente registro autorizado completo positivo, unicidad, correcciones e historial. |

M01 habilita operaciones según el actor y M07 aporta oferta y servicios acordados. Tras el SHA base, M01 implementó y verificó identidad y sesión HTTPS del piloto. Esto habilita la futura integración de los módulos consumidores. El backend R1 está cerrado en la rama de Usuarios. Su integración con F00 y la publicación siguen pendientes. El estado de cada RF en la tabla conserva el alcance acreditado de la base. Ambos tienen criterios de cierre en el plan y conservan la trazabilidad existente. RF02/RF09/RF10 carecen de origen explícito en drivers. RF04/RF06 conservan su relación contextual con HU. DF-02 está aprobada funcionalmente, con formalización detallada pendiente.
