# Registro de decisión y revisión — M01 PASSWORD-POLICY-R2

- El responsable decidió admitir 8–128 puntos de código Unicode en el piloto controlado. La decisión debe revisarse antes de la apertura pública, especialmente mientras no exista MFA. PC-11 permanece abierto.
- La propuesta se formaliza sobre `7cac2b73014c4017da87e24c376cc32f515619e6` en `integration/sprint03-m01-m02-r1`. Integra los dos deltas de M01 en un solo change. El merge R1 mantiene 15–128.
- Apply, Tests y Verify autorizados expresamente en el dictamen M01-PASSWORD-POLICY — APPLY-R2 tras comprobar la correspondencia del expediente y sus huellas. Staging, commit, Sync, Archive y publicación conservan sus puertas separadas. Los expedientes archivados R1 quedan preservados.


## Evidencia Apply R2

- Rama `codex/sprint03-m01-password-policy-r2` sobre `7cac2b73014c4017da87e24c376cc32f515619e6`. Los ocho archivos de Propose se cotejaron byte a byte. El manifiesto de entrada preservado tiene SHA-256 `ea6fc5eb6aa7d172442e451297b7182e4fb8b0276cac843d93e0b743b808dcf7`. El manifiesto de este expediente refleja la revisión tras Apply.
- 7/7 tareas técnicas completas. Node 24.22.3, npm 11.19.1, compilación backend, typecheck y build frontend conformes. Fronteras 53 archivos, 0 violaciones y 0 ciclos. Pruebas dirigidas Node 10 aprobadas, 0 fallidas y 0 omitidas. OpenSpec strict global 34/34. check-sdd y comprobación Git conformes.
- El smoke HTTPS verificó alta e inicio real con 8 y 128 puntos de código, rechazo de 7 y 129 en HTTP, CLI y formularios, concordancia de ambos roles CLI y conservación de entrada suplementaria de 512 bytes y U+FEFF inicial. Los formularios bloquearon envíos inválidos y confirmación discordante sin truncar. Swagger mostró los límites.
- Una credencial y una sesión emitidas por el binario R1 funcionaron en R2 sobre la misma SQLite v2. La comparación de credencial, sesión y versión de esquema antes y después de consultar la sesión salió idéntica. El listado propio M02 siguió autorizando al propietario con la cookie de M01. Autorregistro deshabilitado por defecto.
- OpenAPI HTTPS con registro habilitado SHA-256 `2641f18f6f90df17584bb343e5939fc11610b745ab363a709ab337cc2d230702`. Con registro deshabilitado SHA-256 `cb4b86332ed5898d59cb4920eecf8d6dbf8b028a2714737e0fb514ab90df2abd`. Captura saneada del texto de ayuda SHA-256 `50b97acf6f492d3cbd1854c74599b89a5ab066832bd855391284edb0b0d3fbdd`.
- La revisión focalizada de Antigravity se acredita en el dictamen de cierre de este expediente.


## Dictamen FINAL-STAGING-R2

- El responsable aceptó Apply, Tests y Verify y autorizó staging selectivo de 17 archivos. Se reutilizaron las 10 pruebas aprobadas, 0 fallidas y 0 omitidas, y se conservaron las 7/7 tareas técnicas.
- El OpenAPI de R2 sin autorregistro se cotejó semánticamente con la captura aceptada de M02 R1. Los únicos cambios son el mínimo y la descripción de `Credenciales.contrasena`. La captura con autorregistro conserva las mismas nueve operaciones M02 y sus esquemas. Ambas capturas y el handoff permanecen en el contexto local.
- El dictamen de cierre posterior acredita el resultado conforme de la revisión focalizada frontend.
- El expediente de Apply previo a FINAL-STAGING quedó preservado por separado. SHA-256 de su manifiesto `e21c47dca6e407f0f04a67df633675597bb9a65700bc04db4048076e2a97fe88`. El manifiesto junto a esta acta corresponde a la revisión preparada para staging.
- El dictamen de cierre posterior autoriza commit técnico, Sync de ambas specs, Archive e integración fast-forward local.

## Aceptación contractual y autorización de cierre

- Antigravity emitió **CONFORME / COMPATIBLE**, según el dictamen FORMAL-CLOSURE-INTEGRATION-R2 comunicado por el responsable. Revisó el handoff (SHA-256 `c4fd6c1330d546c9f68f96bbcbe177e063a2f85e341bd11a272793eaa4e1828d`), la captura saneada, los dos OpenAPI y los tres archivos del frontend modificados.
- Confirmó conteo por puntos de código, rechazo de sustitutos aislados, validación compartida, ausencia de límites HTML incompatibles, confirmación exacta y texto de ayuda. También confirmó la preservación de AuthProvider, useUserSession, Retry-After y recursos visuales, y compatibilidad OpenAPI y de las nueve operaciones M02. No reportó observaciones materiales.
- Ambas huellas OpenAPI del dictamen se cotejaron con las capturas locales. El responsable autorizó el cierre documental y la integración local por fast-forward.
- Candidato inicial tree `78f06fd49a933660f331479133204da8b686b84d`, manifiesto staged SHA-256 `92cc9495d1a9285e7800f22cbd489a596d5b46d5f86b502603c51ffc8333bbe8` y manifiesto documental SHA-256 `467bf89f842dd7368715b325bb909cfb0008ee92e002e465fd73deaf9def39dd`, preservados en el contexto local.
