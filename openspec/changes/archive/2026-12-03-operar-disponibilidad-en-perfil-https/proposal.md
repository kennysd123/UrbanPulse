# Propuesta revisada — Disponibilidad de gras sintético en HTTPS

## Why

M03 crea recursos reales sin configuración temporal. El responsable ratificó que los bloques de `gras_sintetico` del perfil HTTPS son consecutivos, duran 60 minutos, se alinean a horas exactas y se generan del horario aplicable en `America/Lima`. El propietario configura la semana una vez; el cliente verá todos los bloques generados, con su dictamen acreditado cuando la agenda pública esté disponible.

## What Changes

- R1 propone horario semanal operativo de cancha, historial y revisión esperada, y generación determinista de bloques por fecha para consulta privada. Elimina del candidato la inicialización y el reemplazo manual diario de bloques. Mantiene guardas de compromisos para altas y correcciones que afecten la generación.
- El modelo recomendado conserva revisiones del horario y referencias estables. Genera bajo demanda y preserva evidencia de procedencia y los bloques comprometidos. Las excepciones por fecha y los bloqueos operativos quedan para revisión complementaria.
- R2 propone agenda pública que proyecta todos los bloques generados y distingue disponibilidad acreditada de ignorancia. R3 propone estudiar karaoke y actualización en tiempo real con decisiones propias. Salón y recreo siguen dependiendo de M06 y DF-02.
- Evaluar selección contigua de varias horas solo como recomendación futura para M05. Una futura reserva de varios bloques debe tratarse como una unidad atómica. R1 no implementa selección pública, reservas, pagos o retenciones.

## Capabilities

### New Capabilities

- `gestion-operativa-disponibilidad` — horario operativo y generación privada de bloques de gras sintético en el piloto HTTPS.

### Modified Capabilities

Ninguna en este expediente. Las capacidades demo RF09-C/D, disponibilidad R2 y agenda R3 mantienen sus contratos. Su reutilización se limita a las partes compatibles.

## Impact

- **Regla ratificada.** La nueva decisión reemplaza para `gras_sintetico` HTTPS la duración variable prevista en el Propose anterior. [RN-02](../../../Doc/03-diseño-software/01-reglas-de-negocio.md) admite duración no uniforme y [RF09-D demo](../../specs/configuracion-operativa-bloques-cancha-rf09-demo/spec.md) y [consulta R2 demo](../../specs/consulta-publica-disponibilidad-cancha/spec.md) contemplan bloques variables. La especialización HTTPS está registrada en RN-02, RF03/RF04/RF09 y la trazabilidad HU03/HU07. Las fuentes históricas y las demás modalidades preservan su alcance.
- **Reutilización.** [RF09-C](../../specs/consulta-privada-configuracion-temporal-rf09-demo/spec.md) orienta la consulta privada. RF09-D aporta revisión esperada, atomicidad y protección de compromisos. [PC-04 y N04](../../specs/confirmacion-consistente/spec.md) aportan semántica temporal mínima. M01, M02 y M03 mantienen sus autoridades y contratos. El horario nuevo tiene autoridad operativa dentro del alcance M04 de cancha.
- **Dictamen final.** Modelo C, semana común, vigencia inicial hoy o futura bajo guarda, corrección futura, permisos, v4 y tres rutas ratificados. REST/OpenAPI quedan precisados en diseño. OBS01 ratifica al responsable técnico del despliegue para emitir, consultar y revocar desde una CLI interna con identidad efectiva del sistema operativo, alcance concreto y evidencia verificable. Apply autorizado para este piloto controlado.
- Base `0856e95475571ad157a64982c20d1b964feff2c4`. Se preservan RF16 parcial, PC-05, PC-11, RF13, DF-02 y ADR-012. La nueva regla funcional no autoriza Apply.
