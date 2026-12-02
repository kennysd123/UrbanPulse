# Tareas R1 — Establecimientos HTTPS

## 1. Ratificación y composición

- [x] 1.1 Registrar la aprobación humana de R1 por huellas y las decisiones y observaciones del dictamen APPLY-R1. Si el contrato cambia, revisar los artefactos y renovar su aprobación.
- [x] 1.2 Acordar con Antigravity el único punto de composición HTTPS. Documentar selección de rutas por perfil, orden API/estáticos si se requieren y compatibilidad de la cookie, según el handoff. Conservar frontend y composición demo.

## 2. Persistencia, gestión propia y administración

- [x] 2.1 Preparar la migración coordinada y repositorios del piloto. Probar base nueva, actualización desde M01 v1 con cuentas/sesiones, identificación de base ajena, fallo transaccional, integridad referencial y respaldo/restauración con copia de prueba.
- [x] 2.2 Reusar validación y guardas RF08 para alta atómica, listado, detalle y edición de borrador. Verificar pérdida de elegibilidad antes de efecto, rollback entre alta y vínculo, aislamiento entre titulares, precedencia, estado propio, ausencia de evidencias y 404 uniforme.
- [x] 2.3 Incorporar revisión RF15 y transiciones ratificadas con historial, motivo y comparación del estado esperado. Probar cada permiso, intentos de ampliar autoridad, competencia entre dos escrituras, mínimos incumplidos y fallo al conservar evidencia.

## 3. Lectura pública y contrato

- [x] 3.1 Componer catálogo y ficha desde el relacional. Probar filtros/paginación, ausencia de borradores y retirados, par de coordenadas y retirada segura tras confirmar. Probar una publicación informativa con dependencias operativas ausentes.
- [x] 3.2 Incorporar contacto autorizado y enlace generado. Probar número normalizado, autorización explícita, ausencia o rechazo de URL arbitraria, y exclusión del enlace al retirar. Acreditar OBS01, ausencia de enlace tras revocar, idempotencia y rechazo de sustitución y edición mixta.
- [x] 3.3 Cotejar las nueve operaciones en HTTP real y Swagger/OpenAPI del piloto HTTPS. Probar errores, cookie M01, origen, roles efectivos, 404 neutros y separación Bearer. Realizar smoke dirigido de rutas compartidas de M01 y demo en bases separadas. Conservar el contrato frontend y las capacidades demo.

## 4. Evidencia técnica

- [x] 4.1 Ejecutar pruebas dirigidas de este incremento, Verify de comportamiento, contratos y fronteras, y revisar Git e inventario. [Evidencia y dictamen](approval.md).

El dictamen FINAL-STAGING autoriza la selección para el índice. Commit, Sync y Archive conservan sus puertas de autorización y ejecución separadas.
