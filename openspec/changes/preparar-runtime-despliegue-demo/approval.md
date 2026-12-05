# Revisión y aprobación

## R1 · 04/12/2026 · America/Lima

- Estado de esta revisión — **Propose preparado para revisión humana. Apply pendiente**.
- Mandato — `URBANPULSE — DEVOPS-F04 — RUNTIME-PROPOSE-COORDINATION-01`. El responsable aprobó el plan paralelo, la base y la creación del worktree F04, y autorizó preparar Propose y consolidar aportes.
- Alcance de R1 — [propuesta](proposal.md), [diseño y mandato de Apply paralelo](design.md), [delta](specs/runtime-despliegue-demo-publica/spec.md), [tareas y matriz única](tasks.md) y [manifiesto](manifest.sha256). Los aportes F03, F05 y F09-A están incorporados como diseño. Las decisiones propias de R1 se someten a revisión.
- Anclaje — commit `b601d583a3c3660a92c5cec5565c08bcd7195bae`, árbol `8422c34cd75dd93479a4d29290e4f3d65766d2f7`. Rama de coordinación `codex/devops-f04`.
- Aprobación de R1, SHA-256 del manifiesto, responsable y autorización de Apply — pendientes. La aprobación humana debe identificar la revisión exacta y su manifiesto. El manifiesto R1 incluye este registro en su estado presentado y excluye su propio archivo. Un registro posterior conserva la identificación del R1 presentado y emite un manifiesto actualizado para el nuevo estado del expediente.
- Estado de ejecución — 0 tareas de Apply. Sin staging, commit, Sync, Archive, merge, push, despliegue ni ZIP.


## Aprobación humana de R1 · 04/12/2026 · America/Lima

- URBANPULSE — DEVOPS-F04 — RUNTIME-APPLY-UNBLOCK-01 ratifica íntegramente R1 y autoriza Apply. SHA-256 del manifiesto histórico aprobado: 68901121990e04fec18ac4f9afe18bb2167a34012f0c6395f53cea1681b91ee1. Inventario aprobado: 12 tareas.
- Prevalece R1: timeout HTTP de sonda 2 s, drenaje hasta 5 s, presupuesto SQLite de 250 ms y ventana de terminación de al menos 10 s. Quedan resueltas las diferencias de los mandatos intermedios. El diseño y los requisitos aprobados se conservan íntegros.
- Verificación de entrada acreditada: base, árbol y seis huellas. Tests y Verify integrado siguen pendientes. Se mantienen las autorizaciones independientes para operaciones Git, Sync, Archive y publicación.
- Las seis huellas históricas del expediente presentado se conservan a continuación.

```text
fd52a85b898f916841246205a10004463b24a4fcce7cf288ecb1ffa96aa449e8  .openspec.yaml
7ac4ec809886e60f8b935cde0b6649b5186a0da2af416c1980b6e14b47736077  approval.md
a1b63f7bbedfa1e6ffa2ad5141379102bec1cdba2eb267c706435c6ebc3b6d93  design.md
021c06db0ab758f667f7ee6a0d1df72fd29ca3758b3790ecdc3d56850cc71420  proposal.md
d65e662783c42bfd22ba467961d9b6808155a73aa744fcecdcacaefcd47a7339  specs/runtime-despliegue-demo-publica/spec.md
169eecb10b5776004a9fa7a54ec824a3937fc1ad0a5b91c2c16ddeafe1884e5a  tasks.md
```


## Verify integrado R1 · 05/12/2026 · America/Lima

- Mandato URBANPULSE — DEVOPS-F04 — DOCKER-RECOVERY-AND-VERIFY-01. Las 12 tareas técnicas quedan comprobadas. El cierre humano para Sync y Archive conserva las puertas de SDD.
- La imagen archivada original conserva el SHA-256 4fe54ae3db319cac671380419beb7a30f84321471dbde05eaa4b1ca025880692. Las 13 capas y sus DiffIDs coinciden con sus blobs. La capa Bookworm del DiffID 606229031e76a82c486df00d2565c45a89bb848a4df0fb315d9c4c47b3682530 contiene dash ELF amd64 (125640 bytes), y la capa de Node contiene el ELF amd64 de 126891984 bytes. Ambos ejecutables de la vista local de la imagen original medían 0 bytes. La discrepancia se localiza en la materialización del filesystem local.
- Recuperación sin cambiar Dockerfile, digest base ni payload: se antepusieron dos capas OCI que crean y retiran un marcador. Se conservaron los 13 blobs y DiffIDs originales, así como toda la configuración de ejecución. Imagen cargada y verificada sha256:faecbbd67bef94f007b9bb566f8d088b1e25120c8a577cd12be2684ab11fc60d, configuración sha256:94bc6dcb3c1e9080cbd447aabb80276bd9694759b05f13259df4b617092f599d. Node 24.22.3, npm 11.19.1, linux/amd64 y UID/GID 1000:1000 efectivos.
- Smoke conforme: fallo controlado sin montaje y con volumen vacío o de solo lectura, inicialización explícita, permisos 0700/0600, recarga SPA, catálogo/ficha/agenda, rutas excluidas y cuatro GET en OpenAPI por CLI. Estado SQLite v5 e identidad preservados al recrear y restaurar otro volumen. Respaldo y restauración en 9,92 s, con cero filas de prueba perdidas. Salud 200–503–200 bajo bloqueo real (221 ms HTTP en 503), logs saneados, SIGTERM y SIGINT con cierres únicos y drenaje observado de hasta 1 ms.
- Regresión definitiva: 1814/1814, cero fallos y cero omisiones, Ubuntu-24.04, Node 24.22.3/npm 11.19.1, concurrencia de archivos 1, fixtures SQLite en tmpfs e inventario histórico compilado exacto. La corrida anterior conserva 1809/1814: cuatro resultados de contención/timeout IPC históricos y un error por omisión de Doc en el arnés. La comprobación de casos afectados pasó 29/29. Se reutilizan 5/5 de runtime, 9/9 de F05, verificación de frontend en Chrome, límites y huella CF01/M04. SEC01 y M08 se preservaron.
- El manifiesto administrativo actualiza tareas y este registro. El manifiesto de ejecución se calcula sobre los blobs del índice. Las seis huellas históricas aprobadas de R1 permanecen en este historial.
