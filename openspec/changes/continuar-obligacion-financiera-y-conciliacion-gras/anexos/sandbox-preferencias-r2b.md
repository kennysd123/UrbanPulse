# Acreditación R2B por Preferencias

Plan candidato del 6 de diciembre de 2026. Sustituye la variante de los ensayos futuros. Los resultados R1–R5 conservan su alcance histórico. Los controles del laboratorio y los dobles integrados acreditan únicamente su propio ámbito. Ver [arquitectura y procedimiento de acreditación](arquitectura-preferencias-r2b.md).

## Orden de ejecución propuesto

**SB01 → SB02 → SB07 → SB08 → SB09** concentran el riesgo de autorización, identidad y duplicación. Preparar la captura de señales de SB05 antes de observar pagos. Cada ensayo financiero exige autorización posterior explícita, ambiente acreditado y límites de prueba ratificados. Mantener SANDBOX_CONFIRMED=false y ALLOW_ORDER_CREATION=false durante Propose. La creación de una preferencia cuenta como operación externa bloqueada.

| Caso y estado | Ensayo y criterio de aceptación |
| --- | --- |
| **SB01 parcial** | Conservar los cuatro controles negativos históricos de state/código y el perfil A MPE sintético. Resolver habilitación y prueba alternativa del ambiente antes de repetir A. Tras consentimiento nuevo, validar A/B separados, callback exacto antes del canje, PKCE, permisos, clasificación por generación y rotación. Rechazar fixture productivo, ausente sin prueba alternativa, app distinta y cruce. Verificar caducidad y acceso histórico permitido de solo lectura. Si requiere recursos nuevos, registrar esa limitación y diferir el tramo a SB10. |
| **SB02 pendiente** | Tras permiso financiero específico, preferencia PEN para cada vendedor y comprador distinto. Comprobar collector, referencia, titular integrador, importe exacto total/adelanto y política autorizada de marketplace_fee. Verificar aislamiento cruzado y desglose efectivo de Split con pago sintético autorizado. Si solo se autoriza crear la sesión, dejar reparto parcial. |
| SB03 pendiente | Recorrer Gras con A3, vigencia y Tx-C. Karaoke y eventos requieren sus contratos y alcance aprobados. Para salón/recreo exigir aceptación M06 acreditada. Mantener los subcasos sin autoridad real como pendientes. |
| SB04 pendiente | Ensayar rechazo, pendiente y aprobación por medios admitidos. Comprobar que rechazo de un pago aislado no libera una sesión reutilizable. Yape queda sin acreditar hasta observar disponibilidad, resultado y Split en esta combinación. |
| SB05 pendiente | Autenticar payment real de sandbox y reconsultar detalle. Rechazar firma alterada, ID discordante y retorno de navegador manipulado. Verificar asociación inequívoca a preferencia e intento. |
| SB06 pendiente | Reentregar antes y después del acuse, invertir eventos y repetir ID con contenido divergente. Verificar historial, deduplicación y conservación de aprobado e incidencia. |
| **SB07 pendiente** | Competir desde dos conexiones, misma y distinta clave. Simular pérdida de respuesta y buscar por referencia en ambas colecciones. Acreditar una emisión local y recuperación sin POST adicional. Ensayar cero, una y varias coincidencias, paginación, demora y cruce de vendedor. Identificar qué casos solo pueden inyectarse localmente. |
| **SB08 pendiente** | Con exposición expresamente acotada, abrir el enlace en dos sesiones, intentar reuso tras rechazo, aprobación y vencimiento. Medir si el proveedor impide un segundo efecto. Comprobar retención de 600 s creando tarde, igualdad exacta y aprobado tardío conservado. Si hay pago extra, bloquear, registrar ambos y conciliar. Una sola aplicación local es insuficiente para aprobar este caso. |
| **SB09 pendiente** | Interrumpir después de guarda, después de emisión y antes de guardar ID o acuse. Reabrir, consultar por correlación, recuperar ID y reautorizar entrega. Inyectar 429, 5xx, timeout y caída de lector. Verificar espera acotada, continuidad de cursores, evidencia Tx-V y rollback de Tx-C. |
| SB10 pendiente | Revocar A y verificar expiración, renovación fallida, prohibición de nuevos envíos y comportamiento real de lectura histórica. Conservar relación y evidencia aun sin acceso. Confirmar continuidad aislada de B. |
| SB11 pendiente | Solo con permiso independiente y simulación oficial disponible, verificar reembolsos, contracargos, límites del reparto y conciliación. Registrar limitaciones y política pendiente. |
| SB12 pendiente | Cotejar reporte sintético, operación, bruto, tarifa, comisión, neto y liberación. Diferenciar liquidación del proveedor y recepción posterior declarada. |

Por caso conservar fecha, versión y modalidad, rol seudónimo, correlación interna, controles ejecutados, esperado, observado, fuente, alcance y dictamen parcial/aprobado/bloqueado. Excluir credenciales, códigos, URLs privadas, cuerpos crudos y datos personales. Una limitación del sandbox se documenta con su efecto sobre la activación. Revisar evidencia humana antes de habilitar cualquier capacidad.

## Campaña SB02 acotada (OBS-SB02-03, 06-12-2026)

Solo para el laboratorio SB02 rige un límite exacto, distinto de los límites genéricos anteriores (S/ 500 y dos horas), que no se admiten para esta campaña:

- una preferencia por vendedor (A y B) y un máximo de dos en toda la campaña, contado de forma persistente;
- PEN, importe exacto de 2000 céntimos por preferencia y comisión experimental exacta de 100 céntimos;
- vencimiento a 30 minutos de la creación;
- referencias externas independientes por preferencia.

La retención funcional M05 de 600 segundos no cambia. El comprador sintético debe acreditarse con evidencia del proveedor (OBS-SB02-02) antes del preflight. Crear preferencias exige una autorización aparte.

## Decisiones aún abiertas

- Confirmación del proveedor sobre titularidad, elegibilidad y entorno. Si cambia la integración, acordar transición sin tocar la aplicación existente en este mandato.
- Ratificación del criterio OAuth alternativo y autorización específica de reanudación. La respuesta de soporte identifica la prueba a realizar y cada vínculo requiere su propia evidencia.
- Política de comisión, mínimos, redondeo y responsabilidad ante duplicados. Mantener pendientes resolución, devolución, contracargos, acceso histórico, custodia y conciliación.
- Contratos de API, permisos M01/M02, operación del callback, webhook y recuperación, estrategia de migración, pruebas OBS01 y custodia de archivos compartidos.
- Autorización de Apply de una revisión concreta, permiso separado para pruebas externas y decisión posterior de activación. ADR-012 propuesto, RF13 y PC-05 abiertos.
