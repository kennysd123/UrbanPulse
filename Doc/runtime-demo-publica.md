# Operación local de la DEMO pública

Usar el árbol integrado de `preparar-runtime-despliegue-demo`. El build requiere
`backend/tsconfig.demo-publica.json` y el entrypoint de F04, los dos scripts
operativos de F05 y la salud de F09-A. Ejecutar la verificación integrada desde
la raíz del repositorio, con Docker en modo Linux.

## Imagen y volumen de prueba

La base oficial es `docker.io/library/node:24.22.3-bookworm-slim`, índice
`sha256:873f586f3794f52281bd039bf02c048a0be08fde619338f9941bad1eb6b34530`.
El manifiesto `linux/amd64` es
`sha256:e0e989b967dacc279681ed81774b2ce9eeebbb0efb8e0c427573235bebf1eda1`.
El Dockerfile comprueba Node 24.22.3 y npm 11.19.1 durante el build.

```sh
docker build -t urbanpulse-demo:local .
docker run --rm --entrypoint node urbanpulse-demo:local --version
docker run --rm --entrypoint npm urbanpulse-demo:local --version
docker run --rm --entrypoint id urbanpulse-demo:local
docker volume create urbanpulse-demo-local
docker run --rm --user 0:0 --mount type=volume,src=urbanpulse-demo-local,dst=/data --entrypoint chown urbanpulse-demo:local 1000:1000 /data
docker run --rm --mount type=volume,src=urbanpulse-demo-local,dst=/data --entrypoint /bin/sh urbanpulse-demo:local -ec 'test -w /data'
```

Usar un nombre de volumen nuevo en cada ensayo que requiera una base vacía.
El contenedor temporal de permisos solo ajusta el directorio montado. Ejecutar
el provisionamiento sintético de F05 con UID/GID 1000, con el mismo volumen y
`URBANPULSE_SQLITE_PATH=/data/urbanpulse.sqlite`. Las herramientas de operador
están en `/app/backend/scripts/`. F05 entrega su interfaz de provisionamiento,
respaldo y restauración para incorporarla al procedimiento integrado.

## Arranque y comprobaciones

```sh
docker run -d --name urbanpulse-demo-local --stop-timeout 20 --mount type=volume,src=urbanpulse-demo-local,dst=/data -p 127.0.0.1:8080:8080 urbanpulse-demo:local
docker inspect --format '{{.State.Health.Status}}' urbanpulse-demo-local
curl --fail http://127.0.0.1:8080/healthz
curl --fail http://127.0.0.1:8080/
curl --fail http://127.0.0.1:8080/api/v1/establecimientos
docker logs urbanpulse-demo-local
```

Esperar un estado saludable y verificar el catálogo sintético, la recarga web,
las negativas de la superficie pública y los logs saneados. Antes de recrear el
contenedor de prueba, parar y retirar el contenedor con
`docker stop urbanpulse-demo-local` y `docker rm urbanpulse-demo-local`.
Repetir el mismo `docker run` y consultar los mismos registros sin volver a
sembrar. Probar por separado el fallo de arranque cuando falta el volumen.

Guardar el respaldo verificado de F05 en un destino separado del volumen. Probar
la restauración en otro volumen con el servicio original parado o aislado.
Verificar integridad, identidad DEMO, versión 5 y lecturas antes de usar una
restauración. Conservar la imagen anterior junto al respaldo previo a cualquier
actualización autorizada. Reutilizar el volumen activo al revertir únicamente si
la compatibilidad está demostrada.

## Candidato Fly.io

El proxy termina HTTPS y entrega tráfico al puerto HTTP 8080. La sonda usa
`GET /healthz` con intervalo de 15 s, timeout de 2 s y gracia de 30 s. Fly envía
SIGTERM y configura una ventana de terminación de 20 s. El volumen se monta en
`/data` con el nombre lógico `urbanpulse_demo_data`. Provisionar y comprobar
permisos con el volumen adjunto. La Machine temporal de `release_command`
carece de ese montaje.

El objetivo de una Machine se controla al autorizar la publicación. La opción
`--ha=false` de `fly deploy` evita crear una Machine de reserva en el primer
despliegue. Comprobar la cantidad efectiva y el montaje antes de abrir tráfico.
Nombre de aplicación y región quedan para esa fase. Una instancia y un volumen
implican posibles interrupciones durante actualizaciones o fallos del host.

[Configuración de Fly.io](https://fly.io/docs/reference/configuration/) ·
[CLI de Fly.io](https://fly.io/docs/flyctl/deploy/) ·
[Fly Volumes](https://fly.io/docs/volumes/overview/)
