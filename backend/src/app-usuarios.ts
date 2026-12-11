/**
 * Adaptador histórico (obsoleto): el punto de entrada oficial del backend es `main.ts` y la composición, `app.ts`.
 *
 * Se conserva para que las pruebas, la documentación y los comandos anteriores que ejecutan
 * `dist/<salida>/src/app-usuarios.js` (servidor o `--aprovisionar`) sigan funcionando con las mismas variables.
 * No contiene composición propia: delegar aquí evita duplicar el montaje de módulos.
 */
import "./main.js";
