# dondeesquiamos.com

¿Dónde esquiamos? Qué estación del Pirineo tiene mejor día de esquí los próximos 7 días, pensado para fuera pista: nieve nueva, sol, viento y temperatura en lo alto de cada estación, en una nota de 1 a 5.

Web estática con [Astro](https://astro.build) y Tailwind CSS. La previsión viene de [Open-Meteo](https://open-meteo.com/) (CC BY 4.0). Mismo esquema que [motobrief](https://motobrief.es): nginx sirve la web y hace de caché de la previsión.

**La nota no valora el peligro de aludes.** Cada estación enlaza su boletín oficial (ICGC, Servei Meteorològic d'Andorra, Météo-France) y la web lo dice claramente. No cambiar eso sin pensarlo mucho.

## Cómo está organizado

```
src/lib/estaciones.ts       Estaciones: puntos de previsión (base y cota alta), forfaits, web, boletín de aludes
src/lib/open-meteo.ts       Consulta a Open-Meteo (todas las estaciones en una) y resumen de cada día de 9 a 17 h
src/lib/nota.ts             La nota de 1 a 5 y sus motivos; umbrales en UMBRALES
src/lib/prevision.ts        Valora todas las estaciones y elige el mejor plan
src/lib/vista.ts            HTML de la tabla, el titular y los días (se pinta en el navegador)
src/lib/cargar.ts           Pide /api/nieve
src/lib/fechas.ts           Fechas en hora de Madrid; desde qué día la previsión es orientativa (LEJANO_DESDE)
src/lib/ejemplo.ts          Datos inventados, solo para los tests
src/lib/resenas.ts          Reseñas del día: tipos de nieve, límites y validación (web y API)
src/lib/vista-resenas.ts    HTML de las reseñas y del formulario (se pinta en el navegador)
src/lib/resenas-cliente.ts  Llamadas del navegador a /api/resenas
src/pages/                  Portada (index.astro), una página por estación ([estacion].astro) y la de invitación (/i/<código>)
api/                        API de reseñas (contenedor dondeesquiamos-api): db.ts, server.ts, cli.ts y su Dockerfile
deploy/nginx.conf           nginx de producción: web estática, /api/nieve con caché de 30 min y /api/resenas* hacia la API
Dockerfile                  Imagen: build (con tests) + nginx sin privilegios
tests/                      node --test, con una respuesta real de Open-Meteo en tests/fixtures/
tools/comparar-modelos.py   Modelos de Open-Meteo frente a estaciones de alta montaña de Meteocat (de aquí sale best_match)
tools/umbrales-viento.py    Umbrales de racha prevista para cada racha medida (de aquí salen 45 / 70 / 85 km/h)
CHANGELOG.md                Qué cambia en cada versión
```

- **Otra estación**: una entrada en `src/lib/estaciones.ts` (puntos de la salida del remonte más bajo y la llegada del más alto) y volver a copiar la consulta en `deploy/nginx.conf`: `tests/deploy.test.ts` falla si no coinciden.
- **Cambiar la nota**: `UMBRALES` y `valorar()` en `src/lib/nota.ts`, con sus tests en `tests/nota.test.ts`. Antes, si se puede, medir con las herramientas de `tools/`.
- Nada de atributos `style` ni scripts incrustados en el HTML: la CSP de nginx los bloquea.

## Reseñas del día

Quien está esquiando hoy en una estación cuenta cómo está: nota de 1 a 5 (la misma escala que la
previsión), tipo de nieve y comentario opcional de hasta 280 caracteres.

- **Escriben solo invitados**; leer es público. Invitación = enlace personal `/i/<código>` que se acepta con un botón en hasta 3 navegadores (cookie `__Host-dq_sesion`). Códigos y sesiones solo se guardan como SHA-256, y nginx quita el código de los logs.
- **Una reseña por persona, estación y día**, solo del día de hoy (hora de Madrid, la decide el servidor); se puede corregir o borrar ese día. La web enseña las de los últimos 7 días; se guardan todas para comparar con la nota de la previsión.
- Revocar una invitación cierra sus sesiones y oculta sus reseñas (siguen guardadas).
- Base de datos: `resenas.db` (SQLite) en el volumen del contenedor `dondeesquiamos-api`, solo en una red interna sin Internet. No se guarda IP, navegador ni email.
- Gestión en el servidor: `~/homelab/dondeesquiamos/invitar.sh crear <nombre> | lista | revocar <nº> | resenas | borrar-resena <nº>`.
- En la vista previa, las reseñas se escriben solo desde `http://localhost:18082` (la cookie es Secure); el script crea una invitación de prueba.

## Desarrollo

Sin Node en el servidor: todo en Docker.

```bash
docker run --rm -u 1000:1000 -e HOME=/tmp -e npm_config_cache=/tmp/.npm -e ASTRO_TELEMETRY_DISABLED=1 -v "$PWD":/app -w /app node:24-alpine npm ci
docker run --rm -u 1000:1000 -v "$PWD":/app -w /app node:24-alpine npm test
python3 -I tools/comparar-modelos.py      # descarga datos la primera vez
```

## Licencia de los datos

Previsión de Open-Meteo.com (CC BY 4.0), gratis solo para uso no comercial: sin publicidad ni suscripciones. Observaciones de Meteocat (datos abiertos de la Generalitat) solo en las herramientas de `tools/`. Remontes de OpenStreetMap (ODbL) usados una vez para situar los puntos de previsión.
