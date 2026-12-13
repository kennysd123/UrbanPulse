# Backlog y hoja de ruta hacia el proyecto final

Registrado el 12/12/2026 por el mandato `CONSOLIDATED-MAIN-RELEASE-01`, al consolidar ADM01 y ADM01-E en `main`. Es un **backlog**, no un change OpenSpec: no aprueba Propose ni Apply, no selecciona proveedores y no modifica decisiones vigentes. La autorización de Apply de UX03-GEO01 se otorgará con un mandato propio.

## 1. Hoja de ruta

| Orden | Bloque | Contenido | Estado |
|---|---|---|---|
| 01 | Consolidación de `main` | ADM01 y ADM01-E: integración, OpenSpec, GitHub, CI y entorno oficial | En curso con este mandato |
| 02 | **UX03-GEO01** | Simplificación de recursos, configuración de canchas, edición de establecimientos, WhatsApp, horarios, tarifas, preparación operativa, mapas, localización y «Cómo llegar» | Backlog (este documento) |
| 03 | INF01 | Infraestructura, escalabilidad y despliegue: Cloudflare, backend oficial desplegado, dominio o subdominio, DNS, CDN, HTTPS, caché, escalabilidad de frontend, backend y base de datos, CI/CD, observabilidad, pruebas de carga k6 y evidencias de rendimiento | No iniciado |
| 04 | ENT01 | Entrega académica final: repositorio definitivo, esquema y migraciones, base sintética de demostración, informe final, arquitectura de alto y bajo nivel, evidencias SDD, pruebas unitarias, de integración y E2E, evidencias de escalabilidad, presentación y preparación de la exposición | No iniciado |

Ningún bloque se inicia automáticamente al terminar el anterior.

## 2. Origen: aceptación personal parcial de ADM01 y ADM01-E

Registrada en [approval.md de ADM01](../../../openspec/changes/gestionar-administracion-y-autonomia-propietario/approval.md). Aspectos valorados favorablemente: el proceso inicial de registro del establecimiento y la incorporación de fotografías. Observaciones pendientes, ninguna resuelta:

| ID | Observación del responsable | Apartados |
|---|---|---|
| OBS-ACE-01 | El registro de recursos resulta poco intuitivo | 4.1, 4.7 |
| OBS-ACE-02 | La configuración de canchas presenta una dificultad de uso considerable | 4.2, 4.6 |
| OBS-ACE-03 | En la edición de establecimientos no se pudo activar o configurar adecuadamente WhatsApp | 4.3, 4.4 |
| OBS-ACE-04 | El propietario necesita configurar y editar los horarios de atención del establecimiento | 4.5 |
| OBS-ACE-05 | Se requiere un proveedor de mapas para seleccionar la ubicación y ayudar a los clientes a llegar | 4.8–4.11 |
| OBS-ACE-06 | Mejorar la continuidad entre registro de recursos, configuración de canchas, horarios, tarifas y activación | 4.1, 4.2, 4.6, 4.7 |

## 3. Organización de UX03-GEO01

Un único incremento cohesivo. Los bloques no se convierten en changes independientes salvo que una dependencia técnica o normativa lo haga indispensable.

- **Bloque A, experiencia del propietario:** registro de recursos, configuración de canchas, activación y guía de preparación.
- **Bloque B, información comercial:** edición de establecimientos, contacto, WhatsApp, horarios de atención y de recursos, configuración compartida y tarifas.
- **Bloque C, geolocalización:** proveedor de mapas, marcador, geolocalización voluntaria, geocodificación cuando corresponda, registro y edición de la ubicación, mapa público y «Cómo llegar».
- **Bloque D, integración y verificación:** backend, frontend, OpenAPI, Swagger, persistencia, seguridad, pruebas focalizadas, regresión integrada, E2E real y aceptación personal.

Sin auditorías generales repetidas.

## 4. Elementos del backlog

### 4.1 Simplificación del registro de recursos

Objetivo: que cualquier propietario registre y prepare sus recursos sin comprender conceptos técnicos de la arquitectura.

Evaluar:

- formularios más simples, sin información técnica innecesaria;
- nombres naturales, indicaciones claras y estados comprensibles;
- continuidad entre registro y activación, con accesos directos a las configuraciones pendientes;
- configuración de varios recursos en una misma experiencia;
- conservación de las fotografías por recurso (ADM01-E).

Preservar las garantías del backend. No crear otra autoridad de registro o activación.

### 4.2 Simplificación de la configuración de canchas

Objetivo: una experiencia sencilla para propietarios de establecimientos deportivos. Evaluar un asistente progresivo:

1. cuántas canchas tiene;
2. sus nombres;
3. capacidad y fotografías;
4. si las canchas funcionan independientemente;
5. divisiones o combinaciones solo cuando sean necesarias;
6. horarios;
7. tarifas;
8. revisión de condiciones pendientes;
9. habilitación cuando corresponda.

Las canchas independientes son la experiencia habitual. Las combinaciones, divisiones y configuraciones complejas se presentan como capacidades avanzadas. El propietario no debe necesitar comprender revisiones internas, identificadores técnicos, grafos de incompatibilidad, huellas, acreditaciones técnicas, coordinadores, transacciones ni nombres de módulos. Conservar la representación espacial visual cuando sea útil.

Mantener las garantías existentes:

- configuración atómica e idempotencia;
- protección de ocupaciones, compromisos futuros y reservas confirmadas;
- declaraciones operativas;
- retiro programado y activación efectiva (D-08).

Relación: UX02 7.3, sobre deshacer o reorganizar divisiones y cambiar el horario con compromisos futuros, sigue abierta en su change.

### 4.3 Comunicación mediante WhatsApp

Incidencia funcional **pendiente de diagnóstico**. No se presume que sea solo un error del frontend. Determinar si corresponde a:

- contrato del backend, autorización o persistencia;
- estado del establecimiento, restricciones de edición o campos no editables;
- validación, presentación en el frontend o funcionalidad incompleta.

Dato de partida, sin presumir la causa: D-12 (ADM01) limita la edición de un establecimiento publicado al nombre, la descripción y la referencia.

Objetivo funcional: configurar y actualizar el contacto por WhatsApp desde el registro y la edición del establecimiento. Contemplar:

- activar y desactivar WhatsApp;
- registrar y editar el número, con código de país;
- validar el formato telefónico, con +51 por defecto para Perú y una validación extensible;
- un mensaje inicial predeterminado cuando sea apropiado;
- persistencia tras reiniciar;
- visualización pública condicionada a la activación;
- apertura de una conversación directa desde la ficha pública.

Actualizar el contacto después de publicar debe respetar las reglas vigentes o proponer expresamente el ajuste normativo necesario. WhatsApp sigue siendo opcional y no exige WhatsApp Business API para enlaces de conversación directa.

Fuera de alcance: chatbots, mensajería automatizada, campañas, envíos masivos y servicios de pago innecesarios. No revelar números que el propietario no haya autorizado publicar.

### 4.4 Edición de establecimientos

Reorganizar la pantalla existente por secciones relacionadas: información general, ubicación, contacto, horarios de atención y fotografías. No crear una entrada del menú lateral por sección.

Mantener diferenciadas:

- la información pública y la privada;
- el estado de publicación;
- las configuraciones operativas;
- las restricciones administrativas.

Preservar las galerías de ADM01-E sin perder fotografías, reutilizar componentes y contratos vigentes y evitar formularios duplicados.

### 4.5 Horarios de atención

Contemplar:

- días de atención y días cerrados, con apertura y cierre;
- horarios distintos entre días laborables y fines de semana, y horarios por día;
- horarios que cruzan medianoche y atención 24 horas, si el modelo lo permite;
- formato de 12 horas AM/PM, fechas en español y zona horaria America/Lima;
- visualización en la ficha pública y edición después de publicar.

Distinguir:

1. el horario general de atención del establecimiento;
2. el horario comercial u operativo de cada recurso;
3. la disponibilidad real derivada de reservas y ocupaciones.

Primero diagnosticar la autoridad vigente del horario comercial y si el horario público actual ya deriva de una configuración reutilizable. ADM01-E 24.1 proyecta en la ficha el horario vigente. No introducir un horario general independiente sin resolver su relación con los horarios de los recursos ni crear fuentes de verdad contradictorias. El horario general puede servir como valor inicial o configuración compartida si es compatible con el modelo vigente.

Los cambios de horario respetan las reservas confirmadas, las retenciones, los pagos en curso, los compromisos externos, el mantenimiento, las configuraciones programadas y las declaraciones operativas. Se conservan la detección de conflictos y la vigencia sugerida (D-06). D-08 no cambia sin una decisión nueva explícita y justificada.

### 4.6 Configuración compartida de horarios y tarifas

Evaluar:

- el mismo horario para todas las canchas seleccionadas, u horarios personalizados por cancha;
- la misma tarifa para varias canchas, o tarifas diferenciadas, por días y por franjas horarias;
- una vista previa con los recursos afectados y una confirmación explícita.

Reutilizar las autoridades comerciales existentes. Una modificación masiva no sobrescribe en silencio configuraciones particulares, no duplica configuraciones ni deja cambios parciales ambiguos. No prometer atomicidad conjunta si los contratos vigentes no la garantizan. Preservar los precios históricos y las condiciones financieras de las reservas confirmadas.

### 4.7 Guía de preparación del establecimiento

Una guía en el detalle del establecimiento, derivada de datos autoritativos del backend. Secciones candidatas:

- información general, ubicación, contacto y fotografías;
- horarios, recursos y tarifas;
- preparación operativa y publicación administrativa.

Debe mostrar lo completado y lo pendiente, las condiciones obligatorias y las opcionales, accesos directos, el estado efectivo de activación y las acciones necesarias para continuar.

Sin porcentajes ficticios. Las fotografías y WhatsApp no son requisitos de publicación salvo que las especificaciones lo establezcan. No anunciar como activa una cancha inactiva. La guía no sustituye las validaciones del backend.

### 4.8 Proveedor de mapas

Seleccionar un proveedor requiere aprobación (AGENTS.md §2). Alternativas candidatas:

- MapLibre con un proveedor adecuado;
- MapTiler;
- Google Maps Platform;
- Leaflet con un proveedor de teselas autorizado;
- proveedores basados en OpenStreetMap.

Criterios de evaluación:

- cobertura real en Ayacucho y Huamanga;
- calidad cartográfica, precisión de direcciones y puntos de interés;
- geocodificación y geocodificación inversa;
- rendimiento y compatibilidad móvil;
- costes, cuotas gratuitas, uso comercial, licencias y atribución;
- gestión de claves y privacidad;
- compatibilidad con Cloudflare y con el despliegue futuro (INF01).

No seleccionar unilateralmente un proveedor de pago, no contratar servicios, no generar credenciales y no usar servidores públicos de teselas o geocodificación al margen de sus políticas.

### 4.9 Registro y edición de la ubicación con mapa

Un mapa interactivo en el paso Ubicación del asistente existente, con:

- marcador desplazable, selección por clic o toque y zoom;
- geolocalización voluntaria y confirmación explícita de la ubicación exacta;
- dirección, distrito, referencia, latitud y longitud.

Reutilizar las capacidades de ubicación existentes, sin duplicar coordenadas ni autoridades geográficas. La ubicación detectada del dispositivo no se guarda sin confirmación.

Mantener una alternativa manual cuando:

- el usuario deniega permisos o la geolocalización no está disponible;
- el proveedor falla o la conexión es lenta;
- la dirección no se resuelve automáticamente.

No inventar direcciones a partir de coordenadas. D-12 bloquea la dirección, el distrito y las coordenadas de un establecimiento publicado. Si esa protección impide una corrección legítima, evaluar un flujo seguro de actualización con revisión administrativa, sin retirar protecciones sin una decisión normativa explícita.

### 4.10 Mapa en la ficha pública

Mostrar la ubicación exacta confirmada, la dirección, el distrito, la referencia, el marcador y la acción «Cómo llegar». Sin coordenadas técnicas innecesarias, sin presentar ubicaciones aproximadas como exactas y sin revelar ubicaciones no autorizadas.

Si el proveedor de mapas cae, se sigue pudiendo consultar el establecimiento, ver las fotografías y la disponibilidad, reservar y procesar pagos de demostración. La dirección textual sigue disponible.

### 4.11 Acción «Cómo llegar»

Abrir una aplicación externa de navegación hacia el establecimiento. Evaluar primero los enlaces de navegación de Google Maps basados en las coordenadas autoritativas; por ejemplo, conceptualmente, `https://www.google.com/maps/dir/?api=1&destination=LATITUD,LONGITUD`, con los parámetros validados y codificados.

- Sin navegación GPS propia.
- Sin contratar una API de rutas solo para abrir enlaces.
- Sin pedir la ubicación del cliente si no es necesaria. Si la quiere usar, el permiso es explícito y la ubicación no se almacena para esta finalidad.

### 4.12 Experiencia pública integrada

Mejorar conjuntamente la ficha pública. Elementos candidatos:

- portada, fotografías y descripción;
- horarios de atención, contacto y WhatsApp;
- dirección, mapa y «Cómo llegar»;
- recursos, disponibilidad, tarifas y acción de reserva.

Priorizar las acciones comerciales principales sin saturar la interfaz. Conservar:

- la identidad visual de UrbanPulse, con la paleta morada y la identidad de Huamanga;
- el diseño adaptable y la accesibilidad;
- las fotografías de Cloudflare R2;
- el formato AM/PM y la moneda PEN;
- la navegación por roles.

## 5. Restricciones heredadas

UX03-GEO01 preserva las garantías de ADM01, ADM01-E, UX02, CF01, CF02, M05 y M08 y las reglas de AGENTS.md §4. Siguen abiertos PC-01–PC-12, RF13, ADR-012 (propuesta) y las tareas abiertas de los changes en `openspec/changes/`. Quedan fuera de UX03-GEO01: INF01, despliegue público, Redis, PostgreSQL, Socket.IO, reservas manuales B6 y Mercado Pago real.
