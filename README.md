# JUEGOS PRO

🎮 **JUEGOS PRO** es una biblioteca/launcher de juegos con estética Steam, hecha en HTML + CSS + JavaScript puro.
El catálogo tiene **7 espacios**: el 1 es **Sugar Rush**, el 2 **Super Mario Bros.**, el 3 **Tesla Roadster Dash**, el 5 **Mini-Chef Caos** y los espacios 4, 6 y 7 quedan reservados para los próximos juegos.

La biblioteca, Sugar Rush, Mario y Mini-Chef Caos no usan frameworks ni build. Tesla Roadster Dash usa una **copia local de Three.js** (`r149`) para el 3D. No hay archivos de audio: todos los sonidos y la música se generan con la Web Audio API. Se abre directo en el navegador.

## Cómo usar la biblioteca

Abrí `index.html` con doble clic (o serví la carpeta con cualquier servidor estático).

- **Jugar ahora** o la tarjeta de cualquier juego disponible abre el juego.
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
  mario-bros/
    index.html              Juego Super Mario Bros.
    style.css               Marco y HUD estilo NES
    game.js                 Motor de plataformas, 27 niveles, enemigos y guardado
    audio.js                Música y efectos 8-bit procedurales
  tesla-roadster-dash/
    index.html              Juego Tesla Roadster Dash
    style.css               Tema neón del juego
    game.js                 Runner 3D: pista, auto, obstáculos, nitro y HUD
    vendor/three.min.js     Three.js r149 local (funciona sin internet)
    image1.png … image6.png Referencias visuales del auto
  mini-chef-caos/
    index.html              Juego completo: Canvas, UI, lógica y audio procedural
README.md
```

### Agregar un juego nuevo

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

---

# 🍄 Super Mario Bros.

Clone de plataformas al estilo NES en `juegos/mario-bros/index.html`.
El mundo se dibuja en un canvas de **256 × 240** píxeles y se escala a la ventana, con pixel-art nítido.

Tiene **27 niveles**: **9 mundos × 3 niveles**. Los niveles se generan de forma **determinista** a partir de una semilla (`mulberry32(1013 + índice * 7919)`), así que cada nivel es siempre igual y se puede completar de principio a fin. Incluye pantalla de selección de nivel, pausa, vidas, game over y guardado de progreso.

## Cómo jugar

| Acción | Control |
|---|---|
| Caminar | `←` / `→` o `A` / `D` |
| Saltar (con altura variable) | `Espacio`, `Z`, `↑` o `W` |
| Correr | `Shift` o `X` |
| Pausa | `P` o `Esc` |
| Silenciar | `M` o el botón 🔊 del HUD |
| Elegir nivel | Pantalla de selección al empezar |
| Volver a la biblioteca | Botón **‹** arriba a la izquierda |

## Mecánicas

| Elemento | Qué hace |
|---|---|
| 🍄 **Hongo** | Agranda a Mario y le permite romper bloques. |
| 🪙 **Monedas** | Suman puntos y monedas. |
| 🧱 **Bloques** | Se rompen al golpearlos de grande o desde abajo; algunos guardan monedas u hongos. |
| 👾 **Goomba** | Se elimina saltando encima. |
| 🐢 **Koopa** | Al pisarla queda el caparazón; patearlo elimina a otros enemigos. |
| 🕳️ **Pozos** | Caer equivale a perder una vida. |
| 🚩 **Bandera** | Llegar al final completa el nivel y desbloquea el siguiente. |
| ⏱️ **Vidas** | Empezás con 3; al quedarte sin vidas aparece el game over. |

## Guardado y audio

- Progreso en `localStorage` con la clave `mariobros.save`: `{ unlocked, best, current }` (niveles desbloqueados, mejor puntaje y nivel actual).
- Silencio persistente en `mariobros.mute`.
- `audio.js` sintetiza la música y los efectos 8-bit en tiempo real (salto, moneda, pisotón, power-up, bandera, muerte), sin archivos de audio.
- Para pruebas automatizadas existe `window.MarioDebug` con accesos al estado, `startLevel`, `update`, `render` y `generateLevel`.

---

# ⚡ Tesla Roadster Dash

Runner 3D infinito en `juegos/tesla-roadster-dash/index.html`.
Usa **Three.js r149** desde `vendor/three.min.js`, así que funciona sin conexión a internet. El auto, la pista, los obstáculos y los efectos se construyen por código: no hay modelos ni texturas externas.

## Cómo jugar

| Acción | Control |
|---|---|
| Mover a la izquierda / derecha | `A` / `D` (o `←` / `→`) |
| Volar hacia arriba / abajo | `W` / `S` (o `↑` / `↓`) |
| Giros en el aire | `A` / `D` mientras volás |
| Nitro | `Shift` (consume 1 carga) |
| Boost | `Espacio` |
| Empezar / reintentar | Botón o `Enter` / `Espacio` |
| Música | Botón **♫ Música / Pausar** |
| Volver a la biblioteca | Botón **← Volver** |

## Mecánicas

| Elemento | Qué hace |
|---|---|
| 🚗 **Tesla Roadster** | Se inclina al doblar, hace barrel rolls en el aire y acelera solo con el tiempo. |
| 🚧 **Conos y barreras** | Obstáculos a ras del suelo: se esquivan o se sobrevuelan. |
| 🛸 **Drones** | Flotan a media altura: castigan volar sin cuidado. |
| 💎 **Gemas** | +150 puntos. |
| 🧪 **Nitro** | Suma una carga (máximo 3). Con `Shift` se activa 2,6 s de velocidad extrema, FOV ampliado y propulsores al máximo. |
| 🚀 **Boost** | Impulso corto con `Espacio` y recarga automática. |
| 💥 **Choque** | Termina la partida, muestra puntos, distancia y récord, y permite reintentar o volver al menú. |

La velocidad base sube con el tiempo (hasta ~500 km/h con nitro). El HUD muestra puntos, velocidad, distancia y cargas de nitro.

## Sonido y guardado

- **Motor**: dos osciladores continuos que suben de frecuencia y filtro con la velocidad.
- **Propulsores**: cada pulsación de control dispara un soplido de ruido filtrado.
- **Efectos**: nitro, boost, recogida de gema/nitro y choque.
- **Música**: secuenciador procedural estilo muscle car (bombo, caja, hi-hats, bajo y acordes), sin archivos de audio.
- Récord en `localStorage` con la clave `teslaRoadster.record`; la preferencia de música se guarda en `teslaRoadster.musica`.

> Si ya habías abierto una versión anterior del juego, hacé una recarga forzada (**Ctrl + F5**) para descartar el caché del navegador.

## Archivos del juego

```
juegos/tesla-roadster-dash/
  index.html            HUD, menú, pantalla de choque y carga de scripts
  style.css             Tema neón (rojo/cian) y pantallas
  game.js               Escena, auto, pista, obstáculos, nitro, audio y bucle
  vendor/three.min.js   Three.js r149 local
  image1.png … image6.png  Referencias del Roadster
```

`game.js` está dividido en secciones numeradas: utilidades y DOM, audio procedural, escena y luces, mundo, auto, obstáculos/partículas, estado y HUD, entrada, flujo de partida, lógica, cámara y bucle principal.

---

# 👨‍🍳 Mini-Chef Caos

Clon cenital de **Overcooked** para **1 o 2 jugadores** en cooperativo local, en un **único archivo** (`juegos/mini-chef-caos/index.html`) con HTML5 Canvas, CSS propio y JavaScript vanilla. No usa Tailwind ni frameworks: el CSS está embebido para que funcione sin conexión (las tipografías caen a las del sistema si no hay internet). Todo el apartado gráfico se dibuja por código y el audio se sintetiza en vivo.

## Cómo jugar

En el menú se elige **1 jugador** o **2 jugadores**. En cooperativo, los dos chefs comparten la misma cocina, los pedidos, el combo, el puntaje y el récord; cada uno lleva su propio objeto y puede picar por separado. Desde la pausa o el resultado se puede volver al menú con **Cambiar modo**.

| Acción | Control |
|---|---|
| Moverse (1P) | `WASD` o flechas |
| Interactuar / agarrar / dejar / entregar (1P) | `E`, `Espacio` o `Enter` |
| Picar tomate (1P) | Mantener `E` sobre la tabla |
| **Jugador 1 (2P)** | `WASD` + `E` o `Espacio` |
| **Jugador 2 (2P)** | Flechas + `Shift` o `Enter` |
| Pausa | `P` o `Esc` |
| Silencio | `M` o el botón 🎵 del HUD |
| En celular | D-pad y botón **E** en pantalla (solo 1P) |

En 2P también se mantiene la tecla de interacción para picar. El turno dura **90 segundos**. Hay que armar los pedidos y entregarlos en la ventanilla antes de que se agote la paciencia de cada cliente.

## Recetas

| Pedido | Ingredientes | Puntos base |
|---|---|---|
| 🍔 **Clásica** | Pan + carne cocida | 115 |
| 🍔 **Deluxe** | Pan + carne cocida + tomate picado | 175 |

Cada entrega suma además una **propina** según la paciencia restante (25–70 pts) y un bonus de **combo** (+10 por nivel, hasta +50). Un pedido vencido resta 15 puntos y corta el combo; entregar un plato equivocado resta 10 y no consume el plato.

## Estaciones y mecánicas

| Estación | Qué hace |
|---|---|
| 🍞 **Caja de pan** | Da pan infinito. Si llevás un plato, lo agrega directamente. |
| 🥩 **Caja de carne** | Da carne cruda. No se puede agregar cruda a un plato. |
| 🍅 **Caja de tomate** | Da tomate entero. |
| 🔪 **Tabla** | Dejá el tomate y mantené la tecla de interacción (`E` en P1 / `Shift` en P2) ~1,8 s para picarlo. El aro muestra el progreso. |
| 🍳 **Sartén** | Solo acepta carne cruda. A los **6,2 s** está cocida; a los **13,6 s** se quema. En los últimos segundos avisa con humo, sonido y un aro rojo. |
| 🍽️ **Pila de platos** | Da platos limpios infinitos. |
| 🧑‍🍳 **Mostradores** | Sirven para estacionar objetos y armar el plato: sostené un plato y sumá ingredientes, o dejá el plato y agregá lo que tenés en la mano. |
| 🛎️ **Entrega** | Recibe un plato con la receta exacta de un pedido activo. |
| 🗑️ **Basura** | Descarta lo que lleves en la mano, incluido un plato quemado o mal armado. |

En **1P** los pedidos van de **1 a 3 simultáneos** (a los 22 s se habilita el segundo y a los 52 s el tercero). En **2P** la cocina arranca con **2 pedidos** y sube a **3 a los 30 s**. La **Deluxe** empieza a aparecer después de los primeros 22 s en ambos modos. Al final se otorgan estrellas: **1★ = 180**, **2★ = 450**, **3★ = 750** puntos.

## Interfaz y audio

- HUD dibujado sobre el Canvas: tiempo, nivel, puntos, combo, pedidos con barra de paciencia, botones de sonido/pausa y el indicador de lo que lleva cada chef (incluido "Manos libres").
- En 2P cada chef tiene su color: P1 en menta y P2 en coral. Los avisos, prompts y el brillo de la estación cercana usan el color y la tecla del jugador; si ambos están en la misma estación, los prompts se apilan.
- Efectos: partículas de confeti, humo, chispas de sartén, restos de tomate, textos flotantes y *screen shake*.
- **Música lo-fi** procedural: progresión Cmaj7–Am7–Dm7–G7, pad de triángulos, bajo, pluck pentatónico con eco y percusión suave. Se activa con el primer gesto del usuario.
- **Efectos** sintetizados: agarrar, dejar, cuchillo, carne lista, aviso de quemado, entrega, error, basura, tic del reloj y fanfarria final.
- Récords separados en `localStorage`: `minichef.record` para 1P y `minichef.record2` para cooperativo. La preferencia de sonido se guarda en `minichef.sound`.

## Detalles técnicos

- Lienzo lógico de **1040 × 680** con escalado por *devicePixelRatio* y CSS responsive.
- El estado de la partida usa `G.players` y un arreglo `G.chefs`: cada chef tiene posición, velocidad, objeto en mano, estación cercana, progreso de picado y estado de interacción independientes. Puntaje, pedidos, combo y récord son compartidos.
- Movimiento con inercia, colisiones contra estaciones y límites de cocina para cada chef.
- Estados de objeto: ingrediente, plato con `contents`, progreso de picado y tiempo de cocción acumulado; el estado quemado es irreversible.
- El reloj usa `requestAnimationFrame` con `dt` acotado; la pausa detiene la simulación y también se activa al ocultar la pestaña.
- Código organizado en secciones numeradas: persistencia, cocina, audio, estado, entrada, lógica, partículas, dibujo del mundo, HUD y bucle principal.
