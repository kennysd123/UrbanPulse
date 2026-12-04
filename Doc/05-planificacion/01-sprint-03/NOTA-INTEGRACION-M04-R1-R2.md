# Integración local M04 Gras R1 frontend y R2 backend

Fecha operativa 2026-12-03. Rama `integration/sprint03-m04-r1-r2`, derivada de `8f21bea21258d1a5ef73c3123a2861a6b071a546`. El avance rápido incorporó el cierre backend `f7b2db530dac71a1f1cea8e4ba851380de0f3cb2`. El merge `dcc3cad194547a358af6cb650da0a3ee77380ab1` conservó ese commit como primer padre y el cierre frontend `c5dbdc3b7ed70d29e7738c213dc4b665668e05c3` como segundo. Se conciliaron dos conflictos documentales en el Plan Maestro y el backlog.

## Corrección F08

El commit `7f3dd4fd389cb231b4db1df8e1808a2092b5e440` aplica el [criterio ratificado del selector](../../../openspec/specs/gestion-operativa-disponibilidad-web/spec.md) en la primera página. Solo redirige cuando `desplazamiento === 0`, `hayMas === false`, `limiteNavegacionAlcanzado === false` y hay exactamente un establecimiento compatible. El listado M02 calcula el límite como `hayMas && siguiente > 10000`. El cliente conserva la comprobación explícita. P12B evita avanzar en el límite y utiliza el siguiente desplazamiento devuelto por M03. Siete pruebas unitarias cubrieron la decisión de redirección, incluida la combinación defensiva de límite en primera página. Los expedientes archivados se preservaron íntegros.

## Verificación del corte

- Node 24.22.3 y npm 11.19.1. Compilación del backend, typecheck del frontend y fronteras modulares conformes. Builds HTTPS y demo separados con `URBANPULSE_PROPIETARIO_PERFIL`. F14 acreditada con el build HTTPS de producción y una sesión real.
- 27 pruebas dirigidas del backend aprobadas en integración. La captura OpenAPI volvió a ejecutar un caso de esa suite y mantiene 22 operaciones con autorregistro deshabilitado y 23 al habilitarlo. Autorregistro deshabilitado por defecto. OpenSpec strict 39/39 y check-sdd conformes.
- Smoke HTTPS en loopback con SQLite v4 temporal. Chrome verificó inicio de sesión, menú, ficha pública y 16/17 bloques con IDs estables. Las operaciones de preparación y escritura se ejecutaron por REST y OBS01 por CLI. La revocación rechazó escrituras nuevas sin efectos. El acceso público directo devuelve bloques indeterminados y el proxy R1 conserva el bloqueo de esa ruta. El smoke separado confirmó la demo histórica.
- Las 34 verificaciones del cierre frontend se conservan como evidencia histórica. Integración y F08 se registran por separado de las 121 tareas de 11 incrementos integrados.

Backend R1, frontend R1 y backend R2 están integrados localmente. Publicación, frontend R2, autoridad de disponibilidad efectiva, Karaoke y tiempo real HTTPS quedan pendientes. RF03 y RF09 son parciales. RF04, RF05, PC-04 espacial, PC-05/N04, PC-11 y DT-FE-01 siguen abiertos. DF-KARAOKE-01 y la política de campos públicos de capacidad y tarifa requieren ratificación.
