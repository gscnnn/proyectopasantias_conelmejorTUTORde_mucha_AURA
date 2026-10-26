'use strict';

/* =========================================================
   🎮 JUEGOS PRO — biblioteca
   Catálogo, filtros, buscador, modal de detalles y música.
   ========================================================= */

/* ---------------------------------------------------------
   1. Catálogo
   --------------------------------------------------------- */

const GAMES = [
  {
    id: 'sugar-rush',
    title: 'Sugar Rush',
    subtitle: 'Carrera de caramelo',
    tags: ['Carreras', 'Arcade', 'Caramelo'],
    categories: ['Carreras'],
    status: 'available',
    cover: 'sugar',
    glyph: '🍭',
    logo: 'SUGAR<br>RUSH',
    url: 'juegos/sugar-rush/index.html',
    description:
      'Esquivá el tráfico, juntá caramelos turbo y escalá la tabla de posiciones en la pista más dulce de la biblioteca.',
  },
  {id: 'juego-2',
    title: 'Super Mario Bros.',
    subtitle: 'Aventura de plataformas',
    tags: ['Plataformas', 'Aventura', 'Clásico'],
    categories: ['Aventura', 'Clásicos'],
    status: 'available',
    cover: 'mario',
    glyph: '🍄',
    logo: 'SUPER<br>MARIO',
    url: 'juegos/mario-bros/index.html',
    description:
      '27 niveles y 9 mundos al estilo NES: saltá sobre goombas, pateá caparazones, rompé bloques, agarrá hongos y llegá a la bandera.',
  },
  {id: 'juego-3',
    title: 'Tesla Roadster Dash',
    subtitle: 'Velocidad cósmica',
    tags: ['Carreras', '3D', 'Acción'],
    categories: ['Carreras', 'Acción'],
    status: 'available',
    cover: 'tesla',
    glyph: '⚡',
    logo: 'TESLA<br>ROADSTER',
    url: 'juegos/tesla-roadster-dash/index.html',
    description:
      'Conduce el Tesla Roadster, vuela, da giros en el aire, usa nitro con propulsores y escapá de la policía alcanzando la máxima puntuación.',
  },
  {
    id: 'juego-4',
    title: 'TRAFIC RACER',
    subtitle: 'Carreras nocturnas en autopista',
    tags: ['Carreras', '3D', 'Arcade'],
    categories: ['Carreras', 'Accion'],
    status: 'available',
    cover: 'traffic',
    glyph: '\ud83c\udfc1',
    logo: 'TRAFIC<br>RACER',
    url: 'juegos/trafic-racer/index.html',
    description:
      'Auto de lujo en autopista nocturna con tráfico intenso. Elegí caja manual o automática, usá luces, claxon con balizas y nitro para escapar de los bloqueos policiales esquivando el tráfico.',
  },
  {
    id: 'juego-5',
    title: 'Mini-Chef Caos',
    subtitle: 'Cocina contrarreloj',
    tags: ['Cocina', 'Arcade', 'Cooperativo'],
    categories: ['Acción', 'Estrategia'],
    status: 'available',
    cover: 'chef',
    glyph: '👨‍🍳',
    logo: 'MINI-CHEF<br>CAOS',
    url: 'juegos/mini-chef-caos/index.html',
    description:
      'Cociná hamburguesas solo o con un amigo en cooperativo local: piquen tomate, vigilen la sartén, armen los platos y sirvan cada pedido antes de que se enfríe. Un clon cenital de Overcooked para 1–2 jugadores con música lo-fi generada en vivo.',
  },
  {
    id: 'juego-6',
    title: 'Purble Place',
    subtitle: '3 minijuegos clásicos',
    tags: ['Clásicos', 'Puzles', '3 en 1'],
    categories: ['Clásicos', 'Puzles'],
    status: 'available',
    cover: 'purble',
    glyph: '🎂',
    logo: 'PURBLE<br>PLACE',
    url: 'juegos/purble-place/index.html',
    description:
      'El clásico de Windows con sus tres minijuegos: Comfy Cakes, Purble Pairs y Purble Shop. Armá pasteles en la línea de montaje, encontrá parejas de Purble y descubrí el look secreto usando las pistas. Todo en una sola ventana, sin conexión.',
  },
  {
    id: 'juego-7',
    title: 'Pac-Man Neón',
    subtitle: '70 laberintos arcade',
    tags: ['Clásicos', 'Arcade', 'Laberintos'],
    categories: ['Clásicos', 'Acción'],
    status: 'available',
    cover: 'pacman',
    glyph: '<span class="pacglyph" aria-hidden="true"></span>',
    logo: 'PAC-MAN<br>NEÓN',
    url: 'juegos/pac-man-neon/index.html',
    description:
      'El come-cocos más famoso vuelve con estética neón y 70 laberintos únicos. Cinco modos, fantasmas con IA propia, frutas, combos y audio arcade generado en vivo.',
  },
  {
    id: 'juego-8',
    title: 'Frecuencia 80',
    subtitle: 'Voces en la oscuridad',
    tags: ['Terror', 'Supervivencia', 'Audio'],
    categories: ['Puzles', 'Estrategia'],
    status: 'available',
    cover: 'freq80',
    glyph: '📼',
    logo: 'FRECUENCIA<br>80',
    url: 'juegos/frecuencia-80/index.html',
    description:
      'Sobreviví cuatro horas en el Estudio de Doblaje B-84. Vigilá las cámaras, administrá la batería, cerrá las puertas y sintonizá cada voz antes de que se cumplan 8 segundos. Onda limpia: humana. Onda cuadrada: síntesis. Si te equivocás, la puerta cede.',
  }
];

/* ---------------------------------------------------------
   2. Utilidades
   --------------------------------------------------------- */

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function esc(str) {
  return String(str).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[c]));
}

const norm = (str) =>
  String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/* ---------------------------------------------------------
   3. Progreso de Sugar Rush (misma localStorage)
   --------------------------------------------------------- */

function readSugarProgress() {
  let profile = null;
  let ranking = [];

  try {
    profile = JSON.parse(localStorage.getItem('sugarush.profile') || 'null');
  } catch (e) {
    profile = null;
  }

  try {
    const raw = JSON.parse(localStorage.getItem('sugarush.ranking') || '[]');
    ranking = Array.isArray(raw) ? raw : [];
  } catch (e) {
    ranking = [];
  }

  ranking = ranking
    .filter((e) => e && typeof e.name === 'string' && typeof e.best === 'number')
    .sort((a, b) => b.best - a.best);

  return { profile, ranking };
}

/* Progreso de Super Mario Bros. (localStorage del juego) */
function readMarioProgress() {
  try {
    const raw = JSON.parse(localStorage.getItem('mariobros.save') || 'null');
    if (raw && typeof raw.unlocked === 'number') {
      return {
        unlocked: Math.max(1, Math.min(27, Math.round(raw.unlocked))),
        best: Math.max(0, Math.round(raw.best || 0)),
        current: Math.max(0, Math.min(26, Math.round(raw.current || 0))),
      };
    }
  } catch (e) {
    /* sin datos */
  }
  return { unlocked: 1, best: 0, current: 0 };
}

const nombreNivel = (i) => `${Math.floor(i / 3) + 1}-${(i % 3) + 1}`;

/* Récord de Tesla Roadster Dash (localStorage del juego) */
function readTeslaRecord() {
  try {
    const n = Number(localStorage.getItem('teslaRoadster.record'));
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  } catch (e) {
    return 0;
  }
}

/* Récords de Mini-Chef Caos (localStorage del juego) */
function readChefRecord(key = 'minichef.record') {
  try {
    const n = Number(localStorage.getItem(key));
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  } catch (e) {
    return 0;
  }
}

/* Récords de Purble Place (localStorage del juego) */
function readPurbleRecord(key) {
  try {
    const n = Number(localStorage.getItem(key));
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  } catch (e) {
    return 0;
  }
}

/* Récords de Frecuencia 80 (localStorage del juego) */
function readFrecuencia80Record(key) {
  try {
    const n = Number(localStorage.getItem(key));
    return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
  } catch (e) {
    return 0;
  }
}

/* Progreso de Pac-Man Neón (localStorage del juego) */
const PACMAN_MODE_NAMES = {
  clasico: 'Clásico',
  contrarreloj: 'Contrarreloj',
  supervivencia: 'Supervivencia',
  caceria: 'Cacería',
  caos: 'Caos',
};

function readPacmanProgress() {
  const base = { best: 0, cleared: 0, wins: 0, pellets: 0, level: 1, mode: '—' };
  try {
    const raw = JSON.parse(localStorage.getItem('pacmanNeon.save') || 'null');
    if (!raw || typeof raw !== 'object') return base;

    base.best = Math.max(0, Math.floor(Number(raw.best) || 0));
    base.cleared = Array.isArray(raw.cleared) ? raw.cleared.filter(Boolean).length : 0;
    base.wins = Math.max(0, Math.floor(Number(raw.wins) || 0));
    base.pellets = Math.max(0, Math.floor(Number(raw.totalPellets) || 0));
    base.level = Math.max(1, Math.min(70, Math.floor(Number(raw.lastLevel) || 1)));

    if (raw.bestModes && typeof raw.bestModes === 'object') {
      let bestId = null;
      let bestScore = 0;
      Object.keys(raw.bestModes).forEach((id) => {
        const score = Math.max(0, Math.floor(Number(raw.bestModes[id]) || 0));
        if (score > bestScore && PACMAN_MODE_NAMES[id]) {
          bestScore = score;
          bestId = id;
        }
      });
      if (bestId) base.mode = `${PACMAN_MODE_NAMES[bestId]} · ${bestScore.toLocaleString('es-AR')} pts`;
    }
  } catch (e) {
    /* sin datos */
  }
  return base;
}

/* Ajustes guardados de Ciudad Libre (localStorage del juego) */
function readCiudadSettings() {
  const base = { time: 'noche', traffic: 1, peds: 1, transmission: 'automatica' };
  try {
    const raw = JSON.parse(localStorage.getItem('ciudadLibre.settings') || 'null');
    if (raw && typeof raw === 'object') {
      if (raw.time === 'dia' || raw.time === 'noche') base.time = raw.time;
      if (Number.isFinite(raw.traffic)) base.traffic = Math.max(0, Math.min(3, raw.traffic));
      if (Number.isFinite(raw.peds)) base.peds = Math.max(0, Math.min(2, raw.peds));
      if (raw.transmission === 'manual' || raw.transmission === 'automatica') base.transmission = raw.transmission;
    }
  } catch (e) {
    /* sin datos */
  }
  return base;
}

/* ---------------------------------------------------------
   4. Render del catálogo
   --------------------------------------------------------- */

const grid = $('#grid');
const emptyBox = $('#empty');
const libCount = $('#libCount');

const state = {
  filter: 'all',
  category: null,
  query: '',
};

function cardTemplate(game, index) {
  const isSoon = game.status === 'soon';
  const number = String(index + 1).padStart(2, '0');
  const search = norm([game.title, game.subtitle, ...(game.tags || []), ...(game.categories || [])].join(' '));

  const cover = isSoon
    ? `<button class="card__cover cover--soon" type="button" data-soon-card="${esc(game.id)}"
               style="--c:${game.accent}" aria-label="${esc(game.title)} — próximamente">
         <span class="card__num" aria-hidden="true">${number}</span>
         <span class="card__lock" aria-hidden="true">🔒</span>
         <span class="card__badge card__badge--soon">Próximamente</span>
       </button>`
    : `<a class="card__cover cover--${esc(game.cover || 'sugar')}" href="${game.url}" aria-label="Jugar ${esc(game.title)}">
         <span class="card__glyph" aria-hidden="true">${game.glyph}</span>
         <span class="card__badge">Disponible</span>
         <span class="card__logo">${game.logo}</span>
       </a>`;

  const foot = isSoon
    ? `<span class="card__state card__state--soon">En desarrollo</span>
       <button class="card__btn card__btn--soon" type="button" data-soon-card="${esc(game.id)}">Ver más</button>`
    : `<span class="card__state">Instalado</span>
       <a class="card__btn" href="${game.url}">Jugar</a>`;

  return `
    <article class="card" data-id="${esc(game.id)}" data-status="${game.status}"
             data-cats="${esc((game.categories || []).join('|'))}" data-search="${esc(search)}">
      ${cover}
      <div class="card__info">
        <h3 class="card__title">${esc(game.title)}</h3>
        <p class="card__tags">${esc((game.tags || []).join(' · '))}</p>
        <div class="card__foot">${foot}</div>
      </div>
    </article>
  `;
}

function renderCatalog() {
  grid.innerHTML = GAMES.map(cardTemplate).join('');
  renderCategories();
}

/* Los contadores de categoría salen del catálogo, no de valores fijos */
function renderCategories() {
  $$('.cat').forEach((cat) => {
    const key = cat.dataset.cat;
    const total = GAMES.filter(
      (g) => g.status === 'available' && (g.categories || []).includes(key)
    ).length;

    const count = $('.cat__count', cat);
    if (!count) return;

    count.textContent =
      total === 0 ? 'Próximamente' : total === 1 ? '1 juego' : `${total} juegos`;

    cat.classList.toggle('has-games', total > 0);
  });
}

function applyFilters() {
  const cards = $$('.card', grid);
  let visible = 0;

  cards.forEach((card) => {
    const okStatus = state.filter === 'all' || card.dataset.status === state.filter;

    const cats = card.dataset.cats ? card.dataset.cats.split('|') : [];
    const okCategory = !state.category || cats.includes(state.category);

    const okQuery = !state.query || card.dataset.search.includes(state.query);

    const show = okStatus && okCategory && okQuery;
    card.classList.toggle('is-hidden', !show);
    if (show) visible += 1;
  });

  libCount.textContent =
    visible === GAMES.length ? `${GAMES.length} juegos` : `${visible} de ${GAMES.length}`;

  const vacio = visible === 0;
  emptyBox.hidden = !vacio;
  grid.hidden = vacio;

  if (vacio) {
    emptyBox.innerHTML = `
      <span class="empty__icon" aria-hidden="true">🔍</span>
      <span>No encontramos juegos con ese filtro.</span>
      <button class="chip" type="button" id="btnResetFilters">Ver todos</button>
    `;
    $('#btnResetFilters').addEventListener('click', resetFilters);
  }
}

function resetFilters() {
  state.filter = 'all';
  state.category = null;
  state.query = '';
  $('#buscar').value = '';
  $$('.chip[data-filter]').forEach((c) => {
    c.classList.toggle('is-active', c.dataset.filter === 'all');
  });
  applyFilters();
}

/* ---------------------------------------------------------
   5. Tarjeta / detalle
   --------------------------------------------------------- */

const gameById = (id) => GAMES.find((g) => g.id === id);

/* ---------------- Modal ---------------- */

const modal = $('#modal');
const modalIcon = $('#modalIcon');
const modalTitle = $('#modalTitle');
const modalText = $('#modalText');
const modalActions = $('#modalActions');

let lastFocus = null;

function openModal({ icon, title, html, actions }) {
  lastFocus = document.activeElement;

  modalIcon.textContent = icon || '🔒';
  modalTitle.textContent = title;
  modalText.innerHTML = html;

  modalActions.innerHTML = (actions || [])
    .map((a) =>
      a.href
        ? `<a class="btn ${a.variant || 'btn--play'}" href="${a.href}">${a.label}</a>`
        : `<button class="btn ${a.variant || 'btn--ghost'}" type="button" data-close>${a.label}</button>`
    )
    .join('');

  modal.hidden = false;
  document.body.style.overflow = 'hidden';
  $('.modal__close').focus();
}

function closeModal() {
  modal.hidden = true;
  document.body.style.overflow = '';
  if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
}

function openSoon(game) {
  openModal({
    icon: '🔒',
    title: `${game.title} — próximamente`,
    html: `<p>${esc(game.hint || 'Este juego todavía está en desarrollo.')}</p>
           <p style="margin-top:10px">Muy pronto vas a poder jugarlo desde acá.</p>`,
    actions: [{ label: 'Entendido' }],
  });
}

function openDetails(id) {
  const game = gameById(id);
  if (!game) return;

  if (game.status === 'soon') {
    openSoon(game);
    return;
  }

  /* Super Mario Bros.: progreso propio del juego */
  if (game.id === 'juego-2') {
    const mario = readMarioProgress();
    const completados = Math.max(0, mario.unlocked - 1);

    const html = `
      <p>${esc(game.description)}</p>
      <p style="margin-top:10px"><b style="color:#fff">Etiquetas:</b> ${esc(game.tags.join(' · '))}</p>
      <div class="modal__stats">
        <div class="modal__stat">
          <span>Niveles desbloqueados</span>
          <b>${mario.unlocked} / 27</b>
        </div>
        <div class="modal__stat">
          <span>Mejor puntaje</span>
          <b>${mario.best}</b>
        </div>
        <div class="modal__stat">
          <span>Próximo nivel</span>
          <b>${nombreNivel(mario.current)}</b>
        </div>
        <div class="modal__stat">
          <span>Completados</span>
          <b>${completados}</b>
        </div>
      </div>
    `;

    openModal({
      icon: game.glyph || '🎮',
      title: game.title,
      html,
      actions: [
        { label: '▶ Jugar ahora', href: game.url, variant: 'btn--play' },
        { label: 'Cerrar' },
      ],
    });
    return;
  }

  /* Ciudad Libre: ajustes guardados del juego */
  /* TRAFIC RACER: récord propio del juego */
  if (game.id === 'juego-4') {
    let bestTr = 0;
    try {
      const n = Number(localStorage.getItem('trafficRacer.best'));
      bestTr = Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
    } catch (e) {
      bestTr = 0;
    }

    const html = [
      '<p>' + esc(game.description) + '</p>',
      '<p style="margin-top:10px"><b style="color:#fff">Etiquetas:</b> ' + esc(game.tags.join(' · ')) + '</p>',
      '<div class="modal__stats">',
      '  <div class="modal__stat"><span>Récord</span><b>' + bestTr.toLocaleString('es-AR') + '</b></div>',
      '  <div class="modal__stat"><span>Caja</span><b>Manual / Automática</b></div>',
      '  <div class="modal__stat"><span>Escape policial</span><b>Nitro</b></div>',
      '  <div class="modal__stat"><span>Claxon / Balizas</span><b>F</b></div>',
      '</div>',
      '<p style="margin-top:12px"><b style="color:#fff">Controles:</b> W/S acelerar y frenar · A/D moverse entre los 4 carriles · SHIFT nitro · Q/E marchas (manual) · T cambiar caja · L luces · F claxon/balizas · ESPACIO freno de mano · ESC pausa.</p>',
      '<p style="margin-top:8px">Un <b style="color:#fff">roce</b> a menos de ~2 m suma puntos y nitro. Un <b style="color:#ff5a3c">choque</b> termina la carrera con efecto de colisión.</p>',
      '<p style="margin-top:8px">Cuando aparezca el <b style="color:#ff5a3c">bloqueo policial</b>, esquivá la patrulla y usá <b style="color:#5eeaff">NITRO</b> para llenar la barra de escape y perderla.</p>',
    ].join('');

    openModal({
      icon: game.glyph || '🏁',
      title: game.title,
      html,
      actions: [
        { label: '▶ Jugar ahora', href: game.url, variant: 'btn--play' },
        { label: 'Cerrar' },
      ],
    });
    return;
  }


  /* Tesla Roadster Dash: récord propio del juego */
  if (game.id === 'juego-3') {
    const record = readTeslaRecord();

    const html = `
      <p>${esc(game.description)}</p>
      <p style="margin-top:10px"><b style="color:#fff">Etiquetas:</b> ${esc(game.tags.join(' · '))}</p>
      <div class="modal__stats">
        <div class="modal__stat">
          <span>Tu récord</span>
          <b>${record.toLocaleString('es-AR')}</b>
        </div>
        <div class="modal__stat">
          <span>Giros y vuelo</span>
          <b>A / D · W / S</b>
        </div>
        <div class="modal__stat">
          <span>Nitro</span>
          <b>SHIFT</b>
        </div>
        <div class="modal__stat">
          <span>Boost</span>
          <b>ESPACIO</b>
        </div>
      </div>
    `;

    openModal({
      icon: game.glyph || '⚡',
      title: game.title,
      html,
      actions: [
        { label: '▶ Jugar ahora', href: game.url, variant: 'btn--play' },
        { label: 'Cerrar' },
      ],
    });
    return;
  }

  /* Mini-Chef Caos: récords y controles del juego */
  if (game.id === 'juego-5') {
    const record = readChefRecord('minichef.record');
    const recordCoop = readChefRecord('minichef.record2');

    const html = `
      <p>${esc(game.description)}</p>
      <p style="margin-top:10px"><b style="color:#fff">Etiquetas:</b> ${esc(game.tags.join(' · '))}</p>
      <div class="modal__stats">
        <div class="modal__stat">
          <span>Récord 1P</span>
          <b>${record.toLocaleString('es-AR')}</b>
        </div>
        <div class="modal__stat">
          <span>Récord 2P</span>
          <b>${recordCoop.toLocaleString('es-AR')}</b>
        </div>
        <div class="modal__stat">
          <span>Duración del turno</span>
          <b>90 segundos</b>
        </div>
        <div class="modal__stat">
          <span>Jugadores</span>
          <b>1–2 local</b>
        </div>
        <div class="modal__stat">
          <span>Jugador 1</span>
          <b>WASD + E</b>
        </div>
        <div class="modal__stat">
          <span>Jugador 2</span>
          <b>FLECHAS + SHIFT</b>
        </div>
      </div>
    `;

    openModal({
      icon: game.glyph || '👨‍🍳',
      title: game.title,
      html,
      actions: [
        { label: '▶ Jugar ahora', href: game.url, variant: 'btn--play' },
        { label: 'Cerrar' },
      ],
    });
    return;
  }

  /* Purble Place: récords de sus tres minijuegos */
  if (game.id === 'juego-6') {
    const cakes = readPurbleRecord('purble.cakes.best');
    const pairs = readPurbleRecord('purble.pairs.best');
    const shop = readPurbleRecord('purble.shop.best');

    const html = `
      <p>${esc(game.description)}</p>
      <p style="margin-top:10px"><b style="color:#fff">Etiquetas:</b> ${esc(game.tags.join(' · '))}</p>
      <div class="modal__stats">
        <div class="modal__stat">
          <span>Récord Comfy Cakes</span>
          <b>$${cakes.toLocaleString('es-AR')}</b>
        </div>
        <div class="modal__stat">
          <span>Récord Purble Pairs</span>
          <b>${pairs.toLocaleString('es-AR')} pts</b>
        </div>
        <div class="modal__stat">
          <span>Récord Purble Shop</span>
          <b>${shop.toLocaleString('es-AR')} pts</b>
        </div>
        <div class="modal__stat">
          <span>Minijuegos</span>
          <b>3</b>
        </div>
        <div class="modal__stat">
          <span>Dificultades</span>
          <b>Fácil · Medio · Difícil</b>
        </div>
        <div class="modal__stat">
          <span>Progreso</span>
          <b>Local</b>
        </div>
      </div>
      <p style="margin-top:12px"><b style="color:#fff">Comfy Cakes:</b> elegí forma, masa, relleno, glaseado y decoración para copiar el ticket y enviá el pastel antes de que se acabe la paciencia. Tres rechazos terminan el turno.</p>
      <p style="margin-top:8px"><b style="color:#fff">Purble Pairs:</b> encontrá todas las parejas antes de quedarte sin movimientos o de que llegue el reloj a cero. Las cartas especiales dan comodín, mezcla o tiempo.</p>
      <p style="margin-top:8px"><b style="color:#fff">Purble Shop:</b> deducí el sombrero, los ojos, la nariz y la ropa del Purble secreto. Verde = rasgo exacto, amarillo = existe en otra categoría, rojo = no está en el look.</p>
      <p style="margin-top:8px"><b style="color:#fff">Controles:</b> mouse o toque en todos los minijuegos · ESC cierra el aviso de la ventana · el botón 🔊 silencia los efectos sintetizados.</p>
    `;

    openModal({
      icon: game.glyph || '🎂',
      title: game.title,
      html,
      actions: [
        { label: '▶ Jugar ahora', href: game.url, variant: 'btn--play' },
        { label: 'Cerrar' },
      ],
    });
    return;
  }

  /* Pac-Man Neón: récord, sectores despejados y modo favorito */
  if (game.id === 'juego-7') {
    const pac = readPacmanProgress();

    const html = `
      <p>${esc(game.description)}</p>
      <p style="margin-top:10px"><b style="color:#fff">Etiquetas:</b> ${esc(game.tags.join(' · '))}</p>
      <div class="modal__stats">
        <div class="modal__stat">
          <span>Récord general</span>
          <b>${pac.best.toLocaleString('es-AR')}</b>
        </div>
        <div class="modal__stat">
          <span>Sectores despejados</span>
          <b>${pac.cleared} / 70</b>
        </div>
        <div class="modal__stat">
          <span>Mejor modo</span>
          <b>${esc(pac.mode)}</b>
        </div>
        <div class="modal__stat">
          <span>Último sector</span>
          <b>${pac.level} / 70</b>
        </div>
        <div class="modal__stat">
          <span>Píldoras comidas</span>
          <b>${pac.pellets.toLocaleString('es-AR')}</b>
        </div>
        <div class="modal__stat">
          <span>Modos de juego</span>
          <b>5</b>
        </div>
      </div>
      <p style="margin-top:12px"><b style="color:#fff">Cinco modos:</b> Clásico (70 sectores, 3 vidas), Contrarreloj (tiempo límite por sector), Supervivencia (una vida y fantasmas que aceleran), Cacería (más fantasmas y persecución constante) y Caos (seis fantasmas, laberintos sobrecargados y puntaje ×1.3).</p>
      <p style="margin-top:8px"><b style="color:#fff">Objetivo:</b> comé todas las píldoras del laberinto sin que te atrapen. Las píldoras grandes vuelven vulnerables a los fantasmas y encadenan combos; las frutas suman bonus y las vidas extra aparecen cada 12.000 puntos.</p>
      <p style="margin-top:8px"><b style="color:#fff">Controles:</b> flechas o WASD para moverte · P o ESC para pausar · R reinicia el sector · M silencia el audio · en móvil, arrastrá sobre el laberinto o usá la cruceta táctil.</p>
      <p style="margin-top:8px"><b style="color:#fff">Audio:</b> efectos procedurales inspirados en el arcade clásico (waka, sirena, fantasmas, fruta y fanfarria de nivel), sin samples ni assets con derechos.</p>
    `;

    openModal({
      icon: '🟡',
      title: game.title,
      html,
      actions: [
        { label: '▶ Jugar ahora', href: game.url, variant: 'btn--play' },
        { label: 'Cerrar' },
      ],
    });
    return;
  }

  /* Frecuencia 80: mejor hora y cintas completas */
  if (game.id === 'juego-8') {
    const best = Math.min(4, readFrecuencia80Record('frecuencia80.best'));
    const clears = readFrecuencia80Record('frecuencia80.clears');
    const hours = ['12:00 AM', '02:00 AM', '04:00 AM', '06:00 AM'];
    const bestHour = best > 0 ? hours[best - 1] : 'Sin registro';

    const html = `
      <p>${esc(game.description)}</p>
      <p style="margin-top:10px"><b style="color:#fff">Etiquetas:</b> ${esc(game.tags.join(' · '))}</p>
      <div class="modal__stats">
        <div class="modal__stat">
          <span>Mejor hora alcanzada</span>
          <b>${bestHour}</b>
        </div>
        <div class="modal__stat">
          <span>Cintas completas</span>
          <b>${clears}</b>
        </div>
        <div class="modal__stat">
          <span>Entidades</span>
          <b>3</b>
        </div>
        <div class="modal__stat">
          <span>Turno</span>
          <b>12 AM → 06 AM</b>
        </div>
        <div class="modal__stat">
          <span>Ventana de análisis</span>
          <b>8 segundos</b>
        </div>
        <div class="modal__stat">
          <span>Audio</span>
          <b>Procedural</b>
        </div>
      </div>
      <p style="margin-top:12px"><b style="color:#fff">Sintonizador:</b> cada amenaza trae una portadora. Girá la perilla o usá los botones finos hasta que la lectura quede fijada en la frecuencia objetivo. Solo entonces podés analizar la firma.</p>
      <p style="margin-top:8px"><b style="color:#fff">Firma de la voz:</b> una onda limpia y orgánica es humana; una onda cuadrada, rota o con picos de ring-mod es síntesis. Si aceptás una síntesis o bloqueás a un humano, la entidad ataca.</p>
      <p style="margin-top:8px"><b style="color:#fff">Energía:</b> las puertas cerradas consumen batería. Si el tiempo vence con la puerta cerrada, la puerta resiste una vez pero pierde energía; si está abierta, la entidad entra.</p>
      <p style="margin-top:8px"><b style="color:#fff">Controles:</b> mouse o toque en puertas, cámaras, perilla, botones finos y veredictos · teclas de dirección para ajustar la perilla cuando tiene foco · M silencia el audio · ESC no se usa dentro del juego.</p>
    `;

    openModal({
      icon: game.glyph || '📼',
      title: game.title,
      html,
      actions: [
        { label: '▶ Jugar ahora', href: game.url, variant: 'btn--play' },
        { label: 'Cerrar' },
      ],
    });
    return;
  }

  const { profile, ranking } = readSugarProgress();
  const best = profile ? ranking.find((e) => norm(e.name) === norm(profile.name)) : null;
  const top = ranking[0];
  const totalGames = ranking.reduce((sum, e) => sum + (Number(e.games) || 0), 0);

  const html = `
    <p>${esc(game.description)}</p>
    <p style="margin-top:10px"><b style="color:#fff">Etiquetas:</b> ${esc(game.tags.join(' · '))}</p>
    <div class="modal__stats">
      <div class="modal__stat">
        <span>Tu récord</span>
        <b>${best ? best.best : '—'}</b>
      </div>
      <div class="modal__stat">
        <span>Mejor piloto</span>
        <b>${top ? `${top.icon || ''} ${esc(top.name)}`.trim() : '—'}</b>
      </div>
      <div class="modal__stat">
        <span>Partidas jugadas</span>
        <b>${totalGames}</b>
      </div>
      <div class="modal__stat">
        <span>Pilotos registrados</span>
        <b>${ranking.length}</b>
      </div>
    </div>
  `;

  openModal({
    icon: game.glyph || '🎮',
    title: game.title,
    html,
    actions: [
      { label: '▶ Jugar ahora', href: game.url, variant: 'btn--play' },
      { label: 'Cerrar' },
    ],
  });
}

/* ---------------------------------------------------------
   6. Aviso flotante
   --------------------------------------------------------- */

const toastEl = $('#toast');
let toastTimer = null;

function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('is-visible');

  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2800);
}

/* ---------------------------------------------------------
   7. Eventos globales
   --------------------------------------------------------- */

document.addEventListener('click', (e) => {
  const target = e.target.closest('[data-close], [data-soon], [data-soon-card], [data-cat], [data-scroll], [data-details]');
  if (!target) return;

  /* Cerrar modal */
  if (target.hasAttribute('data-close')) {
    closeModal();
    return;
  }

  /* Secciones no disponibles */
  if (target.hasAttribute('data-soon')) {
    toast(target.dataset.soon);
    return;
  }

  /* Juego todavía no creado */
  if (target.hasAttribute('data-soon-card')) {
    const game = gameById(target.dataset.soonCard);
    if (game) openSoon(game);
    return;
  }

  /* Categoría */
  if (target.hasAttribute('data-cat')) {
    const cat = target.dataset.cat;
    state.category = state.category === cat ? null : cat;
    state.filter = 'all';
    $('#buscar').value = '';
    state.query = '';

    $$('.chip[data-filter]').forEach((c) => {
      c.classList.toggle('is-active', c.dataset.filter === 'all');
    });

    applyFilters();

    const visibles = $$('.card:not(.is-hidden)', grid).length;
    toast(
      visibles > 0
        ? `Mostrando ${cat} · ${visibles} juego${visibles === 1 ? '' : 's'}`
        : `Todavía no hay juegos de ${cat}`
    );

    $('#biblioteca').scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }

  /* Navegación interna */
  if (target.hasAttribute('data-scroll')) {
    const where = target.dataset.scroll;
    if (where === 'top') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      $(`#${where}`).scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    $$('.subnav__link').forEach((l) => {
      l.classList.toggle('is-active', l.dataset.scroll === where);
    });
    return;
  }

  /* Ver detalles */
  if (target.hasAttribute('data-details')) {
    openDetails(target.dataset.details);
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && !modal.hidden) closeModal();
});

/* Modal: clic en el fondo (ya cubierto por data-close) */
modal.addEventListener('click', (e) => {
  if (e.target === modal) closeModal();
});

/* ---------------------------------------------------------
   8. Filtros y buscador
   --------------------------------------------------------- */

$$('.chip[data-filter]').forEach((chip) => {
  chip.addEventListener('click', () => {
    state.filter = chip.dataset.filter;
    state.category = null;

    $$('.chip[data-filter]').forEach((c) => c.classList.toggle('is-active', c === chip));

    applyFilters();
  });
});

$('#buscar').addEventListener('input', (e) => {
  state.query = norm(e.target.value.trim());
  applyFilters();
});

/* ---------------------------------------------------------
   9. Perfil y progreso en la interfaz
   --------------------------------------------------------- */

function renderProfile() {
  const { profile, ranking } = readSugarProgress();
  const nameEl = $('#userName');
  const iconEl = $('#userIcon');
  const meta = $('#heroMeta');

  if (profile && profile.name) {
    nameEl.textContent = profile.name;
    iconEl.textContent = profile.icon || '🎮';

    const mine = ranking.find((e) => norm(e.name) === norm(profile.name));
    const best = mine ? mine.best : 0;

    meta.innerHTML =
      `Continuás como <b>${esc(profile.name)}</b> · Tu récord: <b>${best}</b> puntos`;

    return;
  }

  const top = ranking[0];
  nameEl.textContent = 'Invitado';
  iconEl.textContent = '🎮';

  meta.innerHTML = top
    ? `Mejor piloto: <b>${top.icon || ''} ${esc(top.name)}</b> con <b>${top.best}</b> puntos`
    : 'Todavía no jugaste. <b>¡Probá una partida!</b>';
}

/* ---------------------------------------------------------
   10. Música ambiental
   --------------------------------------------------------- */

const btnMusic = $('#btnMusic');
const musicText = $('.music__text', btnMusic);

function renderMusicButton() {
  const on = Ambiente.enabled;

  btnMusic.classList.toggle('is-on', on);
  btnMusic.setAttribute('aria-pressed', String(on));
  btnMusic.title = on ? 'Desactivar la música ambiental' : 'Activar la música ambiental';
  musicText.textContent = on ? 'Música' : 'Silencio';
}

btnMusic.addEventListener('click', () => {
  Ambiente.toggle();
});

Ambiente.onChange(renderMusicButton);

/* ---------------------------------------------------------
   11. Arranque
   --------------------------------------------------------- */

renderCatalog();
applyFilters();
renderProfile();
renderMusicButton();

/* La música arranca con el primer gesto del usuario */
Ambiente.armAutoStart();

/* Refresca el progreso si el usuario vuelve desde el juego */
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) renderProfile();
});

window.addEventListener('focus', renderProfile);
