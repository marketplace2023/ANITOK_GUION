---
name: AnimeTok AI
description: "Del descubrimiento de anime al guion de TikTok."
colors:
  ink: "#151210"
  ink-light: "#f8f3eb"
  panel: "#201b18"
  panel-light: "#fffbf5"
  panel-2: "#2b241f"
  panel-2-light: "#f1e7db"
  line: "#3f332c"
  line-light: "#e0d2c4"
  line-strong: "#80695a"
  line-strong-light: "#a08777"
  foreground: "#fff3ea"
  foreground-light: "#251b16"
  muted: "#cdbdb1"
  muted-light: "#665348"
  subtle: "#b7a294"
  subtle-light: "#745e50"
  accent: "#ffad85"
  accent-light: "#a93821"
  accent-soft: "#ffbda2"
  accent-soft-light: "#97331f"
  accent-deep: "#44281f"
  accent-deep-light: "#f6ded4"
  on-accent: "#31170d"
  on-accent-light: "#fff7ee"
  overlay: "#17110e"
  cinema-accent: "#ffad85"
  media-white: "#ffffff"
  mint: "#91d1ac"
  mint-light: "#2a7246"
  amber: "#f3cc7e"
  amber-light: "#7b4e15"
  success: "#a1d9b5"
  success-light: "#24623b"
  success-surface: "#213728"
  success-surface-light: "#e5f1e5"
  warning: "#fbd590"
  warning-light: "#744416"
  warning-surface: "#3c2d1d"
  warning-surface-light: "#fbebd3"
  warning-line: "#765632"
  warning-line-light: "#d0af7e"
  danger: "#ffb4c0"
  danger-light: "#a02649"
  danger-surface: "#321c28"
  danger-surface-light: "#fff0f3"
  danger-line: "#743b49"
  danger-line-light: "#e8b7c4"
typography:
  display:
    fontFamily: '"Barlow Condensed", "Arial Narrow", ui-sans-serif, system-ui, sans-serif'
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 0.98
  headline:
    fontFamily: '"Barlow Condensed", "Arial Narrow", ui-sans-serif, system-ui, sans-serif'
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1
  title:
    fontFamily: '"Barlow Condensed", "Arial Narrow", ui-sans-serif, system-ui, sans-serif'
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1
  body:
    fontFamily: '"Instrument Sans Variable", ui-sans-serif, system-ui, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: '"Instrument Sans Variable", ui-sans-serif, system-ui, sans-serif'
    fontSize: "0.875rem"
    fontWeight: 600
    lineHeight: "1.25rem"
  metadata:
    fontFamily: '"Instrument Sans Variable", ui-sans-serif, system-ui, sans-serif'
    fontSize: "0.75rem"
    fontWeight: 400
    lineHeight: "1rem"
rounded:
  lg: "0.5rem"
  xl: "0.75rem"
  2xl: "1rem"
  dialog: "1.25rem"
spacing:
  "2": "0.5rem"
  "3": "0.75rem"
  "4": "1rem"
  "5": "1.25rem"
  "6": "1.5rem"
  "8": "2rem"
  "10": "2.5rem"
  "11": "2.75rem"
  "12": "3rem"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.on-accent}"
    typography: "{typography.label}"
    rounded: "{rounded.xl}"
    padding: "0.625rem 1rem"
  button-secondary:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.foreground}"
    typography: "{typography.label}"
    rounded: "{rounded.xl}"
    padding: "0.625rem 1rem"
  button-cover-primary:
    backgroundColor: "{colors.cinema-accent}"
    textColor: "{colors.overlay}"
    typography: "{typography.label}"
    rounded: "{rounded.xl}"
  button-cover-secondary:
    backgroundColor: "rgb(23 17 14 / 0.8)"
    textColor: "{colors.media-white}"
    typography: "{typography.label}"
    rounded: "{rounded.xl}"
  search-input:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.foreground}"
    rounded: "{rounded.xl}"
    padding: "0 0.75rem 0 2.5rem"
    height: "{spacing.12}"
  filter-chip:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.muted}"
    rounded: "{rounded.lg}"
    padding: "0 0.75rem"
  filter-chip-selected:
    backgroundColor: "{colors.accent-deep}"
    textColor: "{colors.accent-soft}"
  nav-item-active:
    backgroundColor: "{colors.accent-deep}"
    textColor: "{colors.accent-soft}"
    typography: "{typography.label}"
    rounded: "{rounded.lg}"
    height: "{spacing.11}"
  anime-card:
    backgroundColor: "{colors.panel-2}"
    rounded: "{rounded.xl}"
  cover-tool:
    textColor: "{colors.accent-soft}"
    rounded: "{rounded.xl}"
    size: "{spacing.11}"
  brand-mark:
    size: "2.5rem"
---

# Design System: AnimeTok AI

## Overview

**Creative North Star: "Del fotograma al guion"**

La identidad empieza en el arte de cada serie. El Inicio abre con una portada de anime, el catálogo usa las carátulas como referencia visual y la serie elegida acompaña el encargo en el generador.

Barlow Condensed y la marca de fotograma con un símbolo de reproducción mantienen ese carácter en la navegación, el acceso y la biblioteca. En el editor, Instrument Sans y las superficies mates dan espacio a la narración.

**Key Characteristics:**

- Arte de la obra en las pantallas de descubrimiento.
- Titulares condensados y texto de interfaz legible.
- Superficies cálidas en claro y oscuro, con un acento coral para acciones y selección.

## Colors

El tema oscuro usa una base café casi negra. El claro pasa a papel cálido y cambia el coral por terracota para las acciones.

| Uso | Base (oscuro) | Claro |
| --- | --- | --- |
| Fondo general, panel, superficie tonal | `ink`, `panel`, `panel-2` | `ink-light`, `panel-light`, `panel-2-light` |
| Separadores y borde de controles | `line`, `line-strong` | `line-light`, `line-strong-light` |
| Texto principal, secundario y metadatos | `foreground`, `muted`, `subtle` | `foreground-light`, `muted-light`, `subtle-light` |
| Relleno de acción y su texto | `accent`, `on-accent` | `accent-light`, `on-accent-light` |
| Enlaces, foco y selección | `accent-soft`, `accent-deep` | `accent-soft-light`, `accent-deep-light` |
| Éxito, aviso y error | `success`, `warning`, `danger` | `success-light`, `warning-light`, `danger-light` |

`amber` destaca las puntuaciones y `mint` señala confirmaciones. Los avisos y errores combinan texto con una superficie y un borde propios. Sobre la carátula destacada se mantienen `overlay`, `cinema-accent` y `media-white` en ambos temas. La interfaz ofrece tema claro, oscuro y automático.

**The Action Accent Rule.** Usa `accent` para la acción principal de cada contexto y `accent-deep` con `accent-soft` para la navegación o el filtro seleccionado. En la portada de Inicio el acento lleva a la ficha y «Crear guion» mantiene el anime elegido.

## Typography

Barlow Condensed en 600 y 700 para marca, titulares y secciones. Instrument Sans Variable para párrafos, formularios, botones y metadatos. Ambas familias se cargan desde el proyecto.

- **Serie destacada.** Barlow Condensed 700, 36/48/60 px según viewport, interlineado `.98`.
- **Títulos de página.** Barlow Condensed 700, 36/48 px, interlineado 1. Los títulos de sección del Inicio usan 30/36 px.
- **Subsecciones del guion.** Barlow Condensed 600, 24 px, interlineado 1.
- **Lectura y controles.** Instrument Sans en 14 px para cuerpo y botones, con 16 px en la entradilla amplia y 12 px para metadatos. La narración editable usa 15 px con interlineado relajado. Usa cifras tabulares para puntuaciones y recuentos de caracteres.

## Layout

El contenedor principal alcanza 1440 px. Sus márgenes interiores horizontales son 16, 24, 32 y 40 px según el ancho. Los grupos emplean separaciones de 8–12 px, las secciones de 20–36 px. El ancho mínimo del documento es 320 px.

| Ancho | Cambios |
| --- | --- |
| Menos de 640 px | Portada vertical recortada por encima del texto, tendencias en carrusel y catálogo en dos columnas. Los filtros se desplazan horizontalmente. |
| Desde 640 px (`sm`) | Banner de Inicio cuando AniList lo ofrece, cuatro columnas en tendencias y tres en catálogo. Los chips de género pueden saltar de línea. |
| Desde 768 px (`md`) | Cuatro columnas en catálogo. |
| Desde 1024 px (`lg`) | La navegación móvil cede el paso a una barra lateral fija de 224 px. |
| Desde 1280 px (`xl`) | Barra lateral de 256 px, seis columnas en tendencias, cinco en catálogo y generador con encargo y resultado en paralelo cuando hay salida. |
| Desde 1536 px (`2xl`) | Margen interior horizontal de 40 px y hasta tres columnas de noticias en Inicio. |

Por debajo de `lg`, la cabecera fija al desplazarse mide 56 px y contiene tema, biblioteca y configuración. La barra inferior fija mide 64 px, respeta el área segura y ofrece cinco destinos. El generador sin resultado centra la columna del encargo en un máximo de 576 px.

## Elevation & Depth

El fondo `ink`, los paneles `panel` y las zonas `panel-2` dan profundidad por cambio de tono. Usa `line` para separar secciones y `line-strong` para identificar controles. En Inicio, un degradado de `overlay` sobre el arte sostiene la lectura del título y de las acciones. Pasa de vertical a horizontal desde 640 px.

El visor aplica `0 24px 100px rgb(3 5 12 / .65)` al panel y oscurece la página con `rgb(5 7 13 / .88)` y desenfoque de 12 px. Los enlaces y botones tienen una duración base de 180 ms. La portada de una tarjeta puede crecer hasta `1.035` en 300 ms al pasar el puntero. La preferencia de movimiento reducido recorta las transiciones y animaciones.

## Shapes

Usa esquinas de 8 px en chips y navegación, 12 px en campos, botones y carátulas, y 16 px en paneles y en la portada destacada. Los recortes de imagen siguen el radio del contenedor. El visor redondea a 20 px en escritorio y 16 px por debajo de 640 px. La marca reúne cuatro esquinas de encuadre y un triángulo de reproducción en un SVG reutilizado por el icono de la app.

## Components

- **Botones.** La variante principal presenta una acción como «Buscar» o «Generar guion». La secundaria usa `panel`, texto principal y un borde `line-strong` para acciones como «Abrir guion». Ambas tienen un mínimo de 44 px, con relleno de 10 × 16 px. Al pasar el puntero, el acento baja al 90 % y la secundaria pasa a `panel-2`. Los botones deshabilitados quedan al 50 %.
- **Acciones sobre arte.** «Ver ficha» lleva texto oscuro sobre `cinema-accent`. «Crear guion» conserva texto blanco, borde blanco translúcido y base `overlay`. Al pasar el puntero, la primera usa el 90 % del acento y la segunda un fondo blanco al 15 %. El foco visible es blanco en ambas.
- **Campos.** La búsqueda del catálogo mide 48 px, con icono a la izquierda y fondo `panel`. El encargo usa campos sobre `ink`, borde `line-strong` y borde `accent` al enfocar. El foco visible base es de 2 px en `accent-soft` con 3 px de separación. La regla base de formularios declara 16 px antes de `lg` y 14 px desde `lg`, con tamaños propios donde el componente los define.
- **Filtros y navegación.** Los chips tienen un mínimo de 40 px y anuncian su selección con `aria-pressed`. La ruta activa combina fondo `accent-deep`, texto `accent-soft` e icono relleno. La navegación usa iconos Remix con etiquetas de texto.
- **Carátulas y visor.** Las tarjetas usan una proporción 2:3, fondo `panel-2`, recorte `cover` y título de hasta dos líneas. La ficha y el visor abren como diálogos nativos. El foco entra en el diálogo y vuelve al control que lo abrió. Escape cierra el diálogo superior. El visor muestra la imagen completa con `contain` y permite ampliarla. Los visuales de LiveChart muestran la atribución disponible y un acceso a la descarga.
- **Editor y estados.** El encargo y el resultado usan paneles mates con borde y relleno de 16–24 px. La serie elegida aparece con miniatura junto a su título. El resultado conserva acceso a las acciones de escritura y exportación. Usa texto de estado para carga y guardado, y un mensaje con fondo `danger-surface` y borde `danger-line` para los errores del formulario.

## Do's and Don'ts

### Do:

- **Do** usa las portadas y banners de AniList para representar la serie correcta, y los visuales de LiveChart después de verificar la coincidencia. Las noticias usan imágenes de su fuente cuando están disponibles.
- **Do** conserva el arte completo en el visor y usa recortes en la cuadrícula y la portada de Inicio.
- **Do** acompaña con el anime elegido la acción «Crear guion» de la ficha o de la portada destacada.

### Don't:

- **Don't** rellenes una portada sin imagen con material ajeno a la serie. Conserva la superficie tonal o el estado de carga correspondiente.
- **Don't** apliques el color de selección a datos neutros como el año o la fecha. Usa `muted` o `subtle`.
