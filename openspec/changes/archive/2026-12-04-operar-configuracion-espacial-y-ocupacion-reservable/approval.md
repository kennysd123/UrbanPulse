# Registro de aprobación — CF01 Propose R1

- Fecha de preparación: 2026-12-04 (America/Lima).
- Change: operar-configuracion-espacial-y-ocupacion-reservable.
- Rama: codex/sprint03-cf01-espacio-ocupacion-operativa.
- Base: integration/sprint03-m05-r1-dt-fe01, d592f6d2b28f7c3b944ef5df7c7f419ee4d63072, tree 04fa471567f205cd96b527267316f754cf5ca1fe.
- Evidencia de autorización: encargo «URBANPULSE — SPRINT03 — CF01-ESPACIO-OCUPACION-OPERATIVA — PROPOSE-R1», limitado a fase 1.
- Estado: candidato para revisión humana. Apply + Verify, Sync, Archive, staging, commit e integración pendientes de autorización.
- Alcance a ratificar: espacio M03, ocupación privada M04 y exclusión compartida con fundamento M05; perfil gras HTTPS, agenda pública conservadora, sin activación karaoke ni integración financiera. Revisar decisiones D01–D06 y contrato candidato.
- Revisión: [SHA256SUMS.txt](SHA256SUMS.txt) identifica los siete archivos de este expediente por su contenido exacto. La revisión humana deberá indicar el manifiesto y las decisiones aceptadas. Una modificación material requiere revisión renovada.

## Autorización y evidencia Apply + Verify

El responsable ratificó D01–D06 en CF01 — APPLY-VERIFY-AUTHORIZATION-02 y autorizó Apply y Verify sobre el manifiesto histórico 957b922757358b1a0ff5145a6d031843da81ec8976addda42087fa48b5f0d47f. Se conservó una copia binaria de la revisión aprobada completa, 7/7 entradas, junto al expediente local de evidencia. La base efectiva fue d592f6d2b28f7c3b944ef5df7c7f419ee4d63072 (tree 04fa471567f205cd96b527267316f754cf5ca1fe). Se cotejó v4 y el acuerdo con M08 y se aplicó la migración candidata v5 en pruebas aisladas.

Se verificaron seis requisitos y diecisiete escenarios. Verificación final y regresión pertinente 28/28 con Node 24.22.3, npm disponible 11.19.1 y OpenSSL en PATH. La corrida amplia previa registró dos fallos en conteos de contrato de M02/M03 que se corrigieron y volvieron a pasar. Compilación, fronteras, OpenSpec strict y check-sdd conformes. Se conservaron 22/23 operaciones previas y se añadieron seis privadas. La agenda pública mantiene su alcance informativo. No se activaron reservas, retenciones, pagos ni selección pública.

SHA256SUMS.txt de este directorio identifica la revisión histórica y conserva sus bytes originales. La copia que permite cotejar todas sus entradas exactas está en el paquete bajo cf01-propose-r1-aprobado/. Las marcas de ejecución actuales constan en tasks.md y en el inventario técnico de Apply + Verify. Se retiró un espacio final del design.md de trabajo para que la revisión Git posterior pase sin diferencias semánticas.

La Fase 3 de cierre formal e integración conjunta con M08-R1 queda pendiente de autorización agrupada.

## Autorización de Fase 3

El responsable declaró Apply + Verify conforme en «CF01-M08-R1 — PHASE3-CLOSE-INTEGRATE-01». Autorizó staging selectivo, commit técnico, Sync de las dos capabilities, Archive, planificación, integración con M08-R1 y Verify integrado. Se cotejaron 39 archivos candidatos, el ZIP aprobado y las siete entradas históricas. La anotación presente se incorpora al manifiesto actualizado de ejecución.

## Cierre local

Commit técnico 11af8d428cfceac7993878fadc701878605d6d1f. Sync aaa6eddc14575c52059b06627ba87b274cb962f4 de gestion-operativa-recursos y gestion-operativa-disponibilidad. Se verificó el delta añadido íntegro sobre cada destino y se conservaron los requisitos previos. Se archiva con 8/8 tareas verificadas. Integración y publicación tienen estados independientes.
