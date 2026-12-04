# Revisión del change

- Change `preparar-reservas-gras-consistencia-disponibilidad`, revisión Propose R1, 2026-12-04 America/Lima.
- Base `c9b8dae15a0b388fec9a60a8f481b75a005c8182`, tree `d05780762813a7949d34c1d4874788a031fd9b4c`. El cierre M04-R2 frontend `fd8d52f1e2dba018708f41479481b5700922bfd9` queda pendiente de incorporación a la base usada por este expediente.
- Evidencia humana. El encargo «URBANPULSE — SPRINT03 — M05-GRAS-RESERVAS-DISPONIBILIDAD-EFECTIVA — PROPOSE-R1» autoriza Propose y ratifica funcionalmente DF-M05-01–06 con los alcances de sus modelos. Ratificación funcional registrada. Redacción normativa, alcance técnico de R1 y alternativas siguen sujetos a revisión.
- Estado metodológico **Propose R1 técnicamente conforme con precisiones obligatorias**. El alcance experimental fue aceptado por el responsable en «PROPOSE-R1-TECHNICAL-PRECISIONS». Esta revisión focalizada incorpora las precisiones. Apply sin autorización y todas las tareas abiertas. Tests de producto y Verify funcional sin ejecutar. Sync, Archive, staging, commit y publicación sin autorización.
- La decisión futura de Apply debe seguir al cotejo de la nueva base común y referirse a las huellas de la revisión resultante. La conformidad técnica documental y los umbrales candidatos carecen de valor probatorio hasta el Verify correspondiente.
- Formalizar por separado el impacto en RF04, RF11, N01/N02 y RN/PC-05. Conservar PC-04 espacial, PC-05/N04, PC-11 y RF13 abiertos, DF-02 pendiente de formalización y ADR-012 en propuesta.

## Registro de precisiones obligatorias · 2026-12-04

La revisión humana cotejó los seis artefactos de R1 con el manifiesto `325bca7dffd06de1461640480694d489fffae46d389af1eee8bdf70e2b78500d`. Se conserva una copia local íntegra. El manifiesto vigente identifica la revisión focalizada y no se incluye a sí mismo.

| Observación | Precisión incorporada |
| --- | --- |
| OBS-M05-R1-01 | Cotejo futuro de backend, specs, planificación, contratos, composición, frontend y proxy. El cierre M04-R2 frontend es referencia separada y la base de M05 conserva su SHA |
| OBS-M05-R1-02 | Incompatibles con único éxito y conflicto normal, compatibles con dos éxitos, contención técnica diferenciada y recuperación sin efectos parciales |
| OBS-M05-R1-03 | Procesos y conexiones reales, barrera, ventana controlada, repeticiones candidatas, trazas y lectura final independiente |
| OBS-M05-R1-04 | Idempotencia antes de guardas mutables, petición canónica, equivalencia por actor y clave y replay histórico |
| OBS-M05-R1-05 | Autoridades dentro de la unidad de trabajo. Identidad espacial estable, revisión y cobertura acreditadas |
| OBS-M05-R1-06 | Adaptador y esquema en fixtures de prueba con familia propia y apertura controlada |
| OBS-M05-R1-07 | Cuatro requisitos y catorce escenarios conservados. Se precisan tres requisitos y nueve escenarios. R1 acredita únicamente el fundamento experimental cuando exista evidencia. S08/S09 de N04 vigentes |
| OBS-M05-R1-08 | UI-C08 distingue operaciones propias y reservas confirmadas. UI-P16 requiere fuente de retenciones de M05. Revisión visual en corrección |

Inventario de tareas: se precisaron 1.1, 1.2, 2.2, 2.3 y 3.1–4.2. Total 0/11 completadas. Propuesta y scaffold conservan sus bytes de R1.

## Autorización Apply R1 · 2026-12-04

El responsable ratificó el expediente focalizado y autorizó Apply y Verify condicionados en «APPLY-VERIFY-R1». Se cotejaron las seis entradas del manifiesto aprobado `95aa2bb1c09ff3183400b8f7c052951c9d0c4fb3a02c6a05639cf62425afdf7f`, el ZIP recibido y el manifiesto histórico. OBS-M05-R1-09 está resuelta y el expediente aprobado exacto se conserva en el historial local.

Base efectiva `b25fd9aaa496d3c4e11ef3508f06239500500f86`, tree `18ee8ba71fe1b130470153a3065d153526d55543`, adoptada por fast-forward sin colisiones. Solo se incorporó M04-R2 frontend, proxy de lectura de agenda y su cierre documental. Backend, composición HTTPS, SQLite operativo, dependencias, ADR y specs backend se conservaron. OBS-M05-R1-01 queda satisfecha. OBS-M05-R1-02 a 07 se verifican en el ensayo y OBS-M05-R1-08 queda en cortes posteriores.

La autorización se limita a selección, espacio acreditado por fixtures, adquisición atómica experimental, idempotencia, recuperación y pruebas. No habilita retenciones, reservas, confirmación, pagos, endpoints, migraciones, disponibilidad pública positiva ni frontend.

## Verify R1 · 2026-12-04

Apply y Verify completados en el alcance experimental sobre la base efectiva registrada. 11/11 tareas, 4 requisitos y 14 escenarios del delta verificados. 7/7 unitarias, 20/20 SQLite y 18/18 de preservación. Los 120 casos normales multiproceso acreditaron exactamente un commit en cada caso incompatible y dos en cada caso compatible. Se verificaron por separado contención técnica, reversión, recuperación e idempotencia.

La alineación de cierre se registra en las evidencias locales. PC-04 espacial y PC-05/N04 siguen abiertos en alcance operativo. Staging, commit, Sync, Archive y publicación siguen sin autorización. El manifiesto adjunto al Propose conserva la huella de la revisión aprobada previa a los cambios de seguimiento de Apply y Verify.

## Cierre formal local · 2026-12-04

Cierre autorizado por el responsable en FORMAL-CLOSE-R1 y reanudado tras preservar un archivo ajeno bajo RESUME-FORMAL-CLOSE-01. El commit técnico `beddbd9cf942b09b1fe2867b1e050ce35894fd53` coincide con el tree autorizado `ae3673d91ddeb03d792ea4ff2814423234584ad0`. El manifiesto de staging tiene SHA-256 `3071ae18d2edbd64958f552f60d8919eed57fcd85d46d2d06773a5a17e1ba626`.

Sync `8666e96d3994bc32ce4838a27236ea560ffa36b9`. La [spec activa](../../../specs/confirmacion-consistente/spec.md) conserva los bytes históricos y añade exclusivamente cuatro requisitos y catorce escenarios experimentales. SHA-256 del blob activo `de3ed7ef6f2dae28d55445ae0d07f5e957d5602088f9eebb3e507000fc7e6106`. OpenSpec strict 41/41 y check-sdd conformes tras Sync.

[SHA256SUMS.txt](SHA256SUMS.txt) conserva las huellas de los bytes locales de la revisión aprobada antes de Apply. Su SHA-256 es `95aa2bb1c09ff3183400b8f7c052951c9d0c4fb3a02c6a05639cf62425afdf7f`. Los objetos del commit técnico y de Archive tienen un dominio distinto. Tasks y Approval registran etapas posteriores; el manifiesto histórico conserva su significado. El ZIP Apply/Verify conserva SHA-256 `7341c0b262a2b57f4329645084129f7cf14ece68c6d8f10daf026426c52241ee`. El Verify acreditado comprende 45 pruebas y 124 rondas multiproceso. Los enlaces relativos del expediente histórico conservan la ubicación que tenían antes de Archive.

Cierre local del fundamento experimental. Las obligaciones de N04 y los escenarios S08/S09 siguen vigentes. PC-04 espacial, PC-05/N04 operativo y PC-11 siguen abiertos. RF04/RF12 pendientes de implementación real, RF13 pendiente, DF-02 pendiente de formalización y ADR-012 en propuesta. Integración y publicación pendientes de autorización separada.
