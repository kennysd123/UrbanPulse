# Matriz de aceptación candidata — Incremento B

Cada caso se acreditará en Verify con una prueba automatizada sobre bases SQLite aisladas. Los dobles M08 solo se usan en el arnés y no son evidencia de integración real. La columna «Verify modular» registra el estado tras `INCREMENTO-B-M05-MODULAR-APPLY-VERIFY-01` (`backend/test-m05b`, tramo DDL M08 contractual como fixture): **M** = acreditado modularmente; **P** = pendiente de composición, escritores reales, OBS01 o Verify integrado. «Req» remite a los requisitos delta: CC = `confirmacion-consistente`, GD = `gestion-operativa-disponibilidad`, CR = `consulta-reservas-gras`.

| ID | Endpoint / puerto | Dado | Cuando | Entonces | Req | Verify modular |
|---|---|---|---|---|---|---|
| AC-B01 | E1 | Retención vigente, adelanto `aprobado_verificado` concordante, unidades libres | Cliente confirma | `201`, `Location`, 1 Reserva, 1 aplicación M08, 1 evaluación `confirmada` | CC Confirmación | M |
| AC-B02 | E1 | Igual, opción total | Cliente confirma | `201`; el pendiente M08 es 0 sin recepción ficticia | CC Confirmación; CR Resumen | M (pendiente 0 vía resumen M08 doble) |
| AC-B03 | E1 | Sin intento / en proceso / incierto / rechazado / incidencia | Cliente confirma | `409` con el motivo `PAGO_*` correspondiente; 0 efectos, 0 evaluaciones | CC Confirmación | M |
| AC-B04 | E1 | Aprobado con importe ≠ requerido (y, por separado, receptor, moneda o huella distintos) | Cliente confirma | `409 PAGO_DISCORDANTE`; sin aplicación; 1 evaluación | CC Confirmación | M (importe, huella, identidad; receptor y moneda en M08) |
| AC-B05 | E1 | Titular M02 cambiado tras el inicio | Cliente confirma | `409 TITULARIDAD_CAMBIADA`; receptor histórico intacto | CC Confirmación | M |
| AC-B06 | E1 | Fallo inducido tras la aplicación y antes del commit | Cliente confirma y luego reintenta | 1.º: `503`, 0 filas; 2.º: `201` con 1 aplicación | CC Confirmación; CC Unicidad | M |
| AC-B07 | E1 | Reserva ya confirmada | Cliente repite ×3 | `200` con el mismo `reservaId`; M08 con 1 aplicación (`replay`) | CC Unicidad | M |
| AC-B08 | E1 | Commit correcto, respuesta perdida y reinicio del proceso | Cliente repite | `200` con el mismo `reservaId` | CC Unicidad | M (reapertura del archivo) |
| AC-B09 | E1 + T2 | Cliente y servicio concurrentes, multiproceso | Ambos confirman | 1 Reserva; el otro recibe `200`; 1 aplicación | CC Unicidad | P (modular: 2 conexiones, contención + replay) |
| AC-B10 | E1 | Frontera ocupada más allá del timeout | Cliente confirma | `503 CONTENCION_TEMPORAL` con `Retry-After`; 0 filas | CC Unicidad | M (2 conexiones) |
| AC-B11 | E1 | Reserva confirmada sobre la mitad A y el proceso 2 pide A+B solapado | Proceso 2 confirma | `409 DISPONIBILIDAD_INCOMPATIBLE`; aprobado conservado; 1 evaluación | CC Competencia | M |
| AC-B12 | E1 | Retención activa de otro proceso solapada (tras expirar la propia) | Confirma el proceso con retención expirada | `RETENCION_EXPIRADA` (DH-B01 ratificada) | CC Retención expirada; CC Competencia | M (DH-B01: `RETENCION_EXPIRADA`) |
| AC-B13 | E1 | Periodos adyacentes en la misma unidad | Ambos confirman | Los dos `201` | CC Competencia | M |
| AC-B14 | E1 | Ocupación CF01 solapada registrada durante la retención | Cliente confirma | `409 DISPONIBILIDAD_INCOMPATIBLE` | CC Competencia | P (CF01 por puerto doble) |
| AC-B15 | E1 | OBS01 vencida, revocada o solo con la exclusión heredada | Cliente confirma | `409 COBERTURA_INSUFICIENTE` | CC Competencia; GD Reacreditación | P (OBS01 por puerto doble) |
| AC-B16 | E1 | Aprobado a los 650 s | Cliente confirma | `409 RETENCION_EXPIRADA`; sin aplicación; `venceEn` intacto | CC Retención expirada | M |
| AC-B17 | E1 | `ahoraMs === venceEnMs` | Cliente confirma | Tratado como expirada | CC Retención expirada | M (599/600/601 s) |
| AC-B18 | E1 | Misma denegación ×10 | Cliente repite | 1 evaluación por (proceso, motivo) | CC Evidencia | M |
| AC-B19 | E1 | Proceso ajeno o inexistente | Cliente confirma | `404` idéntico; sin lectura financiera | CC Confirmación | M |
| AC-B20 | E1 | Sesión A revocada con sesión B vigente; rol retirado; cuerpo no vacío | Cliente confirma | `401`+`WWW-Authenticate` / `403` / `400` antes de leer | CC Confirmación | M (revocación, rol, cuerpo, query) |
| AC-B21 | E2 | Sin Reserva a 599 s y 600 s; con Reserva a 900 s | Consulta | `retenida` / `expirada` / `confirmada` + `reservaId` | CC Estados | M |
| AC-B22 | Rutas | Reserva confirmada | `DELETE`/`PATCH`/`POST …/cancelacion` | `405` o `404` según el enrutador; la Reserva sigue `confirmada` | CC Estados | M (sin rutas/métodos; 405) |
| AC-B23 | CF02 | Reserva confirmada en A 18–19 | Otro cliente consulta un solape | Sin `Libre`, sin detalle privado | GD Productor | P (productor listo) |
| AC-B24 | CF02 | Reserva confirmada y su retención expirada | Consulta | Sigue ocupada | GD Productor | M (productor) / P (CF02) |
| AC-B25 | CF01 / M04 / M03 | Reserva futura confirmada | El propietario ocupa, retira el horario o cambia unidades en solape | `409 compromisos_no_acreditados`; nada mutado | GD Protección | P |
| AC-B26 | OBS01 | Composición con escritor de confirmación y solo la acreditación v6 de exclusión | Arranque y consulta | `Por verificar`; inicio y confirmación bloqueados | GD Reacreditación | P |
| AC-B27 | E3 | Cliente con 25 Reservas | `limite=20` y luego el cursor | 20 + 5, orden ascendente, solo propias | CR Cliente | M (cursor y desempate) |
| AC-B28 | E4 | Reserva con adelanto A sobre total T | Detalle | Aplicado A, pendiente T − A (M08), desglose original pese a una nueva tarifa M03 | CR Resumen; CC Preservación | M (resumen por doble; 503 si no verificable) |
| AC-B29 | E5 | Titular vigente / otro propietario | Listado | Solo las del establecimiento, `clienteRef` opaco / `404` neutral | CR Propietario | M (`clienteRef`) |
| AC-B30 | OpenAPI | Composición HTTPS | Comparar rutas con el OpenAPI agregado | E1–E5 presentes y coincidentes; ninguna ruta de comando M08 | CR Documentación | P (fragmentos validados; montaje pendiente) |
