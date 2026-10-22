# JUEGOS PRO

🎮 **JUEGOS PRO** es una biblioteca/launcher de juegos con estética Steam, hecha en HTML + CSS + JavaScript puro.
El catálogo tiene **7 espacios**: el primero es **Sugar Rush** (ya jugable) y los otros 6 están reservados para los próximos juegos.

Sin frameworks, sin librerías, sin build y **sin archivos de audio**: los sonidos y la música se generan con la Web Audio API. Se abre directo en el navegador.

## Cómo usar la biblioteca

Abrí `index.html` con doble clic (o serví la carpeta con cualquier servidor estático).

- **Jugar ahora** o la tarjeta de Sugar Rush abren el juego.
- **Música ambiental**: se activa sola con el primer clic o tecla (los navegadores no permiten audio sin interacción). El botón **Música / Silencio** de la barra superior la prende y apaga; la preferencia queda guardada en `localStorage` (`juegospro.musica`).
- **Buscador**: filtra por nombre o etiqueta mientras escribís.
- **Chips Todos / Disponibles / Próximamente** y las **tarjetas de categoría** filtran la grilla.
- **Ver detalles** muestra tu récord, el mejor piloto y las partidas jugadas (lee los mismos datos que el juego).
- Los juegos bloqueados abren un aviso de "próximamente".
- El botón **‹** dentro del juego vuelve a la biblioteca.

## Estructura

```
index.html                  Biblioteca JUEGOS PRO (launcher)
biblioteca.css              Estilos de la biblioteca (tema Steam oscuro)
biblioteca.js               Catálogo GAMES, filtros, buscador, modales y perfil
ambiente.js                 Música ambiental procedural (pad, bajo, campanas, reverb)
juegos/
  sugar-rush/
    index.html              Juego Sugar Rush
    style.css               Tema caramelo del juego
    game.js                 Lógica completa del juego
    audio.js                Efectos, motor y música del juego
README.md
```

### Agregar uno de los 6 juegos que faltan

Todo el catálogo vive en el array `GAMES` al principio de `biblioteca.js`. Para activar un espacio:

1. Creá la carpeta `juegos/mi-juego/` con su `index.html`.
2. En `GAMES`, buscá el objeto del espacio (por ejemplo `juego-2`) y cambiá:
   - `status: 'soon'` → `status: 'available'`
   - `url: 'juegos/mi-juego/index.html'`
   - `title`, `tags`, `categories`, `description`, `glyph` y `logo` (portada).
3. Si querés portada propia, agregá una clase `cover--algo` en `biblioteca.css` y usala en `cover`.

Las tarjetas, los filtros, las categorías y la búsqueda se actualizan solos.

---

# 🍭 Sugar Rush

Carrera de autos con temática de caramelo (Sugar Rush, *Ralph el Demoledor*), en HTML + CSS + JavaScript.
Está en `juegos/sugar-rush/index.html`.

## Cómo jugar

1. Escribí tu **nombre** en la pantalla de inicio.
2. Elegí tu **piloto** entre los 8 iconos dulces (🍭 🍬 🧁 🍩 🍫 🍰 🍪 🍦).
3. Tocá **¡A CORRER!**

| Acción | Control |
|---|---|
| Girar | `←` / `→` o `A` / `D` |
| Empezar / reiniciar | `Enter` o el botón **¡A CORRER!** |
| Silenciar | `M` o el botón 🔊 del HUD |
| Volver a la biblioteca | Botón **‹** arriba a la izquierda |
| En celular | Botones táctiles `◀` / `▶` |

## Tabla de posiciones

Cada nombre de usuario registra su progreso en una tabla persistente (`localStorage`):

- Se guarda el **nombre**, el **icono** elegido, la **mejor marca**, el **nivel** alcanzado y la **cantidad de partidas** (`PJ`).
- Si volvés a jugar con el mismo nombre se suma una partida, pero la mejor marca y el nivel **solo suben** si superás tu récord.
- Los nombres no distinguen mayúsculas: `Ana` y `ana` son el mismo piloto.
- La tabla se ordena por puntos (🥇🥈🥉) y tu fila aparece marcada con la etiqueta **VOS**.
- Se puede abrir desde el inicio con **🏆 Tabla de posiciones** y también aparece al perder.

Las claves usadas son `sugarush.profile` (último nombre e icono) y `sugarush.ranking` (tabla completa). La biblioteca lee esas mismas claves para mostrar tu perfil y tu récord.

## Mecánicas

| Elemento | Qué hace |
|---|---|
| 🚙 **Autos de tráfico** | Si chocás, perdés. Son el peligro principal. |
| 🍦 **Helado caído** | Te hacen perder el control ~0.65 s y te restan 30 puntos. **No** matan. |
| 🍬 **Goma gigante** | Igual que el helado, pero más ancha: hay que esquivarla bien. |
| 🍫 **Charco de sirope** | El obstáculo más ancho de los tres; frena el auto y cuesta 30 puntos. |
| ⚡ **Caramelo turbo** | 5 segundos de boost: **x3 puntos**, todo se mueve más rápido y el auto gira mejor. |
| ✨ **Rozar un auto** | Pasar cerca sin chocar da **+25** puntos. |

La dificultad sube cada 12 segundos hasta el nivel 10: el tráfico acelera, aparecen más obstáculos y la música se intensifica.

## Configuración del juego

Al principio de `juegos/sugar-rush/game.js` está el objeto `CONFIG`. Lo más útil para tocar:

| Clave | Qué hace |
|---|---|
| `LANES` | Cantidad de carriles de la calzada |
| `ROAD_MARGIN` | Ancho de las franjas laterales de caramelo |
| `PLAYER.STEER_SPEED` | Velocidad de giro del auto (**620 px/s**) |
| `TRAFFIC.MIN_SPEED` / `MAX_SPEED` | Velocidad del tráfico al empezar (**340**) y al nivel máximo (**800**) |
| `TRAFFIC.SPAWN_START` / `SPAWN_MIN` | Cada cuánto aparece un auto enemigo |
| `OBSTACLES.SPAWN_START` / `SPAWN_MIN` | Cada cuánto aparece un obstáculo |
| `OBSTACLES.HIT_PENALTY` / `SPIN_TIME` | Puntos que se pierden y segundos sin control |
| `OBSTACLES.TYPES` | Lista de obstáculos: agregá uno nuevo y su `kind` |
| `PICKUP.DURATION` / `SCORE_MULT` | Duración del turbo y multiplicador de puntos |
| `PICKUP.SPAWN_CHANCE` | Probabilidad de que un spawn sea potenciador |
| `SOUND.*` | Volúmenes, BPM de la música (**112**) |

Los iconos disponibles están en el array `ICONS`; agregar uno nuevo lo hace aparecer solo en la pantalla de inicio.

## Sonido del juego (`audio.js`)

Todo se sintetiza en tiempo real, no hay `.mp3` ni `.wav`:

- **Efectos**: arranque, choque, golpe de obstáculo, turbo, pickup, roce, subida de nivel, fin de partida.
- **Motor**: dos osciladores (saw + square) cuya frecuencia y filtro suben con la velocidad del juego.
- **Música**: secuenciador procedural con bajo, arpegio pentatónico y armonía; la intensidad depende del nivel.

La API pública es `Sound.init()`, `Sound.play(nombre)`, `Sound.startEngine()`, `Sound.setEngineIntensity(0..1)`, `Sound.startMusic()`, `Sound.stopMusic()`, `Sound.toggleMute()` y `Sound.debug()`.

> ⚠️ Los navegadores exigen un gesto del usuario para habilitar audio. Por eso el `AudioContext` se crea recién en el primer clic o tecla (`unlockAudio` en `game.js`).

## Música de la biblioteca (`ambiente.js`)

La música ambiental también es procedural:

- Progresión de 4 acordes (Am7 – Fmaj7 – Cmaj7 – G) en un pad de triángulos desafinados.
- Bajo senoidal y campanillas pentatónicas aleatorias.
- Reverb por convolución con una respuesta generada al vuelo y una capa de "aire" (ruido filtrado).
- Fundidos suaves al prender/apagar y preferencia persistente.

API: `Ambiente.start()`, `Ambiente.stop()`, `Ambiente.toggle()`, `Ambiente.armAutoStart()`, `Ambiente.onChange(fn)`, `Ambiente.enabled`, `Ambiente.playing`.

## Ideas para extender

- **Escudo de caramelo**: otro `kind` de pickup que absorba un choque de auto.
- **Monedas de chocolate**: sumar un array `coins` como `pickups` y dibujarlas en `drawPickups()`.
- **Tipos de obstáculo nuevos**: agregá `{ kind: 'tuTipo', w, h }` en `OBSTACLES.TYPES` y un `else if` en `drawObstacle()`.
- **Más pilotos**: un icono nuevo en `ICONS` ya aparece en el selector.
- **Distintas etapas**: cambiá la paleta de `drawBackground()` / `drawRoad()` según el nivel.
- **Multijugador local**: dos canvases o un canvas con dos jugadores y dos juegos de teclas.

## Arquitectura del juego

`game.js` está dividido en secciones numeradas:

1. Configuración
2. Perfil del jugador y tabla de posiciones
3. Estado del juego
4. Referencias del DOM
5. Entrada (teclado + touch)
6. Sonido
7. Entidades
8. Ciclo de vida de la partida
9. Bucle principal
10. Update
11. Spawns (tráfico / obstáculos / potenciadores)
12. Partículas
13. Render (tema caramelo)
14. HUD
15. Utilidades
16. Pantallas y tabla de posiciones
17. Persistencia y arranque

El bucle usa **delta time** (`dt`), así que la velocidad del juego no depende de los FPS, y está protegido con `try/catch` para que un error en un frame no congele la partida. Cada elemento se dibuja con primitivas de canvas: no hace falta ningún asset externo (los iconos son emoji).
