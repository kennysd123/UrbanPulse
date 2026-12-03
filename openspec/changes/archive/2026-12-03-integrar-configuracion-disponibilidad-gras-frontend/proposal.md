# Proposal: integrar-configuracion-disponibilidad-gras-frontend

## 1. Contexto y propósito

Integrar en el frontend del piloto HTTPS la configuración semanal de horarios de atención (`UI-P12A V2`), la vista previa de bloques generados (`UI-P12B V2`) y el diálogo de confirmación (`UI-P12C V2`) para establecimientos de categoría `cancha` (gras sintético) sobre el backend M04 Gras R1 ya integrado en `integration/sprint03-m03-m04-r1` (`8f21bea21258d1a5ef73c3123a2861a6b071a546`), preservando M01–M03, la arquitectura Feature-Based (ADR-014) y la separación estricta con el perfil `demo`.

## 2. Alcance incluido

- **Capability nueva:** `gestion-operativa-disponibilidad-web`.
- **Navegación permanente:** Acceso lateral permanente `Disponibilidad` en `PortalShellLayout` (`/cuenta/disponibilidad`), conservando `Recursos` (`/cuenta/recursos`), resolviendo 0, 1 (colección completa) o varios establecimientos compatibles (`cancha`) mediante selector paginado sin fan-out masivo.
- **Interfaces R1 (`UI-P12A V2`, `UI-P12B V2`, `UI-P12C V2`):**
  - Editor semanal de 7 días ISO (`1..7`) en `America/Lima`, horas exactas `HH:00`, múltiples intervalos (`maxItems: 24`), días cerrados, cruce al día siguiente (`diaSiguiente`), validación de solapamientos, arrastre desde la víspera, `vigenteDesde`, `revisionEsperada` (`null` solo en alta inicial), distinción entre `revisionVigente` y última programación registrada (`vigente` vs `pendiente`), ayudas locales (`Copiar a todos`, `Copiar a lunes–viernes`, `Restablecer`) y diálogo `Cambios sin guardar`.
  - Vista previa de bloques de 60 minutos por recurso propio de gras (activo o inactivo) y fecha `YYYY-MM-DD`, mostrando `bloqueId`, fecha y hora explícitas de inicio y fin (incluyendo cruces de medianoche), estado `generada`, `cerrada` o `indeterminada` (`horario_ausente`, `sin_revision_aplicable`, `procedencia_no_acreditada`) y `revisionesHorario` aplicables.
  - Modal de confirmación (`UI-P12C V2`) para alta inicial y corrección futura, prevención de doble envío, manejo de `409` (`revision_desactualizada`, `configuracion_ya_registrada`, `vigencia_invalida`, `solapamiento_entre_vigencias`, `compromisos_no_acreditados`, `establecimiento_retirado`, `modalidad_incompatible`) y relectura `GET` tras mutación incierta.
- **Proxy HTTPS:** Habilitación estricta en `frontend/vite.config.ts` de las 3 operaciones M04 bajo `profile === "https"`, sin `POST` manual de bloques, sin agenda pública R2 ni rutas de acreditación.

## 3. Exclusiones explícitas

- No modificar `backend/`, OpenAPI ni SQLite v4.
- No implementar `UI-C04` ni agenda pública R2.
- No implementar `karaoke` R3 ni `DF-KARAOKE-01`.
- No implementar reservas (M05), pagos (M08), tiempo real HTTPS ni comandos CLI de acreditación en la UI.
- No ejecutar refactorización general por deuda futura de rendimiento (`DT-FE-01`, chunk de `542,82 kB`) dentro de este incremento.
