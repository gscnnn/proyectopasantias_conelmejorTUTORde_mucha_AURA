# JUEGOS PRO

🎮 **JUEGOS PRO** es una biblioteca/launcher de juegos con estética Steam, hecha en HTML + CSS + JavaScript puro.
El catálogo tiene **7 juegos**: el 1 es **Sugar Rush**, el 2 **Super Mario Bros.**, el 3 **Tesla Roadster Dash**, el 4 **TRAFIC RACER**, el 5 **Mini-Chef Caos**, el 6 **Purble Place** y el 7 **Frecuencia 80: Voces en la Oscuridad**.

La biblioteca, Sugar Rush, Mario, Mini-Chef Caos, Purble Place y Frecuencia 80 no usan frameworks ni build. Tesla Roadster Dash usa una **copia local de Three.js** (`r149`) para el 3D. No hay archivos de audio: los sonidos y la música se generan en el navegador con la Web Audio API y, en Frecuencia 80, los mensajes hablados usan la voz del sistema. Se abre directo en el navegador.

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
  purble-place/
    index.html              Juego completo: ventana Windows, 3 minijuegos y audio procedural
  frecuencia-80/
    index.html              Juego completo: CRT/VHS, 4 horas, CCTV, sintonizador y audio procedural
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

---

# 🎂 Purble Place

Clon completo de **Purble Place** en un **único archivo** (`juegos/purble-place/index.html`) con HTML, CSS y JavaScript vanilla. No usa Tailwind, CDN ni imágenes externas: la interfaz, los personajes y los pasteles se dibujan con CSS y SVG, y todo el audio se sintetiza con la Web Audio API. Funciona sin conexión y conserva la estética de ventana clásica de Windows.

## Los tres minijuegos

| Minijuego | Objetivo |
|---|---|
| 🎂 **Comfy Cakes** | Copiar el ticket del pedido en la línea de montaje y enviar el pastel antes de que se agote la paciencia. |
| 🃏 **Purble Pairs** | Encontrar todas las parejas de Purble antes de quedarse sin movimientos o sin tiempo. |
| 🕵️ **Purble Shop** | Deducir el sombrero, los ojos, la nariz y la ropa del Purble secreto usando pistas tipo Mastermind. |

En el menú se ve el récord de cada minijuego y se puede elegir cualquiera de los tres. La ventana incluye barra de título, minimizar, maximizar, sonido global y un aviso de cierre que vuelve a la biblioteca.

## Comfy Cakes

Cada pedido muestra seis rasgos: **forma**, **masa**, **relleno**, **glaseado**, **sirope** y **adorno**. El pastel se arma pasando por cinco estaciones:

1. 🧁 **Bizcocho** — forma (redondo, cuadrado o corazón) y masa.
2. 🍮 **Relleno** — se puede omitir.
3. 🎨 **Glaseado** — color del glaseado.
4. 🍒 **Decoración** — sirope y adorno.
5. 📦 **Envío** — revisar y mandar a la caja.

Cada estación tiene **10 segundos** de paciencia; si se agota, avanza sola. Un pedido correcto suma **80 + nivel × 25 + segundos restantes × 3** y sube el nivel cada dos pedidos. Un pedido incorrecto resta una vida y el tercer rechazo termina el turno. La dificultad agrega relleno, sirope y más adornos con el nivel. Récord: `localStorage` → `purble.cakes.best`.

## Purble Pairs

| Dificultad | Tablero | Parejas | Movimientos | Tiempo | Bonus |
|---|---|---|---|---|---|
| Fácil | 5×5 | 11 | 28 | 120 s | 400 |
| Medio | 6×6 | 16 | 42 | 165 s | 650 |
| Difícil | 7×6 | 18 | 48 | 195 s | 900 |

Cada pareja suma **100 + combo × 25**; un fallo corta el combo y descuenta un movimiento. Las cartas especiales se activan al descubrirlas:

- 🌟 **Comodín**: empareja automáticamente la próxima carta de Purble.
- 🔄 **Mezcla**: baraja las cartas que siguen ocultas.
- ⏱️ **Reloj**: resta 10 segundos al tiempo restante.

Al completar todas las parejas se suman los movimientos restantes × 25, los segundos restantes × 5 y el bonus de la dificultad. Récord: `localStorage` → `purble.pairs.best`.

## Purble Shop

El look secreto combina cuatro categorías: **sombrero**, **ojos**, **nariz** y **ropa**. Hay **5 colores/estilos compartidos** entre las categorías y **10 intentos**. Después de cada prueba:

- 🟢 **Verde**: el rasgo es exacto.
- 🟡 **Amarillo**: el rasgo existe en el look, pero en otra categoría.
- 🔴 **Rojo**: el rasgo no está en el look secreto.

Al acertar, el bonus es **1000 + intentos restantes × 175 + nivel × 100**. Récord: `localStorage` → `purble.shop.best`.

## Controles y audio

- Todo se juega con **mouse o toque**; no hacen falta teclas.
- **ESC** cierra el aviso de la ventana.
- El botón **🔊 Sonido** silencia o reactiva todos los efectos; la preferencia queda en `purble.muted`.
- Efectos sintetizados para clics, aciertos, errores, reloj, monedas, victoria y derrota. Sin archivos de audio.
- El botón **‹ Volver a JUEGOS PRO** y el cierre de la ventana regresan a la biblioteca (`../../index.html`).

## Detalles técnicos

- Una sola página con **CSS embebido**, SVG generado por JavaScript y lógica separada en secciones: ventana/escritorio, audio, Comfy Cakes, Purble Pairs, Purble Shop y arranque.
- Temporizadores con `setInterval`, estado de cada minijuego en objetos (`Comfy`, `Pairs`, `Shop`) y guardado inmediato de récords en `localStorage`.
- Diseño responsive probado en **800×574**: el tablero de Pairs se ajusta con `fitBoard()` y los controles de Comfy/Shop se reacomodan sin desbordar la ventana.
- Los personajes de Pairs usan SVG único por carta; los avatares de Shop combinan las cuatro categorías sobre una base común.
- Para reiniciar solo los récords de Purble sin tocar otros juegos, borrá las claves `purble.*` desde la consola del navegador.

---

# 📼 Frecuencia 80: Voces en la Oscuridad

Juego de terror y supervivencia en un **único archivo** (`juegos/frecuencia-80/index.html`) con HTML, CSS y JavaScript vanilla. No usa Tailwind, CDN, imágenes externas ni archivos de audio: la interfaz CRT/VHS, el osciloscopio, las cámaras y las siluetas se dibujan con CSS y Canvas. Los efectos y ambientes se sintetizan con la Web Audio API; los mensajes hablados usan la voz del sistema mediante Web Speech API cuando está disponible. Funciona sin conexión.

## Historia y objetivo

Estás a cargo del **Estudio de Doblaje B-84** durante el turno nocturno. La cinta 084 quedó atascada en la frecuencia **80.0 MHz** y algo del otro lado empieza a hablar. Tenés que sobrevivir desde las **12:00 AM hasta las 06:00 AM** alternando cuatro horas: **12:00 AM → 02:00 AM → 04:00 AM → 06:00 AM**.

Cada 15–30 segundos una entidad llega a una de las dos puertas. Durante **8 segundos** la voz queda en el umbral. Hay que fijar la portadora, leer la forma de onda y decidir si es una persona o una síntesis antes de que el temporizador llegue a cero.

## Las tres entidades

| Entidad | Cámara / presencia | Firma |
|---|---|---|
| 👤 **El Director Fantasma** | Pasillo, voz grave y paso lento | Puede imitar una voz humana; también aparece como interferencia. |
| 🎙️ **La Actriz de Voz** | Estudio B-84, llanto con eco doble | Su voz limpia suele ser humana; su sintética es más aguda y rota. |
| 🕴️ **El Maniquí de Sintonía** | Conducto de aire, estática azul | Especialista en ondas cuadradas, ring-mod y picos anómalos. |

Las tres se mueven entre las cuatro cámaras. El botón de la cámara que tiene presencia parpadea en rojo.

## Tutorial de inicio

La primera vez que se inicia una cinta en la sesión, aparece un tutorial de **cuatro pasos** antes de empezar. Explica el objetivo, cómo fijar la portadora, cómo distinguir una voz humana de una síntesis y qué pasa si se elige mal. Se puede avanzar con **SIGUIENTE**, volver con **ATRÁS**, saltar con **SALTAR E INICIAR TURNO** o cerrar con la **×**.

El tutorial se puede volver a abrir desde el botón **? CÓMO JUGAR · TUTORIAL** del menú. No se guarda ninguna preferencia nueva: se muestra al comenzar la primera partida de cada sesión y no aparece de nuevo al reintentar.

## Cómo jugar

1. **Monitoreá** las cámaras. Hacé clic en **CAM 01–04** para cambiar la vista y observá las siluetas.
2. **Administrá la energía.** Cerrar una puerta cuesta **3%** y, mientras esté cerrada, consume batería de forma continua. La batería también baja lentamente con el paso del tiempo; a **0%** el sistema se apaga y las cerraduras se abren.
3. **Sintonizá.** Cuando entra una voz, la frecuencia inicial queda desviada. Girá la perilla o usá los botones **±0.1 / ±0.5** hasta que la lectura coincida con la **frecuencia objetivo**. La portadora se fija automáticamente y el osciloscopio se estabiliza.
4. **Analizá.** Con la portadora fija, elegí:
   - **VOZ HUMANA** si la onda es limpia, orgánica y respira.
   - **SÍNTESIS** si la onda es cuadrada, rota o muestra picos de ring-mod. El aviso **⚠ ¡ANOMALÍA SINTÉTICA!** también aparece cuando la firma es artificial.
5. **Sobreviví.** Aceptar una síntesis o bloquear a un humano es un error. Si la puerta está cerrada, absorbe el impacto y se abre perdiendo energía; si está abierta, la entidad entra y termina la partida con un jumpscare.

## Las cuatro horas

| Hora | Evento |
|---|---|
| 12:00 AM | Arranca el turno. La cinta empieza a girar. |
| 02:00 AM | Cambia la hora y la señal se vuelve más inestable. |
| 04:00 AM | El estudio respira. Las entidades se mueven más seguido. |
| 06:00 AM | Fin del turno: si seguís vivo, la cinta se completa. |

La barra superior muestra la hora, el contador de hora, el tiempo de cinta y la energía. Las horas avanzan al completar **60 segundos** cada una. La partida termina al llegar a las 06:00 AM o cuando una entidad entra.

## Interfaz y audio

- Estética **CRT/VHS** con líneas de barrido, grano, glitch de título, parpadeo de señal, viñeta y colores fósforo verde/rojo.
- **Osciloscopio de Canvas** con onda limpia para humanos, onda cuadrada para síntesis, ruido de barrido cuando la portadora no está fijada y un **espectro de armónicos** que cambia con la firma.
- **CCTV de Canvas** con pasillo en perspectiva, ruido de video, scanlines, siluetas de las entidades y monitor de cuatro cámaras.
- **Audio sin archivos externos**:
  - ambiente de cinta, hum de 50 Hz y armónico;
  - voz humana con vibrato, formante y eco;
  - voz sintética con ring-mod, distorsión y *stutter*;
  - clics de perilla, cerraduras, aciertos, errores, campanas de hora, aviso de peligro, alarma de anomalía y jumpscare.
- **Volumen reforzado**: el nivel general subió y se agregó un compresor de dinámica para que las voces, la alarma y el jumpscare suenen más fuertes sin saturar.
- **Mensajes hablados**: las frases de las entidades y los avisos del sistema se leen con una voz en español del navegador (Web Speech API). Si el navegador no tiene voces disponibles, el juego sigue funcionando con el audio procedural.
- **Alarma de anomalía**: al fijar una firma sintética suena un klaxon de tres pulsos, aparece una alerta roja más grande, el borde de la pantalla destella, el panel vibra y una voz avisa que hay que bloquear la síntesis. En los últimos **3 segundos** de una amenaza suena un aviso y la interfaz entra en estado de peligro.
- El botón **🔊 / 🔇** o la tecla **M** silencia todo, incluida la voz del sistema. La preferencia queda en `frecuencia80.muted`.
- El enlace **‹ BIBLIOTECA** del menú vuelve a JUEGOS PRO sin borrar los récords.

## Récords

- `frecuencia80.best`: mejor hora alcanzada, de **1** (12:00 AM) a **4** (06:00 AM).
- `frecuencia80.clears`: cantidad de cintas completadas hasta el amanecer.
- `frecuencia80.muted`: preferencia de sonido.

La biblioteca lee esos valores para mostrar la mejor hora y las cintas completas en el detalle del juego. Los récords de los demás juegos no se modifican.

## Detalles técnicos

- Página única con **CSS y JavaScript embebidos** y secciones separadas para utilidades, audio, HUD, puertas, sintonizador, CCTV, lógica de amenazas, overlays y arranque.
- Máquina de estados: **MENU → PLAYING ↔ TUNING_MODE → JUMPSCARE_GAME_OVER**, con pantalla de victoria y reintento.
- Simulación con `requestAnimationFrame` y `dt` acotado; el temporizador de 8 segundos, la batería, la aparición de amenazas y el avance de hora viven en el mismo bucle.
- El tutorial es un diálogo accesible con navegación por teclado (**←**, **→**, **Escape**), foco contenido y cierre sin iniciar partida. El estado de “ya visto” vive solo en memoria durante la sesión.
- El análisis de onda es visual y sonoro, pero la decisión se resuelve al pulsar **VOZ HUMANA** o **SÍNTESIS** con la portadora bloqueada.
- Layout responsive probado en **800×574** sin scroll: HUD de 36 px, grilla de consola de 499 px y barra de estado de 14 px.
- Para reiniciar solo los récords de Frecuencia 80, borrá las claves `frecuencia80.best`, `frecuencia80.clears` y `frecuencia80.muted` desde la consola del navegador.
