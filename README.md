# AnimeTok AI

Aplicación web para explorar anime con AniList y crear guiones cortos para TikTok. Incluye gancho, narración, plan visual, cierre, caption, hashtags, palabras clave y una sugerencia editorial de publicación. Se puede instalar desde el navegador del móvil.

## Stack
- Frontend: React 18, Vite, TypeScript, Tailwind CSS 4, React Router, Motion.
- UI: Tailwind CSS, iconos de `react-icons` y tipografías Barlow Condensed e Instrument Sans servidas por la aplicación. Los componentes reutilizables viven en `frontend/src/components`.
- Backend: Node.js, Express, TypeScript, Zod, Helmet, rate limiting.
- Anime y tendencias: AniList GraphQL (API pública, sin clave).
- IA: Google Gemini (`@google/genai`) con respaldo automático en NVIDIA Build (Nemotron y Gemma 4), SenseNova, modelos gratuitos de OpenRouter y Lu Labs.
- Biblioteca de guiones local, vinculada a la cuenta en el navegador.

## Requisitos
- Node.js 24 LTS
- Al menos una clave de Google AI Studio, NVIDIA Build, SenseNova, OpenRouter o Lu Labs.

## Inicio rápido
1. Ejecuta `npm ci`.
2. Copia `backend/.env.example` a `backend/.env` y configura al menos una clave de IA. Se prueban los servicios configurados según el orden de **Ajustes → Prioridad de IA**.
3. Crea tu usuario y contraseña con `npm run set-password -w backend`. La contraseña se guarda como hash en `backend/.env`.
4. Si tienes Redis REST de Upstash para compartir límites, configura `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN` juntos.
5. Ejecuta `npm run dev`.
6. Frontend: http://localhost:5173 · API: http://localhost:4000/api/health

Tras cambiar `backend/.env`, reinicia `npm run dev` (el modo watch no vuelve a leer el `.env`).

Para verificar cambios, ejecuta `npm run typecheck`, `npm test` y `npm run build`. El flujo de CI ejecuta los mismos pasos con Node 24.

## Generador y biblioteca

Elige un anime, escribe qué quieres contar, selecciona el permiso de spoilers e indica una longitud de 100 a 3000 caracteres. El contador mide el cuerpo de la narración con espacios internos y signos. Normaliza el texto a Unicode NFC y cuenta unidades UTF-16, por lo que algunos emojis cuentan como dos. El gancho y el cierre tienen su propio espacio.

Si el ajuste automático queda corto o largo, el guion se conserva. Puedes editarlo, usar **Ajustar al objetivo** sobre el mismo texto o guardarlo como borrador. Activar el modo exacto bloquea la exportación de la narración hasta alcanzar el objetivo. El archivo de texto incluye el plan visual, caption, hashtags, palabras clave y fuentes disponibles.

**Mis guiones** guarda el resultado y sus parámetros para la cuenta activa en este navegador. Puedes volver a abrirlo después de recargar o descargarlo desde la Biblioteca. Los datos son locales a ese navegador y dispositivo. Descarga los guiones que quieras conservar fuera de él.

## Interfaz y portadas
El Inicio usa una portada vertical para móvil y un banner de AniList en pantallas grandes. El catálogo presenta las carátulas con las acciones para abrir la ficha o ampliar la imagen. El editor aprovecha dos columnas cuando hay espacio y desplaza la vista al guion en pantallas estrechas. Las pantallas comparten la navegación, el símbolo de marca y los estados de acción y selección. Consulta [el sistema de diseño](DESIGN.md) para reutilizar esos criterios.

La lupa de las tarjetas y del selector de anime abre la portada sin seleccionar el anime. También puedes tocar la portada del anime elegido en la ficha, el generador o Escenas. El visor muestra la imagen completa de AniList (`extraLarge`, con respaldo en `large`), permite ampliar y desplazar, abrir el original, cerrar con Escape y volver al control de origen con el teclado. Una imagen ausente o que no carga muestra un estado de error con reintento.

El selector de apariencia está en la barra de navegación, el acceso y **Ajustes → Apariencia**. Permite claro, oscuro o automático según el dispositivo; guarda la preferencia local, la sincroniza entre pestañas y aplica el tema antes de pintar la pantalla.

## LiveChart como fuente complementaria
En la ficha del catálogo, pulsa **Cargar LiveChart** para consultar datos y visuales promocionales. No necesita clave adicional. El backend busca candidatos en la página pública y consulta GraphQL con los campos actuales; solo asocia una ficha si coincide su enlace de AniList o MyAnimeList con el anime seleccionado. Las imágenes se obtienen de la galería pública, conservando su etiqueta y aviso de autoría. La ficha de AniList funciona aunque LiveChart falle o cambie su esquema.

Los datos se guardan en caché hasta seis horas y se limita cada galería a 48 imágenes de la página consultada. Una galería temporalmente inaccesible conserva los metadatos y la portada; los fallos se vuelven a consultar después de un minuto. El botón de descarga usa un endpoint autenticado que solo acepta imágenes de la ficha verificada en `u.livechart.me`, sin URLs arbitrarias ni redirecciones, con un máximo de 4 MB por archivo para el despliegue serverless. El visor también permite abrir el archivo en su fuente.

Esta integración no oficial parte de [livechart.me-api](https://github.com/Metro420yt/livechart.me-api) y puede requerir mantenimiento si LiveChart cambia su web o API. Pruebas del adaptador: `npm test -w backend`.

## Despliegue en Netlify
El repositorio incluye `netlify.toml`: el frontend se publica como sitio estático y todo el backend Express corre como una Netlify Function (`netlify/functions/api.ts`) en `/api/*`, en el mismo dominio.

1. Netlify → **Add new project → Import an existing project → GitHub** y elige este repositorio. La configuración de build se lee de `netlify.toml`.
2. En **Site configuration → Environment variables** añade `APP_USER`, `APP_PASSWORD_HASH` y `AUTH_SECRET` (los imprime `npm run set-password -w backend`) y las claves de los proveedores elegidos: `GEMINI_API_KEY`, `NVIDIA_API_KEY`, `NVIDIA_GEMMA_API_KEY`, `SENSENOVA_API_KEY`, `OPENROUTER_API_KEY` y/o `LU_LABS_API_KEY` (y el resto de variables de `backend/.env.example` si quieres cambiar sus valores). No definas `VITE_API_URL`.
3. Configura `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN` con alcance de Functions para compartir los contadores y la concurrencia entre instancias.
4. Despliega. Comprueba `https://TU-SITIO.netlify.app/api/health`. Con sesión iniciada, `usageLimits` muestra el modo configurado. Comprueba Node 24 en el build y en la configuración de Functions del sitio.

La generación y el ajuste comparten un presupuesto máximo de 50 segundos por solicitud, incluidas las consultas de contexto. Las Functions síncronas de Netlify tienen un límite de 60 segundos. [Configuración de Netlify Functions](https://docs.netlify.com/build/functions/configuration/)

## Variables
- `GEMINI_API_KEY` / `NVIDIA_API_KEY` / `NVIDIA_GEMMA_API_KEY` / `SENSENOVA_API_KEY` / `OPENROUTER_API_KEY` / `LU_LABS_API_KEY`: nunca deben incluirse en el frontend ni en variables `VITE_`.
- `GEMINI_MODEL` y `GEMINI_FALLBACK_MODELS`: modelos de Gemini en orden de preferencia.
- `NVIDIA_MODEL`: modelo de NVIDIA Build (por defecto `nvidia/nemotron-3.5-bolt-e4b`), después de Gemini. Usa JSON sin streaming y sin razonamiento para reducir la latencia.
- `NVIDIA_GEMMA_MODEL`: modelo de Gemma en NVIDIA Build (por defecto `google/gemma-4-31b-it`). Usa su propia clave `NVIDIA_GEMMA_API_KEY` y se prueba después de Nemotron, incluso si es el único proveedor configurado.
- `OPENROUTER_MODELS`: modelos de OpenRouter que se prueban si fallan Gemini y NVIDIA.
- `LU_LABS_MODEL`: modelo de Lu Labs (por defecto `mistralai/Mistral-Small-3.2-24B-Instruct-2506`). Usa `LU_LABS_API_KEY` y el endpoint `https://lu-labs.ai/api/inference/v1/chat/completions`, sin streaming. La API consume créditos incluso con modelos Flash; por defecto queda al final de la cadena. Catálogo y condiciones: https://lu-labs.ai/docs/api.
- `AI_TOTAL_TIMEOUT_MS` (50000): presupuesto de la solicitud completa de generación o ajuste, de 5000 a 50000 ms. Incluye el contexto y todos los intentos.
- `AI_REQUEST_LIMIT` (20): solicitudes de generación o ajuste por cuenta cada 15 minutos. Una cuenta puede tener una solicitud de guion en curso.
- `UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`: comparten los límites de API, login y generación, y el control de concurrencia. Sin estas variables funcionan en memoria por instancia. Si el almacén compartido está configurado y falla, el login y la generación devuelven un error temporal. [Redis REST de Upstash](https://upstash.com/docs/redis/features/restapi)
- `AI_PROVIDER_ORDER`: orden de prioridad por defecto (`gemini,nemotron,sensenova,gemma,openrouter,lulabs`). Desde **Ajustes → Prioridad de IA** se puede reordenar por dispositivo; los servicios no listados se añaden al final como respaldo.
- `AI_PROVIDER_TIMEOUT_MS` (25 s): tiempo máximo por servicio, sumando sus modelos, antes de pasar al siguiente.
- `AI_COOLDOWN_MS` (3 min): si un servicio está saturado (429/503) o no responde, queda en pausa y pasa al final de la cola. Ajustes muestra qué servicios están en pausa.
- `GEMINI_TIMEOUT_MS`: tiempo máximo por intento antes de pasar al siguiente modelo.
- `CLIENT_ORIGIN`: origen exacto del frontend en producción.

## Login
La app es privada para un solo usuario. Toda la API, salvo `/api/health` y `/api/auth/*`, exige sesión. La contraseña se guarda como hash scrypt, la sesión usa una cookie HttpOnly firmada (30 días) y el login admite 10 intentos fallidos cada 15 minutos por IP. Un hash ausente o inválido deja el acceso deshabilitado.

## Buscador de escenas
Pestaña **Escenas → Material**: escribe las escenas que te pide tu guion (una por línea), carga el plan visual de un guion guardado o pulsa **Buscar material** en el plan visual del generador. Para cada escena, el backend:

1. Busca capturas en la wiki de Fandom de la serie (API pública de MediaWiki, sin clave). Una IA traduce la escena a búsquedas cortas en inglés; si no responde, se usa el texto tal cual.
2. Si la clave de Gemini tiene cuota de **búsqueda de Google**, añade páginas de la web y extrae sus imágenes. Sin cuota, esa fuente se pausa una hora y se sigue con las demás.
3. Añade visuales de LiveChart como último recurso y descarta imágenes verticales, pequeñas o repetidas.
4. Comprueba cada imagen con la visión de Gemini (respaldo: un modelo de visión de `OPENROUTER_MODELS`) y la puntúa de 0 a 10.

Eliges una imagen por escena y descargas un ZIP con `01-…jpg`, `02-…jpg` y `Fuentes.md`, listo para tu skill de vídeo. Cada búsqueda tarda entre 20 y 50 segundos y gasta una o dos llamadas de texto y una de visión; el límite es de 40 búsquedas por hora. Las imágenes se sirven por un proxy que solo acepta URLs firmadas por el servidor y bloquea direcciones internas.

Pestaña **Escenas**: clips de Sakugabooru por anime y tipo de escena (peleas, efectos, llanto…), miniaturas reales de cada episodio con el minuto exacto y clip vía [trace.moe](https://trace.moe), escenas de personajes en Dailymotion (API pública, sin clave ni tarjeta) e identificación de capturas. Dailymotion solo deja incrustar vídeos con un reproductor propio: sin `DAILYMOTION_PLAYER_ID` (cuenta gratuita de Dailymotion Studio) cada clip se abre en Dailymotion. Con `YOUTUBE_API_KEY` se usa YouTube y, si falla o agota la cuota, Dailymotion. trace.moe se llama desde el navegador (100 búsquedas gratis al mes por IP).

## Endpoints
- `GET /api/health`
- `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me`
- `GET /api/news?lang=es|en|all&q=` (Crunchyroll Noticias, Ramen Para Dos, Anime News Network, MyAnimeList)
- `GET /api/anime/genres`
- `GET /api/anime/:id/news`
- `GET /api/scenes/sakuga?animeId=&type=&page=` (clips de Sakugabooru por anime y tipo de escena)
- `GET /api/scenes/episodes?animeId=` (miniaturas de episodios y tráiler, de AniList)
- `GET /api/scenes/videos?anime=&character=` (clips de un personaje: Dailymotion, o YouTube si hay `YOUTUBE_API_KEY`)
- `POST /api/scenes/stills` (`{ animeId, description, exclude? }`: fotogramas verificados para una escena)
- `GET /api/scenes/stills/image?t=` (proxy de imágenes firmadas)
- `GET /api/anime/search?q=&genre=&year=&season=&format=&status=&sort=&page=` (el texto es opcional)
- `GET /api/anime/trending`
- `GET /api/anime/:id`
- `GET /api/anime/:id/trends`
- `POST /api/scripts/generate`
- `POST /api/scripts/adjust` ajusta una narración existente. Las dos rutas devuelven el borrador y su conteo. Cuando se solicita longitud exacta y queda pendiente, responden HTTP 422 con el código `NARRATION_LENGTH_UNMATCHED` y conservan el borrador en la respuesta.

## Estado del proyecto
Incluye catálogo y tendencias de AniList, fichas y visuales de LiveChart, buscador de escenas, noticias con enlaces a sus fuentes, generación de guiones y biblioteca local. Las opciones de tipo de contenido y tono se pueden indicar en el encargo del generador. Si los feeds fallan, Noticias indica la última consulta y muestra la antigüedad de la copia guardada cuando está disponible.

TikTok no ofrece una API pública gratuita de tendencias: las señales de tendencia vienen de AniList y el panel enlaza al TikTok Creative Center para revisar hashtags manualmente.

## Producción: antes de publicar
Antes de desplegar:
- Configura HTTPS, secretos del proveedor y `CLIENT_ORIGIN`.
- Configura Redis REST compartido y revisa la cuota por cuenta antes de habilitar proveedores que consumen créditos.
- Comprueba el login y una generación en un despliegue de prueba. Los logs de `script_request` registran duración, fase, intentos por proveedor y resultado.
- Si necesitas sincronizar guiones entre dispositivos, prepara almacenamiento con autorización por cuenta. El esquema de Prisma se conserva como referencia y los paquetes se incorporarían con esa implementación.
- Revisa las condiciones de uso, atribución, caché y límites de cada fuente externa.
- No uses imágenes o fragmentos de anime sin los derechos necesarios.

## Datos
AniList es un catálogo externo, no una garantía de que exista literalmente todo anime publicado. La ficha muestra únicamente campos disponibles en la API. Los resultados pueden cambiar y no deben tratarse como una fuente oficial de derechos o disponibilidad de streaming.
