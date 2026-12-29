# CineLatino Collections

Complemento de catálogos para Stremio centrado en películas, series, sagas y cine peruano.

## Funciones iniciales

- Películas populares, estrenos, próximas y mejor valoradas.
- Series populares, en emisión, mejor valoradas y anime.
- Catálogos por género.
- Colecciones/sagas reconocidas por TMDB.
- Cine peruano por popularidad, año y género.
- Fichas de metadatos y enlaces de tráiler de YouTube cuando TMDB los proporciona.
- Configuración por usuario: cada persona introduce su propia clave API de TMDB y, opcionalmente, MDBList.

## Configuración

1. Crea una cuenta en TMDB y solicita una API Key v3 desde la configuración de desarrollador.
2. Instala el complemento en Stremio.
3. Introduce la clave en la pantalla de configuración del complemento.
4. Opcionalmente añade una clave de MDBList cuando se implemente su integración completa.

No publiques claves API en este repositorio ni en capturas de pantalla.

## Desarrollo local

Requiere Node.js 20 o superior.

```bash
npm install
npm start
```

El servidor usa el puerto indicado por `PORT` (7000 por defecto).

## Despliegue

Se puede desplegar como servicio Node persistente en Render, Railway u otro host compatible. Configura el comando de inicio `npm start` y un puerto HTTP proporcionado por el host.

## Limitaciones conocidas de esta primera versión

- El orden de las sagas utiliza la fecha de estreno de cada película; no equivale necesariamente al orden cronológico interno de la historia.
- TMDB identifica el idioma del vídeo mediante códigos generales como `es`; no siempre permite distinguir español latino de castellano.
- La clave MDBList se reserva en la configuración, pero la integración con sus puntuaciones todavía no está implementada.
- Los catálogos y metadatos no proporcionan reproducción de películas ni series.

## Licencia

MIT
