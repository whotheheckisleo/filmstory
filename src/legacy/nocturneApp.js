/* Filmstory Round 3 — shared application engine.
   One information architecture, rendered identically for every visual theme.
   Themes only supply CSS; no behaviour lives in a theme file. */
export function startNocturneApp(D, options = {}) {
  if (document.body.dataset.nocturneStarted === '1') return;
  document.body.dataset.nocturneStarted = '1';
  document.body.classList.toggle('no-meta', D.allTime.directors.length === 0);
  const castLoader = options && typeof options.loadFilmCastCharacters === 'function' ? options.loadFilmCastCharacters : null;
  const castLoadRequests = new Set();
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MODES = ['all', 'year', 'films', 'directors', 'cast', 'calendar', 'ratings', 'world', 'watchlist'];
  const RATING_COLS = ['0.5', '1', '1.5', '2', '2.5', '3', '3.5', '4', '4.5', '5', 'unrated'];
  const MODE_KEY = { all: 'all', year: 'year', films: 'films', directors: 'directors', cast: 'cast', calendar: 'calendar', ratings: 'ratings', world: 'world', watchlist: 'watchlist' };
  const WATCHLIST_FILTER_KEYS = ['genre', 'language', 'country', 'year', 'runtime'];
  const WATCHLIST_MULTI_KEYS = ['genre', 'language', 'country', 'year'];
  const WATCHLIST_FILTER_LABELS = { genre: 'Genre', language: 'Language', country: 'Country', year: 'Year', runtime: 'Runtime' };
  const WATCHLIST_FILTER_SEARCH = { genre: 'genres', language: 'languages', country: 'countries', year: 'years' };
  const WATCHLIST_FILTER_DEFAULTS = { genre: 'All genres', language: 'All languages', country: 'All countries', year: 'All years' };
  const PEOPLE_PAGE_SIZE = 16;
  function watchlistDefaultFilters() {
    return { genre: [], language: [], country: [], year: [], runtimeMin: null, runtimeMax: null };
  }
  const STATS_SECTION_SLUGS = {
    'stats-top-films': 'top-films',
    'stats-most-watched': 'most-watched',
    'stats-activity': 'activity',
    'stats-milestones': 'milestones',
    'stats-decades': 'decades',
    'stats-discover': 'genres',
    'stats-directors': 'directors',
    'stats-actors': 'cast',
    'stats-crew': 'crew',
    'stats-breakdown': 'filters',
    'stats-world': 'world',
    'stats-highlow': 'extremes',
    'stats-year-films': 'films',
  };
  const STATS_SECTION_SLUG_SET = new Set(Object.values(STATS_SECTION_SLUGS));
  const RANK_RATED_MIN = 3;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const round2 = (n) => Math.round(n * 100) / 100;
  const ratingWord = (v) => (v == null ? '—' : Number.isInteger(v) ? String(v) : v.toFixed(1));
  const fmtAvg = (n) => (n == null ? '—' : n.toFixed(2));
  const ratingKey = (r) => (r == null ? 'unrated' : String(r));
  const firstYearKey = (f) => (f.dated && f.firstWatched ? f.firstWatched.slice(0, 4) : 'nodate');
  // Diary order: watched date, logged date, later CSV row, then film id.
  const compareDiaryEntries = (a, b) => a.date.localeCompare(b.date) || (a.loggedDate || '').localeCompare(b.loggedDate || '') || ((a.row || 0) - (b.row || 0)) || a.filmId.localeCompare(b.filmId);
  function latestFilmEntry(f, scope) {
    if (scope.isAll) {
      if (!f.dated || !f.lastWatched) return null;
      return { date: f.lastWatched, loggedDate: f.lastWatchedLoggedDate || '', row: f.lastWatchedRow || 0, filmId: f.id };
    }
    let latest = null;
    for (const entry of scope.entries) {
      if (entry.filmId !== f.id) continue;
      if (!latest || compareDiaryEntries(entry, latest) > 0) latest = entry;
    }
    return latest;
  }
  function compareFilmWatchOrder(a, b, scope) {
    const ea = latestFilmEntry(a, scope);
    const eb = latestFilmEntry(b, scope);
    if (!ea && !eb) return a.title.localeCompare(b.title);
    if (!ea) return 1;
    if (!eb) return -1;
    return eb.date.localeCompare(ea.date) || eb.loggedDate.localeCompare(ea.loggedDate) || (eb.row - ea.row) || eb.filmId.localeCompare(ea.filmId);
  }
  const colName = (col) => (col === 'unrated' ? 'Not rated' : `${ratingWord(Number(col))}★`);
  const posterSafeHtml = (src, title, extraAttrs = '') => `<span class="poster-fallback" aria-hidden="true">${esc(title)}</span>${src ? `<img src="${src}" alt="" loading="lazy"${extraAttrs}>` : ''}`;
  const filmDirectors = (f) => {
    if (!f) return [];
    if (Array.isArray(f.directors) && f.directors.length) return f.directors;
    return f.director ? [f.director] : [];
  };
  const creditSuffix = (f) => {
    const dirs = filmDirectors(f);
    return dirs.length ? `, directed by ${esc(dirs.join(', '))}` : '';
  };
  const HAS_POSTERS = D.films.some((f) => f.poster);
  function starString(rating) {
    if (rating == null) return '';
    const full = Math.floor(rating);
    const half = rating - full >= 0.5;
    const empty = 5 - full - (half ? 1 : 0);
    return '★'.repeat(full)
      + (half ? '<span class="star-half"><span class="star-off">☆</span><span class="star-on">★</span></span>' : '')
      + '☆'.repeat(empty);
  }
  function fmtDate(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return `${d} ${D.monthsShort[m - 1]} ${y}`;
  }
  function fmtDateShort(iso) {
    const [, m, d] = iso.split('-').map(Number);
    return `${d} ${D.monthsShort[m - 1]}`;
  }
  function fmtDateLong(iso) {
    const date = new Date(`${iso}T12:00:00`);
    return `${D.weekdays[date.getDay()].slice(0, 3)} ${fmtDate(iso)}`;
  }
  function svgEl(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    Object.entries(attrs).forEach(([k, v]) => { if (v != null) el.setAttribute(k, v); });
    return el;
  }
  function niceMax(max) { return max <= 4 ? 4 : Math.ceil(max / 4) * 4; }
  function shuffleCopy(list) {
    const arr = list.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }
  let topDrag = null;
  let topDragMoved = false;
  let topTouchActive = false;
  let lastPointerType = 'mouse';
  let topFlowPos = 0;
  let topFlowApplied = 0;
  let topFlowLast = 0;
  const TOP_FLOW_SPEED = 42;
  function topCarouselFlowFrame(ts) {
    const dt = Math.min(64, topFlowLast ? ts - topFlowLast : 16);
    topFlowLast = ts;
    if (!document.hidden && !topDrag && !topTouchActive) {
      const track = $('.top-carousel-track');
      if (track) {
        const tiles = track.querySelectorAll('.film-tile');
        const half = Math.floor(tiles.length / 2);
        if (half > 0) {
          const step = tiles[1].offsetLeft - tiles[0].offsetLeft;
          const cycle = step * half;
          if (cycle > 0) {
            const current = track.scrollLeft;
            if (Math.abs(current - topFlowApplied) > 2) topFlowPos = current;
            topFlowPos += (TOP_FLOW_SPEED * dt) / 1000;
            if (topFlowPos >= cycle) topFlowPos -= cycle * Math.floor(topFlowPos / cycle);
            track.scrollLeft = topFlowPos;
            topFlowApplied = topFlowPos;
          }
        }
      }
    }
    window.requestAnimationFrame(topCarouselFlowFrame);
  }
  function levelFor(count) { return Math.min(4, Math.max(1, count)); }

  // ---------- State ----------
  const state = {
    mode: 'all', scope: 'all', view: 'overview', record: null, section: null, heroFavorite: null,
    groupBy: 'rating', sortBy: 'rating', filmLayout: HAS_POSTERS ? 'wall' : 'index',
    selectedDate: null, focusMonth: null, calMonth: null,
    slice: null, compare: false, statsRanks: { discover: 'watched', directors: 'watched', actors: 'watched', cast: 'watched', crew: 'watched' },
    selection: { row: null, col: null },
    filmListExpanded: false, dirExpanded: false, expandedGroups: new Set(),
    watchlistFilters: watchlistDefaultFilters(), watchlistSort: 'added',
    watchlistJob: null, watchlistOpenFilter: null,
    directorsSort: 'count', hideDirectorsUnder3: false, directorsPage: 1,
    castSort: 'count', hideCastUnder3: false, castPage: 1,
  };
  let historyStack = [];
  let focusStack = [];
  let liveRegion = null;
  let cache = {};
  function invalidate() { cache = {}; }
  function ensureLiveRegion() {
    if (!liveRegion) {
      liveRegion = document.createElement('div');
      liveRegion.id = 'appLiveStatus';
      liveRegion.className = 'sr-only';
      liveRegion.setAttribute('role', 'status');
      liveRegion.setAttribute('aria-live', 'polite');
      liveRegion.setAttribute('aria-atomic', 'true');
      document.body.appendChild(liveRegion);
    }
    return liveRegion;
  }
  function announce(message) { ensureLiveRegion().textContent = message; }
  function focusHeading(selector) {
    const el = $(selector);
    if (!el) return;
    el.setAttribute('tabindex', '-1');
    el.focus({ preventScroll: true });
  }
  function focusMainHeading() { focusHeading(state.view === 'record' ? '.record-title' : '.view-head h1'); }
  function focusSelectorFor(el) {
    if (!el || el === document.body) return null;
    if (el.id) return `#${CSS.escape(el.id)}`;
    const attrs = ['data-action', 'data-type', 'data-key', 'data-scope', 'data-month', 'data-date', 'data-col', 'data-row', 'data-group-index', 'data-kind'];
    const parts = attrs.map((a) => el.getAttribute(a)).filter((v) => v != null && v !== '');
    if (!parts.length) return null;
    const selector = attrs.map((a) => (el.getAttribute(a) != null && el.getAttribute(a) !== '' ? `[${a}="${CSS.escape(el.getAttribute(a))}"]` : '')).join('');
    return selector && parts.length ? selector : null;
  }
  function viewAnnouncement() {
    if (state.view === 'record' && state.record) return `${$('.record-title')?.textContent || 'Record'} — record.`;
    if (state.mode === 'all') return 'All time film stats.';
    if (state.mode === 'year') return `${scopeLabel()} film stats.`;
    if (state.mode === 'films') return `Films, ${scopeLabel()}.`;
    if (state.mode === 'directors') return `Directors, ${D.allTime.directors.length} people.`;
    if (state.mode === 'cast') return `Cast, ${D.allTime.actors.length} people.`;
    if (state.mode === 'calendar') return `Calendar, ${scopeLabel()}.`;
    if (state.mode === 'world') return 'World map and countries.';
    if (state.mode === 'watchlist') return `Watchlist, ${(D.watchlistFilms || []).length} films.`;
    return 'Ratings over time, all films.';
  }
  function normScope(v) {
    if (v === 'all' || v == null) return 'all';
    const n = Number(v);
    return D.years.includes(n) ? n : 'all';
  }
  const scopeLabel = (scope = state.scope) => (scope === 'all' ? 'All time' : String(scope));
  const currentScope = () => D.getScope(state.scope);
  const isCompact = () => window.matchMedia('(max-width: 1120px)').matches;
  const isPhone = () => window.matchMedia('(max-width: 760px)').matches;

  function snapshot() {
    return {
      mode: state.mode, scope: state.scope, view: state.view,
      record: state.record ? { ...state.record } : null,
      selectedDate: state.selectedDate, focusMonth: state.focusMonth, calMonth: state.calMonth,
      slice: state.slice ? { ...state.slice } : null, compare: state.compare, statsRanks: { ...state.statsRanks },
      selection: { ...state.selection },
      filmListExpanded: state.filmListExpanded, dirExpanded: state.dirExpanded,
      filmLayout: state.filmLayout,
      expandedGroups: [...state.expandedGroups],
      section: state.section,
      heroFavorite: state.heroFavorite,
      watchlistFilters: {
        genre: [...state.watchlistFilters.genre],
        language: [...state.watchlistFilters.language],
        country: [...state.watchlistFilters.country],
        year: [...state.watchlistFilters.year],
        runtimeMin: state.watchlistFilters.runtimeMin,
        runtimeMax: state.watchlistFilters.runtimeMax,
      },
      watchlistSort: state.watchlistSort,
      directorsSort: state.directorsSort, hideDirectorsUnder3: state.hideDirectorsUnder3, directorsPage: state.directorsPage,
      castSort: state.castSort, hideCastUnder3: state.hideCastUnder3, castPage: state.castPage,
      scrollY: typeof window !== 'undefined' ? window.scrollY : 0,
    };
  }
  function restore(snap) {
    Object.assign(state, snap);
    delete state.scrollY;
    state.section = snap.section || null;
    state.record = snap.record ? { ...snap.record } : null;
    state.slice = snap.slice ? { ...snap.slice } : null;
    state.selection = { ...snap.selection };
    state.expandedGroups = new Set(snap.expandedGroups || []);
    state.statsRanks = { discover: 'watched', directors: 'watched', actors: 'watched', cast: 'watched', crew: 'watched', ...(snap.statsRanks || {}) };
    const wf = snap.watchlistFilters || {};
    state.watchlistFilters = {
      genre: Array.isArray(wf.genre) ? wf.genre.map(String) : [],
      language: Array.isArray(wf.language) ? wf.language.map(String) : [],
      country: Array.isArray(wf.country) ? wf.country.map(String) : [],
      year: Array.isArray(wf.year) ? wf.year.map(String) : [],
      runtimeMin: typeof wf.runtimeMin === 'number' ? wf.runtimeMin : null,
      runtimeMax: typeof wf.runtimeMax === 'number' ? wf.runtimeMax : null,
    };
    state.watchlistSort = snap.watchlistSort || 'added';
    state.watchlistOpenFilter = null;
    state.directorsSort = ['count', 'rating', 'az', 'za'].includes(snap.directorsSort) ? snap.directorsSort : 'count';
    state.hideDirectorsUnder3 = Boolean(snap.hideDirectorsUnder3);
    state.directorsPage = Math.max(1, Math.trunc(Number(snap.directorsPage) || 1));
    state.castSort = ['count', 'rating', 'az', 'za'].includes(snap.castSort) ? snap.castSort : 'count';
    state.hideCastUnder3 = Boolean(snap.hideCastUnder3);
    state.castPage = Math.max(1, Math.trunc(Number(snap.castPage) || 1));
  }

  function syncHash() {
    let h;
    if (state.view === 'record' && state.record) h = `record/${state.scope}/${state.record.type}/${encodeURIComponent(state.record.key)}`;
    else if (state.mode === 'ratings') h = 'ratings';
    else if (state.mode === 'world') h = 'world';
    else if (state.mode === 'watchlist') h = 'watchlist';
    else if (state.mode === 'directors') h = 'directors';
    else if (state.mode === 'cast') h = 'cast';
    else if (state.mode === 'all') h = state.section ? `all/${state.section}` : 'all';
    else if (state.mode === 'year') {
      const year = state.scope === 'all' ? D.years[D.years.length - 1] : state.scope;
      h = `year/${year}${state.section ? `/${state.section}` : ''}`;
    } else h = `${state.mode}/${state.scope}`;
    try { history.replaceState(null, '', `#${h}`); } catch (e) { /* file:// */ }
  }
  function parseHash() {
    const raw = location.hash.replace(/^#/, '');
    if (!raw) return false;
    const parts = raw.split('/');
    if (parts[0] === 'record' && parts.length >= 4) {
      state.view = 'record';
      state.scope = normScope(decodeURIComponent(parts[1]));
      state.record = { type: parts[2], key: decodeURIComponent(parts.slice(3).join('/')) };
      state.mode = 'films';
      state.section = null;
      return true;
    }
    let requestedMode = parts[0];
    if (requestedMode === 'breakdown') requestedMode = 'all';
    if (requestedMode === 'stats') requestedMode = parts[1] && parts[1] !== 'all' ? 'year' : 'all';
    if (MODES.includes(requestedMode)) {
      state.mode = requestedMode;
      state.view = 'overview';
      state.record = null;
      state.section = null;
      let scope = (requestedMode === 'ratings' || requestedMode === 'all' || requestedMode === 'world' || requestedMode === 'watchlist' || requestedMode === 'directors' || requestedMode === 'cast') ? 'all' : normScope(parts[1] ? decodeURIComponent(parts[1]) : 'all');
      if ((requestedMode === 'calendar' || requestedMode === 'year') && (scope === 'all' || !D.years.includes(Number(scope)))) {
        scope = D.years[D.years.length - 1];
      }
      state.scope = scope;
      if (requestedMode === 'all' || requestedMode === 'year') {
        const slugPart = parts[requestedMode === 'all' ? 1 : 2];
        const slug = slugPart ? decodeURIComponent(slugPart) : '';
        if (slug && STATS_SECTION_SLUG_SET.has(slug)) state.section = slug;
      }
      return true;
    }
    return false;
  }
  function clearTransient() {
    state.selectedDate = null;
    state.focusMonth = null;
    state.calMonth = null;
    state.slice = null;
    state.filmListExpanded = false;
    state.dirExpanded = false;
    state.selection = { row: null, col: null };
    state.expandedGroups = new Set();
  }

  // ---------- Header & scope ----------
  function renderHeader() {
    let activeBtn = null;
    $$('.nav-tab').forEach((btn) => {
      const active = btn.dataset.mode === state.mode;
      btn.classList.toggle('is-active', active);
      if (active) { btn.setAttribute('aria-current', 'page'); activeBtn = btn; }
      else btn.removeAttribute('aria-current');
    });
    const nav = $('.main-nav');
    if (nav && activeBtn && nav.dataset.activeMode !== state.mode) {
      nav.dataset.activeMode = state.mode;
      if (nav.scrollWidth > nav.clientWidth) {
        const navRect = nav.getBoundingClientRect();
        const btnRect = activeBtn.getBoundingClientRect();
        const btnLeft = btnRect.left - navRect.left + nav.scrollLeft;
        if (btnLeft < nav.scrollLeft + 4 || btnLeft + btnRect.width > nav.scrollLeft + nav.clientWidth - 4) {
          nav.scrollLeft = Math.max(0, btnLeft - (nav.clientWidth - btnRect.width) / 2);
        }
      }
    }
    const host = $('#scopeControl');
    if (host) host.innerHTML = '';
  }

  // ---------- Search ----------
  const searchIndex = [];
  D.films.forEach((f) => searchIndex.push({ kind: 'Films', label: f.title, sub: `${f.year}${filmDirectors(f).length ? ' · ' + filmDirectors(f).join(', ') : ''}`, type: 'film', key: f.id, poster: f.poster, n: norm(`${f.title} ${filmDirectors(f).join(' ')} ${f.cast.join(' ')}`) }));
  D.allTime.directors.forEach((g) => searchIndex.push({ kind: 'Directors', label: g.label, sub: `${g.count} film${g.count === 1 ? '' : 's'} · avg ${fmtAvg(g.avg)}`, type: 'director', key: g.label, n: norm(g.label) }));
  D.allTime.actors.forEach((g) => searchIndex.push({ kind: 'Actors', label: g.label, sub: `${g.count} film${g.count === 1 ? '' : 's'}`, type: 'actor', key: g.label, n: norm(g.label) }));
  D.allTime.genres.forEach((g) => searchIndex.push({ kind: 'Genres', label: g.label, sub: `${g.count} films`, type: 'genre', key: g.label, n: norm(g.label) }));
  D.allTime.countries.forEach((g) => searchIndex.push({ kind: 'Countries', label: g.label, sub: `${g.count} films`, type: 'country', key: g.label, n: norm(g.label) }));
  D.allTime.languages.forEach((g) => searchIndex.push({ kind: 'Languages', label: g.label, sub: `${g.count} films`, type: 'language', key: g.label, n: norm(g.label) }));
  D.allTime.decades.forEach((g) => searchIndex.push({ kind: 'Decades', label: g.label, sub: `${g.count} films`, type: 'decade', key: g.label, n: norm(g.label) }));
  const kindOrder = ['Films', 'Directors', 'Actors', 'Genres', 'Countries', 'Languages', 'Decades'];
  let activeSearchIndex = 0;
  let currentSearchResults = [];

  function hideSearch() {
    const box = $('#searchResults');
    const input = $('#globalSearch');
    if (box) { box.hidden = true; box.innerHTML = ''; }
    if (input) {
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
    }
    activeSearchIndex = 0;
    currentSearchResults = [];
  }
  function updateSearchActive(index) {
    const box = $('#searchResults');
    const input = $('#globalSearch');
    if (!box || !currentSearchResults.length) return;
    const count = currentSearchResults.length;
    activeSearchIndex = ((index % count) + count) % count;
    $$('.sr-item', box).forEach((btn, i) => {
      btn.classList.toggle('is-first', i === activeSearchIndex);
      btn.setAttribute('aria-selected', i === activeSearchIndex ? 'true' : 'false');
      if (i === activeSearchIndex) {
        input.setAttribute('aria-activedescendant', btn.id);
        btn.scrollIntoView({ block: 'nearest' });
      }
    });
    const item = currentSearchResults[activeSearchIndex];
    announce(`${item.label}, ${item.kind.replace(/s$/, '')}. Result ${activeSearchIndex + 1} of ${count}.`);
  }
  function renderSearch() {
    const input = $('#globalSearch');
    const box = $('#searchResults');
    const q = norm(input.value.trim());
    if (!q) { hideSearch(); return; }
    const matches = searchIndex.map((item) => {
      const idx = item.n.indexOf(q);
      if (idx === -1) return null;
      return { item, score: idx === 0 || item.n.startsWith(q) ? 0 : 1 };
    }).filter(Boolean).sort((a, b) => a.score - b.score || kindOrder.indexOf(a.item.kind) - kindOrder.indexOf(b.item.kind) || a.item.label.localeCompare(b.item.label));
    const chosen = [];
    const perKind = {};
    for (const m of matches) {
      perKind[m.item.kind] = (perKind[m.item.kind] || 0) + 1;
      if (perKind[m.item.kind] > 4) continue;
      chosen.push(m.item);
      if (chosen.length >= 12) break;
    }
    currentSearchResults = chosen;
    activeSearchIndex = 0;
    box.setAttribute('role', 'listbox');
    box.setAttribute('aria-label', 'Search results');
    if (!chosen.length) {
      box.innerHTML = `<div class="sr-empty">Nothing matches “${esc(input.value.trim())}”.</div>`;
      input.removeAttribute('aria-activedescendant');
      announce(`Nothing matches ${input.value.trim()}.`);
    } else {
      let html = '';
      let lastKind = null;
      chosen.forEach((item, i) => {
        if (item.kind !== lastKind) { html += `<div class="sr-group" aria-hidden="true">${item.kind}</div>`; lastKind = item.kind; }
        const thumb = item.type === 'film' && item.poster ? `<img class="sr-thumb" src="${item.poster}" alt="">` : '';
        html += `<button type="button" id="sr-opt-${i}" role="option" aria-selected="${i === 0 ? 'true' : 'false'}" class="sr-item${i === 0 ? ' is-first' : ''}${thumb ? '' : ' no-thumb'}" data-action="search-pick" data-type="${item.type}" data-key="${esc(item.key)}">
          ${thumb}
          <span><span class="sr-title">${esc(item.label)}</span><span class="sr-sub">${esc(item.sub)}</span></span>
          <span class="sr-kind">${item.kind.replace(/s$/, '')}</span>
        </button>`;
      });
      box.innerHTML = html;
      input.setAttribute('aria-activedescendant', 'sr-opt-0');
      announce(`${chosen.length} search result${chosen.length === 1 ? '' : 's'}. Use the up and down arrow keys to move between results, then press Enter to open one.`);
    }
    box.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  }

  // ---------- Common view head ----------
  function viewHead(title, sub, hint) {
    return `<header class="view-head"><h1>${esc(title)}</h1>${sub ? `<p class="view-sub">${sub}</p>` : ''}${hint ? `<p class="view-hint">${hint}</p>` : ''}</header>`;
  }
  function starsHtml(rating) {
    return rating == null ? '<span class="unrated-label">Not rated</span>' : `<span class="stars" aria-hidden="true">${starString(rating)}</span><span class="num">${ratingWord(rating)}</span>`;
  }

  // ============================================================
  // FILMS MODE
  // ============================================================
  function filmReleaseKey(f) {
    const date = f.releaseDate ? String(f.releaseDate).slice(0, 10) : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
    return f.year > 0 ? `${String(f.year).padStart(4, '0')}-00-00` : '0000-00-00';
  }
  function sortFilmsInGroup(films, sortBy, scope) {
    const arr = films.slice();
    if (sortBy === 'title') return arr.sort((a, b) => a.title.localeCompare(b.title));
    if (sortBy === 'title-desc') return arr.sort((a, b) => b.title.localeCompare(a.title));
    if (sortBy === 'release-desc') return arr.sort((a, b) => filmReleaseKey(b).localeCompare(filmReleaseKey(a)) || (b.rating ?? -1) - (a.rating ?? -1) || a.title.localeCompare(b.title));
    if (sortBy === 'release-asc') return arr.sort((a, b) => filmReleaseKey(a).localeCompare(filmReleaseKey(b)) || (b.rating ?? -1) - (a.rating ?? -1) || a.title.localeCompare(b.title));
    if (sortBy === 'watched') {
      return arr.sort((a, b) => compareFilmWatchOrder(a, b, scope) || (b.rating ?? -1) - (a.rating ?? -1) || a.title.localeCompare(b.title));
    }
    return arr.sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.year - a.year || a.title.localeCompare(b.title));
  }
  function buildWallGroups(scope) {
    const key = `${state.groupBy}|${state.sortBy}|${state.scope}`;
    if (cache.wall && cache.wall.key === key) return cache.wall.groups;
    const map = new Map();
    scope.films.forEach((f) => {
      let keys;
      if (state.groupBy === 'rating') keys = [ratingKey(f.rating)];
      else if (state.groupBy === 'decade') keys = [`${Math.floor(f.year / 10) * 10}s`];
      else if (state.groupBy === 'genre') keys = f.genres.slice();
      else if (state.groupBy === 'country') keys = [f.country];
      else keys = [f.language];
      keys.forEach((k) => {
        if (!map.has(k)) map.set(k, { key: k, films: [] });
        map.get(k).films.push(f);
      });
    });
    const groups = [...map.values()].map((g) => {
      const rated = g.films.filter((f) => f.rating != null);
      const avg = rated.length ? round2(rated.reduce((s, f) => s + f.rating, 0) / rated.length) : null;
      const avgYear = Math.round(g.films.reduce((s, f) => s + f.year, 0) / g.films.length);
      const label = state.groupBy === 'rating' ? (g.key === 'unrated' ? 'Not rated' : `${ratingWord(Number(g.key))}★`) : g.key;
      return { key: g.key, label, films: sortFilmsInGroup(g.films, state.sortBy, scope), count: g.films.length, share: (g.films.length / scope.filmCount) * 100, avg, avgYear };
    });
    groups.sort((a, b) => {
      if (state.groupBy === 'rating') {
        if (a.key === 'unrated') return 1;
        if (b.key === 'unrated') return -1;
        return Number(b.key) - Number(a.key);
      }
      if (state.groupBy === 'decade') return parseInt(b.key, 10) - parseInt(a.key, 10);
      return b.count - a.count || a.label.localeCompare(b.label);
    });
    cache.wall = { key, groups };
    return groups;
  }
  function tileHtml(f, groupBy, decorative = false) {
    const rate = groupBy !== 'rating' ? `<p class="tile-rating">${f.rating == null ? '<span class="unrated-label">Not rated</span>' : `${ratingWord(f.rating)}★`}</p>` : '';
    const art = posterSafeHtml(f.poster, f.title, ' width="400" height="600"');
    const hiddenAttrs = decorative ? ' aria-hidden="true"' : '';
    const tabAttr = decorative ? ' tabindex="-1"' : '';
    return `<figure class="film-tile${f.poster ? '' : ' is-fallback'}"${hiddenAttrs}>
      <button type="button" class="tile-poster${f.poster ? '' : ' tile-fallback'}" data-action="open-record" data-type="film" data-key="${f.id}" aria-label="Open ${esc(f.title)} — ${f.year}${creditSuffix(f)}"${tabAttr}>${art}</button>
      <figcaption class="tile-info">
        <button type="button" class="tile-title" data-action="open-record" data-type="film" data-key="${f.id}" tabindex="-1" aria-hidden="true" title="${esc(f.title)}">${esc(f.title)}</button>
        <p class="tile-meta">${f.year}</p>
        ${rate}
      </figcaption>
    </figure>`;
  }
  function filmIndexRowHtml(f, groupBy, scope) {
    const when = f.dated ? viewText(f, scope) : 'No date';
    const tail = groupBy === 'rating'
      ? (f.watchCount > 1 ? `${f.watchCount}×` : '')
      : (f.rating == null ? '—' : `${ratingWord(f.rating)}★`);
    const ratingLabel = f.rating == null ? 'Not rated' : `Rated ${ratingWord(f.rating)} out of 5`;
    return `<button type="button" class="film-index-row" data-action="open-record" data-type="film" data-key="${f.id}" aria-label="Open ${esc(f.title)}, ${f.year}, ${esc(when)}, ${esc(ratingLabel)}">
      <span class="fi-title">${esc(f.title)}</span>
      <span class="fi-meta">${f.year} · ${esc(when)}</span>
      <span class="fi-tail">${esc(tail)}</span>
    </button>`;
  }
  function yearTabsHtml(activeScope) {
    return D.years.slice().reverse().map((year) => `<button type="button" class="year-tab${activeScope === year ? ' is-on' : ''}" data-action="scope" data-scope="${year}" aria-pressed="${activeScope === year}">${year}</button>`).join('');
  }
  function statsScopeTabsHtml(scope) {
    const latest = D.years[D.years.length - 1];
    const byYear = scope !== 'all';
    return `<div class="scope-tab-row"><div class="scope-toggle" role="tablist" aria-label="Stats view">
      <button type="button" class="scope-tab${!byYear ? ' is-on' : ''}" data-action="scope" data-scope="all" role="tab" aria-selected="${!byYear}">All time</button>
      <button type="button" class="scope-tab${byYear ? ' is-on' : ''}" data-action="scope" data-scope="${byYear ? scope : latest}" role="tab" aria-selected="${byYear}">By year</button>
    </div>${byYear ? `<div class="year-tabs" role="tablist" aria-label="Year">${yearTabsHtml(scope)}</div>` : ''}</div>`;
  }
  function filmsScopeTabsHtml(scope) {
    return `<div class="scope-tab-row"><button type="button" class="scope-tab${scope === 'all' ? ' is-on' : ''}" data-action="scope" data-scope="all">All time</button><span class="tab-divider" aria-hidden="true"></span><div class="year-tabs" role="tablist" aria-label="Year">${yearTabsHtml(scope)}</div></div>`;
  }
  function renderFilms() {
    const scope = currentScope();
    const films = scope.films.slice();
    films.sort((a, b) => {
      if (state.sortBy === 'watched') return compareFilmWatchOrder(a, b, scope) || (b.rating ?? -1) - (a.rating ?? -1) || a.title.localeCompare(b.title);
      if (state.sortBy === 'release-desc') return filmReleaseKey(b).localeCompare(filmReleaseKey(a)) || a.title.localeCompare(b.title);
      if (state.sortBy === 'release-asc') return filmReleaseKey(a).localeCompare(filmReleaseKey(b)) || a.title.localeCompare(b.title);
      if (state.sortBy === 'title') return a.title.localeCompare(b.title);
      if (state.sortBy === 'title-desc') return b.title.localeCompare(a.title);
      return (b.rating ?? -1) - (a.rating ?? -1) || (b.firstWatched || '').localeCompare(a.firstWatched || '') || a.title.localeCompare(b.title);
    });
    const sub = scope.isAll
      ? `<b>All time</b> · ${D.totals.films} films · ${scope.ratedCount} rated · average ${fmtAvg(scope.avgRating)}`
      : `<b>${scope.year}</b> · ${scope.filmCount} films · ${scope.ratedCount} rated · average ${fmtAvg(scope.avgRating)}${scope.unratedCount ? ` · ${scope.unratedCount} unrated` : ''}`;
    const sortOptions = [['rating', 'Your highest rated'], ['watched', 'Newest watched'], ['release-desc', 'Release date (newest to oldest)'], ['release-asc', 'Release date (oldest to newest)'], ['title', 'Alphabetical (A-Z)'], ['title-desc', 'Alphabetical (Z-A)']]
      .map(([v, l]) => `<option value="${v}"${state.sortBy === v ? ' selected' : ''}>${l}</option>`).join('');
    const posterMode = HAS_POSTERS && state.filmLayout === 'wall';
    const layoutToggle = HAS_POSTERS
      ? `<div class="layout-toggle" role="group" aria-label="Film layout"><button type="button" class="${state.filmLayout === 'wall' ? 'is-on' : ''}" data-action="set-film-layout" data-layout="wall" aria-pressed="${state.filmLayout === 'wall'}">Posters</button><button type="button" class="${state.filmLayout === 'index' ? 'is-on' : ''}" data-action="set-film-layout" data-layout="index" aria-pressed="${state.filmLayout === 'index'}">Index</button></div>`
      : '';
    const body = posterMode
      ? `<div class="film-grid is-posters films-wall">${films.map((film) => tileHtml(film, 'decade')).join('')}</div>`
      : `<div class="film-ledger films-flat">${films.map((film) => filmIndexRowHtml(film, 'decade', scope)).join('')}</div>`;
    $('#main').innerHTML = `
      ${filmsScopeTabsHtml(state.scope)}
      ${viewHead('Films', sub)}
      <div class="toolbar films-toolbar" role="group" aria-label="Arrange films">
        <div class="select-field"><label for="sortSelect">Sort</label><select id="sortSelect">${sortOptions}</select></div>
        ${layoutToggle}
      </div>
      ${body}`;
  }

  // ============================================================
  // DIRECTORS + CAST MODES
  // ============================================================
  function peopleKindConfig(kind) {
    const isDirectors = kind === 'directors';
    return {
      kind,
      recordType: isDirectors ? 'director' : 'actor',
      title: isDirectors ? 'Directors' : 'Cast',
      plural: isDirectors ? 'directors' : 'cast members',
      checkboxLabel: isDirectors ? 'Hide directors with fewer than 3 films watched' : 'Hide cast members with fewer than 3 films watched',
      sortStateKey: isDirectors ? 'directorsSort' : 'castSort',
      hideStateKey: isDirectors ? 'hideDirectorsUnder3' : 'hideCastUnder3',
      pageStateKey: isDirectors ? 'directorsPage' : 'castPage',
      sortId: isDirectors ? 'directorsSort' : 'castSort',
      hideId: isDirectors ? 'hideDirectorsUnder3' : 'hideCastUnder3',
      groups: isDirectors ? D.allTime.directors : D.allTime.actors,
    };
  }
  function sortedPeopleGroups(kind) {
    const config = peopleKindConfig(kind);
    let groups = config.groups.slice();
    if (state[config.hideStateKey]) groups = groups.filter((group) => group.count >= 3);
    const sort = state[config.sortStateKey];
    if (sort === 'az') groups.sort((a, b) => a.label.localeCompare(b.label));
    else if (sort === 'za') groups.sort((a, b) => b.label.localeCompare(a.label));
    else if (sort === 'rating') groups.sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1) || b.count - a.count || a.label.localeCompare(b.label));
    else groups.sort((a, b) => b.count - a.count || (b.avg ?? -1) - (a.avg ?? -1) || a.label.localeCompare(b.label));
    return { groups, total: config.groups.length };
  }
  function personCardFilms(kind, name) {
    const films = kind === 'directors'
      ? D.films.filter((film) => filmDirectors(film).includes(name))
      : D.films.filter((film) => film.cast.includes(name));
    return films
      .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || filmReleaseKey(b).localeCompare(filmReleaseKey(a)) || a.title.localeCompare(b.title))
      .slice(0, 4);
  }
  function peopleCardHtml(kind, group) {
    const config = peopleKindConfig(kind);
    const avg = group.avg == null ? '-' : fmtAvg(group.avg);
    const avgAria = group.avg == null ? 'no average rating' : `average rating ${fmtAvg(group.avg)} out of 5`;
    const image = (D.personImages && D.personImages[group.label]) || null;
    const films = personCardFilms(kind, group.label);
    const filmHtml = films.length
      ? `<span class="people-card-films" aria-hidden="true">${films.map((film) => `<span class="people-card-film">${posterSafeHtml(film.poster, film.title)}</span>`).join('')}</span>`
      : '';
    return `<button type="button" class="people-card" data-action="open-record" data-type="${config.recordType}" data-key="${esc(group.label)}" aria-label="Open ${esc(group.label)}, ${group.count} film${group.count === 1 ? '' : 's'}, ${esc(avgAria)}">
      <span class="people-card-head">
        <span class="people-card-photo"><span class="poster-fallback person-fallback" aria-hidden="true">${esc(initialsFor(group.label))}</span>${image ? `<img src="${image}" alt="" loading="lazy">` : ''}</span>
        <span class="people-card-info">
          <span class="people-card-name">${esc(group.label)}</span>
          <span class="people-card-rating"><b${group.avg == null ? ' class="is-empty"' : ''}>${esc(avg)}</b><span>avg rating</span></span>
          <span class="people-card-count">${group.count.toLocaleString()} film${group.count === 1 ? '' : 's'}</span>
        </span>
      </span>
      ${filmHtml}
    </button>`;
  }
  function peopleCardsHtml(kind, groups) {
    const config = peopleKindConfig(kind);
    if (!groups.length) {
      if (config.groups.length && state[config.hideStateKey]) {
        return `<p class="people-empty">No ${esc(config.plural)} with 3 or more films watched</p>`;
      }
      return `<p class="people-empty">No ${esc(config.plural)} data yet. TMDb metadata is needed for ${esc(config.plural)} breakdowns</p>`;
    }
    return groups.map((group) => peopleCardHtml(kind, group)).join('');
  }
  function peoplePageData(kind) {
    const config = peopleKindConfig(kind);
    const { groups, total } = sortedPeopleGroups(kind);
    const pageCount = Math.max(1, Math.ceil(groups.length / PEOPLE_PAGE_SIZE));
    let page = Math.trunc(Number(state[config.pageStateKey]) || 1);
    if (!Number.isFinite(page) || page < 1) page = 1;
    if (page > pageCount) page = pageCount;
    state[config.pageStateKey] = page;
    const start = (page - 1) * PEOPLE_PAGE_SIZE;
    return { config, groups, total, page, pageCount, start, slice: groups.slice(start, start + PEOPLE_PAGE_SIZE) };
  }
  function peopleCountHtml(data) {
    if (!data.groups.length) return `Showing <b>0</b> of ${data.total.toLocaleString()}`;
    const from = data.start + 1;
    const to = data.start + data.slice.length;
    return `Showing <b>${from.toLocaleString()}&ndash;${to.toLocaleString()}</b> of ${data.groups.length.toLocaleString()}`;
  }
  function peoplePaginationHtml(kind, page, pageCount) {
    if (pageCount <= 1) return '';
    const config = peopleKindConfig(kind);
    const pages = [];
    if (pageCount <= 7) {
      for (let i = 1; i <= pageCount; i += 1) pages.push(i);
    } else {
      pages.push(1);
      if (page > 4) pages.push('gap');
      const from = Math.max(2, page - 1);
      const to = Math.min(pageCount - 1, page + 1);
      for (let i = from; i <= to; i += 1) pages.push(i);
      if (page < pageCount - 3) pages.push('gap');
      pages.push(pageCount);
    }
    const numberButtons = pages.map((p) => p === 'gap'
      ? '<span class="people-page-gap" aria-hidden="true">&hellip;</span>'
      : `<button type="button" class="people-page-btn${p === page ? ' is-current' : ''}" data-action="people-page" data-kind="${kind}" data-page="${p}"${p === page ? ' aria-current="page"' : ''} aria-label="Page ${p}">${p}</button>`).join('');
    return `<nav class="people-pagination" aria-label="${esc(config.title)} pages">
      <button type="button" class="people-page-step" data-action="people-page" data-kind="${kind}" data-page="${page - 1}"${page <= 1 ? ' disabled' : ''}>Previous</button>
      <div class="people-page-numbers">${numberButtons}</div>
      <span class="people-page-status">Page ${page.toLocaleString()} of ${pageCount.toLocaleString()}</span>
      <button type="button" class="people-page-step" data-action="people-page" data-kind="${kind}" data-page="${page + 1}"${page >= pageCount ? ' disabled' : ''}>Next</button>
    </nav>`;
  }
  function renderPeoplePage(kind) {
    const config = peopleKindConfig(kind);
    const total = config.groups.length;
    if (!total) {
      $('#main').innerHTML = `${viewHead(config.title, `<b>0 ${esc(config.plural)}</b>`)}
        <p class="people-empty">No ${esc(config.plural)} data yet. TMDb metadata is needed for ${esc(config.plural)} breakdowns</p>`;
      return;
    }
    const data = peoplePageData(kind);
    const sort = state[config.sortStateKey];
    const sortOptions = [['count', 'Number of films watched'], ['rating', 'Average rating'], ['az', 'Alphabetical (A-Z)'], ['za', 'Alphabetical (Z-A)']]
      .map(([value, label]) => `<option value="${value}"${sort === value ? ' selected' : ''}>${label}</option>`).join('');
    const checked = state[config.hideStateKey] ? ' checked' : '';
    const sub = `<b>${total.toLocaleString()} ${esc(config.plural)}</b> in your watched films`;
    $('#main').innerHTML = `
      ${viewHead(config.title, sub)}
      <div class="toolbar films-toolbar people-toolbar" role="group" aria-label="Arrange ${esc(config.plural)}">
        <div class="select-field"><label for="${config.sortId}">Sort</label><select id="${config.sortId}">${sortOptions}</select></div>
        <label class="people-toggle"><input type="checkbox" id="${config.hideId}"${checked}><span>${esc(config.checkboxLabel)}</span></label>
        <p class="people-count" data-people-count>${peopleCountHtml(data)}</p>
      </div>
      <div class="people-grid" data-people-rows aria-label="${esc(config.title)}">${peopleCardsHtml(kind, data.slice)}</div>
      <div data-people-pagination>${peoplePaginationHtml(kind, data.page, data.pageCount)}</div>`;
  }
  function updatePeopleResults(kind, opts = {}) {
    if (state.mode !== kind || state.view !== 'overview') return;
    const config = peopleKindConfig(kind);
    if (opts.resetPage !== false) state[config.pageStateKey] = 1;
    const data = peoplePageData(kind);
    const grid = $('[data-people-rows]');
    if (grid) grid.innerHTML = peopleCardsHtml(kind, data.slice);
    const pager = $('[data-people-pagination]');
    if (pager) pager.innerHTML = peoplePaginationHtml(kind, data.page, data.pageCount);
    const count = $('[data-people-count]');
    if (count) count.innerHTML = peopleCountHtml(data);
  }

  // ============================================================
  // CALENDAR MODE
  // ============================================================
  function figureCells(scope) {
    if (scope.isAll) {
      return [[D.totals.films, 'Films watched'], [D.totals.diaryEntries, 'Diary entries'], [D.totals.datedFilms, 'Films with a diary date'], [D.totals.rewatches, 'Rewatches'], [fmtAvg(scope.avgRating), 'Average rating']];
    }
    const cells = [[scope.filmCount, 'Films seen'], [scope.entryCount - scope.rewatchCount, 'First watches'], [scope.rewatchCount, 'Rewatches'], [fmtAvg(scope.avgRating), 'Average rating']];
    if (scope.countries.length) cells.push([scope.countries.length, 'Countries']);
    return cells;
  }
  function calendarLegend(isAll) {
    return `<div class="legend" aria-hidden="true">
      <span class="legend-item"><i class="legend-swatch ls-1"></i>${isAll ? '1' : '1 film'}</span>
      <span class="legend-item"><i class="legend-swatch ls-2"></i>${isAll ? '2' : '2 films'}</span>
      <span class="legend-item"><i class="legend-swatch ls-3"></i>3+</span>
      <span class="legend-item"><i class="legend-swatch ls-0"></i>None</span>
    </div>`;
  }
  function monthCardHtml(scope, m, opts = {}) {
    const name = D.months[m - 1];
    const daysInMonth = new Date(scope.year, m, 0).getDate();
    const firstDow = (new Date(scope.year, m - 1, 1).getDay() + 6) % 7;
    const monthEntries = scope.entries.filter((e) => Number(e.date.slice(5, 7)) === m);
    const countLabel = `${monthEntries.length} entr${monthEntries.length === 1 ? 'y' : 'ies'}`;
    let cells = '';
    for (let i = 0; i < firstDow; i += 1) cells += '<span class="cal-day is-blank" aria-hidden="true"></span>';
    for (let d = 1; d <= daysInMonth; d += 1) {
      const iso = D.helpers.iso(scope.year, m, d);
      const count = scope.days.get(iso) || 0;
      if (!count) { cells += `<span class="cal-day is-empty" aria-hidden="true">${d}</span>`; continue; }
      const selected = state.selectedDate === iso ? ' is-selected' : '';
      cells += `<button type="button" class="cal-day has-entry level-${levelFor(count)}${selected}" data-action="select-day" data-date="${iso}" title="${esc(fmtDateLong(iso))} - ${count} diary entr${count === 1 ? 'y' : 'ies'}" aria-label="${esc(fmtDateLong(iso))}, ${count} diary entr${count === 1 ? 'y' : 'ies'}" aria-pressed="${state.selectedDate === iso}">${d}</button>`;
    }
    const head = opts.single
      ? `<div class="month-head month-head--single">
          <button type="button" class="cal-month-step" data-action="calendar-month" data-step="-1" aria-label="Previous month"${m === 1 ? ' disabled' : ''}>&#8592;</button>
          <div class="cal-month-title"><span class="month-name">${name}</span><span class="month-count">${countLabel}</span></div>
          <button type="button" class="cal-month-step" data-action="calendar-month" data-step="1" aria-label="Next month"${m === 12 ? ' disabled' : ''}>&#8594;</button>
        </div>`
      : `<div class="month-head"><button type="button" class="month-name${state.focusMonth === m ? ' is-focused' : ''}" data-action="focus-month" data-month="${m}" title="Show ${name} entries in the diary panel">${name}</button><span class="month-count">${countLabel}</span></div>`;
    return `<div class="month-card${opts.single ? ' month-card--single' : ''}">
      ${head}
      <div class="month-weekdays" aria-hidden="true"><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span><span>S</span></div>
      <div class="month-days">${cells}</div>
    </div>`;
  }
  function yearCalendarHtml(scope) {
    return `<div class="month-grid">${D.months.map((_, idx) => monthCardHtml(scope, idx + 1)).join('')}</div>`;
  }
  function defaultCalendarMonth(scope) {
    const counts = new Map();
    for (const entry of scope.entries) {
      const m = Number(entry.date.slice(5, 7));
      counts.set(m, (counts.get(m) || 0) + 1);
    }
    let bestMonth = 1;
    let bestCount = -1;
    for (let m = 1; m <= 12; m += 1) {
      const count = counts.get(m) || 0;
      if (count > bestCount) { bestMonth = m; bestCount = count; }
    }
    return bestMonth;
  }
  function allTimeMatrixHtml() {
    const heads = D.monthsShort.map((m) => `<span class="ym-head">${m}</span>`).join('');
    const rows = D.years.map((year) => {
      let cells = '';
      let total = 0;
      for (let m = 1; m <= 12; m += 1) {
        const prefix = `${year}-${String(m).padStart(2, '0')}-`;
        const count = D.diary.filter((e) => e.date.startsWith(prefix)).length;
        total += count;
        if (!count) { cells += '<span class="ym-cell is-empty" aria-hidden="true"></span>'; continue; }
        cells += `<button type="button" class="ym-cell has-entry level-${levelFor(count)}" data-action="matrix-cell" data-year="${year}" data-month="${m}" title="${D.months[m - 1]} ${year} — ${count} diary entr${count === 1 ? 'y' : 'ies'}. Open month." aria-label="${D.months[m - 1]} ${year}, ${count} entries. Open month">${count}</button>`;
      }
      return `<button type="button" class="ym-year" data-action="scope" data-scope="${year}" title="Open ${year}">${year}</button>${cells}<span class="ym-total">${total}</span>`;
    }).join('');
    return `<p class="scroll-hint">Swipe sideways to see all twelve months <span aria-hidden="true"></span></p><div class="matrix-scroll" tabindex="0" role="region" aria-label="Dated diary entries by month and year, ${D.years[0]} to ${D.years[D.years.length - 1]}. Scroll sideways for all months."><div class="year-matrix-wrap"><div class="year-matrix" role="group" aria-label="Dated diary entries by month and year, ${D.years[0]} to ${D.years[D.years.length - 1]}"><span aria-hidden="true"></span>${heads}<span class="ym-head is-total">Total</span>${rows}</div></div></div>`;
  }
  function entryRowHtml(e, prefixDate) {
    const f = D.filmById[e.filmId];
    const tags = [e.rewatch ? 'Rewatch' : null, e.review ? 'Review' : null].filter(Boolean).join(' · ');
    const meta = [prefixDate ? fmtDateShort(e.date) : null, filmDirectors(f).join(', '), f.year, tags].filter(Boolean).join(' · ');
    return `<div class="entry-row">
      <span class="entry-date">${prefixDate ? fmtDateShort(e.date) : fmtDateShort(e.date)}</span>
      <div class="entry-info">
        <button type="button" class="entry-title" data-action="open-record" data-type="film" data-key="${f.id}" tabindex="-1" aria-hidden="true" title="${esc(f.title)}">${esc(f.title)}</button>
        <p class="entry-meta">${esc(meta)}</p>
      </div>
      <div class="entry-rating" aria-label="${f.rating == null ? 'Not rated' : `Rated ${ratingWord(f.rating)} out of 5`}">${starsHtml(f.rating)}</div>
    </div>`;
  }
  function diaryPanelHtml(scope) {
    let title = 'Latest entries';
    let sub = scope.isAll ? `${D.totals.diaryEntries} dated entries across ${D.totals.datedFilms} films` : `${scope.entryCount} diary entries in ${scope.year}`;
    let entries = scope.entries.slice().sort((a, b) => compareDiaryEntries(b, a)).slice(0, 5);
    let clearAction = null;
    let foot = scope.isAll ? 'Pick a month in the grid to open that year and month here.' : 'Select a highlighted day, or choose a month name, to inspect its entries.';
    if (!scope.isAll && state.selectedDate) {
      entries = scope.entries.filter((e) => e.date === state.selectedDate).sort(compareDiaryEntries);
      title = fmtDateLong(state.selectedDate);
      sub = `${entries.length} diary entr${entries.length === 1 ? 'y' : 'ies'} on this day`;
      clearAction = 'clear-focus';
      foot = 'Only dated diary entries appear on the calendar. Undated watched films never enter a year.';
    } else if (!scope.isAll && state.focusMonth) {
      const m = state.focusMonth;
      entries = scope.entries.filter((e) => Number(e.date.slice(5, 7)) === m).sort(compareDiaryEntries);
      title = `${D.months[m - 1]} ${scope.year}`;
      sub = `${entries.length} diary entr${entries.length === 1 ? 'y' : 'ies'} in this month`;
      clearAction = 'clear-focus';
      foot = 'Every entry in this month, in date order.';
    }
    return `<aside class="diary-panel" aria-live="polite" aria-label="Diary entries">
      <div class="diary-head"><h2>${esc(title)}</h2>${clearAction ? `<button type="button" class="text-link" data-action="${clearAction}">Back to latest</button>` : ''}</div>
      <p class="diary-sub">${esc(sub)}</p>
      <div class="diary-list">${entries.map((e) => entryRowHtml(e, true)).join('') || '<p class="diary-note">No entries here.</p>'}</div>
    </aside>`;
  }
  function renderCalendar() {
    if (state.scope === 'all' || !D.years.includes(Number(state.scope))) {
      state.scope = D.years[D.years.length - 1];
    }
    const scope = currentScope();
    const phone = isPhone();
    if (phone) {
      const valid = Number.isInteger(state.calMonth) && state.calMonth >= 1 && state.calMonth <= 12;
      state.calMonth = valid ? state.calMonth : defaultCalendarMonth(scope);
    }
    const calendarBody = phone
      ? `<div class="calendar-single">${monthCardHtml(scope, state.calMonth, { single: true })}</div>`
      : yearCalendarHtml(scope);
    const sub = `<b>${scope.year}</b> · ${scope.entryCount} diary entries across ${scope.filmCount} films`;
    $('#main').innerHTML = `
      <div class="scope-tab-row"><div class="year-tabs" role="tablist" aria-label="Year">${yearTabsHtml(state.scope)}</div></div>
      ${viewHead('Calendar', sub)}
      <div class="calendar-layout">
        <section class="calendar-main" aria-label="${scope.year}">
          <div class="section-bar"><h2>${scope.year}</h2>${calendarLegend(false)}</div>
          ${calendarBody}
        </section>
        ${diaryPanelHtml(scope)}
      </div>`;
  }

  // ============================================================
  // BREAKDOWN MODE
  // ============================================================
  function isPremiere(f, scope) {
    if (!f.releaseDate) return false;
    const releaseYear = Number(f.releaseDate.slice(0, 4));
    if (!scope.isAll) return releaseYear === scope.year;
    return scope.entries.some((e) => e.filmId === f.id && Number(e.date.slice(0, 4)) === releaseYear);
  }
  function sliceLabel(slice) {
    if (!slice) return null;
    const scope = currentScope();
    const k = slice.kind, v = slice.key;
    if (k === 'rating') return v === 'unrated' ? 'Not rated' : `${ratingWord(Number(v))}★`;
    if (k === 'undated') return 'Watched, no date';
    if (k === 'rewatch') return 'Rewatched films';
    if (k === 'reviewed') return 'Reviewed films';
    if (k === 'unreviewed') return 'Not reviewed';
    if (k === 'premieres') return scope.isAll ? 'Watched in release year' : `Released in ${scope.year}`;
    if (k === 'older') return scope.isAll ? 'Watched in another year' : `Released before ${scope.year}`;
    const names = { director: 'Director', actor: 'Actor', genre: 'Genre', country: 'Country', language: 'Language', writer: 'Writer', composer: 'Composer', cinematographer: 'Cinematography', studio: 'Studio', decade: 'Released in the' };
    return `${names[k] || k}: ${v}`;
  }
  function sliceFilms(scope, slice) {
    if (!slice) return scope.films.slice();
    const k = slice.kind, v = slice.key;
    if (k === 'rating') return scope.films.filter((f) => (v === 'unrated' ? f.rating == null : f.rating === Number(v)));
    if (k === 'director') return scope.films.filter((f) => filmDirectors(f).includes(v));
    if (k === 'actor') return scope.films.filter((f) => f.cast.includes(v));
    if (k === 'genre') return scope.films.filter((f) => f.genres.includes(v));
    if (k === 'country') return scope.films.filter((f) => f.country === v);
    if (k === 'language') return scope.films.filter((f) => f.language === v);
    if (k === 'writer') return scope.films.filter((f) => (f.writers || []).includes(v));
    if (k === 'composer') return scope.films.filter((f) => (f.composers || []).includes(v));
    if (k === 'cinematographer') return scope.films.filter((f) => (f.cinematographers || []).includes(v));
    if (k === 'studio') return scope.films.filter((f) => (f.studios || []).includes(v));
    if (k === 'decade') return scope.films.filter((f) => `${Math.floor(f.year / 10) * 10}s` === v);
    if (k === 'undated') return scope.films.filter((f) => !f.dated);
    if (k === 'rewatch') return scope.films.filter((f) => scope.entries.some((e) => e.filmId === f.id && e.rewatch));
    if (k === 'reviewed') return scope.films.filter((f) => scope.entries.some((e) => e.filmId === f.id && e.review));
    if (k === 'unreviewed') return scope.films.filter((f) => !scope.entries.some((e) => e.filmId === f.id && e.review));
    if (k === 'premieres') return scope.films.filter((f) => isPremiere(f, scope));
    if (k === 'older') return scope.films.filter((f) => !isPremiere(f, scope));
    return scope.films.slice();
  }
  function isSlice(kind, key) {
    return !!(state.slice && state.slice.kind === kind && String(state.slice.key) === String(key));
  }
  function viewText(f, scope) {
    if (!f.dated) return 'no date';
    if (scope.isAll) return f.watchCount > 1 ? `${f.watchCount} viewings` : fmtDate(f.firstWatched);
    const es = scope.entries.filter((e) => e.filmId === f.id);
    return es.length > 1 ? `${es.length} viewings` : es.length === 1 ? fmtDate(es[0].date) : '—';
  }
  function filmRowHtml(f, opts = {}) {
    const scope = opts.scope || D.getScope('all');
    const when = viewText(f, scope);
    const meta = opts.meta != null ? opts.meta : `${f.year}${filmDirectors(f).length ? ' · ' + esc(filmDirectors(f).join(', ')) : ''} · ${esc(when)}`;
    const right = opts.right != null ? opts.right : starsHtml(f.rating);
    return `<div class="film-row">
      <div class="film-info">
        <button type="button" class="film-title" data-action="open-record" data-type="film" data-key="${f.id}" tabindex="-1" aria-hidden="true" title="${esc(f.title)}">${esc(f.title)}</button>
        <p class="film-meta">${meta}</p>
      </div>
      <div class="film-rating" aria-label="${f.rating == null ? 'Not rated' : `Rated ${ratingWord(f.rating)} out of 5`}">${right}</div>
    </div>`;
  }
  function rankRowsHtml(items, kind, limit = 8) {
    const list = items.slice(0, limit);
    const max = Math.max(1, ...list.map((g) => g.count));
    return list.map((g) => {
      const key = g.label;
      return `<button type="button" class="rank-row" data-action="open-record" data-type="${kind}" data-key="${esc(key)}" aria-label="Open ${esc(g.label)}">
        <span class="rank-name">${esc(g.label)}</span>
        <span class="rank-bar" aria-hidden="true"><i style="width:${Math.max(4, Math.round((g.count / max) * 100))}%"></i></span>
        <span class="rank-count">${g.count}</span>
        <span class="rank-avg">${g.avg == null ? '-' : fmtAvg(g.avg)}</span>
      </button>`;
    }).join('');
  }
  function liveFilmsHtml({ films, total, scope, compact, expanded, filterHtml, listKind, title }) {
    const shown = compact && !expanded ? films.slice(0, 12) : films;
    const rows = shown.length ? shown.map((f) => filmRowHtml(f, { scope })).join('') : '<p class="live-empty">No films match this filter.</p>';
    const more = compact && films.length > 12 ? `<div class="list-more"><button type="button" class="text-link" data-action="toggle-film-list">${expanded ? 'Show fewer films' : `Show all ${films.length} films`}</button></div>` : '';
    const heading = title || (filterHtml.active ? 'Selected films' : (listKind === 'ratings' ? 'All films' : 'Films'));
    const countLabel = filterHtml.active ? `${films.length} of ${total}` : `${films.length}`;
  return `<div class="live-head"><h2>${esc(heading)}</h2><span class="live-count">${countLabel}</span></div>
      <div class="live-filter">${filterHtml.html}</div>
      <div class="film-list">${rows}</div>${more}`;
  }
  function breakdownLiveHtml(scope, slice) {
    const films = sliceFilms(scope, slice).slice().sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.year - a.year || a.title.localeCompare(b.title));
    const filterHtml = {
      active: true,
      html: `<i class="marker" aria-hidden="true"></i><span>Showing <b>${esc(sliceLabel(slice))}</b></span><button type="button" class="text-link" data-action="slice" data-kind="${slice.kind}" data-key="${esc(slice.key)}">Clear</button>`,
    };
    const liveTitle = `${sliceLabel(slice)} - ${films.length} film${films.length === 1 ? '' : 's'}`;
    return `<aside class="live-films stats-live" id="liveFilms" aria-label="Filtered films">${liveFilmsHtml({ films, total: scope.filmCount, scope, compact: isCompact(), expanded: state.filmListExpanded, filterHtml, listKind: 'stats', title: liveTitle })}</aside>`;
  }
  function animateHeight(el, startHeight, endHeight, onDone = null) {
    if (!el) { if (onDone) onDone(); return; }
    if (el.__finishHeight) el.__finishHeight();
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || Math.abs(endHeight - startHeight) < 1) {
      if (onDone) onDone();
      return;
    }
    let anim = null;
    try {
      if (typeof el.animate === 'function') {
        anim = el.animate(
          [{ height: `${startHeight}px` }, { height: `${endHeight}px` }],
          { duration: 380, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
      }
    } catch (e) { anim = null; }
    el.style.overflow = 'hidden';
    let timer = null;
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      if (timer) window.clearTimeout(timer);
      if (anim) { try { anim.cancel(); } catch (e) { /* ignore */ } }
      el.style.overflow = '';
      el.style.height = '';
      el.style.transition = '';
      el.__finishHeight = null;
      if (onDone) onDone();
    };
    el.__finishHeight = finish;
    if (anim) {
      anim.onfinish = finish;
      timer = window.setTimeout(finish, 480);
    } else {
      el.style.height = `${startHeight}px`;
      el.style.transition = 'none';
      void el.offsetHeight;
      el.style.transition = 'height 380ms cubic-bezier(0.22, 1, 0.36, 1)';
      el.style.height = `${endHeight}px`;
      timer = window.setTimeout(finish, 460);
    }
  }
  function updateBreakdownSlice(section, scope, updateChart = true) {
    const slot = section.querySelector('#breakdownLive');
    if (!slot) return false;
    if (slot.__finishHeight) slot.__finishHeight();
    const hadContent = Boolean(slot.firstElementChild);
    const startHeight = hadContent ? Math.ceil(slot.getBoundingClientRect().height) : 0;
    if (!state.slice) {
      if (hadContent) {
        animateHeight(slot, startHeight, 0, () => { slot.innerHTML = ''; });
      } else {
        slot.innerHTML = '';
      }
    } else {
      slot.innerHTML = breakdownLiveHtml(scope, state.slice);
      const endHeight = Math.ceil(slot.scrollHeight);
      animateHeight(slot, hadContent ? startHeight : 0, endHeight);
    }
    section.querySelectorAll('.stat-filter').forEach((btn) => {
      const on = isSlice(btn.dataset.kind, btn.dataset.key);
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    if (updateChart) {
      const chartInfo = breakdownChartInfo(scope);
      const meta = section.querySelector('#breakdownRatingMeta');
      if (meta) meta.textContent = breakdownChartMeta(chartInfo);
      renderRatingChart(scope, chartInfo);
    }
    return true;
  }
  function renderActivityChart(scope) {
    const host = $('#activityChart');
    if (!host) return;
    const hostWidth = Math.round(host.clientWidth) || 1000;
    const compactChart = hostWidth < 560;
    const W = Math.max(300, hostWidth), H = compactChart ? 220 : 256;
    const M = compactChart ? { top: 20, right: 4, bottom: 26, left: 24 } : { top: 22, right: 8, bottom: 28, left: 30 };
    const innerW = W - M.left - M.right, innerH = H - M.top - M.bottom, baseY = M.top + innerH;
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: `chart activity-chart${compactChart ? ' is-compact' : ''}`, role: 'img', 'aria-label': scope.isAll ? 'Films logged per year. Select a year to open it.' : `Diary entries per month in ${scope.year}. Select a month to see its entries.` });
    let groupsData;
    let compareOn = false;
    if (scope.isAll) {
      groupsData = D.yearsOverview.map((y) => ({ label: String(y.year), value: y.entries, prev: null, action: 'scope', key: y.year, tip: `${y.year} — ${y.entries} diary entr${y.entries === 1 ? 'y' : 'ies'}. Open year.` }));
    } else {
      const prev = scope.year > D.profile.firstYear ? D.getScope(scope.year - 1) : null;
      compareOn = state.compare && prev && prev.entryCount > 0;
      groupsData = scope.monthly.map((m, i) => {
        const prevMonth = compareOn ? prev.monthly[i].count : null;
        const key = `${scope.year}-${String(m.month).padStart(2, '0')}`;
        return { label: m.short, value: m.count, prev: prevMonth, action: 'month', key, tip: `${D.months[m.month - 1]} ${scope.year} — ${m.count} entr${m.count === 1 ? 'y' : 'ies'}${compareOn ? `; ${scope.year - 1}: ${prevMonth}` : ''}. Open month.` };
      });
    }
    const yMax = niceMax(Math.max(1, ...groupsData.map((g) => Math.max(g.value, g.prev ?? 0))));
    for (let t = 0; t <= 4; t += 1) {
      const val = (yMax / 4) * t;
      const y = baseY - (val / yMax) * innerH;
      svg.appendChild(svgEl('line', { x1: M.left, x2: W - M.right, y1: y.toFixed(1), y2: y.toFixed(1), class: 'chart-grid' }));
      const lab = svgEl('text', { x: M.left - 8, y: (y + 3.5).toFixed(1), class: 'chart-tick', 'text-anchor': 'end' });
      lab.textContent = val;
      svg.appendChild(lab);
    }
    const slot = innerW / groupsData.length;
    const singleW = Math.min(42, slot * 0.44);
    const curW = compareOn ? Math.min(22, slot * 0.27) : singleW;
    const prevW = compareOn ? Math.min(16, slot * 0.2) : 0;
    const gapW = compareOn ? 4 : 0;
    groupsData.forEach((g, i) => {
      const cx = M.left + slot * i + slot / 2;
      const group = svgEl('g', {
        class: 'chart-group', 'data-action': g.action === 'scope' ? 'scope' : 'open-record',
        'data-scope': g.action === 'scope' ? g.key : null,
        'data-type': g.action === 'month' ? 'month' : null,
        'data-key': g.action === 'month' ? g.key : null,
        tabindex: '0', role: 'button', 'aria-label': g.tip,
      });
      const title = svgEl('title'); title.textContent = g.tip; group.appendChild(title);
      if (compareOn) {
        const prevH = (g.prev / yMax) * innerH;
        const prevX = cx - (prevW + gapW + curW) / 2;
        group.appendChild(svgEl('rect', { x: prevX.toFixed(1), y: (baseY - prevH).toFixed(1), width: prevW, height: Math.max(prevH, g.prev > 0 ? 2 : 0).toFixed(1), class: 'chart-bar is-prev' }));
        const curH = (g.value / yMax) * innerH;
        group.appendChild(svgEl('rect', { x: (prevX + prevW + gapW).toFixed(1), y: (baseY - curH).toFixed(1), width: curW, height: Math.max(curH, g.value > 0 ? 2 : 0).toFixed(1), class: 'chart-bar' }));
      } else {
        const curH = (g.value / yMax) * innerH;
        group.appendChild(svgEl('rect', { x: (cx - curW / 2).toFixed(1), y: (baseY - curH).toFixed(1), width: curW, height: Math.max(curH, g.value > 0 ? 2 : 0).toFixed(1), class: 'chart-bar' }));
      }
      const count = svgEl('text', { x: cx.toFixed(1), y: (baseY - (g.value / yMax) * innerH - 8).toFixed(1), class: `chart-value${g.value === 0 ? ' is-zero' : ''}`, 'text-anchor': 'middle' });
      count.textContent = g.value;
      group.appendChild(count);
      const lab = svgEl('text', { x: cx.toFixed(1), y: (baseY + 18).toFixed(1), class: 'chart-label', 'text-anchor': 'middle' });
      lab.textContent = g.label;
      group.appendChild(lab);
      svg.appendChild(group);
    });
    svg.appendChild(svgEl('line', { x1: M.left, x2: W - M.right, y1: baseY, y2: baseY, class: 'chart-baseline' }));
    host.replaceChildren(svg);
  }
  const RATING_CHART_VALUES = [0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5];
  function ratingDistForFilms(films) {
    const counts = new Map();
    for (const film of films) {
      if (film.rating != null) counts.set(film.rating, (counts.get(film.rating) || 0) + 1);
    }
    return RATING_CHART_VALUES.map((value) => ({ value, label: ratingWord(value), count: counts.get(value) || 0 }));
  }
  function breakdownChartInfo(scope) {
    const slice = state.slice;
    if (slice && slice.kind !== 'rating') {
      const films = sliceFilms(scope, slice);
      const rated = films.filter((film) => film.rating != null);
      const avgRating = rated.length
        ? Math.round((rated.reduce((sum, film) => sum + film.rating, 0) / rated.length) * 100) / 100
        : null;
      return {
        ratingDist: ratingDistForFilms(films),
        ratedCount: rated.length,
        avgRating,
        count: films.length,
        filtered: true,
      };
    }
    return {
      ratingDist: scope.ratingDist,
      ratedCount: scope.ratedCount,
      avgRating: scope.avgRating,
      count: scope.filmCount,
      filtered: false,
    };
  }
  function breakdownChartMeta(info) {
    if (info.filtered) {
      const ratedPart = info.ratedCount === info.count ? '' : ` · ${info.ratedCount} rated`;
      return `${info.count} film${info.count === 1 ? '' : 's'}${ratedPart} · average ${fmtAvg(info.avgRating)}`;
    }
    return `${info.ratedCount} rated · average ${fmtAvg(info.avgRating)}`;
  }
  function renderRatingChart(scope, info) {
    const host = $('#ratingChart');
    if (!host) return;
    const chartInfo = info || breakdownChartInfo(scope);
    const hostWidth = Math.round(host.clientWidth) || 760;
    const compactChart = hostWidth < 560;
    const W = Math.max(300, hostWidth), H = compactChart ? 214 : 222;
    const M = compactChart ? { top: 20, right: 4, bottom: 26, left: 24 } : { top: 22, right: 8, bottom: 28, left: 30 };
    const innerW = W - M.left - M.right, innerH = H - M.top - M.bottom, baseY = M.top + innerH;
    const yMax = niceMax(Math.max(1, ...chartInfo.ratingDist.map((r) => r.count)));
    const chartLabel = chartInfo.filtered ? sliceLabel(state.slice) : scopeLabel();
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: `chart rating-chart${compactChart ? ' is-compact' : ''}`, role: 'img', 'aria-label': `Rating distribution for ${chartLabel}. Select a bar to filter films.` });
    for (let t = 0; t <= 4; t += 1) {
      const val = (yMax / 4) * t;
      const y = baseY - (val / yMax) * innerH;
      svg.appendChild(svgEl('line', { x1: M.left, x2: W - M.right, y1: y.toFixed(1), y2: y.toFixed(1), class: 'chart-grid' }));
      const lab = svgEl('text', { x: M.left - 8, y: (y + 3.5).toFixed(1), class: 'chart-tick', 'text-anchor': 'end' });
      lab.textContent = val;
      svg.appendChild(lab);
    }
    const slot = innerW / 10;
    const barW = Math.min(44, slot * 0.54);
    chartInfo.ratingDist.forEach((r, i) => {
      const cx = M.left + slot * i + slot / 2;
      const h = (r.count / yMax) * innerH;
      const selected = isSlice('rating', r.value);
      const disabled = r.count === 0;
      const g = svgEl('g', {
        class: `rating-slot${selected ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}`,
        ...(disabled ? {} : { 'data-action': 'slice', 'data-kind': 'rating', 'data-key': r.value, tabindex: '0', role: 'button' }),
        'aria-label': `${ratingWord(r.value)} stars, ${r.count} film${r.count === 1 ? '' : 's'}${disabled ? '' : '. Filter films.'}`,
      });
      const title = svgEl('title'); title.textContent = `${ratingWord(r.value)}★ — ${r.count} film${r.count === 1 ? '' : 's'}`; g.appendChild(title);
      g.appendChild(svgEl('rect', { x: (cx - barW / 2).toFixed(1), y: (baseY - h).toFixed(1), width: barW, height: Math.max(h, r.count > 0 ? 2 : 0).toFixed(1), class: 'rating-bar' }));
      const count = svgEl('text', { x: cx.toFixed(1), y: (baseY - h - 8).toFixed(1), class: `rating-value${r.count === 0 ? ' is-zero' : ''}`, 'text-anchor': 'middle' });
      count.textContent = r.count;
      g.appendChild(count);
      const lab = svgEl('text', { x: cx.toFixed(1), y: (baseY + 18).toFixed(1), class: 'rating-label', 'text-anchor': 'middle' });
      lab.textContent = r.label;
      g.appendChild(lab);
      svg.appendChild(g);
    });
    svg.appendChild(svgEl('line', { x1: M.left, x2: W - M.right, y1: baseY, y2: baseY, class: 'chart-baseline' }));
    host.replaceChildren(svg);
  }
  // ============================================================
  // STATS MODE (Letterboxd-style all-time and year stats)
  // ============================================================
  function statDates(entries) {
    return [...new Set(entries.map((entry) => entry.date))].sort();
  }
  function dayNumber(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
  }
  function longestStreak(entries) {
    const dates = statDates(entries);
    if (!dates.length) return { length: 0, start: null, end: null };
    let best = 1;
    let bestStart = dates[0];
    let bestEnd = dates[0];
    let current = 1;
    let currentStart = dates[0];
    for (let i = 1; i < dates.length; i += 1) {
      if (dayNumber(dates[i]) - dayNumber(dates[i - 1]) === 1) {
        current += 1;
      } else {
        current = 1;
        currentStart = dates[i];
      }
      if (current > best) {
        best = current;
        bestStart = currentStart;
        bestEnd = dates[i];
      }
    }
    return { length: best, start: bestStart, end: bestEnd };
  }
  function fmtMonthYear(iso) {
    if (!iso) return '';
    const [year, month] = iso.split('-').map(Number);
    return `${D.months[month - 1]} ${year}`;
  }
  function statsSummary(scope) {
    const dateCounts = new Map();
    for (const entry of scope.entries) {
      dateCounts.set(entry.date, (dateCounts.get(entry.date) || 0) + 1);
    }
    const monthCounts = new Map();
    for (const entry of scope.entries) {
      const key = entry.date.slice(0, 7);
      monthCounts.set(key, (monthCounts.get(key) || 0) + 1);
    }
    const dayEntriesSorted = [...dateCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const busiestDay = dayEntriesSorted[0];
    const busiestDayCount = busiestDay ? busiestDay[1] : 0;
    const busiestDays = dayEntriesSorted.filter(([, count]) => count === busiestDayCount).map(([date]) => date);
    const busiestMonth = [...monthCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    const multiDays = [...dateCounts.values()].filter((count) => count >= 2).length;
    const streak = longestStreak(scope.entries);

    let runtimeMinutes = 0;
    let runtimeEntries = 0;
    let runtimeFilms = 0;
    for (const entry of scope.entries) {
      const film = D.filmById[entry.filmId];
      if (film && film.runtime != null) {
        runtimeMinutes += film.runtime;
        runtimeEntries += 1;
      }
    }
    if (scope.isAll) {
      for (const film of scope.films) {
        if (!film.dated && film.runtime != null) {
          runtimeMinutes += film.runtime;
          runtimeFilms += 1;
        }
      }
    }
    const runtimeCoverage = scope.isAll ? runtimeEntries + runtimeFilms : runtimeEntries;
    const hours = runtimeCoverage > 0 ? Math.round(runtimeMinutes / 60) : null;

    const monthLabel = busiestMonth
      ? `${D.months[Number(busiestMonth[0].slice(5, 7)) - 1]} ${busiestMonth[0].slice(0, 4)}`
      : null;

    return {
      hours,
      runtimeCoverage,
      streak,
      multiDays,
      busiestDay: busiestDay ? { date: busiestDay[0], count: busiestDay[1] } : null,
    busiestDays,
      busiestMonth: busiestMonth ? { key: busiestMonth[0], label: monthLabel, count: busiestMonth[1] } : null,
      reviews: scope.entries.filter((entry) => entry.review).length,
      likes: scope.films.filter((film) => film.liked).length,
    };
  }
  function statsFiguresHtml(scope, info) {
    const figures = scope.isAll
      ? [
          [scope.filmCount, 'Films'],
          [scope.ratedCount, 'Rated'],
          [fmtAvg(scope.avgRating), 'Average rating'],
          [info.hours == null ? '—' : info.hours.toLocaleString(), 'Hours'],
          [scope.directors.length ? scope.directors.length : '—', 'Directors'],
          [scope.countries.length ? scope.countries.length : '—', 'Countries'],
          [info.streak.length, 'Most days in a row'],
          [info.multiDays, 'Days with 2+ films'],
        ]
      : [
          [scope.entryCount, 'Diary entries'],
          [scope.filmCount, 'Films'],
          [scope.ratedCount, 'Rated'],
          [fmtAvg(scope.avgRating), 'Average rating'],
          [info.reviews, 'Reviews'],
          [scope.rewatchCount, 'Rewatches'],
          [info.hours == null ? '—' : info.hours.toLocaleString(), 'Hours'],
          [info.likes, 'Liked films'],
        ];
    const cells = figures
      .map(([value, label]) => `<div class="stat-figure"><strong>${esc(String(value))}</strong><span>${esc(label)}</span></div>`)
      .join('');
    return `<div class="stat-figures" aria-label="Summary figures">${cells}</div>`;
  }
  function statsTopGroups(groups, section, limit = 7, rankOverride = null) {
    const list = (groups || []).slice();
    if ((rankOverride || state.statsRanks[section] || 'watched') === 'rated') {
      const rated = list.filter((group) => group.avg != null && group.count >= RANK_RATED_MIN);
      const pool = rated.length ? rated : list.filter((group) => group.avg != null);
      return pool
        .sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1) || b.count - a.count || a.label.localeCompare(b.label))
        .slice(0, limit);
    }
    return list
      .sort((a, b) => b.count - a.count || (b.avg ?? 0) - (a.avg ?? 0) || a.label.localeCompare(b.label))
      .slice(0, limit);
  }
  function statsRankBlockHtml(title, groups, kind, section, limit = 7) {
    if (!groups || !groups.length) return '';
    return `<div class="stats-block" data-kind="${kind}" data-limit="${limit}"><h3>${esc(title)}</h3><div class="rank-header" aria-hidden="true"><span>Name</span><span>Films</span><span>Your avg</span></div><div class="rank-list compact-rank">${rankRowsHtml(statsTopGroups(groups, section, limit), kind, limit)}</div></div>`;
  }
  function initialsFor(name) {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0].toUpperCase()).join('');
  }
  function personRowsHtml(groups, kind, selectedKey) {
    return groups.map((g) => {
      const active = g.label === selectedKey;
      return `<div class="rank-row person-row${active ? ' is-active' : ''}" data-key="${esc(g.label)}" data-person-row data-person-kind="${kind}" data-person-key="${esc(g.label)}">
        <button type="button" class="rank-name person-name-link" data-action="open-record" data-type="${kind}" data-key="${esc(g.label)}" aria-label="Open ${esc(g.label)}">${esc(g.label)}</button>
        <span class="rank-count">${g.count}</span>
        <span class="rank-avg">${g.avg == null ? '-' : fmtAvg(g.avg)}</span>
      </div>`;
    }).join('');
  }
  function personPreviewHtml(kind, groups, scope, selectedKey) {
    const group = groups.find((g) => g.label === selectedKey) || groups[0];
    if (!group) return '<p class="person-empty">No people in this scope.</p>';
    const films = collectFilmsFor(kind, group.label)
      .slice()
      .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.year - a.year || a.title.localeCompare(b.title));
    const image = (D.personImages && D.personImages[group.label]) || null;
    const filmButtons = films.slice(0, 4).map((film) => `<button type="button" class="person-film" data-action="open-record" data-type="film" data-key="${film.id}" aria-label="${esc(film.title)}"><span class="person-film-poster">${posterSafeHtml(film.poster, film.title)}</span><span>${esc(film.title)}</span></button>`).join('');
    return `<div class="person-preview-inner">
      <div class="person-photo"><span class="poster-fallback person-fallback" aria-hidden="true">${esc(initialsFor(group.label))}</span>${image ? `<img src="${image}" alt="">` : ''}</div>
      <div class="person-details">
        <h3>${esc(group.label)}</h3>
        <p class="person-meta">${group.count} film${group.count === 1 ? '' : 's'}${group.avg == null ? '' : ` - avg ${fmtAvg(group.avg)}`}</p>
        <div class="person-films">${filmButtons || '<p class="person-empty">No watched films in this scope.</p>'}</div>
        <button type="button" class="text-link" data-action="open-record" data-type="${kind}" data-key="${esc(group.label)}">All ${group.count} film${group.count === 1 ? '' : 's'}</button>
      </div>
    </div>`;
  }
  function personSectionHtml(kind, title, groups, scope, section, side, limit = 7) {
    if (!groups || !groups.length) return '';
    const sorted = statsTopGroups(groups, section, limit);
    if (!sorted.length) return '';
    const selectedKey = sorted[0].label;
    const list = `<div class="stats-block person-block" data-kind="${kind}" data-limit="${limit}" data-person-kind="${kind}"><div class="person-columns" aria-hidden="true"><span>Name</span><span>Films</span><span>Your avg</span></div><div class="rank-list compact-rank person-list" data-person-list="${kind}">${personRowsHtml(sorted, kind, selectedKey)}</div></div>`;
    const preview = `<aside class="person-preview" data-person-preview="${kind}" data-person-key="${esc(selectedKey)}" aria-live="polite">${personPreviewHtml(kind, groups, scope, selectedKey)}</aside>`;
    const body = side === 'right' ? `${list}${preview}` : `${preview}${list}`;
    return `<section class="stats-section person-section" aria-labelledby="stats-${section}"><div class="section-bar"><h2 id="stats-${section}">${title}</h2>${statsRankToggleHtml(section)}${rankFootnoteHtml(section, scope)}</div><div class="person-layout person-layout--${side}">${body}</div></section>`;
  }
  function updateStatsRankSection(sectionEl, section, rank) {
    sectionEl.querySelectorAll('.rank-toggle button').forEach((btn) => {
      const on = btn.dataset.rank === rank;
      btn.classList.toggle('is-on', on);
      btn.setAttribute('aria-pressed', String(on));
    });
    const scope = currentScope();
    const groupsByKind = {
      genre: scope.genres,
      country: scope.countries,
      language: scope.languages,
      actor: scope.actors,
      director: scope.directors,
      writer: scope.writers,
      cinematographer: scope.cinematographers,
      composer: scope.composers,
      studio: scope.studios,
    };
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    sectionEl.querySelectorAll('.stats-block[data-kind]').forEach((block) => {
      const kind = block.dataset.kind;
      const limit = Number(block.dataset.limit) || 7;
      const list = block.querySelector('.rank-list');
      if (!list) return;
      const oldTops = new Map();
      if (!reduceMotion) {
        list.querySelectorAll('.rank-row').forEach((row) => {
          oldTops.set(row.dataset.key || '', row.getBoundingClientRect().top);
        });
      }
      const sorted = statsTopGroups(groupsByKind[kind] || [], section, limit);
      const personKind = block.dataset.personKind;
      if (personKind) {
        const selectedKey = sorted[0] ? sorted[0].label : null;
        list.innerHTML = personRowsHtml(sorted, kind, selectedKey);
        const preview = sectionEl.querySelector(`[data-person-preview="${personKind}"]`);
        if (preview) {
          preview.innerHTML = personPreviewHtml(kind, groupsByKind[kind] || [], scope, selectedKey);
          if (selectedKey) preview.dataset.personKey = selectedKey;
        }
      } else {
        list.innerHTML = rankRowsHtml(sorted, kind, limit);
      }
      if (reduceMotion) return;
      const rows = [...list.querySelectorAll('.rank-row')];
      rows.forEach((row, index) => {
        const key = row.dataset.key || '';
        const oldTop = oldTops.get(key);
        if (oldTop != null) {
          const delta = oldTop - row.getBoundingClientRect().top;
          if (Math.abs(delta) < 1) return;
          row.style.transition = 'none';
          row.style.transform = `translateY(${delta}px)`;
          void row.offsetHeight;
          requestAnimationFrame(() => {
            row.style.transition = 'transform 360ms cubic-bezier(0.22, 1, 0.36, 1)';
            row.style.transform = 'translateY(0)';
          });
          row.addEventListener('transitionend', () => { row.style.transition = ''; row.style.transform = ''; }, { once: true });
        } else {
          row.style.opacity = '0';
          row.style.transform = 'translateY(8px)';
          void row.offsetHeight;
          requestAnimationFrame(() => {
            const delay = index * 18;
            row.style.transition = `transform 360ms cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms, opacity 280ms ease ${delay}ms`;
            row.style.opacity = '1';
            row.style.transform = 'translateY(0)';
          });
          row.addEventListener('transitionend', () => { row.style.transition = ''; row.style.transform = ''; }, { once: true });
        }
      });
    });
    const info = rankFootnoteInfo(section, scope);
    const showFootnote = rank === 'rated' && info.show;
    const bar = sectionEl.querySelector(':scope > .section-bar');
    let footnote = bar ? bar.querySelector(':scope > [data-rank-footnote]') : null;
    if (showFootnote && bar) {
      if (!footnote) {
        footnote = document.createElement('span');
        footnote.className = 'rank-footnote';
        footnote.dataset.rankFootnote = '';
        bar.appendChild(footnote);
      }
      footnote.textContent = info.text;
    } else if (footnote) {
      footnote.remove();
    }
    if (['discover', 'directors', 'actors', 'cast', 'crew'].includes(section)) {
      updateRankSectionBackdrop(sectionEl, section, rank);
    }
  }
  function hasRatedPool(groups) {
    return (groups || []).some((group) => group && group.avg != null && group.count >= RANK_RATED_MIN);
  }
  function rankFootnoteInfo(section, scope) {
    if (section === 'discover') {
      const groups = [...(scope.genres || []), ...(scope.countries || []), ...(scope.languages || [])];
      return { show: hasRatedPool(groups), text: 'Only genres, countries & languages with 3+ films.' };
    }
    if (section === 'directors') {
      return { show: hasRatedPool(scope.directors), text: 'Only directors with 3+ films are ranked.' };
    }
    if (section === 'actors') {
      return { show: hasRatedPool(scope.actors), text: 'Only cast members with 3+ films are ranked.' };
    }
    if (section === 'crew') {
      const groups = [...(scope.writers || []), ...(scope.cinematographers || []), ...(scope.composers || []), ...(scope.studios || [])];
      return { show: hasRatedPool(groups), text: 'Only crew and studios with 3+ films are ranked.' };
    }
    return { show: false, text: '' };
  }
  function rankFootnoteHtml(section, scope) {
    const info = rankFootnoteInfo(section, scope);
    const active = (state.statsRanks[section] || 'watched') === 'rated';
    return active && info.show ? `<span class="rank-footnote" data-rank-footnote>${esc(info.text)}</span>` : '';
  }
  function statsRankToggleHtml(section) {
    const current = state.statsRanks[section] || 'watched';
    return `<div class="rank-toggle" role="group" aria-label="Rank by">
      <button type="button" class="${current === 'watched' ? 'is-on' : ''}" data-action="stats-rank" data-section="${section}" data-rank="watched" aria-pressed="${current === 'watched'}">Your most watched</button>
      <button type="button" class="${current === 'rated' ? 'is-on' : ''}" data-action="stats-rank" data-section="${section}" data-rank="rated" aria-pressed="${current === 'rated'}">Your highest rated</button>
    </div>`;
  }
  function statsRankBlocksFor(section, scope) {
    if (section === 'discover') {
      return [
        { title: 'Genres', groups: scope.genres, kind: 'genre', limit: 7 },
        { title: 'Countries', groups: scope.countries, kind: 'country', limit: 7 },
        { title: 'Languages', groups: scope.languages, kind: 'language', limit: 7 },
      ];
    }
    if (section === 'cast') {
      return [
        { title: 'Cast', groups: scope.actors, kind: 'actor', limit: 7 },
        { title: 'Directors', groups: scope.directors, kind: 'director', limit: 7 },
      ];
    }
    if (section === 'crew') {
      return [
        { title: 'Writers', groups: scope.writers, kind: 'writer', limit: 6 },
        { title: 'Cinematography', groups: scope.cinematographers, kind: 'cinematographer', limit: 6 },
        { title: 'Music', groups: scope.composers, kind: 'composer', limit: 6 },
        { title: 'Studios', groups: scope.studios, kind: 'studio', limit: 6 },
      ];
    }
    return [];
  }
  function statsRankColumnsHtml(section, scope) {
    return statsRankBlocksFor(section, scope)
      .map(({ title, groups, kind, limit }) => statsRankBlockHtml(title, groups, kind, section, limit))
      .filter(Boolean)
      .join('');
  }
  function statsMilestoneHtml(label, valueHtml, detail) {
    return `<div class="milestone"><span class="milestone-label">${esc(label)}</span>${valueHtml}<span class="milestone-detail">${esc(detail)}</span></div>`;
  }
  function milestoneDate(iso, scope) {
    return scope.isAll ? fmtDate(iso) : fmtDateShort(iso);
  }
  function milestonePosterHtml(film) {
    return posterSafeHtml(film.poster, film.title);
  }
  function milestoneFlag(entry) {
    return entry.rewatch ? ' \u00b7 Rewatch' : '';
  }
  function statsMilestonesHtml(scope) {
    const asc = scope.entries.slice().sort(compareDiaryEntries);
    if (!asc.length) return '';
    const total = asc.length;
    const first = asc[0];
    const last = asc[total - 1];
    const edge = (label, entry) => {
      if (!entry) return '';
      const film = D.filmById[entry.filmId];
      if (!film) return '';
      return `<button type="button" class="milestone-edge" data-action="open-record" data-type="film" data-key="${film.id}" aria-label="${esc(label)}: ${esc(film.title)}">
        <span class="milestone-poster milestone-poster--edge">${milestonePosterHtml(film)}</span>
        <span class="milestone-edge-text">
          <span class="milestone-role">${esc(label)}</span>
          <span class="milestone-title">${esc(film.title)}</span>
          <span class="milestone-meta">${esc(milestoneDate(entry.date, scope) + milestoneFlag(entry))}</span>
        </span>
      </button>`;
    };
    const diary = [];
    asc.forEach((entry, index) => {
      const number = index + 1;
      if (number % 50 !== 0) return;
      const film = D.filmById[entry.filmId];
      if (!film) return;
      diary.push(`<button type="button" class="milestone-entry" data-action="open-record" data-type="film" data-key="${film.id}" aria-label="${number}th film: ${esc(film.title)}">
        <span class="milestone-poster">${milestonePosterHtml(film)}</span>
        <span class="milestone-entry-title">${esc(film.title)}</span>
        <span class="milestone-meta">${esc(`${number}th \u00b7 ${milestoneDate(entry.date, scope)}${milestoneFlag(entry)}`)}</span>
      </button>`);
    });
    return `<section class="stats-section" aria-labelledby="stats-milestones">
      <div class="section-bar"><h2 id="stats-milestones">Milestones</h2><span class="block-meta">${total} diary entr${total === 1 ? 'y' : 'ies'}</span></div>
      <div class="milestone-edges">${edge('First film', first)}${edge('Last film', last)}</div>
      ${diary.length ? `<div class="milestone-diary"><h3 class="milestone-subhead">Diary milestones</h3><div class="milestone-row">${diary.join('')}</div></div>` : ''}
    </section>`;
  }
  function rhythmFactsHtml(scope, info) {
    const tiedDays = info.busiestDays || [];
    const busiestDayValue = !tiedDays.length
      ? '-'
      : tiedDays.length === 1
        ? fmtDate(tiedDays[0])
        : `${tiedDays.length} days tied`;
    const busiestDayDetail = !tiedDays.length
      ? ''
      : tiedDays.length === 1
        ? `${info.busiestDay.count} entr${info.busiestDay.count === 1 ? 'y' : 'ies'}`
        : `${tiedDays.slice(0, 2).map((d) => fmtDate(d)).join(', ')}${tiedDays.length > 2 ? ` + ${tiedDays.length - 2} more` : ''} \u00b7 ${info.busiestDay.count} each`;
    const streakDetail = info.streak.length
      ? (info.streak.start === info.streak.end ? fmtDate(info.streak.start) : `${fmtDate(info.streak.start)} - ${fmtDate(info.streak.end)}`)
      : '';
    const facts = [
      { label: 'Busiest month', value: info.busiestMonth ? info.busiestMonth.label : '-', detail: info.busiestMonth ? `${info.busiestMonth.count} entr${info.busiestMonth.count === 1 ? 'y' : 'ies'}` : '' },
      { label: 'Busiest days', value: busiestDayValue, detail: busiestDayDetail },
      { label: 'Most days in a row', value: info.streak.length ? `${info.streak.length} day${info.streak.length === 1 ? '' : 's'}` : '-', detail: streakDetail },
      { label: 'Days with 2+ films', value: String(info.multiDays), detail: 'Days with two or more diary entries' },
    ];
    return `<div class="rhythm-facts">${facts.map((fact) => `<div class="rhythm-fact"><span>${esc(fact.label)}</span><strong>${esc(fact.value)}</strong><em>${esc(fact.detail)}</em></div>`).join('')}</div>`;
  }
  function statsMostWatchedHtml(scope) {
    const counts = new Map();
    for (const entry of scope.entries) counts.set(entry.filmId, (counts.get(entry.filmId) || 0) + 1);
    const most = [...counts.entries()]
      .filter(([, count]) => count > 1)
      .map(([filmId, count]) => ({ film: D.filmById[filmId], count }))
      .filter((item) => item.film)
      .sort((a, b) => b.count - a.count || (b.film.rating ?? -1) - (a.film.rating ?? -1) || a.film.title.localeCompare(b.film.title))
      .slice(0, 8);
    if (!most.length) return '';
    const cards = most.map(({ film, count }) => `<button type="button" class="most-watched-card" data-action="open-record" data-type="film" data-key="${film.id}" aria-label="Open ${esc(film.title)}">
      <span class="most-watched-poster">${posterSafeHtml(film.poster, film.title)}</span>
      <span class="most-watched-info"><b>${esc(film.title)}</b><em>${count} viewings</em></span>
    </button>`).join('');
    return `<section class="stats-section" aria-labelledby="stats-most-watched"><div class="section-bar"><h2 id="stats-most-watched">Your most rewatched</h2></div><div class="most-watched-grid">${cards}</div></section>`;
  }
  function countryNorm(value) {
    return (value || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
  }
  const WORLD_COUNTRY_ALIASES = {
    'united states': 'united states of america',
    'czech republic': 'czechia',
    'ivory coast': 'cote d ivoire',
    'democratic republic of the congo': 'dem rep congo',
    'dr congo': 'dem rep congo',
    'republic of the congo': 'congo',
    'bosnia and herzegovina': 'bosnia and herz',
    'dominican republic': 'dominican rep',
    'north macedonia': 'macedonia',
    'cape verde': 'cabo verde',
    'swaziland': 'eswatini',
    'east timor': 'timor leste',
    'palestinian territory': 'palestine',
    'central african republic': 'central african rep',
    'south sudan': 's sudan',
    'solomon islands': 'solomon is',
    'equatorial guinea': 'eq guinea',
    'western sahara': 'w sahara',
    'united republic of tanzania': 'tanzania',
    'viet nam': 'vietnam',
    'russian federation': 'russia',
    'syrian arab republic': 'syria',
    'iran islamic republic of': 'iran',
    'bolivia plurinational state of': 'bolivia',
    'venezuela bolivarian republic of': 'venezuela',
    'republic of moldova': 'moldova',
    'lao people s democratic republic': 'laos',
    'taiwan province of china': 'taiwan',
    'united kingdom of great britain and northern ireland': 'united kingdom',
    'korea republic of': 'south korea',
    'democratic people s republic of korea': 'north korea',
  };
  function worldCountryPath(name) {
    if (!D.worldMap) return null;
    const normalized = countryNorm(name);
    const target = WORLD_COUNTRY_ALIASES[normalized] || normalized;
    return D.worldMap.countries.find((country) => countryNorm(country.name) === target) || null;
  }
  const LETTERBOXD_COUNTRY_ALIASES = {
    'united states': 'usa',
    'united states of america': 'usa',
    'united kingdom': 'uk',
    'great britain': 'uk',
    'czech republic': 'czechia',
    'hong kong sar china': 'hong kong',
    'soviet union': 'ussr',
    'myanmar burma': 'myanmar',
    'burma': 'myanmar',
    'palestinian territories': 'state of palestine',
    'palestinian territory': 'state of palestine',
    'palestine': 'state of palestine',
    'macedonia': 'north macedonia',
    'brunei': 'brunei darussalam',
    'cape verde': 'cabo verde',
    'ivory coast': 'cote d ivoire',
    'democratic republic of the congo': 'democratic republic of congo',
    'dr congo': 'democratic republic of congo',
    'republic of the congo': 'congo',
    'east timor': 'timor leste',
    'swaziland': 'eswatini',
    'micronesia': 'federated states of micronesia',
    'macau': 'macao',
    'macao sar china': 'macao',
    'macau sar china': 'macao',
    'turkiye': 'turkey',
    'viet nam': 'vietnam',
    'russian federation': 'russia',
    'syrian arab republic': 'syria',
    'iran islamic republic of': 'iran',
    'venezuela bolivarian republic of': 'venezuela',
    'bolivia plurinational state of': 'bolivia',
    'republic of moldova': 'moldova',
    'lao people s democratic republic': 'laos',
    'taiwan province of china': 'taiwan',
    'united republic of tanzania': 'tanzania',
  };
  function letterboxdCountryKey(label) {
    const normalized = countryNorm(label);
    return countryNorm(LETTERBOXD_COUNTRY_ALIASES[normalized] || normalized);
  }
  let worldIndex = {};
  let worldDefault = '';
  let worldView = { baseX: 0, baseY: 0, baseW: 1000, baseH: 500, scale: 1, cx: 500, cy: 250 };
  let worldDrag = null;
  let worldDragMoved = false;
  const worldTouches = new Map();
  let worldPinch = null;
  function clampWorldView() {
    const halfW = worldView.baseW / (2 * worldView.scale);
    const halfH = worldView.baseH / (2 * worldView.scale);
    worldView.cx = Math.min(worldView.baseX + worldView.baseW - halfW, Math.max(worldView.baseX + halfW, worldView.cx));
    worldView.cy = Math.min(worldView.baseY + worldView.baseH - halfH, Math.max(worldView.baseY + halfH, worldView.cy));
  }
  function applyWorldView() {
    clampWorldView();
    const section = $('section[aria-labelledby="stats-world"]');
    if (!section) return;
    const svg = section.querySelector('.world-map');
    if (!svg) return;
    const w = worldView.baseW / worldView.scale;
    const h = worldView.baseH / worldView.scale;
    svg.setAttribute('viewBox', `${(worldView.cx - w / 2).toFixed(2)} ${(worldView.cy - h / 2).toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)}`);
    svg.classList.toggle('is-zoomed', worldView.scale > 1.001);
    const zoomIn = section.querySelector('[data-action="world-zoom-in"]');
    const zoomOut = section.querySelector('[data-action="world-zoom-out"]');
    const zoomReset = section.querySelector('[data-action="world-zoom-reset"]');
    if (zoomIn) zoomIn.disabled = worldView.scale >= 7.99;
    if (zoomOut) zoomOut.disabled = worldView.scale <= 1.001;
    if (zoomReset) zoomReset.disabled = worldView.scale <= 1.001;
  }
  function worldPointerPoint(svg, clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: worldView.cx, y: worldView.cy };
    const viewW = worldView.baseW / worldView.scale;
    const viewH = worldView.baseH / worldView.scale;
    const left = worldView.cx - viewW / 2;
    const top = worldView.cy - viewH / 2;
    return {
      x: left + ((clientX - rect.left) / rect.width) * viewW,
      y: top + ((clientY - rect.top) / rect.height) * viewH,
    };
  }
  function zoomWorldAt(factor, clientX, clientY) {
    const section = $('section[aria-labelledby="stats-world"]');
    if (!section) return;
    const svg = section.querySelector('.world-map');
    if (!svg) return;
    const nextScale = Math.max(1, Math.min(8, worldView.scale * factor));
    if (Math.abs(nextScale - worldView.scale) < 0.001) return;
    if (clientX != null && clientY != null) {
      const point = worldPointerPoint(svg, clientX, clientY);
      const ratio = nextScale / worldView.scale;
      worldView.cx = point.x - (point.x - worldView.cx) / ratio;
      worldView.cy = point.y - (point.y - worldView.cy) / ratio;
    }
    worldView.scale = nextScale;
    applyWorldView();
  }
  function resetWorldView() {
    worldView.scale = 1;
    worldView.cx = worldView.baseX + worldView.baseW / 2;
    worldView.cy = worldView.baseY + worldView.baseH / 2;
    applyWorldView();
  }
  function worldFocusHtml(label) {
    const info = worldIndex[label] || worldIndex[worldDefault];
    if (!info) return '';
    const top = info.topFilm;
    const topHtml = top
      ? `<button type="button" class="world-focus-film" data-action="open-record" data-type="film" data-key="${top.id}" aria-label="Open ${esc(top.title)}">
          <span class="world-focus-poster">${posterSafeHtml(top.poster, top.title)}</span>
          <span class="world-focus-film-text"><em>Your highest-rated film</em><b>${esc(top.title)}</b></span>
        </button>`
      : '';
    return `<div class="world-focus-head"><strong>${esc(info.label)}</strong><span>${info.count} film${info.count === 1 ? '' : 's'}</span></div>
      ${topHtml}
      <button type="button" class="text-link world-focus-link" data-action="open-record" data-type="country" data-key="${esc(info.label)}">All ${info.count} film${info.count === 1 ? '' : 's'}</button>`;
  }
  function setWorldFocus(label) {
    const section = $('section[aria-labelledby="stats-world"]');
    if (!section) return;
    const active = label && worldIndex[label] ? label : null;
    const target = active || worldDefault;
    if (!target) return;
    const activeKey = active || '';
    if ((section.dataset.worldActive || '') === activeKey && section.dataset.worldCurrent === target) return;
    section.dataset.worldActive = activeKey;
    section.dataset.worldCurrent = target;
    const svg = section.querySelector('.world-map');
    if (svg) svg.classList.toggle('has-focus', Boolean(active));
    section.querySelectorAll('[data-world-country]').forEach((el) => {
      el.classList.toggle('is-hover', Boolean(active) && el.dataset.worldCountry === active);
    });
    const focus = section.querySelector('.world-focus');
    if (focus) focus.innerHTML = worldFocusHtml(target);
  }
  function statsWorldMapHtml(scope, opts = {}) {
    if (!D.worldMap || !scope.countries.length) return '';
    const maxCount = Math.max(1, ...scope.countries.map((country) => country.count));
    const matched = [];
    const matchedByPath = new Map();
    for (const group of scope.countries) {
      const pathCountry = worldCountryPath(group.label);
      if (!pathCountry) continue;
      const ratio = group.count / maxCount;
      const level = ratio >= 0.6 ? 4 : ratio >= 0.28 ? 3 : ratio >= 0.1 ? 2 : 1;
      matched.push({ group, pathCountry, level });
      matchedByPath.set(pathCountry.name, { group, level });
    }
    const allGroups = scope.countries.slice().sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    matched.sort((a, b) => b.group.count - a.group.count || a.group.label.localeCompare(b.group.label));
    worldIndex = {};
    for (const group of allGroups) {
      const films = scope.films.filter((film) => film.country === group.label && film.rating != null);
      let topFilm = null;
      if (films.length) {
        const bestRating = Math.max(...films.map((film) => film.rating));
        const tied = films.filter((film) => film.rating === bestRating);
        topFilm = tied[Math.floor(Math.random() * tied.length)];
      }
      worldIndex[group.label] = { label: group.label, count: group.count, topFilm };
    }
    worldDefault = (matched[0] && matched[0].group.label) || (allGroups[0] && allGroups[0].label) || '';
    const [vbX, vbY, vbW, vbH] = String(D.worldMap.viewBox || '0 0 1000 500').split(/\s+/).map(Number).map((n) => (Number.isFinite(n) ? n : 0));
    const baseW = vbW || 1000;
    const baseH = vbH || 500;
    worldView = { baseX: vbX, baseY: vbY, baseW, baseH, scale: 1, cx: vbX + baseW / 2, cy: vbY + baseH / 2 };
    worldDrag = null;
    worldDragMoved = false;
    worldTouches.clear();
    worldPinch = null;
    const zoomControls = `<div class="world-zoom" role="group" aria-label="Map zoom">
      <button type="button" class="world-zoom-btn" data-action="world-zoom-in" aria-label="Zoom in">+</button>
      <button type="button" class="world-zoom-btn" data-action="world-zoom-out" aria-label="Zoom out" disabled>&minus;</button>
      <button type="button" class="world-zoom-btn world-zoom-reset" data-action="world-zoom-reset" aria-label="Reset map zoom" disabled>Reset</button>
    </div>`;
    const paths = D.worldMap.countries.map((country) => {
      const hit = matchedByPath.get(country.name);
      if (!hit) return `<path class="world-country" d="${country.d}"></path>`;
      const label = hit.group.label;
      return `<path class="world-country is-active level-${hit.level}" d="${country.d}" data-action="focus-world" data-world-country="${esc(label)}" tabindex="0" role="button" aria-label="${esc(label)}, ${hit.group.count} film${hit.group.count === 1 ? '' : 's'}. Shows this country in the card."><title>${esc(label)}: ${hit.group.count} film${hit.group.count === 1 ? '' : 's'}</title></path>`;
    }).join('');
    const rows = allGroups.map((group) => `<div class="world-list-row" data-world-country="${esc(group.label)}"><button type="button" class="world-list-name" data-action="open-record" data-type="country" data-key="${esc(group.label)}">${esc(group.label)}</button><em>${group.count}</em></div>`).join('');
    return `<section class="stats-section" aria-labelledby="stats-world" data-world-current="${esc(worldDefault)}" data-world-active=""><div class="section-bar"><h2 id="stats-world">World map</h2>${opts.hideMeta ? '' : `<span class="block-meta">${scope.countries.length} countries with films in ${scope.isAll ? 'all time' : scope.year}</span>`}</div>
      <div class="world-layout">
        <div class="world-map-wrap">${zoomControls}<svg class="world-map" viewBox="${D.worldMap.viewBox}" role="group" aria-label="Countries you watched films from. Zoom and pan the map to explore.">${paths}</svg></div>
        <div class="world-side">
          <div class="world-focus" data-world-focus aria-live="polite">${worldFocusHtml(worldDefault)}</div>
          <div class="world-list"><p class="world-list-title">Countries watched</p>${rows}</div>
        </div>
      </div>
    </section>`;
  }
  function renderWorld() {
    const scope = D.getScope('all');
    const watchedGroups = scope.countries.slice().sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
    const lbCountries = D.letterboxdCountries || [];
    const watchedKeys = new Set(watchedGroups.map((group) => letterboxdCountryKey(group.label)));
    const unwatched = lbCountries
      .filter((country) => !watchedKeys.has(countryNorm(country.name)))
      .sort((a, b) => a.name.localeCompare(b.name));
    const letterGroups = [];
    for (const country of unwatched) {
      const letter = (countryNorm(country.name)[0] || '#').toUpperCase();
      let group = letterGroups[letterGroups.length - 1];
      if (!group || group.letter !== letter) {
        group = { letter, items: [] };
        letterGroups.push(group);
      }
      group.items.push(country);
    }
    const watchedWord = watchedGroups.length === 1 ? 'country' : 'countries';
    const sub = `<b>${watchedGroups.length} ${watchedWord}</b> &#183; <b>${scope.filmCount} films</b>`;
    const mapHtml = statsWorldMapHtml(scope, { hideMeta: true });
    const unwatchedBody = unwatched.length
      ? `<p class="world-unwatched-lead">Links open Letterboxd.</p>
        <div class="world-unwatched-columns">${letterGroups.map(({ letter, items }) => `<div class="world-letter-group">
          <h3 class="world-letter">${esc(letter)}</h3>
          <ul class="world-link-list">${items.map((country) => `<li><a class="world-country-link" href="https://letterboxd.com/films/country/${encodeURIComponent(country.slug)}/" target="_blank" rel="noopener noreferrer" aria-label="${esc(country.name)} on Letterboxd, opens in a new tab"><span>${esc(country.name)}</span></a></li>`).join('')}</ul>
        </div>`).join('')}</div>`
      : `<p class="world-unwatched-lead">You&rsquo;ve watched films from every country on Letterboxd.</p>`;
    const unwatchedHtml = `<section class="stats-section world-unwatched" aria-labelledby="stats-unwatched">
      <div class="section-bar"><h2 id="stats-unwatched">Not watched yet</h2>${unwatched.length ? `<span class="block-meta">${unwatched.length} countries</span>` : ''}</div>
      ${unwatchedBody}
    </section>`;
    $('#main').innerHTML = `${viewHead('World', sub)}${mapHtml}${unwatchedHtml}`;
  }
  function statsHashSections() {
    return $$('#main > .stats-section[data-hash-section]');
  }
  function appHeaderOffset() {
    const header = $('.app-header');
    return header ? Math.round(header.getBoundingClientRect().height) : 0;
  }
  function scrollPageTo(top) {
    const y = Math.max(0, top);
    try {
      window.scrollTo({ top: y, behavior: 'instant' });
    } catch (e) {
      const root = document.documentElement;
      const previous = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      void root.offsetHeight;
      window.scrollTo(0, y);
      root.style.scrollBehavior = previous;
    }
  }
  function elementDocumentTop(el) {
    let y = 0;
    let node = el;
    while (node) {
      y += node.offsetTop || 0;
      node = node.offsetParent;
    }
    return y;
  }
  function scrollToStatsSection(slug) {
    if (!slug) return false;
    const target = statsHashSections().find((section) => section.dataset.hashSection === slug);
    if (!target) return false;
    scrollPageTo(elementDocumentTop(target) - appHeaderOffset() - 8);
    return true;
  }
  let statsSpyTicking = false;
  function updateStatsSectionFromScroll() {
    statsSpyTicking = false;
    if (state.view !== 'overview' || (state.mode !== 'all' && state.mode !== 'year')) return;
    const sections = statsHashSections();
    if (!sections.length) return;
    const line = window.scrollY + appHeaderOffset() + 24;
    let active = null;
    for (const section of sections) {
      if (elementDocumentTop(section) <= line) active = section.dataset.hashSection;
      else break;
    }
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
      active = sections[sections.length - 1].dataset.hashSection;
    }
    if (active !== state.section) {
      state.section = active;
      syncHash();
    }
  }
  function requestStatsSectionSpy() {
    if (statsSpyTicking) return;
    statsSpyTicking = true;
    window.requestAnimationFrame(updateStatsSectionFromScroll);
  }
  function statsHighsLowsHtml(scope) {
    const films = scope.films;
    const found = {};
    const set = (key, film, detail) => {
      if (film) found[key] = { film, detail };
    };
    const withRelease = films.filter((film) => film.releaseDate);
    if (withRelease.length > 1) {
      const newest = withRelease.slice().sort((a, b) => b.releaseDate.localeCompare(a.releaseDate) || a.title.localeCompare(b.title));
      const oldest = withRelease.slice().sort((a, b) => a.releaseDate.localeCompare(b.releaseDate) || a.title.localeCompare(b.title));
      set('newest', newest[0], (film) => film.releaseDate.slice(0, 4));
      set('oldest', oldest[0], (film) => film.releaseDate.slice(0, 4));
    }
    const withRuntime = films.filter((film) => film.runtime != null && film.runtime >= 40);
    if (withRuntime.length > 1) {
      set('longest', withRuntime.slice().sort((a, b) => b.runtime - a.runtime || a.title.localeCompare(b.title))[0], (film) => `${film.runtime} min`);
      set('shortest', withRuntime.slice().sort((a, b) => a.runtime - b.runtime || a.title.localeCompare(b.title))[0], (film) => `${film.runtime} min`);
    }
    const ordered = [
      ['Newest', found.newest],
      ['Oldest', found.oldest],
      ['Longest', found.longest],
      ['Shortest', found.shortest],
    ].filter(([, item]) => item);
    if (!ordered.length) return '';
    const cards = ordered.map(([label, { film, detail }]) => {
      const detailText = typeof detail === 'function' ? detail(film) : detail;
      return `<button type="button" class="hl-item" data-action="open-record" data-type="film" data-key="${film.id}" aria-label="${esc(label)}: ${esc(film.title)}">
        <span class="hl-poster">${posterSafeHtml(film.poster, film.title)}</span>
        <span class="hl-text"><span class="hl-label">${esc(label)}</span><span class="hl-title">${esc(film.title)}</span><span class="hl-detail">${esc(detailText)}</span></span>
      </button>`;
    }).join('');
    const runtimeNote = (found.longest || found.shortest)
    ? '<p class="hl-note">Shortest and Longest only count films that are 40 minutes or longer.</p>'
    : '';
  return `<section class="stats-section" aria-labelledby="stats-highlow"><div class="section-bar"><h2 id="stats-highlow">Film extremes</h2></div><div class="hl-grid">${cards}</div>${runtimeNote}</section>`;
  }
  function decadePreviewHtml(label, scope) {
    const group = scope.decades.find((d) => d.label === label);
    if (!group) return '';
    const films = scope.films
      .filter((film) => `${Math.floor(film.year / 10) * 10}s` === label)
      .sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || (b.watchCount || 1) - (a.watchCount || 1) || b.year - a.year || a.title.localeCompare(b.title));
    const cards = films.slice(0, 4).map((film) => `<button type="button" class="decade-film" data-action="open-record" data-type="film" data-key="${film.id}" aria-label="Open ${esc(film.title)}">
        <span class="decade-film-poster">${posterSafeHtml(film.poster, film.title)}</span>
        <span class="decade-film-title">${esc(film.title)}</span>
      </button>`).join('');
    return `<div class="decade-preview-head"><h3>${esc(label)}</h3><span>${group.count} film${group.count === 1 ? '' : 's'} · avg ${fmtAvg(group.avg)}</span></div>
      <div class="decade-films">${cards}</div>
      <button type="button" class="text-link" data-action="open-record" data-type="decade" data-key="${esc(label)}">All ${group.count} film${group.count === 1 ? '' : 's'}</button>`;
  }
  function previewDecade(label) {
    const sectionEl = $('section[aria-labelledby="stats-decades"]');
    if (!sectionEl) return;
    const preview = sectionEl.querySelector('[data-decade-preview]');
    if (preview && preview.dataset.decadeKey === label) return;
    const scope = currentScope();
    if (!scope.decades.some((d) => d.label === label)) return;
    if (preview) {
      preview.innerHTML = decadePreviewHtml(label, scope);
      preview.dataset.decadeKey = label;
    }
    sectionEl.querySelectorAll('.decade-row').forEach((row) => {
      row.classList.toggle('is-active', row.dataset.decadeKey === label);
    });
  }
  function statsFilmsWatchedHtml(scope) {
    if (scope.isAll) return '';
    const films = scope.films.slice().sort((a, b) => (b.firstWatched || '').localeCompare(a.firstWatched || '') || a.title.localeCompare(b.title));
    const shown = films.slice(0, 24);
    if (!shown.length) return '';
    const cards = shown.map((film) => tileHtml(film, 'decade')).join('');
    return `<section class="stats-section" aria-labelledby="stats-year-films"><div class="section-bar"><h2 id="stats-year-films">Films watched in ${scope.year}</h2><button type="button" class="text-link" data-action="mode" data-mode="films">Open all ${scope.filmCount} films</button></div><div class="film-grid is-posters stats-posters">${cards}</div></section>`;
  }
  function weekIndexFor(iso, year) {
    const [y, m, d] = iso.split('-').map(Number);
    const first = new Date(Date.UTC(year, 0, 1));
    const offset = (first.getUTCDay() + 6) % 7;
    const start = Date.UTC(year, 0, 1 - offset);
    return Math.floor((Date.UTC(y, m - 1, d) - start) / 86400000 / 7);
  }
  function weekCountsFor(scope) {
    const year = scope.year;
    const lastWeek = weekIndexFor(`${year}-12-31`, year);
    const counts = Array(lastWeek + 1).fill(0);
    for (const entry of scope.entries) {
      const index = weekIndexFor(entry.date, year);
      if (index >= 0 && index < counts.length) counts[index] += 1;
    }
    const first = new Date(Date.UTC(year, 0, 1));
    const offset = (first.getUTCDay() + 6) % 7;
    const start = Date.UTC(year, 0, 1 - offset);
    return { counts, start };
  }
  function renderWeekChart(scope) {
    const host = $('#weekChart');
    if (!host || scope.isAll) return;
    const { counts, start } = weekCountsFor(scope);
    const hostWidth = Math.round(host.clientWidth) || 1000;
    const compactChart = hostWidth < 560;
    const W = Math.max(300, hostWidth);
    const H = compactChart ? 220 : 256;
    const M = compactChart ? { top: 20, right: 4, bottom: 28, left: 24 } : { top: 22, right: 8, bottom: 30, left: 30 };
    const innerW = W - M.left - M.right;
    const innerH = H - M.top - M.bottom;
    const baseY = M.top + innerH;
    const maxCount = Math.max(1, ...counts);
    const yMax = maxCount <= 4 ? 4 : Math.ceil(maxCount / 4) * 4;
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: `chart week-chart${compactChart ? ' is-compact' : ''}`, role: 'img', 'aria-label': `Diary entries per week in ${scope.year}.` });
    for (let i = 0; i <= 4; i += 1) {
      const value = Math.round((yMax / 4) * i);
      const y = M.top + innerH - (innerH * i) / 4;
      svg.appendChild(svgEl('line', { x1: M.left, x2: W - M.right, y1: y, y2: y, class: i === 0 ? 'chart-baseline' : 'chart-grid' }));
      const tick = svgEl('text', { x: M.left - 6, y: y + 3, 'text-anchor': 'end', class: 'chart-tick' });
      tick.textContent = String(value);
      svg.appendChild(tick);
    }
    const slot = innerW / counts.length;
    const barWidth = Math.max(2, slot * 0.62);
    let lastLabelX = -999;
    let lastMonth = -1;
    counts.forEach((count, index) => {
      const centre = M.left + index * slot + slot / 2;
      const barHeight = count > 0 ? Math.max(2, (count / yMax) * innerH) : 0;
      if (count > 0) {
        const group = svgEl('g', { class: 'chart-group' });
        const title = svgEl('title');
        title.textContent = `Week ${index + 1}: ${count} entr${count === 1 ? 'y' : 'ies'}`;
        group.appendChild(title);
        group.appendChild(svgEl('rect', { x: centre - barWidth / 2, y: baseY - barHeight, width: barWidth, height: barHeight, rx: 1, class: 'chart-bar' }));
        svg.appendChild(group);
      }
      const weekStart = new Date(start + index * 7 * 86400000);
      const month = weekStart.getUTCMonth();
      if (month !== lastMonth) {
        lastMonth = month;
        if (centre - lastLabelX >= (compactChart ? 34 : 28)) {
          const label = svgEl('text', { x: centre, y: H - 9, 'text-anchor': 'middle', class: 'chart-label' });
          label.textContent = D.monthsShort[month];
          svg.appendChild(label);
          lastLabelX = centre;
        }
      }
    });
    host.innerHTML = '';
    host.appendChild(svg);
  }
  const filmWashCache = new Map();
  let statsBackdropToken = 0;
  let sectionBackdropSeq = 0;
  let heroBackdropToken = 0;
  let heroPreviewKey = null;
  let heroBackdropIndex = 0;
  let heroBackdropCurrent = '';
  function washHueFromRgb(r, g, b) {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    if (!d) return 0;
    let h;
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
    return h < 0 ? h + 1 : h;
  }
  function hslToRgb(h, s, l) {
    const hue2rgb = (p, q, t) => {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    };
    if (s === 0) return [Math.round(l * 255), Math.round(l * 255), Math.round(l * 255)];
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [
      Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
      Math.round(hue2rgb(p, q, h) * 255),
      Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
    ];
  }
  function washFromImage(url) {
    if (!url) return Promise.resolve(null);
    if (filmWashCache.has(url)) return filmWashCache.get(url);
    const promise = (async () => {
      try {
        const res = await fetch(url, { mode: 'cors' });
        if (!res.ok) return null;
        const blob = await res.blob();
        let source;
        if (typeof createImageBitmap === 'function') {
          source = await createImageBitmap(blob);
        } else {
          source = await new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = URL.createObjectURL(blob);
          });
        }
        const size = 32;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(source, 0, 0, size, size);
        if (source && typeof source.close === 'function') source.close();
        const data = ctx.getImageData(0, 0, size, size).data;
        const buckets = Array.from({ length: 36 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
        let total = 0;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255;
          const max = Math.max(r, g, b), min = Math.min(r, g, b);
          const l = (max + min) / 2;
          const d = max - min;
          if (l < 0.07 || l > 0.92 || d < 0.05) continue;
          const s = d / (1 - Math.abs(2 * l - 1));
          if (s < 0.1) continue;
          const h = washHueFromRgb(r, g, b);
          const bucket = buckets[Math.min(35, Math.floor(h * 36))];
          const weight = s * (1 - Math.abs(l - 0.45) * 1.1);
          if (weight <= 0) continue;
          bucket.w += weight;
          bucket.r += r * weight;
          bucket.g += g * weight;
          bucket.b += b * weight;
          total += weight;
        }
        if (total <= 0) return null;
        let best = buckets[0];
        for (const bucket of buckets) if (bucket.w > best.w) best = bucket;
        if (!best.w) return null;
        const ar = best.r / best.w, ag = best.g / best.w, ab = best.b / best.w;
        const max = Math.max(ar, ag, ab), min = Math.min(ar, ag, ab);
        const l = (max + min) / 2;
        const d = max - min;
        const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
        const h = washHueFromRgb(ar, ag, ab);
        const washS = Math.min(0.62, Math.max(0.44, s * 0.88));
        const washL = 0.185 + Math.min(0.035, Math.abs(l - 0.45) * 0.07);
        const [r, g, b] = hslToRgb(h, washS, washL);
        return `${r}, ${g}, ${b}`;
      } catch (err) {
        return null;
      }
    })();
    filmWashCache.set(url, promise);
    return promise;
  }
  const heroPixelCache = new Map();
  const heroResolvedPixels = new Map();
  const HERO_SCRIM_DARK = [8, 7, 18];
  const HERO_SCRIM_LIGHT = [248, 245, 255];
  const HERO_SCRIM_STOP_POS = [0, 0.42, 0.82, 1];

  function heroClamp01(value) {
    return Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0));
  }
  function srgbToLinear(value) {
    const c = value / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }
  function luminanceOfRgb(r, g, b) {
    return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
  }
  function contrastRatioOf(l1, l2) {
    const hi = Math.max(l1, l2);
    const lo = Math.min(l1, l2);
    return (hi + 0.05) / (lo + 0.05);
  }
  function rgbToHsl(r, g, b) {
    const rf = r / 255;
    const gf = g / 255;
    const bf = b / 255;
    const max = Math.max(rf, gf, bf);
    const min = Math.min(rf, gf, bf);
    const l = (max + min) / 2;
    const d = max - min;
    if (!d) return [0, 0, l];
    const sat = d / (1 - Math.abs(2 * l - 1));
    return [washHueFromRgb(rf, gf, bf), sat, l];
  }
  const HERO_PIXEL_STORAGE_KEY = 'filmstory.heroPixels.v1';
  function heroBase64Encode(bytes) {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }
  function heroBase64Decode(text) {
    const binary = atob(text);
    const out = new Uint8ClampedArray(binary.length);
    for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
    return out;
  }
  function readHeroPixelStore() {
    try {
      const raw = localStorage.getItem(HERO_PIXEL_STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (err) {
      return {};
    }
  }
  let heroPixelStore = readHeroPixelStore();
  function getStoredHeroPixels(url) {
    const entry = heroPixelStore[url];
    if (!entry || typeof entry.d !== 'string') return null;
    try {
      const data = heroBase64Decode(entry.d);
      if (data.length !== 64 * 64 * 4) return null;
      return { width: 64, height: 64, data, aspect: Number(entry.a) > 0 ? Number(entry.a) : 16 / 9 };
    } catch (err) {
      return null;
    }
  }
  function storeHeroPixels(url, pixels) {
    try {
      heroPixelStore[url] = { a: pixels.aspect, d: heroBase64Encode(pixels.data) };
      const keys = Object.keys(heroPixelStore);
      if (keys.length > 12) {
        for (let i = 0; i < keys.length - 12; i += 1) delete heroPixelStore[keys[i]];
      }
      localStorage.setItem(HERO_PIXEL_STORAGE_KEY, JSON.stringify(heroPixelStore));
    } catch (err) {
      /* Cache is best effort; analysis still works in memory. */
    }
  }
  function heroImagePixels(url) {
    if (!url) return Promise.resolve(null);
    if (heroResolvedPixels.has(url)) return Promise.resolve(heroResolvedPixels.get(url));
    const stored = getStoredHeroPixels(url);
    if (stored) {
      heroResolvedPixels.set(url, stored);
      return Promise.resolve(stored);
    }
    if (heroPixelCache.has(url)) return heroPixelCache.get(url);
    const promise = (async () => {
      try {
        const res = await fetch(url, { mode: 'cors', cache: 'no-store' });
        if (!res.ok) return null;
        const blob = await res.blob();
        let source;
        let aspect = 16 / 9;
        if (typeof createImageBitmap === 'function') {
          source = await createImageBitmap(blob);
          aspect = source.width / Math.max(1, source.height);
        } else {
          const objectUrl = URL.createObjectURL(blob);
          try {
            source = await new Promise((resolve, reject) => {
              const img = new Image();
              img.onload = () => resolve(img);
              img.onerror = reject;
              img.src = objectUrl;
            });
            aspect = source.naturalWidth / Math.max(1, source.naturalHeight);
          } finally {
            URL.revokeObjectURL(objectUrl);
          }
        }
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return null;
        ctx.drawImage(source, 0, 0, size, size);
        if (source && typeof source.close === 'function') source.close();
        const data = ctx.getImageData(0, 0, size, size).data;
        const pixels = { width: size, height: size, data, aspect: Number.isFinite(aspect) && aspect > 0 ? aspect : 16 / 9 };
        heroResolvedPixels.set(url, pixels);
        storeHeroPixels(url, pixels);
        return pixels;
      } catch (err) {
        return null;
      }
    })();
    heroPixelCache.set(url, promise);
    return promise;
  }
  function heroTextGeometry(profileHead, aspect) {
    const heroRect = profileHead.getBoundingClientRect();
    const boxW = window.innerWidth || (document.documentElement && document.documentElement.clientWidth) || 1;
    const boxH = Math.max(1, heroRect.height);
    let left = Infinity;
    let top = Infinity;
    let right = -Infinity;
    let bottom = -Infinity;
    profileHead.querySelectorAll('.profile-main .profile-kicker, .profile-main h1, .profile-main .profile-bio, .profile-main .view-sub').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      left = Math.min(left, r.left);
      top = Math.min(top, r.top);
      right = Math.max(right, r.right);
      bottom = Math.max(bottom, r.bottom);
    });
    if (!Number.isFinite(left)) {
      const mainEl = profileHead.querySelector('.profile-main');
      if (mainEl) {
        const r = mainEl.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          left = r.left; top = r.top; right = r.right; bottom = r.bottom;
        }
      }
    }
    if (!Number.isFinite(left)) {
      left = heroRect.left;
      right = heroRect.right;
      top = heroRect.top + boxH * 0.45;
      bottom = heroRect.bottom;
    }
    left -= 12;
    right += 12;
    top -= 12;
    bottom += 12;
    const imgW = Math.max(0.1, aspect || 16 / 9);
    const scale = Math.max(boxW / imgW, boxH);
    const renderedW = imgW * scale;
    const renderedH = scale;
    const offsetX = (boxW - renderedW) / 2;
    const offsetY = (boxH - renderedH) / 2;
    const x0 = heroClamp01((left - offsetX) / renderedW);
    const x1 = heroClamp01((right - offsetX) / renderedW);
    const y0 = heroClamp01((top - heroRect.top - offsetY) / renderedH);
    const y1 = heroClamp01((bottom - heroRect.top - offsetY) / renderedH);
    return {
      x0: Math.min(x0, x1), x1: Math.max(x0, x1),
      y0: Math.min(y0, y1), y1: Math.max(y0, y1),
      renderedW, renderedH, offsetY, boxH,
    };
  }
  function heroRegionSamples(pixels, geometry) {
    const { width, data } = pixels;
    const samples = [];
    for (let y = 0; y < width; y += 1) {
      const v = (y + 0.5) / width;
      for (let x = 0; x < width; x += 1) {
        const u = (x + 0.5) / width;
        if (u < geometry.x0 || u > geometry.x1 || v < geometry.y0 || v > geometry.y1) continue;
        const idx = (y * width + x) * 4;
        const yFrac = heroClamp01((v * geometry.renderedH + geometry.offsetY) / geometry.boxH);
        samples.push({
          r: data[idx] * 0.82,
          g: data[idx + 1] * 0.82,
          b: data[idx + 2] * 0.82,
          yFrac,
        });
      }
    }
    if (samples.length < 16) {
      samples.length = 0;
      for (let y = 0; y < width; y += 1) {
        const yFrac = heroClamp01((((y + 0.5) / width) * geometry.renderedH + geometry.offsetY) / geometry.boxH);
        for (let x = 0; x < width; x += 1) {
          const idx = (y * width + x) * 4;
          samples.push({ r: data[idx] * 0.82, g: data[idx + 1] * 0.82, b: data[idx + 2] * 0.82, yFrac });
        }
      }
    }
    return samples;
  }
  function heroDominantTint(pixels) {
    const data = pixels.data;
    const buckets = Array.from({ length: 24 }, () => ({ w: 0, r: 0, g: 0, b: 0 }));
    let total = 0;
    for (let i = 0; i < data.length; i += 4) {
      const rf = data[i] / 255;
      const gf = data[i + 1] / 255;
      const bf = data[i + 2] / 255;
      const max = Math.max(rf, gf, bf);
      const min = Math.min(rf, gf, bf);
      const l = (max + min) / 2;
      const d = max - min;
      if (l < 0.06 || l > 0.94 || d < 0.035) continue;
      const sat = d / (1 - Math.abs(2 * l - 1));
      if (sat < 0.07) continue;
      const hue = washHueFromRgb(rf, gf, bf);
      const bucket = buckets[Math.min(23, Math.floor(hue * 24))];
      const weight = sat * (1 - Math.abs(l - 0.48) * 0.9);
      if (weight <= 0) continue;
      bucket.w += weight;
      bucket.r += rf * weight;
      bucket.g += gf * weight;
      bucket.b += bf * weight;
      total += weight;
    }
    if (total <= 0) return { hue: 0.72, sat: 0.1, neutral: true };
    let best = buckets[0];
    for (const bucket of buckets) if (bucket.w > best.w) best = bucket;
    if (!best.w) return { hue: 0.72, sat: 0.1, neutral: true };
    const [h, sat] = rgbToHsl((best.r / best.w) * 255, (best.g / best.w) * 255, (best.b / best.w) * 255);
    return { hue: h, sat, neutral: false };
  }
  function heroScrimAlpha(yFrac, stops) {
    for (let i = 1; i < HERO_SCRIM_STOP_POS.length; i += 1) {
      if (yFrac <= HERO_SCRIM_STOP_POS[i]) {
        const t = (yFrac - HERO_SCRIM_STOP_POS[i - 1]) / (HERO_SCRIM_STOP_POS[i] - HERO_SCRIM_STOP_POS[i - 1]);
        return stops[i - 1] + (stops[i] - stops[i - 1]) * t;
      }
    }
    return stops[stops.length - 1];
  }
  function heroCompositeLum(sample, scrimRgb, alpha) {
    const r = sample.r * (1 - alpha) + scrimRgb[0] * alpha;
    const g = sample.g * (1 - alpha) + scrimRgb[1] * alpha;
    const b = sample.b * (1 - alpha) + scrimRgb[2] * alpha;
    return luminanceOfRgb(r, g, b);
  }
  function heroScrimGradient(rgb, stops) {
    return `linear-gradient(180deg, rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${stops[0].toFixed(3)}) 0%, rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${stops[1].toFixed(3)}) 42%, rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${stops[2].toFixed(3)}) 82%, rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${stops[3].toFixed(3)}) 100%)`;
  }
  function heroPaletteColor(hue, sat, lightness) {
    const [r, g, b] = hslToRgb(hue, heroClamp01(sat), heroClamp01(lightness));
    return { css: `rgb(${r}, ${g}, ${b})`, lum: luminanceOfRgb(r, g, b), L: lightness };
  }
  function solveHeroLightText(hue, sat, bgLum, targets) {
    const find = (startL, roleSat, minContrast) => {
      for (let L = startL; L <= 0.996; L += 0.004) {
        const col = heroPaletteColor(hue, roleSat, L);
        if (contrastRatioOf(col.lum, bgLum) >= minContrast) return col;
      }
      return null;
    };
    const title = find(0.88, sat, targets.title);
    if (!title) return null;
    const secondary = find(0.83, sat * 0.85, targets.secondary);
    if (!secondary) return null;
    const muted = find(0.78, sat * 0.7, targets.muted);
    if (!muted) return null;
    const tL = Math.max(title.L, secondary.L, muted.L);
    const sL = Math.min(tL, Math.max(secondary.L, muted.L));
    const mL = Math.min(sL, muted.L);
    const tCol = heroPaletteColor(hue, sat, tL);
    const sCol = heroPaletteColor(hue, sat * 0.85, sL);
    const mCol = heroPaletteColor(hue, sat * 0.7, mL);
    if (contrastRatioOf(tCol.lum, bgLum) < targets.title || contrastRatioOf(sCol.lum, bgLum) < targets.secondary || contrastRatioOf(mCol.lum, bgLum) < targets.muted) return null;
    return { title: tCol.css, secondary: sCol.css, muted: mCol.css };
  }
  function solveHeroDarkText(hue, sat, bgLum, targets) {
    const find = (startL, roleSat, minContrast) => {
      for (let L = startL; L >= 0.004; L -= 0.004) {
        const col = heroPaletteColor(hue, roleSat, L);
        if (contrastRatioOf(bgLum, col.lum) >= minContrast) return col;
      }
      return null;
    };
    const title = find(0.16, sat, targets.title);
    if (!title) return null;
    const secondary = find(0.24, sat * 0.85, targets.secondary);
    if (!secondary) return null;
    const muted = find(0.34, sat * 0.7, targets.muted);
    if (!muted) return null;
    const tL = Math.min(title.L, secondary.L, muted.L);
    const sL = Math.max(tL, Math.min(secondary.L, muted.L));
    const mL = Math.max(sL, muted.L);
    const tCol = heroPaletteColor(hue, sat, tL);
    const sCol = heroPaletteColor(hue, sat * 0.85, sL);
    const mCol = heroPaletteColor(hue, sat * 0.7, mL);
    if (contrastRatioOf(bgLum, tCol.lum) < targets.title || contrastRatioOf(bgLum, sCol.lum) < targets.secondary || contrastRatioOf(bgLum, mCol.lum) < targets.muted) return null;
    return { title: tCol.css, secondary: sCol.css, muted: mCol.css };
  }
  function solveHeroTheme(pixels, geometry, samples) {
    if (!samples.length) return null;
    const tint = heroDominantTint(pixels);
    const tintSat = tint.neutral ? 0.16 : Math.max(0.38, Math.min(0.72, tint.sat * 1.45));
    const rawLums = samples.map((s) => luminanceOfRgb(s.r, s.g, s.b)).sort((a, b) => a - b);
    const pickLum = (q) => rawLums[Math.min(rawLums.length - 1, Math.floor(rawLums.length * q))] || 0;
    const median = pickLum(0.5);
    const lowerQuartile = pickLum(0.25);
    // Only switch to dark text when the text area is bright throughout, not just on average.
    const lightText = !(median > 0.46 && lowerQuartile > 0.22);
    const mode = lightText ? 'light' : 'dark';
    const scrimRgb = lightText ? HERO_SCRIM_DARK : HERO_SCRIM_LIGHT;
    const defaultStops = lightText ? [0.14, 0.42, 0.84, 0.94] : [0.1, 0.37, 0.8, 0.92];
    let stops = defaultStops.slice();
    const maxStops = [0.82, 0.9, 0.96, 0.97];
    const targets = { title: 4.6, secondary: 4.8, muted: 4.6 };
    const boostStops = (values) => values.map((a, i) => Math.min(maxStops[i], a + (i === 0 ? 0.08 : i === 1 ? 0.07 : i === 2 ? 0.04 : 0.02)));
    if (lightText) {
      const worstLight = (values) => {
        let worst = 0;
        for (const s of samples) worst = Math.max(worst, heroCompositeLum(s, scrimRgb, heroScrimAlpha(s.yFrac, values)));
        return worst;
      };
      const colors = solveHeroLightText(tint.hue, tintSat, worstLight(stops), targets);
      if (colors) {
        return {
          mode,
          scrim: 'dark',
          title: colors.title,
          secondary: colors.secondary,
          muted: colors.muted,
          scrimImage: heroScrimGradient(scrimRgb, stops),
        };
      }
      // Keep the backdrop at its normal brightness: solve text tint against a strengthened scrim,
      // but render the default scrim and let a soft text shadow handle the bright spots behind it.
      let shadowStops = stops.slice();
      let shadowColors = null;
      for (let attempt = 0; attempt < 8; attempt += 1) {
        shadowStops = boostStops(shadowStops);
        shadowColors = solveHeroLightText(tint.hue, tintSat, worstLight(shadowStops), targets);
        if (shadowColors) break;
      }
      if (!shadowColors) return null;
      return {
        mode,
        scrim: 'dark',
        title: shadowColors.title,
        secondary: shadowColors.secondary,
        muted: shadowColors.muted,
        scrimImage: heroScrimGradient(scrimRgb, defaultStops),
        shadow: true,
      };
    }
    for (let attempt = 0; attempt < 8; attempt += 1) {
      let worst = 1;
      for (const s of samples) {
        const lum = heroCompositeLum(s, scrimRgb, heroScrimAlpha(s.yFrac, stops));
        if (lum < worst) worst = lum;
      }
      const colors = solveHeroDarkText(tint.hue, tintSat, worst, targets);
      if (colors) {
        return {
          mode,
          scrim: 'light',
          title: colors.title,
          secondary: colors.secondary,
          muted: colors.muted,
          scrimImage: heroScrimGradient(scrimRgb, stops),
        };
      }
      stops = boostStops(stops);
    }
    return null;
  }
  function resetHeroTheme(profileHead) {
    if (!profileHead) return;
    delete profileHead.dataset.heroMode;
    profileHead.classList.remove('hero-text-shadow');
    profileHead.style.removeProperty('--hero-title');
    profileHead.style.removeProperty('--hero-secondary');
    profileHead.style.removeProperty('--hero-muted');
    const darkScrim = profileHead.querySelector(':scope > .hero-backdrop > .hero-scrim-dark');
    const lightScrim = profileHead.querySelector(':scope > .hero-backdrop > .hero-scrim-light');
    if (darkScrim) {
      darkScrim.style.backgroundImage = '';
      darkScrim.classList.add('is-active');
    }
    if (lightScrim) {
      lightScrim.style.backgroundImage = '';
      lightScrim.classList.remove('is-active');
    }
  }
  function applyHeroTheme(profileHead, theme) {
    if (!profileHead || !theme) return;
    profileHead.dataset.heroMode = theme.mode;
    profileHead.classList.toggle('hero-text-shadow', Boolean(theme.shadow));
    profileHead.style.setProperty('--hero-title', theme.title);
    profileHead.style.setProperty('--hero-secondary', theme.secondary);
    profileHead.style.setProperty('--hero-muted', theme.muted);
    const darkScrim = profileHead.querySelector(':scope > .hero-backdrop > .hero-scrim-dark');
    const lightScrim = profileHead.querySelector(':scope > .hero-backdrop > .hero-scrim-light');
    if (darkScrim) {
      if (theme.scrim === 'dark') darkScrim.style.backgroundImage = theme.scrimImage;
      darkScrim.classList.toggle('is-active', theme.scrim === 'dark');
    }
    if (lightScrim) {
      if (theme.scrim === 'light') lightScrim.style.backgroundImage = theme.scrimImage;
      lightScrim.classList.toggle('is-active', theme.scrim === 'light');
    }
  }
  function updateHeroTheme(film, profileHead, token) {
    if (!profileHead) return;
    const url = film ? (film.backdrop || film.posterLarge || film.poster || '') : '';
    if (!url) {
      resetHeroTheme(profileHead);
      return;
    }
    const applyPixels = (pixels) => {
      if (token !== heroBackdropToken) return false;
      const currentHead = $('#main > .profile-head');
      if (currentHead !== profileHead) return false;
      if (!pixels) {
        resetHeroTheme(profileHead);
        return true;
      }
      const geometry = heroTextGeometry(profileHead, pixels.aspect);
      const samples = heroRegionSamples(pixels, geometry);
      const theme = solveHeroTheme(pixels, geometry, samples);
      if (token !== heroBackdropToken) return false;
      if (theme) applyHeroTheme(profileHead, theme);
      else resetHeroTheme(profileHead);
      return true;
    };
    if (heroResolvedPixels.has(url)) {
      applyPixels(heroResolvedPixels.get(url));
      return;
    }
    resetHeroTheme(profileHead);
    heroImagePixels(url).then((pixels) => { applyPixels(pixels); });
  }
  function prefetchHeroThemeImages(scope) {
    if (!scope || !scope.isAll) return;
    for (const fav of favouriteFilms()) {
      const url = fav.backdrop || fav.posterLarge || fav.poster || '';
      if (url) void heroImagePixels(url);
    }
  }
  function fallbackWashForId(id) {
    const text = String(id || 'film');
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const value = hash >>> 0;
    const hue = (value % 360) / 360;
    const sat = 0.46 + ((value >>> 9) & 7) * 0.02;
    const light = 0.18 + ((value >>> 13) & 3) * 0.01;
    const [r, g, b] = hslToRgb(hue, sat, light);
    return `${r}, ${g}, ${b}`;
  }
  function applyFilmWash(film, cb) {
    if (!film) { cb(null); return; }
    const sample = film.poster || film.posterLarge || film.backdrop || '';
    washFromImage(sample).then((rgb) => cb(rgb));
  }
  function pickBackdropFilm(candidates, used, scope) {
    const hasImg = (f) => Boolean(f && (f.backdrop || f.posterLarge || f.poster));
    const pick = (candidates || []).find((f) => hasImg(f) && !used.has(f.id));
    if (pick) { used.add(pick.id); return pick; }
    const fallbackPool = shuffleCopy((scope.films || []).filter((f) => hasImg(f) && !used.has(f.id)));
    if (fallbackPool.length) { used.add(fallbackPool[0].id); return fallbackPool[0]; }
    const any = (candidates || []).find(Boolean) || (scope.films || []).find(Boolean) || null;
    if (any) used.add(any.id);
    return any;
  }
  function tierShuffled(items, scoreFn) {
    const map = new Map();
    for (const item of items || []) {
      let score = Number(scoreFn(item));
      if (!Number.isFinite(score)) score = -Infinity;
      if (!map.has(score)) map.set(score, []);
      map.get(score).push(item);
    }
    const keys = [...map.keys()].sort((a, b) => b - a);
    const out = [];
    for (const key of keys) out.push(...shuffleCopy(map.get(key)));
    return out;
  }
  function backdropNoteHtml(film, extraClass = '') {
    const director = filmDirectors(film).join(', ') || 'Unknown director';
    return `<p class="backdrop-note${extraClass ? ` ${extraClass}` : ''}" aria-hidden="true">${esc(film.title)} - ${esc(director)} - ${esc(String(film.year || '—'))}</p>`;
  }
  function favouriteFilms() {
    const list = (D.profile && D.profile.favoriteFilms) || [];
    return list.filter((film) => film && (film.poster || film.posterLarge));
  }
  function selectedHeroFavourite() {
    const favs = favouriteFilms();
    if (!favs.length) return null;
    return favs.find((film) => film.id === state.heroFavorite) || favs[0];
  }
  function updateFavouriteSelection() {
    const selected = selectedHeroFavourite();
    $$('.fav-poster').forEach((btn) => {
      const on = Boolean(selected && btn.dataset.key === selected.id);
      btn.classList.toggle('is-selected', on);
      btn.setAttribute('aria-pressed', String(on));
    });
  }
  function setHeroBackdropImage(bg) {
    const layers = $$('.profile-head > .hero-backdrop > .hero-backdrop-layer');
    if (!layers.length) return;
    if (bg === heroBackdropCurrent) return;
    if (layers.length < 2) {
      layers[0].style.backgroundImage = bg ? `url("${bg}")` : 'none';
      heroBackdropCurrent = bg;
      return;
    }
    const frontIndex = heroBackdropIndex === 1 ? 1 : 0;
    const nextIndex = 1 - frontIndex;
    const front = layers[frontIndex];
    const next = layers[nextIndex];
    next.style.transition = 'none';
    next.classList.remove('is-active');
    next.style.backgroundImage = bg ? `url("${bg}")` : 'none';
    void next.offsetWidth;
    next.style.transition = '';
    next.classList.add('is-active');
    front.classList.remove('is-active');
    heroBackdropIndex = nextIndex;
    heroBackdropCurrent = bg;
  }
  function applyHeroBackdrop(film) {
    const main = $('#main');
    if (!main || !film) return;
    const token = ++heroBackdropToken;
    const profileHead = main.querySelector(':scope > .profile-head');
    const heroBg = film.backdrop || film.posterLarge || film.poster || '';
    setHeroBackdropImage(heroBg);
    if (profileHead) {
      if (heroBg) profileHead.style.setProperty('--hero-bg', `url("${heroBg}")`);
      else profileHead.style.removeProperty('--hero-bg');
      profileHead.querySelectorAll(':scope > .backdrop-note--hero').forEach((node) => node.remove());
      if (heroBg) profileHead.insertAdjacentHTML('beforeend', backdropNoteHtml(film, 'backdrop-note--hero'));
    }
    main.dataset.splashFilm = film.id;
    main.style.setProperty('--splash-rgb', fallbackWashForId(film.id));
    updateHeroTheme(film, profileHead, token);
    applyFilmWash(film, (rgb) => {
      if (token !== heroBackdropToken) return;
      if (rgb) main.style.setProperty('--splash-rgb', rgb);
    });
  }
  function restoreSelectedHeroBackdrop() {
    const film = selectedHeroFavourite();
    if (!film) return;
    applyHeroBackdrop(film);
    updateFavouriteSelection();
  }
  function previewHeroFavourite(key) {
    if (!key || key === heroPreviewKey) return;
    const film = D.filmById[key];
    if (!film) return;
    heroPreviewKey = key;
    applyHeroBackdrop(film);
  }
  function endHeroPreview() {
    if (heroPreviewKey === null) return;
    heroPreviewKey = null;
    const film = selectedHeroFavourite();
    if (film) applyHeroBackdrop(film);
  }
  function crewConfigFor(scope) {
    return scope.studios.length
      ? { groups: scope.studios, match: (film, label) => (film.studios || []).includes(label) }
      : scope.composers.length
        ? { groups: scope.composers, match: (film, label) => (film.composers || []).includes(label) }
        : scope.cinematographers.length
          ? { groups: scope.cinematographers, match: (film, label) => (film.cinematographers || []).includes(label) }
          : { groups: scope.writers, match: (film, label) => (film.writers || []).includes(label) };
  }
  function rankBackdropConfig(scope, section) {
    if (section === 'discover') return { groups: scope.genres, match: (film, label) => film.genres.includes(label) };
    if (section === 'directors') return { groups: scope.directors, match: (film, label) => filmDirectors(film).includes(label) };
    if (section === 'actors') return { groups: scope.actors, match: (film, label) => film.cast.includes(label) };
    if (section === 'crew') return crewConfigFor(scope);
    return null;
  }
  function ensureSectionBackdrop(section) {
    let wrap = section.querySelector(':scope > .section-backdrop');
    if (wrap) return wrap;
    wrap = document.createElement('div');
    wrap.className = 'section-backdrop';
    wrap.setAttribute('aria-hidden', 'true');
    wrap.innerHTML = '<div class="section-backdrop-layer"></div><div class="section-backdrop-layer"></div>';
    section.insertBefore(wrap, section.firstChild);
    wrap.__activeIndex = 0;
    wrap.__currentBg = '';
    return wrap;
  }
  function setSectionBackdropImage(section, bg, instant) {
    const wrap = ensureSectionBackdrop(section);
    const layers = wrap.querySelectorAll(':scope > .section-backdrop-layer');
    if (!layers.length) return;
    if (!bg) {
      layers.forEach((layer) => layer.classList.remove('is-active'));
      wrap.__currentBg = '';
      return;
    }
    if (bg === wrap.__currentBg && !instant) return;
    if (instant || layers.length < 2) {
      layers.forEach((layer, i) => {
        layer.style.transition = 'none';
        layer.style.backgroundImage = i === 0 ? `url("${bg}")` : 'none';
        layer.classList.toggle('is-active', i === 0);
      });
      void layers[0].offsetWidth;
      layers.forEach((layer) => { layer.style.transition = ''; });
      wrap.__activeIndex = 0;
      wrap.__currentBg = bg;
      return;
    }
    const frontIndex = wrap.__activeIndex === 1 ? 1 : 0;
    const nextIndex = 1 - frontIndex;
    const front = layers[frontIndex];
    const next = layers[nextIndex];
    next.style.transition = 'none';
    next.classList.remove('is-active');
    next.style.backgroundImage = `url("${bg}")`;
    void next.offsetWidth;
    next.style.transition = '';
    next.classList.add('is-active');
    front.classList.remove('is-active');
    wrap.__activeIndex = nextIndex;
    wrap.__currentBg = bg;
  }
  function applySectionBackdrop(section, film) {
    if (!section) return;
    const bgToken = String(++sectionBackdropSeq);
    section.dataset.backdropToken = bgToken;
    const hadFilm = Boolean(section.dataset.backdropFilm);
    section.classList.remove('has-bg');
    section.style.removeProperty('--section-bg');
    section.style.removeProperty('--wash-rgb');
    section.querySelectorAll(':scope > .backdrop-note').forEach((node) => node.remove());
    ensureSectionBackdrop(section);
    if (!film) {
      delete section.dataset.backdropFilm;
      setSectionBackdropImage(section, '', false);
      return;
    }
    section.dataset.backdropFilm = film.id;
    section.style.setProperty('--wash-rgb', fallbackWashForId(film.id));
    const bg = film.backdrop || film.posterLarge || film.poster || '';
    setSectionBackdropImage(section, bg, !hadFilm);
    if (bg) section.insertAdjacentHTML('beforeend', backdropNoteHtml(film));
    applyFilmWash(film, (rgb) => {
      if (section.dataset.backdropToken !== bgToken) return;
      if (rgb) section.style.setProperty('--wash-rgb', rgb);
    });
  }
  function sectionBackdropUsedIds(section) {
    const ids = new Set();
    const main = $('#main');
    if (main && main.dataset.splashFilm) ids.add(main.dataset.splashFilm);
    if (state.mode === 'all') {
      for (const fav of favouriteFilms()) if (fav && fav.id) ids.add(fav.id);
    }
    $$('#main > .stats-section').forEach((el) => {
      if (el !== section && el.dataset.backdropFilm) ids.add(el.dataset.backdropFilm);
    });
    return ids;
  }
  function updateRankSectionBackdrop(sectionEl, section, rank) {
    if (!sectionEl) return;
    const scope = currentScope();
    const config = rankBackdropConfig(scope, section);
    if (!config) return;
    const storeKey = rank === 'rated' ? 'backdropRated' : 'backdropWatched';
    const otherKey = rank === 'rated' ? 'backdropWatched' : 'backdropRated';
    const used = sectionBackdropUsedIds(sectionEl);
    if (sectionEl.dataset[otherKey]) used.add(sectionEl.dataset[otherKey]);
    const hasImg = (film) => Boolean(film && (film.backdrop || film.posterLarge || film.poster));
    let film = sectionEl.dataset[storeKey] ? D.filmById[sectionEl.dataset[storeKey]] : null;
    if (!film || used.has(film.id) || !hasImg(film)) {
      const top = statsTopGroups(config.groups, section, 1, rank)[0];
      const candidates = top
        ? tierShuffled(scope.films.filter((f) => config.match(f, top.label)), (f) => (f.rating == null ? -Infinity : f.rating))
        : [];
      film = pickBackdropFilm(candidates, used, scope);
    }
    if (film) {
      sectionEl.dataset[storeKey] = film.id;
      applySectionBackdrop(sectionEl, film);
    }
  }
  function applyStatsBackdrops(scope, fiveStar, heroFilm) {
    const token = ++statsBackdropToken;
    const main = $('#main');
    if (!main) return;
    main.style.removeProperty('--splash-rgb');
    heroPreviewKey = null;
    heroBackdropIndex = 0;
    heroBackdropCurrent = heroFilm && heroFilm.id ? (heroFilm.backdrop || heroFilm.posterLarge || heroFilm.poster || '') : '';
    $$('.profile-head > .hero-backdrop > .hero-backdrop-layer').forEach((layer, index) => {
      layer.classList.toggle('is-active', index === 0);
      if (index > 0) layer.style.backgroundImage = 'none';
    });
    if (heroFilm && heroFilm.id) {
      applyHeroBackdrop(heroFilm);
    } else {
      delete main.dataset.splashFilm;
      const profileHead = main.querySelector(':scope > .profile-head');
      if (profileHead) profileHead.querySelectorAll(':scope > .backdrop-note').forEach((node) => node.remove());
    }
    prefetchHeroThemeImages(scope);
    const used = new Set();
    if (scope.isAll) {
      for (const fav of favouriteFilms()) {
        if (fav && fav.id) used.add(fav.id);
      }
    }
    if (heroFilm && heroFilm.id) used.add(heroFilm.id);
    const entries = scope.entries || [];
    const ratingScore = (film) => (film.rating == null ? -Infinity : film.rating);
    const byRating = tierShuffled(scope.films, ratingScore);

    // Most watched: random among films tied for the highest viewing count.
    const viewings = new Map();
    for (const entry of entries) viewings.set(entry.filmId, (viewings.get(entry.filmId) || 0) + 1);
    const rewatched = [...viewings.entries()]
      .filter(([, count]) => count > 1)
      .map(([id, count]) => ({ film: D.filmById[id], count }))
      .filter((item) => item.film);
    const mostWatchedOrder = tierShuffled(rewatched, (item) => item.count).map((item) => item.film);

    // Activity: pick a random tied busiest date, then the highest-rated film of that day.
    const dayCounts = new Map();
    const dayFilmSets = new Map();
    for (const entry of entries) {
      dayCounts.set(entry.date, (dayCounts.get(entry.date) || 0) + 1);
      if (!dayFilmSets.has(entry.date)) dayFilmSets.set(entry.date, new Set());
      dayFilmSets.get(entry.date).add(entry.filmId);
    }
    const dayOrder = tierShuffled(
      [...dayCounts.entries()].map(([date, count]) => ({ date, count })),
      (item) => item.count,
    );
    const activityOrder = [];
    for (const day of dayOrder) {
      const films = [...dayFilmSets.get(day.date)].map((id) => D.filmById[id]).filter(Boolean);
      activityOrder.push(...tierShuffled(films, ratingScore));
    }

    // Milestones backdrop: one of the 50th/100th/... films or the first film, shuffled.
    // Only when there are no 50-multiples, fall back to the last two entries.
    const ascEntries = entries.slice().sort(compareDiaryEntries);
    const milestoneFifties = [];
    ascEntries.forEach((entry, index) => {
      if ((index + 1) % 50 === 0) {
        const film = D.filmById[entry.filmId];
        if (film) milestoneFifties.push(film);
      }
    });
    const milestoneOrder = [];
    if (milestoneFifties.length) {
      milestoneOrder.push(...milestoneFifties);
      const firstFilm = ascEntries[0] ? D.filmById[ascEntries[0].filmId] : null;
      if (firstFilm) milestoneOrder.push(firstFilm);
    } else {
      ascEntries.forEach((entry, index) => {
        if (index >= ascEntries.length - 2) {
          const film = D.filmById[entry.filmId];
          if (film) milestoneOrder.push(film);
        }
      });
    }

    // Group helpers: ties in count/avg pick a random group, then random among tied top films.
    const groupOrder = (groups, matchFn) => {
      const valid = (groups || []).filter((g) => g && g.count > 0);
      const orderedGroups = tierShuffled(valid, (g) => g.count);
      const out = [];
      for (const group of orderedGroups) {
        const films = scope.films.filter((film) => matchFn(film, group.label));
        out.push(...tierShuffled(films, (film) => (film.rating == null ? -Infinity : film.rating)));
      }
      return out;
    };
    const topGroupBackdropOrder = (groups, section, rank, matchFn) => {
      const top = statsTopGroups(groups, section, 1, rank)[0];
      if (!top) return [];
      return tierShuffled(scope.films.filter((film) => matchFn(film, top.label)), ratingScore);
    };
    const decadeOrder = (() => {
      const decades = scope.decades.filter((d) => d.count >= 4);
      const ordered = tierShuffled(decades, (d) => (d.avg == null ? -Infinity : d.avg));
      const out = [];
      for (const decade of ordered) {
        const films = scope.films.filter((film) => `${Math.floor(film.year / 10) * 10}s` === decade.label);
        out.push(...tierShuffled(films, (film) => (film.rating == null ? -Infinity : film.rating)));
      }
      return out;
    })();
    const crewConfig = crewConfigFor(scope);

    const specs = [
      { id: 'stats-top-films', candidates: () => shuffleCopy(fiveStar) },
      { id: 'stats-most-watched', candidates: () => mostWatchedOrder },
      { id: 'stats-activity', candidates: () => activityOrder },
      { id: 'stats-milestones', candidates: () => [...shuffleCopy(milestoneOrder), ...byRating] },
      { id: 'stats-decades', candidates: () => [...decadeOrder, ...byRating] },
      {
        id: 'stats-discover',
        sectionKey: 'discover',
        candidates: () => topGroupBackdropOrder(scope.genres, 'discover', state.statsRanks.discover || 'watched', (film, label) => film.genres.includes(label)),
      },
      {
        id: 'stats-directors',
        sectionKey: 'directors',
        candidates: () => topGroupBackdropOrder(scope.directors, 'directors', state.statsRanks.directors || 'watched', (film, label) => filmDirectors(film).includes(label)),
      },
      {
        id: 'stats-actors',
        sectionKey: 'actors',
        candidates: () => topGroupBackdropOrder(scope.actors, 'actors', state.statsRanks.actors || 'watched', (film, label) => film.cast.includes(label)),
      },
      {
        id: 'stats-crew',
        sectionKey: 'crew',
        candidates: () => topGroupBackdropOrder(crewConfig.groups, 'crew', state.statsRanks.crew || 'watched', crewConfig.match),
      },
      { id: 'stats-breakdown', candidates: () => byRating },
      { id: 'stats-world', candidates: () => [...groupOrder(scope.countries, (film, label) => film.country === label), ...byRating] },
      {
        id: 'stats-highlow',
        candidates: () => [
          ...tierShuffled(scope.films, (film) => (film.releaseDate ? Number(film.releaseDate.replace(/-/g, '')) : -Infinity)),
          ...byRating,
        ],
      },
      {
        id: 'stats-year-films',
        candidates: () => byRating,
      },
    ];
    for (const spec of specs) {
      const section = main.querySelector(`:scope > .stats-section[aria-labelledby="${spec.id}"]`);
      if (!section) continue;
      const film = pickBackdropFilm(spec.candidates() || [], used, scope);
      applySectionBackdrop(section, film);
      if (spec.sectionKey) {
        const rank = state.statsRanks[spec.sectionKey] || 'watched';
        section.dataset[rank === 'rated' ? 'backdropRated' : 'backdropWatched'] = film ? film.id : '';
      }
    }
  }
  function renderStats() {
    if (state.mode === 'year' && (state.scope === 'all' || !D.years.includes(Number(state.scope)))) {
      state.scope = D.years[D.years.length - 1];
    }
    const scope = currentScope();
    const info = statsSummary(scope);
    const title = scope.isAll ? 'Stats' : `${scope.year} stats`;
    const profile = D.profile || {};
    const personName = profile.givenName || profile.displayName || profile.username || '';
    const possessiveName = personName ? (/s$/i.test(personName) ? `${personName}'` : `${personName}'s`) : 'Your';
    const profileTitle = scope.isAll ? `${possessiveName} film archive` : `${possessiveName} ${scope.year}`;
    const kickerParts = profile.username || profile.location || profile.joinedDate
      ? [profile.username ? `@${profile.username}` : null, profile.location || null, profile.joinedDate ? `Member since ${fmtMonthYear(profile.joinedDate)}` : null].filter(Boolean).join(' · ')
      : '';
    const favorites = scope.isAll ? (profile.favoriteFilms || []).filter((film) => film && (film.poster || film.posterLarge)) : [];
    const selectedFav = favorites.length ? (favorites.find((film) => film.id === state.heroFavorite) || favorites[0]) : null;
    const favoritesHtml = favorites.length
      ? `<div class="profile-favourites"><span class="fav-label">Four favourites</span><div class="fav-posters" role="group" aria-label="Header background">${favorites.slice(0, 4).map((film) => {
          const selected = Boolean(selectedFav && film.id === selectedFav.id);
          return `<button type="button" class="fav-poster${selected ? ' is-selected' : ''}" data-action="hero-favourite" data-key="${film.id}" aria-pressed="${selected}" aria-label="Use ${esc(film.title)} as the header background" title="Use as header background">${posterSafeHtml(film.poster, film.title, ' decoding="async"')}</button>`;
        }).join('')}</div></div>`
      : '';
    const scopeHeroFilm = (() => {
      if (scope.isAll) return null;
      const pool = scope.films.filter((film) => film.backdrop || film.posterLarge || film.poster);
      if (!pool.length) return null;
      const rated = pool.filter((film) => film.rating != null);
      if (!rated.length) return pool[Math.floor(Math.random() * pool.length)];
      const topRating = Math.max(...rated.map((film) => film.rating));
      const tied = rated.filter((film) => film.rating === topRating);
      return tied[Math.floor(Math.random() * tied.length)];
    })();
    const heroFilm = scope.isAll ? (selectedFav || (profile.favoriteFilms || [])[0] || null) : scopeHeroFilm;
    const heroBg = heroFilm ? (heroFilm.backdrop || heroFilm.posterLarge || heroFilm.poster || '') : '';
    const heroStyle = heroBg ? ` style="--hero-bg:url('${heroBg}')"` : '';
    const heroBackdropHtml = `<div class="hero-backdrop" aria-hidden="true"><div class="hero-backdrop-layer is-active"${heroBg ? ` style="background-image:url('${heroBg}')"` : ''}></div><div class="hero-backdrop-layer"></div><div class="hero-scrim hero-scrim-dark is-active"></div><div class="hero-scrim hero-scrim-light"></div></div>`;
    const headHtml = (profile.givenName || profile.username)
      ? `<header class="profile-head${favoritesHtml ? '' : ' profile-head--solo'}"${heroStyle}>${heroBackdropHtml}<div class="profile-main">${scope.isAll && kickerParts ? `<p class="profile-kicker">${esc(kickerParts)}</p>` : ''}<h1>${esc(profileTitle)}</h1>${scope.isAll && profile.bio ? `<p class="profile-bio">"${esc(profile.bio)}"</p>` : ''}</div>${favoritesHtml}</header>`
      : viewHead(title);

    const fiveStar = shuffleCopy(scope.films.filter((film) => film.rating === 5));
    let topFilmsHtml = '';
    if (fiveStar.length) {
      const fiveStarTiles = fiveStar.map((film) => tileHtml(film, 'decade')).join('');
      if (fiveStar.length > 4) {
        const cloneTiles = fiveStar.map((film) => tileHtml(film, 'decade', true)).join('');
        topFilmsHtml = `<section class="stats-section" aria-labelledby="stats-top-films"><div class="section-bar"><h2 id="stats-top-films">Your highest-rated films</h2></div><div class="top-carousel-track" tabindex="0" role="region" aria-label="Your highest-rated films in random order. Drag or scroll to browse.">${fiveStarTiles}${cloneTiles}</div></section>`;
      } else {
        topFilmsHtml = `<section class="stats-section" aria-labelledby="stats-top-films"><div class="section-bar"><h2 id="stats-top-films">Your highest-rated films</h2></div><div class="film-grid is-posters stats-posters">${fiveStarTiles}</div></section>`;
      }
    }

    const activityTitle = scope.isAll ? 'By year' : 'By week';
    const loggingFigures = scope.isAll
      ? ''
      : `<div class="week-figures"><div><strong>${(scope.entryCount / 12).toFixed(1)}</strong><span>Average per month</span></div><div><strong>${(scope.entryCount / 52).toFixed(1)}</strong><span>Average per week</span></div></div>`;
    const activityHtml = `<section class="stats-section" aria-labelledby="stats-activity"><div class="section-bar"><h2 id="stats-activity">${activityTitle}</h2><span class="block-meta">Diary entries</span></div>${loggingFigures}<div id="${scope.isAll ? 'activityChart' : 'weekChart'}" class="chart-host stats-chart"></div>${rhythmFactsHtml(scope, info)}</section>`;

    const allDecades = scope.decades.filter((d) => d.count > 0);
    const decades = allDecades.filter((d) => d.count >= 4).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1) || b.count - a.count || a.label.localeCompare(b.label));
    const smallDecades = allDecades.filter((d) => d.count < 4).sort((a, b) => parseInt(a.label, 10) - parseInt(b.label, 10));
    const decadeTop = decades;
    const decadeRows = decadeTop.map((d, index) => `<div class="decade-row${index === 0 ? ' is-active' : ''}" data-decade-row data-decade-key="${esc(d.label)}">
        <button type="button" class="decade-name decade-name-link" data-action="open-record" data-type="decade" data-key="${esc(d.label)}" aria-label="Open ${esc(d.label)}, average ${fmtAvg(d.avg)}, ${d.count} film${d.count === 1 ? '' : 's'}">${esc(d.label)}</button>
        <span class="decade-count">${d.count} film${d.count === 1 ? '' : 's'}</span>
        <span class="decade-avg">${d.avg == null ? '-' : fmtAvg(d.avg)}</span>
      </div>`).join('');
    const decadeNote = smallDecades.length
      ? `<div class="decade-note"><span class="decade-note-label">Decades with less than 4 films:</span>${smallDecades.map((d) => `<button type="button" class="decade-note-item" data-action="open-record" data-type="decade" data-key="${esc(d.label)}">${esc(d.label)}: ${d.count} film${d.count === 1 ? '' : 's'}</button>`).join('<span class="decade-note-sep" aria-hidden="true">·</span>')}</div>`
      : '';
    const decadeLayout = decades.length
      ? `<div class="decade-layout"><div class="decade-list" role="list">${decadeRows}</div><aside class="decade-preview" data-decade-preview data-decade-key="${esc(decadeTop[0].label)}" aria-live="polite">${decadePreviewHtml(decadeTop[0].label, scope)}</aside></div>`
      : '';
    const decadesHtml = scope.isAll && (decades.length || smallDecades.length)
      ? `<section class="stats-section" aria-labelledby="stats-decades"><div class="section-bar"><h2 id="stats-decades">Your highest-rated decades</h2><span class="block-meta">Your average rating out of 5</span></div>${decadeLayout}${decadeNote}</section>`
      : '';

    const hasMeta = scope.directors.length > 0 || scope.genres.length > 0 || scope.countries.length > 0 || scope.languages.length > 0;
    const discoverBlocks = statsRankColumnsHtml('discover', scope);
    const discoverHtml = discoverBlocks
      ? `<section class="stats-section" aria-labelledby="stats-discover"><div class="section-bar"><h2 id="stats-discover">Genres, countries & languages</h2>${statsRankToggleHtml('discover')}${rankFootnoteHtml('discover', scope)}</div><div class="stats-columns">${discoverBlocks}</div></section>`
      : '';

    const directorsHtml = personSectionHtml('director', 'Directors', scope.directors, scope, 'directors', 'right', 8);
    const castHtml = personSectionHtml('actor', 'Cast', scope.actors, scope, 'actors', 'left', 8);

    const crewBlocks = statsRankColumnsHtml('crew', scope);
    const crewHtml = crewBlocks
      ? `<section class="stats-section" aria-labelledby="stats-crew"><div class="section-bar"><h2 id="stats-crew">Crew & studios</h2>${statsRankToggleHtml('crew')}${rankFootnoteHtml('crew', scope)}</div><div class="stats-columns">${crewBlocks}</div></section>`
      : '';

    const filterButtonHtml = (kind, text) => {
      const active = isSlice(kind, kind);
      const count = sliceFilms(scope, { kind, key: kind }).length;
      return `<button type="button" class="stat-filter${active ? ' is-on' : ''}" data-action="slice" data-kind="${kind}" data-key="${kind}" aria-pressed="${active}">${esc(text)}<span>${count}</span></button>`;
    };
    const filterGroups = [
      { title: 'Watches', buttons: filterButtonHtml('rewatch', 'Rewatches') },
      { title: 'Reviews', buttons: `${filterButtonHtml('reviewed', 'Reviewed')}${filterButtonHtml('unreviewed', 'Not reviewed')}` },
    ];
    if (scope.films.some((film) => film.releaseDate)) {
      filterGroups.push({
        title: 'Release timing',
        buttons: `${filterButtonHtml('premieres', scope.isAll ? 'Watched in release year' : `Released in ${scope.year}`)}${filterButtonHtml('older', scope.isAll ? 'Watched in another year' : `Released before ${scope.year}`)}`,
      });
    }
    const filterBlocks = filterGroups.map((group) => `<div class="filter-group"><h4>${esc(group.title)}</h4><div class="stat-filters" role="group" aria-label="${esc(group.title)}">${group.buttons}</div></div>`).join('');
    const slice = state.slice;
    const breakdownHtml = `<section class="stats-section" aria-labelledby="stats-breakdown"><div class="section-bar"><h2 id="stats-breakdown">Filters &amp; ratings</h2></div>
      <div class="stats-breakdown-grid">
        <div class="stats-filter-block">${filterBlocks}</div>
        <div class="stats-rating-block"><div class="block-head"><h3>Ratings spread</h3><span class="block-meta" id="breakdownRatingMeta">${esc(breakdownChartMeta(breakdownChartInfo(scope)))}</span></div><div id="ratingChart" class="chart-host stats-chart"></div></div>
      </div>
      <div id="breakdownLive" class="breakdown-live" aria-live="polite">${slice ? breakdownLiveHtml(scope, slice) : ''}</div>
    </section>`;

    const statsTabsHtml = state.mode === 'year'
      ? `<div class="scope-tab-row"><div class="year-tabs" role="tablist" aria-label="Year">${yearTabsHtml(state.scope)}</div></div>`
      : '';
    const statsSections = [
      topFilmsHtml,
      statsMostWatchedHtml(scope),
      activityHtml,
      statsMilestonesHtml(scope),
      decadesHtml,
      discoverHtml,
      directorsHtml,
      castHtml,
      crewHtml,
      breakdownHtml,
      statsWorldMapHtml(scope),
      statsHighsLowsHtml(scope),
      statsFilmsWatchedHtml(scope),
    ].filter(Boolean);
    $('#main').innerHTML = `
      ${statsTabsHtml}
      ${headHtml}
      ${statsFiguresHtml(scope, info)}
      <div class="film-strip" aria-hidden="true"></div>
      ${statsSections.join('<div class="film-strip" aria-hidden="true"></div>')}`;

    $$('#main > .stats-section').forEach((section) => {
      const slug = STATS_SECTION_SLUGS[section.getAttribute('aria-labelledby')];
      if (slug) section.dataset.hashSection = slug;
    });
    applyStatsBackdrops(scope, fiveStar, heroFilm);
    if (scope.isAll) renderActivityChart(scope);
    else renderWeekChart(scope);
    renderRatingChart(scope);
    animateStatFigures();
  }

  // ============================================================
  // PERSONAL YEAR RECAP
  // ============================================================
  let recapCards = [];
  let recapIndex = 0;
  let recapTrigger = null;
  function buildRecapCards(scope) {
    const info = statsSummary(scope);
    const profile = D.profile || {};
    const name = profile.givenName || profile.displayName || profile.username || '';
    const rated = scope.films.filter((film) => film.rating != null).slice().sort((a, b) => b.rating - a.rating || (b.popularity ?? 0) - (a.popularity ?? 0) || a.title.localeCompare(b.title));
    const topFilm = rated[0];
    const entriesAsc = scope.entries.slice().sort(compareDiaryEntries);
    const firstEntry = entriesAsc[0];
    const lastEntry = entriesAsc[entriesAsc.length - 1];
    const firstFilm = firstEntry ? D.filmById[firstEntry.filmId] : null;
    const lastFilm = lastEntry ? D.filmById[lastEntry.filmId] : null;
    const viewings = new Map();
    for (const entry of scope.entries) viewings.set(entry.filmId, (viewings.get(entry.filmId) || 0) + 1);
    const rewatchedEntry = [...viewings.entries()].filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
    const rewatchedFilm = rewatchedEntry ? D.filmById[rewatchedEntry[0]] : null;
    const favs = profile.favoriteFilms || [];
    const sortGroup = (groups) => (groups || []).slice().sort((a, b) => b.count - a.count || (b.avg ?? 0) - (a.avg ?? 0)).slice(0, 4);
    const topGenres = sortGroup(scope.genres);
    const topDirectors = sortGroup(scope.directors);
    const topCountries = sortGroup(scope.countries);
    const coverFilm = topFilm || favs[0] || rated[0];
    const coverBg = coverFilm ? (coverFilm.backdrop || coverFilm.posterLarge || coverFilm.poster) : '';
    const coverPosters = [...(favs.length ? favs : rated)].filter((film) => film && (film.posterLarge || film.poster)).slice(0, 4);
    const cards = [];

    cards.push({
      bg: coverBg,
      kicker: [profile.username ? `@${profile.username}` : null, scope.isAll ? 'All time' : String(scope.year)].filter(Boolean).join(' \u00b7 '),
      title: scope.isAll ? `${name ? `${name}'s` : 'Your'} film archive` : `${name ? `${name}'s` : 'Your'} ${scope.year}`,
      body: `<p class="recap-copy">${scope.filmCount} films \u00b7 ${info.hours != null ? `${info.hours.toLocaleString()} hours` : 'hours pending'} \u00b7 ${scope.entryCount} diary entries${info.streak.length ? ` \u00b7 ${info.streak.length}-day streak` : ''}</p>${scope.isAll && profile.bio ? `<p class="recap-quote">\u201c${esc(profile.bio)}\u201d</p>` : ''}<div class="recap-poster-row">${coverPosters.map((film) => `<img class="recap-poster" src="${film.posterLarge || film.poster}" alt="">`).join('')}</div>`,
    });

    if (topFilm) {
      cards.push({
        bg: topFilm.backdrop || topFilm.posterLarge || topFilm.poster,
        kicker: scope.isAll ? 'Your top film' : `Your top film of ${scope.year}`,
        title: topFilm.title,
        body: `<div class="recap-feature">${topFilm.posterLarge || topFilm.poster ? `<img class="recap-feature-poster" src="${topFilm.posterLarge || topFilm.poster}" alt="">` : ''}<div><p class="recap-copy">${topFilm.year}${topFilm.director ? ` \u00b7 ${esc(topFilm.director)}` : ''}${topFilm.rating != null ? ` \u00b7 ${ratingWord(topFilm.rating)}\u2605` : ''}</p>${topFilm.genres?.length ? `<p class="recap-tags">${topFilm.genres.map(esc).join(' \u00b7 ')}</p>` : ''}</div></div>`,
      });
    }

    const bars = scope.isAll
      ? D.yearsOverview.map((y) => ({ label: String(y.year), value: y.entries }))
      : scope.monthly.map((m, i) => ({ label: D.monthsShort[i], value: m.count }));
    const maxBar = Math.max(1, ...bars.map((bar) => bar.value));
    const barsHtml = bars.map((bar) => `<span class="recap-bar" title="${bar.label}: ${bar.value}"><i style="height:${Math.max(4, Math.round((bar.value / maxBar) * 100))}%"></i><em>${bar.label}</em></span>`).join('');
    cards.push({
      bg: coverBg,
      kicker: scope.isAll ? 'Your viewing rhythm' : `${scope.year} by month`,
      title: info.busiestMonth ? info.busiestMonth.label : 'Your rhythm',
      body: `<div class="recap-stats"><div class="recap-stat"><strong>${info.busiestMonth ? info.busiestMonth.count : '-'}</strong><span>entries in your busiest month</span></div><div class="recap-stat"><strong>${info.streak.length}</strong><span>days in your longest streak</span></div><div class="recap-stat"><strong>${info.multiDays}</strong><span>days with 2+ films</span></div></div><div class="recap-bars">${barsHtml}</div>`,
    });

    if (topGenres.length || topDirectors.length) {
      cards.push({
        bg: topFilm?.backdrop || coverBg,
        kicker: 'What you watched',
        title: topGenres[0] ? topGenres[0].label : 'Your taste',
        body: `<div class="recap-columns"><div><h3>Genres</h3>${topGenres.map((g) => `<p><b>${esc(g.label)}</b><span>${g.count} films</span></p>`).join('')}</div><div><h3>Directors</h3>${topDirectors.map((g) => `<p><b>${esc(g.label)}</b><span>${g.count} films</span></p>`).join('')}</div><div><h3>Countries</h3>${topCountries.map((g) => `<p><b>${esc(g.label)}</b><span>${g.count} films</span></p>`).join('')}</div></div>`,
      });
    }

    if (rewatchedFilm || firstFilm) {
      cards.push({
        bg: rewatchedFilm?.backdrop || firstFilm?.backdrop || coverBg,
        kicker: 'Rewatches & bookends',
        title: rewatchedFilm ? rewatchedFilm.title : (firstFilm ? firstFilm.title : 'Your keepers'),
        body: `<div class="recap-bookends">${rewatchedFilm ? `<div class="recap-mini"><span>Most rewatched</span>${rewatchedFilm.poster ? `<img src="${rewatchedFilm.poster}" alt="">` : ''}<b>${esc(rewatchedFilm.title)}</b><em>${rewatchedEntry[1]} viewings</em></div>` : ''}${firstFilm ? `<div class="recap-mini"><span>First film</span>${firstFilm.poster ? `<img src="${firstFilm.poster}" alt="">` : ''}<b>${esc(firstFilm.title)}</b><em>${fmtDate(firstEntry.date)}</em></div>` : ''}${lastFilm ? `<div class="recap-mini"><span>Last film</span>${lastFilm.poster ? `<img src="${lastFilm.poster}" alt="">` : ''}<b>${esc(lastFilm.title)}</b><em>${fmtDate(lastEntry.date)}</em></div>` : ''}</div>`,
      });
    }

    const wrapPosters = rated.slice(0, 5).filter((film) => film.posterLarge || film.poster);
    cards.push({
      bg: coverBg,
      kicker: scope.isAll ? 'All time' : String(scope.year),
      title: "That's a wrap",
      body: `<p class="recap-copy">${scope.filmCount} films, ${info.hours != null ? `${info.hours.toLocaleString()} hours` : 'hours pending'}, ${scope.entryCount} diary entries. See you at the next screening${profile.givenName ? `, ${esc(profile.givenName)}` : ''}.</p><div class="recap-poster-row">${wrapPosters.map((film) => `<img class="recap-poster" src="${film.posterLarge || film.poster}" alt="">`).join('')}</div>`,
    });
    return cards;
  }
  function renderRecap() {
    const overlay = $('#recapOverlay');
    if (!overlay || !recapCards.length) return;
    const card = recapCards[recapIndex];
    const content = $('.recap-content', overlay);
    const bg = $('.recap-bg', overlay);
    if (bg) bg.style.backgroundImage = card.bg ? `url("${card.bg}")` : 'none';
    content.innerHTML = `
      <div class="recap-top">
        <div class="recap-progress" aria-hidden="true">${recapCards.map((_, i) => `<i class="${i <= recapIndex ? 'is-done' : ''}"></i>`).join('')}</div>
        <button type="button" class="recap-close" data-action="recap-close">Close</button>
      </div>
      <div class="recap-body recap-anim">
        <p class="recap-kicker">${esc(card.kicker || '')}</p>
        <h2 class="recap-title">${esc(card.title)}</h2>
        ${card.body}
      </div>
      <div class="recap-controls">
        <button type="button" class="recap-nav-btn" data-action="recap-prev"${recapIndex === 0 ? ' disabled' : ''}>Back</button>
        <span class="recap-count">${recapIndex + 1} / ${recapCards.length}</span>
        <button type="button" class="recap-nav-btn" data-action="recap-next">${recapIndex === recapCards.length - 1 ? 'Done' : 'Next'}</button>
      </div>`;
  }
  function openRecap() {
    recapTrigger = document.activeElement;
    recapCards = buildRecapCards(currentScope());
    recapIndex = 0;
    const overlay = document.createElement('div');
    overlay.id = 'recapOverlay';
    overlay.className = 'recap-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Film recap');
    overlay.innerHTML = '<div class="recap-shell"><div class="recap-bg"></div><div class="recap-scrim"></div><div class="recap-content"></div></div>';
    document.body.appendChild(overlay);
    document.body.classList.add('is-locked');
    renderRecap();
    const closeBtn = $('.recap-close', overlay);
    if (closeBtn) closeBtn.focus();
  }
  function closeRecap() {
    const overlay = $('#recapOverlay');
    if (overlay) overlay.remove();
    document.body.classList.remove('is-locked');
    if (recapTrigger && typeof recapTrigger.focus === 'function') recapTrigger.focus();
  }

  function renderBreakdown() {
    const scope = currentScope();
    const slice = state.slice;
    const films = sliceFilms(scope, slice).slice().sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.year - a.year || a.title.localeCompare(b.title));
    const activeLabel = sliceLabel(slice);
    const unratedSelected = isSlice('rating', 'unrated');
    const undatedSelected = isSlice('undated', 'undated');
    const compact = isCompact();
    const hasMeta = scope.directors.length > 0;
    const hasPrev = !scope.isAll && scope.year > D.profile.firstYear && D.getScope(scope.year - 1).entryCount > 0;

    const activityTools = scope.isAll
      ? '<span class="legend"><span class="legend-item"><i class="legend-swatch ls-1"></i>Diary entries</span></span>'
      : `<span class="legend"><span class="legend-item"><i class="legend-swatch ls-1"></i>${scope.year}</span>${state.compare && hasPrev ? `<span class="legend-item"><i class="legend-swatch ls-0"></i>${scope.year - 1}</span>` : ''}</span>${hasPrev ? `<button type="button" class="toggle-btn${state.compare ? ' is-on' : ''}" data-action="toggle-compare" aria-pressed="${state.compare}"><i class="toggle-mark" aria-hidden="true"></i>Compare with ${scope.year - 1}</button>` : ''}`;

    const liveFilterHtml = slice
      ? `<i class="marker" aria-hidden="true"></i><span>Filtered by <b>${esc(activeLabel)}</b></span><button type="button" class="text-link" data-action="clear-slice">Clear</button><button type="button" class="text-link" data-action="open-slice-record">Open record</button>`
      : '';
    const liveHtml = liveFilmsHtml({
      films, total: scope.filmCount, scope, compact, expanded: state.filmListExpanded,
      filterHtml: { html: liveFilterHtml, active: !!slice }, listKind: 'breakdown',
    });

    const noteHtml = scope.isAll
      ? `<div class="note-actions"><button type="button" class="text-link${undatedSelected ? ' is-selected' : ''}" data-action="slice" data-kind="undated" data-key="undated">${undatedSelected ? 'Clear undated filter' : `Show the ${D.totals.undatedFilms} films without a diary date`}</button></div>`
      : `<div class="note-actions"><button type="button" class="text-link" data-action="goto-undated">Open undated films</button></div>`;

    $('#main').innerHTML = `
      ${viewHead('Breakdown', `<b>${scope.isAll ? 'All time' : scope.year}</b> · ${scope.filmCount} films · ${scope.ratedCount} rated · avg ${fmtAvg(scope.avgRating)}${scope.unratedCount ? ` · ${scope.unratedCount} unrated` : ''}`)}
      <div class="breakdown-layout">
        <div class="analysis">
          <section class="analysis-block b-activity" aria-label="Viewing activity">
            <header class="block-head"><h2>${scope.isAll ? 'Viewings by year' : `Viewings by month · ${scope.year}`}</h2><div class="block-tools">${activityTools}</div></header>
            <div class="chart-wrap" id="activityChart"></div>

          </section>

          <section class="analysis-block b-ratings" aria-label="Ratings">
            <header class="block-head"><h2>Ratings</h2><span class="block-meta">${scope.ratedCount} rated · average ${fmtAvg(scope.avgRating)}${scope.unratedCount ? ` · ${scope.unratedCount} unrated` : ''}</span></header>
            <div class="chart-wrap" id="ratingChart"></div>
            <div class="block-foot">${scope.unratedCount > 0 ? `<button type="button" class="text-link${unratedSelected ? ' is-selected' : ''}" data-action="slice" data-kind="rating" data-key="unrated" aria-pressed="${unratedSelected}">${unratedSelected ? 'Show all ratings' : `${scope.unratedCount} unrated film${scope.unratedCount === 1 ? '' : 's'}`}</button>` : ''}</div>
          </section>

          <section class="analysis-block b-directors" aria-label="Directors">
            <header class="block-head"><h2>Directors</h2><span class="block-meta">films · avg</span></header>
            <div class="rank-list">${rankRowsHtml(scope.directors, 'director', 8) || '<p class="live-empty">No data.</p>'}</div>
            <button type="button" class="text-link" data-action="open-record" data-type="directory" data-key="director">All ${scope.directors.length} directors</button>
          </section>

          <section class="analysis-block b-actors" aria-label="Actors">
            <header class="block-head"><h2>Actors</h2><span class="block-meta">films · avg</span></header>
            <div class="rank-list">${rankRowsHtml(scope.actors, 'actor', 8) || '<p class="live-empty">No data.</p>'}</div>
            <button type="button" class="text-link" data-action="open-record" data-type="directory" data-key="actor">All ${scope.actors.length} actors</button>
          </section>

          <section class="analysis-block b-genres" aria-label="Genres">
            <header class="block-head"><h2>Genres</h2><span class="block-meta">films · avg</span></header>
            <div class="rank-list">${rankRowsHtml(scope.genres, 'genre', 8)}</div>
          </section>

          <section class="analysis-block b-countries" aria-label="Countries">
            <header class="block-head"><h2>Countries</h2><span class="block-meta">primary · films · avg</span></header>
            <div class="rank-list">${rankRowsHtml(scope.countries, 'country', 8)}</div>
          </section>

          <section class="analysis-block b-languages" aria-label="Languages">
            <header class="block-head"><h2>Languages</h2><span class="block-meta">films · avg</span></header>
            <div class="rank-list">${rankRowsHtml(scope.languages, 'language', 8)}</div>
          </section>

          <section class="analysis-block b-decades" aria-label="Release decades">
            <header class="block-head"><h2>Release decades</h2><span class="block-meta">films · avg</span></header>
            <div class="rank-list">${rankRowsHtml(scope.decades, 'decade', 10)}</div>
          </section>

          <section class="analysis-block b-note" aria-label="About this view">${noteHtml}</section>
        </div>
        <aside class="live-films" id="liveFilms" aria-label="Films in this view">${liveHtml}</aside>
      </div>`;

    renderActivityChart(scope);
    renderRatingChart(scope);
  }

  // ============================================================
  // RATINGS MODE
  // ============================================================
  function buildRatingsMatrix() {
    if (cache.matrix) return cache.matrix;
    const rowKeys = D.years.slice().reverse().map(String).concat('nodate');
    const rows = rowKeys.map((key) => {
      const films = D.films.filter((f) => firstYearKey(f) === key);
      const counts = {};
      RATING_COLS.forEach((c) => { counts[c] = 0; });
      films.forEach((f) => { counts[ratingKey(f.rating)] += 1; });
      const rated = films.filter((f) => f.rating != null);
      return { key, films, counts, total: films.length, ratedCount: rated.length, avg: rated.length ? round2(rated.reduce((s, f) => s + f.rating, 0) / rated.length) : null, label: key === 'nodate' ? 'No date' : key };
    });
    const colTotals = {};
    RATING_COLS.forEach((c) => { colTotals[c] = rows.reduce((s, r) => s + r.counts[c], 0); });
    const grand = rows.reduce((s, r) => s + r.total, 0);
    cache.matrix = { rows, colTotals, grand };
    return cache.matrix;
  }
  function selectionFilms(sel) {
    return D.films.filter((f) => {
      if (sel.row && firstYearKey(f) !== sel.row) return false;
      if (sel.col && ratingKey(f.rating) !== sel.col) return false;
      return true;
    });
  }
  function selectionText(sel) {
    if (!sel.row && !sel.col) return 'All films';
    if (sel.row && sel.col) return `${sel.row === 'nodate' ? 'No diary date' : `First watched ${sel.row}`} · ${colName(sel.col)}`;
    if (sel.row) return sel.row === 'nodate' ? 'No diary date · all ratings' : `First watched in ${sel.row} · all ratings`;
    return `${colName(sel.col)} · any year`;
  }
  function setSelection(next) {
    const same = state.selection.row === next.row && state.selection.col === next.col;
    state.selection = same ? { row: null, col: null } : next;
    state.filmListExpanded = false;
    const active = !!(state.selection.row || state.selection.col);
    const count = selectionFilms(state.selection).length;
    rerender({ scrollLive: isCompact() && active });
    focusHeading('#liveFilms .live-head h2');
    announce(active ? `Selection: ${selectionText(state.selection)}. ${count} film${count === 1 ? '' : 's'} shown.` : `Selection cleared. All ${D.totals.films} films shown.`);
  }
  function renderRatings() {
    const m = buildRatingsMatrix();
    const sel = state.selection;
    const films = selectionFilms(sel).slice().sort((a, b) => {
      if (sel.col && !sel.row) return firstYearKey(b).localeCompare(firstYearKey(a)) || b.year - a.year || a.title.localeCompare(b.title);
      return (b.rating ?? -1) - (a.rating ?? -1) || firstYearKey(b).localeCompare(firstYearKey(a)) || a.title.localeCompare(b.title);
    });
    const active = !!(sel.row || sel.col);
    const compact = isCompact();
    const phone = isPhone();
    let matrixHtml = '';
    let phoneHtml = '';
    if (phone) {
      const maxCount = Math.max(1, ...RATING_COLS.map((c) => m.colTotals[c]));
      const yearChips = m.rows.map((r) => {
        const selected = sel.row === r.key;
        return `<button type="button" class="rating-chip${r.key === 'nodate' ? ' is-small' : ''}${selected ? ' is-selected' : ''}" data-action="rating-year-toggle" data-row="${r.key}" aria-pressed="${selected}" title="${r.key === 'nodate' ? 'Films with no diary date' : `Films first watched in ${r.key}`}">${esc(r.label)}</button>`;
      }).join('');
      const valueRows = RATING_COLS.map((c) => {
        const total = m.colTotals[c];
        const disabled = total === 0;
        const selected = sel.col === c;
        const label = c === 'unrated' ? 'Unrated' : ratingWord(Number(c));
        const pct = total ? Math.max(2, Math.round((total / maxCount) * 100)) : 0;
        return `<button type="button" class="rating-value-row${selected ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}" ${disabled ? 'disabled' : ''} data-action="rating-value-toggle" data-col="${c}" aria-pressed="${selected}" aria-label="${esc(colName(c))} - ${total} film${total === 1 ? '' : 's'}. Filter by rating.">
          <span class="rv-label">${esc(label)}</span>
          <span class="rv-bar" aria-hidden="true"><i style="width:${pct}%"></i></span>
          <span class="rv-count">${total}</span>
        </button>`;
      }).join('');
      phoneHtml = `<div class="ratings-phone">
        <div class="rating-years" role="group" aria-label="First watched year">
          <button type="button" class="rating-chip${!sel.row ? ' is-selected' : ''}" data-action="rating-year-all" aria-pressed="${!sel.row}">All years</button>
          ${yearChips}
        </div>
        <div class="rating-values" role="group" aria-label="Rating">${valueRows}</div>
      </div>`;
    } else {
      const colHeads = RATING_COLS.map((c) => {
        const total = m.colTotals[c];
        const disabled = total === 0;
        const selected = sel.col === c;
        return `<button type="button" class="rm-col${selected ? ' is-selected' : ''}${disabled ? ' is-disabled' : ''}" ${disabled ? 'disabled' : ''} data-action="rating-col" data-col="${c}" aria-pressed="${selected}" title="${disabled ? 'No films' : `${colName(c)} - ${total} film${total === 1 ? '' : 's'}. Select column.`}">${c === 'unrated' ? 'Unrated' : ratingWord(Number(c))}<small>${total}</small></button>`;
      }).join('');
      const rowsHtml = m.rows.map((r) => {
        const rowSel = sel.row === r.key;
        const cells = RATING_COLS.map((c) => {
          const count = r.counts[c];
          if (!count) return '<span class="rm-cell is-zero" aria-hidden="true"></span>';
          const cellSel = rowSel && sel.col === c;
          const rowText = r.key === 'nodate' ? 'No diary date' : `First watched ${r.key}`;
          return `<button type="button" class="rm-cell level-${levelFor(count)}${cellSel ? ' is-selected' : ''}" data-action="rating-cell" data-row="${r.key}" data-col="${c}" aria-pressed="${cellSel}" aria-label="${esc(rowText)}, ${esc(colName(c))}, ${count} film${count === 1 ? '' : 's'}" title="${esc(rowText)} · ${esc(colName(c))} - ${count} film${count === 1 ? '' : 's'}">${count}</button>`;
        }).join('');
        return `<button type="button" class="rm-row-label${r.key === 'nodate' ? ' is-small' : ''}${rowSel ? ' is-selected' : ''}" data-action="rating-row" data-row="${r.key}" aria-pressed="${rowSel}" title="${r.key === 'nodate' ? 'Films with no diary date' : `Films first watched in ${r.key}`}">${r.label}</button>${cells}<span class="rm-total">${r.total}</span>`;
      }).join('');
      const totalCells = RATING_COLS.map((c) => `<span class="rm-total">${m.colTotals[c]}</span>`).join('');
      const totalRow = `<span class="rm-sep" aria-hidden="true"></span><span class="rm-total-label">Total</span>${totalCells}<span class="rm-total is-grand">${m.grand}</span>`;
      matrixHtml = `<div class="mx-scroll" tabindex="0" role="region" aria-label="Films by year first watched and rating, ${D.years[0]} to ${D.years[D.years.length - 1]}, with an undated row. Scroll sideways for all rating columns."><div class="rating-matrix" role="group" aria-label="Films by year first watched and rating, ${D.years[0]} to ${D.years[D.years.length - 1]}, with an undated row">
        <span aria-hidden="true"></span>${colHeads}<span class="rm-head-total">Total</span>${rowsHtml}${totalRow}
      </div></div>
      <div class="matrix-legend">
        <span class="legend-scale" aria-hidden="true"><span>Fewer</span><i class="ls-0"></i><i class="ls-1"></i><i class="ls-2"></i><i class="ls-3"></i><i class="ls-4"></i><span>More</span></span>
      </div>`;
    }

    const filterHtml = active
      ? `<i class="marker" aria-hidden="true"></i><span>Selection: <b>${esc(selectionText(sel))}</b></span><button type="button" class="text-link" data-action="clear-rating-selection">Clear</button>`
      : '';
    const liveHtml = liveFilmsHtml({ films, total: D.totals.films, scope: D.getScope('all'), compact, expanded: state.filmListExpanded, filterHtml: { html: filterHtml, active }, listKind: 'ratings' });

    $('#main').innerHTML = `
      ${viewHead('Ratings', `<b>${D.totals.films} films</b> · ${D.totals.ratedFilms} rated${D.totals.unratedFilms ? ` · ${D.totals.unratedFilms} unrated` : ''} · average ${fmtAvg(D.allTime.avgRating)}`)}
      <div class="ratings-layout">
        <section class="matrix-section" aria-label="Ratings by first-watch year">
          <div class="section-bar"><h2>By year first watched</h2></div>
          ${phone ? phoneHtml : matrixHtml}
        </section>
        <aside class="live-films" id="liveFilms" aria-label="Selected films">${liveHtml}</aside>
      </div>`;
  }

  // ============================================================
  // WATCHLIST MODE
  // ============================================================
  let watchlistLastPickId = null;

  function watchlistRuntimeBounds(films = D.watchlistFilms || []) {
    let min = Infinity;
    let max = -Infinity;
    for (const film of films) {
      if (film.runtime == null || !Number.isFinite(film.runtime)) continue;
      min = Math.min(min, film.runtime);
      max = Math.max(max, film.runtime);
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) return null;
    return { min: Math.floor(min), max: Math.ceil(max) };
  }
  function watchlistRuntimeValues(filters = state.watchlistFilters, bounds = watchlistRuntimeBounds()) {
    if (!bounds) return null;
    const min = filters.runtimeMin == null ? bounds.min : Math.max(bounds.min, Math.min(bounds.max, filters.runtimeMin));
    const max = filters.runtimeMax == null ? bounds.max : Math.max(bounds.min, Math.min(bounds.max, filters.runtimeMax));
    return { min: Math.min(min, max), max: Math.max(min, max) };
  }
  function watchlistRuntimeLabel(filters = state.watchlistFilters, bounds = watchlistRuntimeBounds()) {
    if (!bounds || (filters.runtimeMin == null && filters.runtimeMax == null)) return 'Any runtime';
    const values = watchlistRuntimeValues(filters, bounds);
    if (!values) return 'Any runtime';
    if (filters.runtimeMin != null && filters.runtimeMax == null) return `${values.min}+ min`;
    if (filters.runtimeMin == null && filters.runtimeMax != null) return `Up to ${values.max} min`;
    if (values.min === values.max) return `${values.min} min`;
    return `${values.min}\u2013${values.max} min`;
  }
  function watchlistFilmMatches(film, filters, runtime) {
    if (filters.genre.length && !filters.genre.some((value) => film.genres.includes(value))) return false;
    if (filters.language.length && !filters.language.some((value) => film.languages.includes(value))) return false;
    if (filters.country.length && !filters.country.some((value) => film.countries.includes(value))) return false;
    if (filters.year.length) {
      const key = film.year > 0 ? String(film.year) : 'unknown';
      if (!filters.year.includes(key)) return false;
    }
    if (runtime && (film.runtime == null || film.runtime < runtime.min || film.runtime > runtime.max)) return false;
    return true;
  }
  function watchlistFilteredFilms() {
    const filters = state.watchlistFilters;
    const bounds = watchlistRuntimeBounds();
    const runtime = bounds && (filters.runtimeMin != null || filters.runtimeMax != null)
      ? watchlistRuntimeValues(filters, bounds)
      : null;
    return D.watchlistFilms.filter((film) => watchlistFilmMatches(film, filters, runtime));
  }
  function watchlistOptionCounts(films, valuesOf) {
    const counts = new Map();
    films.forEach((film) => {
      new Set(valuesOf(film).filter(Boolean)).forEach((value) => {
        counts.set(value, (counts.get(value) || 0) + 1);
      });
    });
    return counts;
  }
  function watchlistOptionList(counts) {
    return [...counts.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([value, count]) => [value, value, count]);
  }
  function watchlistYearOptions(films) {
    const counts = new Map();
    films.forEach((film) => {
      const key = film.year > 0 ? String(film.year) : 'unknown';
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    return [...counts.entries()]
      .sort((a, b) => {
        if (a[0] === 'unknown') return 1;
        if (b[0] === 'unknown') return -1;
        return Number(b[0]) - Number(a[0]);
      })
      .map(([key, count]) => [key, key === 'unknown' ? 'Year unknown' : key, count]);
  }
  function watchlistFilterCount(filters = state.watchlistFilters) {
    let count = 0;
    WATCHLIST_MULTI_KEYS.forEach((key) => { if (filters[key].length) count += 1; });
    if (filters.runtimeMin != null || filters.runtimeMax != null) count += 1;
    return count;
  }
  function watchlistFilterIsActive(key) {
    if (key === 'runtime') return state.watchlistFilters.runtimeMin != null || state.watchlistFilters.runtimeMax != null;
    return state.watchlistFilters[key].length > 0;
  }
  function watchlistFilterOptionName(key, value) {
    return key === 'year' && value === 'unknown' ? 'Year unknown' : value;
  }
  function watchlistFilterButtonText(key) {
    if (key === 'runtime') return watchlistRuntimeLabel();
    const selected = state.watchlistFilters[key];
    if (!selected.length) return WATCHLIST_FILTER_DEFAULTS[key];
    const first = watchlistFilterOptionName(key, selected[0]);
    return selected.length === 1 ? first : `${first} +${selected.length - 1}`;
  }
  function watchlistFilterFullTitle(key) {
    if (key === 'runtime') return watchlistRuntimeLabel();
    const selected = state.watchlistFilters[key];
    if (!selected.length) return WATCHLIST_FILTER_DEFAULTS[key];
    return selected.map((value) => watchlistFilterOptionName(key, value)).join(', ');
  }
  function watchlistFilterOptionsHtml(key, options) {
    const selected = state.watchlistFilters[key];
    return options.map(([value, label, count]) => `<label class="watchlist-option"><input type="checkbox" data-watchlist-option="${key}" value="${esc(value)}"${selected.includes(value) ? ' checked' : ''}><span class="watchlist-option-name" title="${esc(label)}">${esc(label)}</span><span class="watchlist-option-count">${count}</span></label>`).join('');
  }
  function watchlistRuntimeMenuHtml() {
    const bounds = watchlistRuntimeBounds();
    if (!bounds) return '';
    const values = watchlistRuntimeValues(state.watchlistFilters, bounds) || bounds;
    const span = Math.max(1, bounds.max - bounds.min);
    const minPct = ((values.min - bounds.min) / span) * 100;
    const maxPct = ((values.max - bounds.min) / span) * 100;
    return `<div class="watchlist-filter-menu watchlist-runtime-menu" id="watchlistMenu-runtime" data-watchlist-filter-menu="runtime" hidden>
      <div class="watchlist-sheet-head"><span>Runtime</span><button type="button" class="watchlist-sheet-done" data-action="watchlist-filter-close">Done</button></div>
      <div class="watchlist-range-head">
        <span class="watchlist-range-label">Runtime range</span>
        <span class="watchlist-range-readout" data-watchlist-range-readout>${esc(watchlistRuntimeLabel(state.watchlistFilters, bounds))}</span>
      </div>
      <div class="watchlist-range" data-watchlist-range style="--range-min:${minPct.toFixed(2)}%;--range-max:${maxPct.toFixed(2)}%">
        <div class="watchlist-range-track" aria-hidden="true"><i></i></div>
        <input type="range" class="watchlist-range-input" data-watchlist-runtime-slider="min" min="${bounds.min}" max="${bounds.max}" step="1" value="${values.min}" aria-label="Minimum runtime">
        <input type="range" class="watchlist-range-input" data-watchlist-runtime-slider="max" min="${bounds.min}" max="${bounds.max}" step="1" value="${values.max}" aria-label="Maximum runtime">
      </div>
      <div class="watchlist-range-scale" aria-hidden="true"><span>${bounds.min} min</span><span>${bounds.max} min</span></div>
    </div>`;
  }
  function watchlistFilterMenuHtml(key, options) {
    if (key === 'runtime') return watchlistRuntimeMenuHtml();
    const searchable = options.length > 8;
    const searchText = WATCHLIST_FILTER_SEARCH[key] || key;
    return `<div class="watchlist-filter-menu" id="watchlistMenu-${key}" data-watchlist-filter-menu="${key}" hidden>
      <div class="watchlist-sheet-head"><span>${esc(WATCHLIST_FILTER_LABELS[key])}</span><button type="button" class="watchlist-sheet-done" data-action="watchlist-filter-close">Done</button></div>
      ${searchable ? `<div class="watchlist-filter-search"><input type="search" data-watchlist-search="${key}" placeholder="Search ${esc(searchText)}" aria-label="Search ${esc(searchText)}" autocomplete="off" spellcheck="false"></div>` : ''}
      <div class="watchlist-options" data-watchlist-options="${key}">${watchlistFilterOptionsHtml(key, options)}</div>
      <p class="watchlist-filter-noresults" data-watchlist-noresults="${key}" hidden>No matches</p>
    </div>`;
  }
  function watchlistFilterFieldHtml(key, options) {
    if (key === 'runtime' ? !watchlistRuntimeBounds() : !options.length) return '';
    const label = WATCHLIST_FILTER_LABELS[key];
    const active = watchlistFilterIsActive(key);
    return `<div class="watchlist-filter${active ? ' is-active' : ''}" data-watchlist-filter-wrap="${key}">
      <span class="watchlist-filter-caption" id="watchlist-${key}-caption">${esc(label)}</span>
      <button type="button" class="watchlist-filter-btn${active ? ' is-active' : ''}" data-action="watchlist-filter-toggle" data-filter="${key}" aria-haspopup="true" aria-expanded="false" aria-controls="watchlistMenu-${key}" aria-labelledby="watchlist-${key}-caption watchlist-${key}-value" title="${esc(watchlistFilterFullTitle(key))}">
        <span class="watchlist-filter-value" id="watchlist-${key}-value" data-watchlist-filter-value="${key}">${esc(watchlistFilterButtonText(key))}</span>
        <svg class="watchlist-filter-chevron" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>
      ${watchlistFilterMenuHtml(key, options)}
    </div>`;
  }
  function watchlistSortedFilms(films) {
    const arr = films.slice();
    const byTitle = (a, b) => a.title.localeCompare(b.title);
    if (state.watchlistSort === 'title') return arr.sort((a, b) => byTitle(a, b) || a.year - b.year);
    if (state.watchlistSort === 'year') return arr.sort((a, b) => b.year - a.year || byTitle(a, b));
    if (state.watchlistSort === 'runtime') return arr.sort((a, b) => (a.runtime ?? Infinity) - (b.runtime ?? Infinity) || byTitle(a, b));
    return arr.sort((a, b) => (b.watchlistDate || '').localeCompare(a.watchlistDate || '') || byTitle(a, b));
  }
  function watchlistTileHtml(f, visible = true) {
    const art = posterSafeHtml(f.poster, f.title, ' width="400" height="600"');
    const metaBits = [f.year > 0 ? String(f.year) : 'Year unknown'];
    if (f.runtime != null) metaBits.push(`${f.runtime} min`);
    return `<figure class="film-tile watchlist-tile${f.poster ? '' : ' is-fallback'}" data-key="${esc(f.id)}"${visible ? '' : ' hidden'}>
      <button type="button" class="tile-poster${f.poster ? '' : ' tile-fallback'}" data-action="watchlist-film" data-key="${esc(f.id)}" aria-label="View ${esc(f.title)} - ${f.year}${creditSuffix(f)}">${art}</button>
      <figcaption class="tile-info">
        <button type="button" class="tile-title" data-action="watchlist-film" data-key="${esc(f.id)}" tabindex="-1" aria-hidden="true" title="${esc(f.title)}">${esc(f.title)}</button>
        <p class="tile-meta">${esc(metaBits.join(' \u00b7 '))}</p>
      </figcaption>
    </figure>`;
  }
  function watchlistHeadHtml(sub, showPick, matchedCount) {
    const pick = showPick ? `<div class="watchlist-pick-wrap">
        <button type="button" class="primary-button watchlist-pick-btn" data-action="watchlist-pick" aria-describedby="watchlistPickHint"${matchedCount ? '' : ' disabled'}>Pick a film</button>
        <span class="watchlist-pick-tip" id="watchlistPickHint" role="tooltip">Selects a film from your watchlist based on your current filters</span>
      </div>` : '';
    return `<header class="view-head watchlist-head">
      <div class="watchlist-head-copy"><h1>Watchlist</h1><p class="view-sub">${sub}</p></div>
      ${pick}
    </header>`;
  }
  function watchlistResultsBodyHtml(sortedAll, matchedIds, totalCount) {
    if (!matchedIds.size) {
      return `<div class="watchlist-empty">
        <h2>No films match these filters</h2>
        <p>Try removing a filter, or clear them to see all ${totalCount} films on your watchlist</p>
        <button type="button" class="secondary-button" data-action="watchlist-clear">Clear filters</button>
      </div>`;
    }
    return `<div class="film-grid is-posters films-wall watchlist-grid">${sortedAll.map((film) => watchlistTileHtml(film, matchedIds.has(film.id))).join('')}</div>`;
  }
  function watchlistJobDetailText(job) {
    const base = `${job.done ?? 0} of ${job.total ?? 0} films`;
    return job.current ? `${base} \u00b7 ${job.current}` : base;
  }
  function watchlistJobHtml() {
    const job = state.watchlistJob;
    if (!job) return '';
    if (job.status === 'running') {
      const total = job.total || 0;
      const percent = total > 0 ? Math.min(100, Math.max(0, ((job.done || 0) / total) * 100)) : 0;
      return `<div class="watchlist-job" data-watchlist-job role="status">
        <div class="watchlist-job-head">
          <p class="watchlist-job-title">Adding posters and details</p>
          <p class="watchlist-job-detail" data-watchlist-job-detail>${esc(watchlistJobDetailText(job))}</p>
        </div>
        <div class="watchlist-job-track" aria-hidden="true"><i data-watchlist-job-bar style="transform:scaleX(${(percent / 100).toFixed(3)})"></i></div>
      </div>`;
    }
    const message = job.status === 'unavailable'
      ? 'Watchlist details could not be loaded right now. Films are shown with the data already saved; reload to try again.'
      : (job.message || 'Some watchlist details could not be loaded.');
    return `<p class="watchlist-job-note" data-watchlist-job>${esc(message)}</p>`;
  }
  function renderWatchlist() {
    state.watchlistOpenFilter = null;
    const all = D.watchlistFilms || [];
    const sub = `<b>${all.length} film${all.length === 1 ? '' : 's'}</b> on your watchlist`;
    if (!all.length) {
      $('#main').innerHTML = `
        ${watchlistHeadHtml(sub, false, 0)}
        <div class="watchlist-empty">
          <h2>Your watchlist is empty</h2>
          <p>Films you add on Letterboxd will appear here the next time you import your export</p>
        </div>`;
      return;
    }
    const matched = watchlistFilteredFilms();
    const matchedIds = new Set(matched.map((film) => film.id));
    const sortedAll = watchlistSortedFilms(all);
    const activeFilters = watchlistFilterCount();
    const genreOptions = watchlistOptionList(watchlistOptionCounts(all, (f) => f.genres));
    const languageOptions = watchlistOptionList(watchlistOptionCounts(all, (f) => f.languages));
    const countryOptions = watchlistOptionList(watchlistOptionCounts(all, (f) => f.countries));
    const yearOptions = watchlistYearOptions(all);
    const filterFields = [
      watchlistFilterFieldHtml('genre', genreOptions),
      watchlistFilterFieldHtml('language', languageOptions),
      watchlistFilterFieldHtml('country', countryOptions),
      watchlistFilterFieldHtml('year', yearOptions),
      watchlistFilterFieldHtml('runtime', []),
    ].filter(Boolean).join('');
    const sortOptions = [['added', 'Recently added'], ['title', 'Title A-Z'], ['year', 'Release year'], ['runtime', 'Shortest runtime']]
      .map(([value, label]) => `<option value="${value}"${state.watchlistSort === value ? ' selected' : ''}>${label}</option>`).join('');
    $('#main').innerHTML = `
      ${watchlistHeadHtml(sub, true, matched.length)}
      ${watchlistJobHtml()}
      <div class="watchlist-filters" role="group" aria-label="Filter watchlist">${filterFields}</div>
      <div class="watchlist-results-bar">
        <p class="watchlist-count" data-watchlist-count>Showing <b>${matched.length}</b> of ${all.length} film${all.length === 1 ? '' : 's'}</p>
        <div class="watchlist-results-tools">
          <div class="watchlist-sort"><label for="watchlistSort">Sort</label><select id="watchlistSort">${sortOptions}</select></div>
          <button type="button" class="text-link watchlist-clear" data-action="watchlist-clear" data-watchlist-clear${activeFilters ? '' : ' disabled'}>Clear filters</button>
        </div>
      </div>
      <div data-watchlist-results-body>${watchlistResultsBodyHtml(sortedAll, matchedIds, all.length)}</div>
      <button type="button" class="watchlist-filter-scrim" data-action="watchlist-filter-close" aria-label="Close filters" hidden></button>`;
  }
  function updateWatchlistFilterButton(key) {
    const wrap = document.querySelector(`[data-watchlist-filter-wrap="${key}"]`);
    if (!wrap) return;
    const active = watchlistFilterIsActive(key);
    wrap.classList.toggle('is-active', active);
    const btn = wrap.querySelector('.watchlist-filter-btn');
    const valueEl = wrap.querySelector('[data-watchlist-filter-value]');
    if (valueEl) valueEl.textContent = watchlistFilterButtonText(key);
    if (btn) {
      btn.classList.toggle('is-active', active);
      btn.title = watchlistFilterFullTitle(key);
    }
  }
  function updateWatchlistRuntimeDom() {
    const wrap = document.querySelector('[data-watchlist-filter-wrap="runtime"]');
    if (!wrap) return;
    const bounds = watchlistRuntimeBounds();
    if (!bounds) return;
    const values = watchlistRuntimeValues(state.watchlistFilters, bounds) || bounds;
    const minInput = wrap.querySelector('[data-watchlist-runtime-slider="min"]');
    const maxInput = wrap.querySelector('[data-watchlist-runtime-slider="max"]');
    if (minInput) minInput.value = String(values.min);
    if (maxInput) maxInput.value = String(values.max);
    const span = Math.max(1, bounds.max - bounds.min);
    const minPct = ((values.min - bounds.min) / span) * 100;
    const maxPct = ((values.max - bounds.min) / span) * 100;
    const range = wrap.querySelector('[data-watchlist-range]');
    if (range) {
      range.style.setProperty('--range-min', `${minPct.toFixed(2)}%`);
      range.style.setProperty('--range-max', `${maxPct.toFixed(2)}%`);
    }
    const readout = wrap.querySelector('[data-watchlist-range-readout]');
    if (readout) readout.textContent = watchlistRuntimeLabel(state.watchlistFilters, bounds);
  }
  function refreshWatchlistView(opts = {}) {
    if (state.view !== 'overview' || state.mode !== 'watchlist') return;
    const all = D.watchlistFilms || [];
    const matched = watchlistFilteredFilms();
    const matchedIds = new Set(matched.map((film) => film.id));
    const activeFilters = watchlistFilterCount();
    const pickBtn = $('[data-action="watchlist-pick"]');
    if (pickBtn) pickBtn.disabled = matched.length === 0;
    const count = $('[data-watchlist-count]');
    if (count) count.innerHTML = `Showing <b>${matched.length}</b> of ${all.length} film${all.length === 1 ? '' : 's'}`;
    const clear = $('[data-watchlist-clear]');
    if (clear) clear.disabled = activeFilters === 0;
    const host = $('[data-watchlist-results-body]');
    if (host) {
      const grid = host.querySelector('.watchlist-grid');
      if (opts.rebuild || !grid) {
        host.innerHTML = watchlistResultsBodyHtml(watchlistSortedFilms(all), matchedIds, all.length);
      } else if (!matchedIds.size) {
        host.innerHTML = watchlistResultsBodyHtml([], matchedIds, all.length);
      } else {
        grid.querySelectorAll('.watchlist-tile').forEach((tile) => {
          tile.hidden = !matchedIds.has(tile.dataset.key);
        });
      }
    }
    WATCHLIST_FILTER_KEYS.forEach(updateWatchlistFilterButton);
    updateWatchlistRuntimeDom();
  }
  function resetWatchlistMenuSearch(menu) {
    const search = menu.querySelector('[data-watchlist-search]');
    if (search) search.value = '';
    menu.querySelectorAll('.watchlist-option').forEach((row) => { row.hidden = false; });
    const empty = menu.querySelector('[data-watchlist-noresults]');
    if (empty) empty.hidden = true;
    const list = menu.querySelector('.watchlist-options');
    if (list) list.scrollTop = 0;
  }
  function closeWatchlistFilterMenus(opts = {}) {
    const openKey = state.watchlistOpenFilter;
    state.watchlistOpenFilter = null;
    document.querySelectorAll('.watchlist-filter.is-open').forEach((wrap) => {
      wrap.classList.remove('is-open');
      const btn = wrap.querySelector('.watchlist-filter-btn');
      if (btn) btn.setAttribute('aria-expanded', 'false');
      const menu = wrap.querySelector('.watchlist-filter-menu');
      if (menu) {
        menu.hidden = true;
        resetWatchlistMenuSearch(menu);
      }
    });
    const scrim = $('.watchlist-filter-scrim');
    if (scrim) scrim.hidden = true;
    if (opts.focusButton && openKey) {
      const btn = document.querySelector(`[data-watchlist-filter-wrap="${openKey}"] .watchlist-filter-btn`);
      if (btn) btn.focus({ preventScroll: true });
    }
  }
  function openWatchlistFilterMenu(key) {
    const wrap = document.querySelector(`[data-watchlist-filter-wrap="${key}"]`);
    if (!wrap) return;
    closeWatchlistFilterMenus();
    const menu = wrap.querySelector('.watchlist-filter-menu');
    const btn = wrap.querySelector('.watchlist-filter-btn');
    if (!menu || !btn) return;
    state.watchlistOpenFilter = key;
    wrap.classList.add('is-open');
    btn.setAttribute('aria-expanded', 'true');
    menu.hidden = false;
    const scrim = $('.watchlist-filter-scrim');
    if (scrim) scrim.hidden = false;
  }
  function toggleWatchlistFilterMenu(key) {
    if (state.watchlistOpenFilter === key) {
      closeWatchlistFilterMenus({ focusButton: true });
      return;
    }
    openWatchlistFilterMenu(key);
  }
  function renderWatchlistPickDialog(film, opts = {}) {
    const picked = Boolean(opts.picked);
    const dialog = $('#dataDialog');
    dialog.classList.add('watchlist-pick-dialog');
    dialog.dataset.filmId = film.id;
    const poster = film.posterLarge || film.poster;
    const metaBits = [];
    if (film.year > 0) metaBits.push(String(film.year));
    if (film.runtime != null) metaBits.push(`${film.runtime} min`);
    const directors = filmDirectors(film);
    const facts = [
      film.genres.length ? ['Genres', film.genres.join(', ')] : null,
      film.countries.length ? ['Country', film.countries.join(', ')] : (film.country ? ['Country', film.country] : null),
      film.languages.length ? ['Language', film.languages.join(', ')] : (film.language ? ['Language', film.language] : null),
      film.cast.length ? ['Cast', `${film.cast.slice(0, 6).join(', ')}${film.cast.length > 6 ? ` +${film.cast.length - 6}` : ''}`] : null,
      film.watchlistDate ? ['On watchlist', `Added ${fmtDate(film.watchlistDate)}`] : null,
    ].filter(Boolean);
    const factsHtml = facts.length ? `<dl class="watchlist-pick-facts">${facts.map(([dt, dd]) => `<div><dt>${esc(dt)}</dt><dd>${esc(dd)}</dd></div>`).join('')}</dl>` : '';
    const poolNote = picked && opts.poolCount
      ? `<p class="watchlist-pick-pool">1 of ${opts.poolCount} film${opts.poolCount === 1 ? '' : 's'} matching your filters</p>`
      : '';
    const letterboxdLink = film.filmUri
      ? `<a class="secondary-button watchlist-pick-link" href="${esc(film.filmUri)}" target="_blank" rel="noopener noreferrer">Open on Letterboxd</a>`
      : '';
    const repickButton = picked
      ? `<button type="button" class="primary-button watchlist-pick-again-btn" data-action="watchlist-pick-again"${opts.poolCount === 0 ? ' disabled' : ''}>Pick another</button>`
      : '';
    const actions = [repickButton, letterboxdLink].filter(Boolean).join('');
    $('#dataDialogInner').innerHTML = `
      <div class="dialog-head watchlist-pick-head">
        <div>
          <p class="watchlist-pick-kicker">${picked ? 'Picked at random from your watchlist' : 'On your watchlist'}</p>
          <h2 id="dataDialogTitle">${esc(film.title)}</h2>
        </div>
        <button type="button" class="dialog-close" data-action="close-data">Close</button>
      </div>
      <div class="watchlist-pick-body">
        <figure class="watchlist-pick-poster${poster ? '' : ' is-fallback'}">${posterSafeHtml(poster, film.title, ' width="600" height="900"')}</figure>
        <div class="watchlist-pick-info">
          ${metaBits.length ? `<p class="watchlist-pick-meta">${esc(metaBits.join(' \u00b7 '))}</p>` : ''}
          ${directors.length ? `<p class="watchlist-pick-credit">Directed by ${esc(directors.join(', '))}</p>` : ''}
          ${factsHtml}
          ${poolNote}
        </div>
      </div>
      ${actions ? `<div class="watchlist-pick-actions">${actions}</div>` : ''}`;
  }
  function showWatchlistPickDialog(film, opts = {}) {
    renderWatchlistPickDialog(film, opts);
    const dialog = $('#dataDialog');
    if (!dialog.open) {
      if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
      const close = dialog.querySelector('.dialog-close');
      if (close) close.focus({ preventScroll: true });
    }
  }
  function watchlistPickPool() {
    return watchlistFilteredFilms();
  }
  function chooseWatchlistFilm(excludeIds = []) {
    const pool = watchlistPickPool();
    if (!pool.length) return null;
    const excluded = new Set(excludeIds.filter(Boolean));
    let candidates = pool.filter((film) => !excluded.has(film.id));
    if (!candidates.length) candidates = pool;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }
  function pickWatchlistFilm() {
    const pool = watchlistPickPool();
    if (!pool.length) {
      announce('No watchlist films match these filters.');
      return;
    }
    const film = chooseWatchlistFilm([watchlistLastPickId]);
    watchlistLastPickId = film.id;
    showWatchlistPickDialog(film, { picked: true, poolCount: pool.length });
    announce(`Picked ${film.title} from your watchlist. ${pool.length} film${pool.length === 1 ? '' : 's'} matched.`);
  }
  function pickAnotherWatchlistFilm() {
    const dialog = $('#dataDialog');
    const currentId = dialog.dataset.filmId;
    const pool = watchlistPickPool();
    if (!pool.length) {
      closeData();
      return;
    }
    const film = chooseWatchlistFilm([currentId]);
    watchlistLastPickId = film.id;
    renderWatchlistPickDialog(film, { picked: true, poolCount: pool.length });
    const again = dialog.querySelector('[data-action="watchlist-pick-again"]');
    if (again) again.focus({ preventScroll: true });
    announce(`Picked ${film.title} from your watchlist.`);
  }
  function openWatchlistFilm(key) {
    const film = D.watchlistById && D.watchlistById[key];
    if (!film) return;
    showWatchlistPickDialog(film, { picked: false, poolCount: watchlistPickPool().length });
  }

  // ============================================================
  // RECORD VIEWS
  // ============================================================
  function recordNav(crumbs) {
    const bits = ['<button type="button" class="back-btn" data-action="back"><span aria-hidden="true">←</span> Back</button>'];
    crumbs.forEach((c) => {
      bits.push('<span class="crumb-sep" aria-hidden="true">/</span>');
      bits.push(typeof c === 'function' ? c() : `<span>${esc(c)}</span>`);
    });
    return `<nav class="record-nav" aria-label="Breadcrumb">${bits.join('')}</nav>`;
  }
  function personInline(name, type) {
    return `<button type="button" class="text-link-inline" data-action="open-record" data-type="${type}" data-key="${esc(name)}">${esc(name)}</button>`;
  }
  function compareBars(labelA, valueA, labelB, valueB, caption) {
    const pct = (v) => Math.max(0, Math.min(100, (v / 5) * 100)).toFixed(1);
    return `<div class="compare-bars" aria-hidden="true">
      <div class="compare-row"><span>${esc(labelA)}</span><span class="compare-track"><i class="compare-fill is-accent" style="width:${valueA == null ? 0 : pct(valueA)}%"></i></span><span class="num">${valueA == null ? '—' : Number(valueA).toFixed(2)}</span></div>
      <div class="compare-row"><span>${esc(labelB)}</span><span class="compare-track"><i class="compare-fill" style="width:${valueB == null ? 0 : pct(valueB)}%"></i></span><span class="num">${valueB == null ? '—' : Number(valueB).toFixed(2)}</span></div>
    </div>${caption ? `<p class="ctx-text">${caption}</p>` : ''}`;
  }
  function notFound(kind) {
    $('#main').innerHTML = `${recordNav(['Not found'])}<header class="record-head"><h1 class="record-title">Nothing here</h1><p class="record-sub">This ${esc(kind)} record is not in the collection. <button type="button" class="text-link-inline" data-action="scope" data-scope="all">Return to All time</button></p></header>`;
  }
  function rfRow(f, opts = {}) {
    const scope = opts.scope || D.getScope('all');
    const when = viewText(f, scope);
    const meta = opts.meta != null ? opts.meta : `${f.year}${filmDirectors(f).length ? ' · ' + esc(filmDirectors(f).join(', ')) : ''}${opts.compactMeta ? '' : ` · ${esc(when)}`}`;
    const right = opts.right != null ? opts.right : `${starsHtml(f.rating)}${opts.showWhen ? `<span class="when">${esc(when)}</span>` : ''}`;
    return `<div class="record-film-row">
      <div><button type="button" class="rf-title" data-action="open-record" data-type="film" data-key="${f.id}" tabindex="-1" aria-hidden="true" title="${esc(f.title)}">${esc(f.title)}</button><p class="rf-meta">${meta}</p></div>
      <div class="rf-right">${right}</div>
    </div>`;
  }
  function filmCastHtml(f, expanded = false) {
    if (!f || !f.cast || !f.cast.length) return '';
    const roles = f.castCharacters && typeof f.castCharacters === 'object' ? f.castCharacters : null;
    const hasMore = f.cast.length > 10;
    const rows = f.cast.map((name, index) => {
      const role = roles && Object.prototype.hasOwnProperty.call(roles, name) ? String(roles[name] || '') : '';
      const extra = hasMore && index >= 10;
      const attrs = extra ? ` class="is-extra"${expanded ? '' : ' hidden'}` : '';
      return `<tr${attrs}><td class="cast-actor"><button type="button" class="text-link-inline" data-action="open-record" data-type="actor" data-key="${esc(name)}">${esc(name)}</button></td><td class="cast-role${role ? '' : ' is-empty'}">${role ? esc(role) : '&mdash;'}</td></tr>`;
    }).join('');
    const more = hasMore
      ? `<div class="cast-more"><button type="button" class="text-link cast-toggle" data-action="toggle-cast" aria-expanded="${expanded ? 'true' : 'false'}">${expanded ? 'Show less' : 'Show more'}</button></div>`
      : '';
    return `<section class="film-cast" data-cast-film="${esc(f.id)}" aria-labelledby="filmCastTitle">
      <h2 id="filmCastTitle">Cast</h2>
      <table class="cast-table">
        <thead><tr><th scope="col">Actor</th><th scope="col">Role</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      ${more}
    </section>`;
  }
  function toggleCastSection(el) {
    const section = el.closest && el.closest('.film-cast');
    if (!section) return;
    const expanded = el.getAttribute('aria-expanded') === 'true';
    const next = !expanded;
    el.setAttribute('aria-expanded', String(next));
    el.textContent = next ? 'Show less' : 'Show more';
    section.querySelectorAll('tr.is-extra').forEach((row) => { row.hidden = !next; });
    announce(next ? 'Showing all cast.' : 'Showing the top 10 cast.');
  }
  function requestFilmCastCharacters(f) {
    if (!f || !castLoader || !f.cast || !f.cast.length) return;
    if (f.castCharacters !== undefined || castLoadRequests.has(f.id)) return;
    castLoadRequests.add(f.id);
    Promise.resolve(castLoader(f.id)).then((characters) => {
      castLoadRequests.delete(f.id);
      if (!characters || typeof characters !== 'object') return;
      const target = (D.filmById && D.filmById[f.id]) || f;
      target.castCharacters = characters;
      if (D.watchlistById && D.watchlistById[f.id]) D.watchlistById[f.id].castCharacters = characters;
      if (state.view === 'record' && state.record && state.record.type === 'film' && state.record.key === f.id) {
        const currentSection = $('#main .film-cast');
        if (!currentSection) return;
        const toggle = currentSection.querySelector('.cast-toggle');
        const expanded = Boolean(toggle && toggle.getAttribute('aria-expanded') === 'true');
        const toggleHadFocus = Boolean(toggle && document.activeElement === toggle);
        currentSection.outerHTML = filmCastHtml(target, expanded);
        if (toggleHadFocus) {
          const nextToggle = $('#main .film-cast .cast-toggle');
          if (nextToggle) nextToggle.focus({ preventScroll: true });
        }
      }
    }).catch(() => { castLoadRequests.delete(f.id); });
  }
  function renderFilmRecord(f) {
    if (!f) return notFound('film');
    const entries = D.diary.filter((e) => e.filmId === f.id).slice().sort((a, b) => compareDiaryEntries(b, a));
    const allDirectors = filmDirectors(f);
    const primaryDirector = allDirectors[0] || '';
    const sameDirector = primaryDirector ? D.films.filter((x) => filmDirectors(x).includes(primaryDirector) && x.id !== f.id).sort((a, b) => b.year - a.year) : [];
    const decadeKey = `${Math.floor(f.year / 10) * 10}s`;
    const decadeGroup = D.allTime.decades.find((d) => d.label === decadeKey);
    const overall = D.allTime.avgRating;
    const dirAll = D.allTime.directors.find((d) => d.label === primaryDirector);
    const yearKey = firstYearKey(f);
    const history = entries.length
      ? entries.map((e) => `<div class="history-row"><span class="history-date">${fmtDateLong(e.date)}</span><span class="history-note">${e.rewatch ? 'Rewatch' : 'First watch'}${e.review ? ' · review written' : ''}</span><span class="history-tag">${e.rewatch ? 'Rewatch' : 'Diary'}</span></div>`).join('')
      : `<p class="history-empty"><b>Marked watched, no diary date.</b> This film counts in your collection, ratings and people stats. It is never placed in a year, month or calendar.</p>`;
    const ratingHtml = f.rating == null
      ? '<span class="unrated-label">Not rated</span><span class="rating-note">excluded from averages</span>'
      : `<span class="rating-word">${ratingWord(f.rating)}</span><span class="stars" aria-hidden="true">${starString(f.rating)}</span><span class="rating-note">out of 5 · your rating</span>`;
    const compareCaption = f.rating == null ? 'Unrated films are left out of averages.' : `Your all-time average is ${fmtAvg(overall)} across ${D.allTime.ratedCount} rated films.`;
    const sameDirectorHtml = sameDirector.length
      ? `<div class="aside-list">${sameDirector.slice(0, 4).map((x) => `<button type="button" class="aside-item" data-action="open-record" data-type="film" data-key="${x.id}"><span>${esc(x.title)} <span class="aside-year">${x.year}</span></span><span class="num">${x.rating == null ? '-' : ratingWord(x.rating)}</span></button>`).join('')}</div>`
      : '';
    const decadeText = decadeGroup ? `${decadeGroup.count} films from the ${decadeKey} in All time, averaging ${fmtAvg(decadeGroup.avg)}.` : '';
    const facts = [
      ...(f.runtime != null ? [['Runtime', `${f.runtime} minutes`]] : []),
      ...(f.country ? [['Country', `<button type="button" class="text-link-inline" data-action="open-record" data-type="country" data-key="${esc(f.country)}">${esc(f.country)}</button>`]] : []),
      ...(f.language ? [['Language', `<button type="button" class="text-link-inline" data-action="open-record" data-type="language" data-key="${esc(f.language)}">${esc(f.language)}</button>`]] : []),
      ['Release', `${f.year} · <button type="button" class="text-link-inline" data-action="open-record" data-type="decade" data-key="${decadeKey}">${decadeKey}</button>`],
      ...(f.genres.length ? [['Genres', f.genres.map((g) => `<button type="button" class="text-link-inline" data-action="open-record" data-type="genre" data-key="${esc(g)}">${esc(g)}</button>`).join(', ')]] : []),
    ].map(([dt, dd]) => `<div><dt>${dt}</dt><dd>${dd}</dd></div>`).join('');
    const ratingJump = ratingKey(f.rating);
    const rowJump = yearKey;
    $('#main').innerHTML = `
      ${recordNav(['Films', f.title])}
      <div class="film-record${f.poster ? '' : ' no-poster'}">
        ${f.poster ? `<figure class="record-poster">${posterSafeHtml(f.posterLarge || f.poster, f.title, ' width="600" height="900"')}</figure>` : ''}
        <div class="film-main">
          <div class="film-title-row"><h1 class="record-title">${esc(f.title)}</h1><span class="film-year">${f.year}</span></div>
          ${allDirectors.length ? `<p class="film-credit">Directed by ${allDirectors.map((d) => personInline(d, 'director')).join(', ')}</p>` : ''}
          <div class="film-rating">${ratingHtml}</div>
          <dl class="film-facts">${facts}</dl>
          ${filmCastHtml(f)}
          <section class="film-history"><h2>Your history</h2>${history}</section>
          <div class="record-actions">
            <button type="button" class="text-link" data-action="jump-ratings" data-kind="col" data-key="${ratingJump}">${ratingJump === 'unrated' ? 'All unrated films' : `All ${ratingWord(Number(ratingJump))}★ films`} in Ratings</button>
            <button type="button" class="text-link" data-action="jump-ratings" data-kind="row" data-key="${rowJump}">${rowJump === 'nodate' ? 'All undated films' : `All ${rowJump} first watches`} in Ratings</button>
          </div>
        </div>
        <aside class="record-aside">
          <div class="context-block"><p class="ctx-label">Against your average</p>${compareBars('This film', f.rating, 'Your average', overall, compareCaption)}</div>
          ${sameDirector.length ? `<div class="context-block meta-only"><p class="ctx-label">More by ${esc(primaryDirector)}</p>${sameDirectorHtml}${dirAll && dirAll.count > 1 ? `<button type="button" class="aside-link" data-action="open-record" data-type="director" data-key="${esc(primaryDirector)}">All ${dirAll.count} film${dirAll.count === 1 ? '' : 's'}</button>` : ''}</div>` : ''}
          <div class="context-block"><p class="ctx-label">In your ${decadeKey}</p><p class="ctx-text">${decadeText} <button type="button" class="text-link-inline" data-action="open-record" data-type="decade" data-key="${decadeKey}">See the decade</button></p></div>
        </aside>
      </div>`;
    requestFilmCastCharacters(f);
  }
  function collectFilmsFor(type, key) {
    const scope = currentScope();
    if (type === 'director') return scope.films.filter((f) => filmDirectors(f).includes(key));
    if (type === 'actor') return scope.films.filter((f) => f.cast.includes(key));
    if (type === 'genre') return scope.films.filter((f) => f.genres.includes(key));
    if (type === 'country') return scope.films.filter((f) => f.country === key);
    if (type === 'language') return scope.films.filter((f) => f.language === key);
    if (type === 'decade') return scope.films.filter((f) => `${Math.floor(f.year / 10) * 10}s` === key);
    if (type === 'writer') return scope.films.filter((f) => (f.writers || []).includes(key));
    if (type === 'cinematographer') return scope.films.filter((f) => (f.cinematographers || []).includes(key));
    if (type === 'composer') return scope.films.filter((f) => (f.composers || []).includes(key));
    if (type === 'studio') return scope.films.filter((f) => (f.studios || []).includes(key));
    return [];
  }
  function renderEntityRecord(type, key) {
    const scope = currentScope();
    const films = collectFilmsFor(type, key).slice().sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || b.year - a.year || a.title.localeCompare(b.title));
    const listKey = type === 'director' ? 'directors' : type === 'actor' ? 'actors' : type === 'genre' ? 'genres' : type === 'country' ? 'countries' : type === 'language' ? 'languages' : type === 'writer' ? 'writers' : type === 'cinematographer' ? 'cinematographers' : type === 'composer' ? 'composers' : type === 'studio' ? 'studios' : 'decades';
    const group = scope[listKey].find((g) => g.label === key);
    const meta = {
      director: ['Directors', 'director', 'Director'], actor: ['Actors', 'actor', 'Actor'], genre: ['Genres', 'genre', 'Genre'],
      country: ['Countries', 'country', 'Country'], language: ['Languages', 'language', 'Language'], decade: ['Release decades', 'decade', 'Decade'],
      writer: ['Writers', 'writer', 'Writer'], cinematographer: ['Cinematography', 'cinematographer', 'Cinematographer'],
      composer: ['Music', 'composer', 'Composer'], studio: ['Studios', 'studio', 'Studio'],
    }[type];
    const [plural, noun, kind] = meta;
    if (!group || films.length === 0) {
      const exists = D.allTime[listKey].some((g) => g.label === key);
      if (!exists) return notFound(kind);
      $('#main').innerHTML = `${recordNav([plural, key])}<header class="record-head"><h1 class="record-title">${esc(key)}</h1><p class="record-sub">No films by this ${noun} appear in ${scopeLabel()}. ${scope.isAll ? '' : `Try <button type="button" class="text-link-inline" data-action="scope" data-scope="all">All time</button>.`}</p></header>`;
      return;
    }
    const rated = films.filter((f) => f.rating != null);
    const avg = rated.length ? round2(rated.reduce((s, f) => s + f.rating, 0) / rated.length) : null;
    const overall = scope.avgRating;
    const delta = avg != null && overall != null ? avg - overall : null;
    const compareCaption = avg == null ? 'No rated films in this view.' : `${delta >= 0 ? '+' : ''}${delta.toFixed(2)} against your ${scope.isAll ? 'all-time' : `${scopeLabel()} `}average of ${fmtAvg(overall)}.`;
    const sub = `<b>${films.length} film${films.length === 1 ? '' : 's'}</b> in ${scopeLabel()}${avg != null ? `, averaging ${fmtAvg(avg)}` : ''}.${type === 'actor' ? ' Based on listed cast.' : ''}`;
    const gMap = new Map();
    films.forEach((f) => f.genres.forEach((g) => gMap.set(g, (gMap.get(g) || 0) + 1)));
    const topGenres = [...gMap.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 4);
    const dMap = new Map();
    films.forEach((f) => { const d = `${Math.floor(f.year / 10) * 10}s`; dMap.set(d, (dMap.get(d) || 0) + 1); });
    const topDecades = [...dMap.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 4);
    let collaborators = [];
    let collabLabel = '';
    let collabType = '';
    if (type === 'director') {
      collabLabel = 'Frequent cast'; collabType = 'actor';
      const cMap = new Map();
      films.forEach((f) => f.cast.forEach((c) => cMap.set(c, (cMap.get(c) || 0) + 1)));
      collaborators = [...cMap.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5);
    } else if (type === 'actor') {
      collabLabel = 'Frequent directors'; collabType = 'director';
      const cMap = new Map();
      films.forEach((f) => filmDirectors(f).forEach((d) => cMap.set(d, (cMap.get(d) || 0) + 1)));
      collaborators = [...cMap.entries()].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 5);
    }
    $('#main').innerHTML = `
      ${recordNav([plural, key])}
      <header class="record-head"><h1 class="record-title">${esc(key)}</h1><p class="record-sub">${sub}</p></header>
      <div class="entity-layout">
        <div class="record-list">${films.map((f) => rfRow(f, { scope, compactMeta: true, showWhen: true })).join('')}</div>
        <aside class="record-aside">
          <div class="context-block"><p class="ctx-label">Rating vs your average</p>${compareBars(kind, avg, 'Your average', overall, compareCaption)}</div>
          <div class="context-block"><p class="ctx-label">Most common genres</p><div class="aside-list">${topGenres.map(([g, n]) => `<button type="button" class="aside-item" data-action="open-record" data-type="genre" data-key="${esc(g)}"><span>${esc(g)}</span><span class="num">${n}</span></button>`).join('') || '<p class="ctx-text">No genre data.</p>'}</div></div>
          <div class="context-block"><p class="ctx-label">Release decades</p><div class="aside-list">${topDecades.map(([d, n]) => `<button type="button" class="aside-item" data-action="open-record" data-type="decade" data-key="${d}"><span>${d}</span><span class="num">${n}</span></button>`).join('')}</div></div>
          ${collaborators.length ? `<div class="context-block"><p class="ctx-label">${collabLabel}</p><div class="aside-list">${collaborators.map(([name, n]) => `<button type="button" class="aside-item" data-action="open-record" data-type="${collabType}" data-key="${esc(name)}"><span>${esc(name)}</span><span class="num">${n}</span></button>`).join('')}</div></div>` : ''}
          <p class="ctx-text">Counts use unique films in ${scopeLabel()}.${type === 'actor' ? ' Cast data is local metadata.' : ''}</p>
        </aside>
      </div>`;
  }
  function renderCustomListRecord({ type, key, kind, title, sub, films, asideHtml }) {
    const scope = currentScope();
    const rated = films.filter((f) => f.rating != null);
    const avg = rated.length ? round2(rated.reduce((s, f) => s + f.rating, 0) / rated.length) : null;
    const aside = asideHtml || `
      <div class="context-block"><p class="ctx-label">Average rating</p>${compareBars('This slice', avg, `Your ${scope.isAll ? 'all-time' : scopeLabel()} average`, scope.avgRating, avg == null ? 'No rated films in this selection.' : `${films.length} film${films.length === 1 ? '' : 's'} in this selection.`)}</div>
      <div class="context-block"><p class="ctx-label">Release span</p><p class="ctx-value">${films.length ? `${Math.min(...films.map((f) => f.year))} – ${Math.max(...films.map((f) => f.year))}` : '—'}</p><p class="ctx-text">${films.length ? `Across ${new Set(films.map((f) => Math.floor(f.year / 10) * 10)).size} release decade${new Set(films.map((f) => Math.floor(f.year / 10) * 10)).size === 1 ? '' : 's'}.` : 'No release data.'}</p></div>
      <div class="context-block"><p class="ctx-label">Where next</p><p class="ctx-text">Open any film for its full record and viewing history.</p></div>`;
    $('#main').innerHTML = `
      ${recordNav([kind, title])}
      <header class="record-head"><h1 class="record-title">${esc(title)}</h1><p class="record-sub">${sub}</p></header>
      <div class="entity-layout">
        <div class="record-list">${films.length ? films.map((f) => rfRow(f, { scope })).join('') : '<p class="live-empty">No films in this selection.</p>'}</div>
        <aside class="record-aside">${aside}</aside>
      </div>`;
  }
  function renderRatingRecord(key) {
    const scope = currentScope();
    if (key === 'unrated') {
      const films = scope.films.filter((f) => f.rating == null).sort((a, b) => b.year - a.year || a.title.localeCompare(b.title));
      return renderCustomListRecord({ type: 'rating', key, kind: 'Ratings', title: 'Not rated', sub: `<b>${films.length} film${films.length === 1 ? '' : 's'}</b> in ${scopeLabel()} without a rating. They count in activity and people stats, and are excluded from averages and rating distributions.`, films });
    }
    const val = Number(key);
    const films = scope.films.filter((f) => f.rating === val).sort((a, b) => b.year - a.year || a.title.localeCompare(b.title));
    const pct = scope.ratedCount ? Math.round((films.length / scope.ratedCount) * 100) : 0;
    const dMap = new Map();
    films.forEach((f) => { const d = Math.floor(f.year / 10) * 10; dMap.set(d, (dMap.get(d) || 0) + 1); });
    const topDecade = [...dMap.entries()].sort((a, b) => b[1] - a[1])[0];
    const aside = `
      <div class="context-block"><p class="ctx-label">Share of rated films</p><p class="ctx-value">${pct}%</p><p class="ctx-text">${films.length} of ${scope.ratedCount} rated films in ${scopeLabel()}.</p></div>
      <div class="context-block"><p class="ctx-label">Most common decade</p>${topDecade ? `<p class="ctx-value">${topDecade[0]}s</p><p class="ctx-text">${topDecade[1]} film${topDecade[1] === 1 ? '' : 's'} of this rating were released in the ${topDecade[0]}s.</p>` : '<p class="ctx-text">No release data.</p>'}</div>
      <div class="context-block"><p class="ctx-label">Where next</p><p class="ctx-text">Open any film for its record, or <button type="button" class="text-link-inline" data-action="open-record" data-type="directory" data-key="director">browse directors</button> in this scope.</p></div>`;
    return renderCustomListRecord({ type: 'rating', key, kind: 'Ratings', title: `${ratingWord(val)} star${val === 1 ? '' : 's'}`, sub: `<b>${films.length} film${films.length === 1 ? '' : 's'}</b> in ${scopeLabel()} — ${pct}% of the ${scope.ratedCount} rated film${scope.ratedCount === 1 ? '' : 's'} in this view.`, films, asideHtml: aside });
  }
  function renderMonthRecord(key) {
    const [ys, ms] = key.split('-');
    const year = Number(ys), m = Number(ms);
    const entries = D.diary.filter((e) => e.date.startsWith(key)).sort(compareDiaryEntries);
    const ids = [...new Set(entries.map((e) => e.filmId))];
    const rw = entries.filter((e) => e.rewatch).length;
    $('#main').innerHTML = `
      ${recordNav(['Diary', `${D.months[m - 1]} ${year}`])}
      <header class="record-head"><h1 class="record-title">${D.months[m - 1]} ${year}</h1><p class="record-sub"><b>${entries.length} diary entr${entries.length === 1 ? 'y' : 'ies'}</b> across ${ids.length} film${ids.length === 1 ? '' : 's'}.${rw ? ` Includes ${rw} rewatch${rw === 1 ? '' : 'es'}.` : ''}</p></header>
      <div class="diary-list record-diary">${entries.map((e) => entryRowHtml(e, false)).join('') || '<p class="live-empty">No entries in this month.</p>'}</div>
      <div class="record-actions"><button type="button" class="text-link" data-action="scope" data-scope="${year}">Open all of ${year}</button></div>`;
  }
  function renderDirectoryRecord(key) {
    const scope = currentScope();
    const map = { director: 'directors', actor: 'actors', genre: 'genres', country: 'countries', language: 'languages', decade: 'decades' };
    const listKey = map[key];
    if (!listKey) return notFound('directory');
    let groups = scope[listKey].slice();
    if (key === 'decade') groups.sort((a, b) => b.key - a.key);
    else groups.sort((a, b) => b.count - a.count || (b.avg ?? 0) - (a.avg ?? 0) || a.label.localeCompare(b.label));
    const total = groups.length;
    const shown = state.dirExpanded ? groups : groups.slice(0, 20);
    const maxCount = Math.max(1, ...groups.map((g) => g.count));
    const meta = {
      director: ['Directors', 'directors', 'Films with co-directors count once for every director credited.'],
      actor: ['Actors', 'actors', 'Based on listed cast; films can have several actors, so rows overlap.'],
      genre: ['Genres', 'genres', 'Films can have several genres, so rows overlap and do not add up to the film count.'],
      country: ['Countries', 'countries', 'Each film is counted once by primary production country.'],
      language: ['Languages', 'languages', 'Each film is counted once by primary language.'],
      decade: ['Release decades', 'decades', 'Grouped by release year, not by when you watched.'],
    }[key];
    const [plural, unit, note] = meta;
    const rows = shown.map((g) => `<button type="button" class="dir-row" data-action="open-record" data-type="${key}" data-key="${esc(g.label)}">
      <span class="dir-name">${esc(g.label)}</span><span class="dir-track" aria-hidden="true"><i class="dir-fill" style="width:${Math.max(4, Math.round((g.count / maxCount) * 100))}%"></i></span><span class="dir-count">${g.count}</span><span class="dir-avg">${g.avg == null ? '—' : fmtAvg(g.avg)}</span>
    </button>`).join('');
    $('#main').innerHTML = `
      ${recordNav([plural])}
      <header class="record-head"><h1 class="record-title">${plural}</h1><p class="record-sub"><b>${total} ${unit}</b> in ${scopeLabel()}. Sorted by number of films, then average rating.</p></header>
      <div class="entity-layout">
        <div>
          <div class="record-list">${rows || '<p class="live-empty">No data in this view.</p>'}</div>
          ${total > 20 ? `<div class="record-actions"><button type="button" class="text-link" data-action="toggle-dir">${state.dirExpanded ? 'Show top 20' : `Show all ${total} ${unit}`}</button></div>` : ''}
        </div>
        <aside class="record-aside">
          <div class="context-block"><p class="ctx-label">How to read this</p><p class="ctx-text">${note} Open any row for its record and the films behind the count.</p></div>
          <div class="context-block"><p class="ctx-label">Average column</p><p class="ctx-text">Average of your rated films in each row. Unrated films count in the film total but not in the average.</p></div>
          <div class="context-block"><p class="ctx-label">Scope</p><p class="ctx-text">${scope.isAll ? `Full collection, including ${D.totals.undatedFilms} films without a diary date.` : `Films seen in ${scope.year}. Films without a diary date cannot appear in a year view.`}</p></div>
        </aside>
      </div>`;
  }
  function renderUndatedRecord() {
    const films = D.facts.undatedFilms.slice().sort((a, b) => (b.rating ?? -1) - (a.rating ?? -1) || a.title.localeCompare(b.title));
    const aside = `
      <div class="context-block"><p class="ctx-label">Dated coverage</p><p class="ctx-value">${D.totals.datedFilms} of ${D.totals.films} films</p><p class="ctx-text">${Math.round((D.totals.datedFilms / D.totals.films) * 100)}% of the collection has at least one diary date. ${D.totals.diaryEntries} diary entries cover those ${D.totals.datedFilms} films.</p></div>
      <div class="context-block"><p class="ctx-label">What they still count in</p><p class="ctx-text">Ratings and average rating · directors, cast, genres, countries, languages and decades · all-time totals. They cannot enter a timeline, so they are excluded from year and month views.</p></div>
      <div class="context-block"><p class="ctx-label">How to fix it</p><p class="ctx-text">Add a diary date for a film in Letterboxd, export again, and it moves into activity and year views.</p></div>`;
    return renderCustomListRecord({ type: 'undated', key: 'undated', kind: 'Films', title: 'Watched, no date', sub: `<b>${films.length} watched film${films.length === 1 ? '' : 's'}</b> have no viewing date in your export. They count in your collection, ratings, people and places; they never appear in activity, calendars or year views.`, films, asideHtml: aside });
  }
  function renderRecord() {
    const { type, key } = state.record;
    if (type === 'film') return renderFilmRecord(D.filmById[key]);
    if (['director', 'actor', 'genre', 'country', 'language', 'decade', 'writer', 'cinematographer', 'composer', 'studio'].includes(type)) return renderEntityRecord(type, key);
    if (type === 'rating') return renderRatingRecord(key);
    if (type === 'month') return renderMonthRecord(key);
    if (type === 'directory') return renderDirectoryRecord(key);
    if (type === 'undated') return renderUndatedRecord();
    return notFound(type);
  }

  // ============================================================
  // RENDER + DIALOG
  // ============================================================
  let revealObserver = null;
  function animateStatFigures() {
    const els = $$('#main .stat-figure strong');
    if (!els.length) return;
    els.forEach((el) => {
      const raw = el.textContent.trim();
      if (!/^[\d,]+$/.test(raw)) return;
      const target = Number(raw.replace(/,/g, ''));
      if (!Number.isFinite(target) || target <= 0) return;
      const duration = 900;
      const start = performance.now();
      el.textContent = '0';
      const step = (now) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        el.textContent = Math.round(target * eased).toLocaleString();
        if (progress < 1) requestAnimationFrame(step);
        else el.textContent = raw;
      };
      requestAnimationFrame(step);
    });
  }
  let scrollTargets = [];
  let motionActive = [];
  let motionObserver = null;
  let scrollMotionFrame = 0;
  function easeOutCubic(value) {
    return 1 - Math.pow(1 - value, 3);
  }
  function motionStyle(rect, vh) {
    const topBand = vh * 0.5;
    let opacity = 1;
    let ty = 0;
    let scale = 1;
    if (rect.top > topBand) {
      const raw = Math.min(1, Math.max(0, (vh * 1.02 - rect.top) / (vh * 0.32)));
      const eased = easeOutCubic(raw);
      opacity = eased;
      ty = (1 - eased) * 78;
      scale = 0.93 + 0.07 * eased;
    } else if (rect.bottom < topBand) {
      const raw = Math.min(1, Math.max(0, (rect.bottom - vh * 0.02) / (vh * 0.32)));
      const eased = easeOutCubic(raw);
      opacity = eased;
      ty = (1 - eased) * -62;
      scale = 0.95 + 0.05 * eased;
    } else {
      const enter = Math.min(1, Math.max(0, (vh * 1.02 - rect.top) / (vh * 0.32)));
      const exit = Math.min(1, Math.max(0, (rect.bottom - vh * 0.02) / (vh * 0.32)));
      opacity = easeOutCubic(Math.min(enter, exit));
    }
    return { opacity, ty, scale };
  }
  function applyMotion(el, rect, vh) {
    const value = motionStyle(rect, vh);
    el.style.opacity = value.opacity >= 0.999 ? '' : value.opacity.toFixed(3);
    if (Math.abs(value.ty) < 0.15 && Math.abs(value.scale - 1) < 0.0005) {
      el.style.transform = '';
    } else {
      el.style.transform = `translate3d(0, ${value.ty.toFixed(1)}px, 0) scale(${value.scale.toFixed(4)})`;
    }
  }
  function setOffscreen(el, below) {
    el.style.opacity = '0';
    el.style.transform = below ? 'translate3d(0, 78px, 0) scale(0.93)' : 'translate3d(0, -62px, 0) scale(0.95)';
    el.style.willChange = '';
  }
  function updateScrollMotion() {
    scrollMotionFrame = 0;
    if (!motionActive.length) return;
    const vh = window.innerHeight || 1;
    const rects = motionActive.map((el) => [el, el.getBoundingClientRect()]);
    for (const [el, rect] of rects) applyMotion(el, rect, vh);
  }
  function requestScrollMotion() {
    if (!scrollMotionFrame) scrollMotionFrame = requestAnimationFrame(updateScrollMotion);
  }
  function setupReveal() {
    if (revealObserver) { revealObserver.disconnect(); revealObserver = null; }
    if (motionObserver) { motionObserver.disconnect(); motionObserver = null; }
    scrollTargets = $$('#main .profile-head, #main .view-head, #main .stat-figures, #main .films-toolbar, #main .stats-section, #main .film-tile, #main .chart-host, #main .calendar-main, #main .diary-panel, #main .matrix-section, #main .ratings-layout .live-films, #main .record-head, #main .film-record, #main .entity-layout, #main .film-history')
      .filter((el) => !(el.classList.contains('film-tile') && el.closest('.top-carousel-track')));
    const charts = $$('#main .chart-host');
    charts.forEach((el) => {
      $$('.chart-bar, .rating-bar', el).forEach((bar, index) => {
        bar.style.transitionDelay = `${Math.min(index, 12) * 32}ms`;
      });
    });
    if (charts.length && 'IntersectionObserver' in window) {
      revealObserver = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        });
      }, { rootMargin: '0px 0px -4% 0px', threshold: 0.04 });
      charts.forEach((el) => revealObserver.observe(el));
    } else {
      charts.forEach((el) => el.classList.add('is-visible'));
    }

    const vh = window.innerHeight || 1;
    const measured = scrollTargets.map((el) => [el, el.getBoundingClientRect()]);
    motionActive = [];
    for (const [el, rect] of measured) {
      applyMotion(el, rect, vh);
      if (rect.bottom > -vh * 0.35 && rect.top < vh * 1.35) {
        motionActive.push(el);
        el.style.willChange = 'opacity, transform';
      } else {
        el.style.willChange = '';
      }
    }
    if ('IntersectionObserver' in window) {
      motionObserver = new IntersectionObserver((entries) => {
        let changed = false;
        for (const entry of entries) {
          const el = entry.target;
          const idx = motionActive.indexOf(el);
          if (entry.isIntersecting) {
            if (idx === -1) {
              motionActive.push(el);
              el.style.willChange = 'opacity, transform';
              changed = true;
            }
          } else if (idx !== -1) {
            motionActive.splice(idx, 1);
            const rect = entry.boundingClientRect;
            setOffscreen(el, rect.top > window.innerHeight * 0.5);
            changed = true;
          }
        }
        if (changed) requestScrollMotion();
      }, { rootMargin: '35% 0px 35% 0px', threshold: 0 });
      scrollTargets.forEach((el) => motionObserver.observe(el));
    }
  }
  function renderMain() {
    const main = $('#main');
    main.dataset.mode = state.view === 'record' ? 'record' : state.mode;
    main.dataset.view = state.view;
    if (state.view === 'record' && state.record) renderRecord();
    else if (state.mode === 'all' || state.mode === 'year') renderStats();
    else if (state.mode === 'films') renderFilms();
    else if (state.mode === 'directors') renderPeoplePage('directors');
    else if (state.mode === 'cast') renderPeoplePage('cast');
    else if (state.mode === 'calendar') renderCalendar();
    else if (state.mode === 'world') renderWorld();
    else if (state.mode === 'watchlist') renderWatchlist();
    else renderRatings();
    setupReveal();
    if (main && typeof main.animate === 'function') {
      main.animate(
        [{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'translateY(0)' }],
        { duration: 360, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
      );
    }
  }
  function renderAll() { renderHeader(); renderMain(); }
  function rerender(opts = {}) {
    syncHash();
    renderAll();
    if (opts.scrollLive) {
      const el = $('#liveFilms');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (opts.scrollDiary && isCompact()) {
      const el = $('.diary-panel');
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  function renderDataDialog() {
    const t = D.totals;
    $('#dataDialogInner').innerHTML = `
      <div class="dialog-head"><h2 id="dataDialogTitle">Data &amp; coverage</h2><button type="button" class="dialog-close" data-action="close-data">Close</button></div>
      <p class="dialog-lead">A plain receipt for your Letterboxd export. Everything is parsed and analysed in the browser; no account, upload or server.</p>
      <div class="data-grid">
        <div class="data-cell"><b>${t.films}</b><span>films watched</span></div>
        <div class="data-cell"><b>${t.diaryEntries}</b><span>diary entries</span></div>
        <div class="data-cell"><b>${t.ratedFilms}</b><span>films rated</span></div>
        <div class="data-cell"><b>${D.profile.watchlistCount}</b><span>watchlist, not counted</span></div>
      </div>
      <div class="data-section"><h3>Dated vs undated</h3><p><b>${t.datedFilms} films</b> have a dated diary entry. <b>${t.undatedFilms} watched films</b> have no viewing date. Calendar and year views use dated diary entries only; All time counts all ${t.films} films. Rewatches are extra diary entries (${t.rewatches}), not extra films or tiles.</p></div>
      <div class="data-section"><h3>Ratings</h3><p>Ratings belong to films: <b>${t.ratedFilms} rated</b>, <b>${t.unratedFilms} unrated</b>. Averages and distributions count unique rated films; rewatch entries never double-count a rating. Unrated films still count in activity, people and places.</p></div>
      <div class="data-section"><h3>People, genres and places</h3><p>People, genre, country and studio breakdowns appear when TMDb metadata is connected. CSV statistics work without it. Ratings and averages use unique films, never rewatch entries.</p></div>
      <div class="data-section"><h3>Reviews &amp; watchlist</h3><p><b>${t.reviews} reviews</b> written. <b>${D.profile.watchlistCount} watchlist films</b> have their own Watchlist tab and stay out of watched stats: wanting to watch is not watching.</p></div>`;
  }
  function openData() { const d = $('#dataDialog'); d.classList.remove('watchlist-pick-dialog'); delete d.dataset.filmId; renderDataDialog(); if (d.showModal) d.showModal(); else d.setAttribute('open', ''); }
  function closeData() { const d = $('#dataDialog'); if (d.close) d.close(); else { d.removeAttribute('open'); d.dispatchEvent(new Event('close')); } }

  // ============================================================
  // TRANSITIONS
  // ============================================================
  function pushSnapshot(origin = null) {
    historyStack.push(snapshot());
    if (historyStack.length > 40) historyStack.shift();
    focusStack.push(focusSelectorFor(origin));
    if (focusStack.length > 40) focusStack.shift();
  }
  function openRecord(type, key, opts = {}) {
    const origin = document.activeElement;
    pushSnapshot(origin);
    if (opts.scopeAll) state.scope = 'all';
    state.view = 'record';
    state.record = { type, key: String(key) };
    state.section = null;
    state.filmListExpanded = false;
    state.dirExpanded = false;
    hideSearch();
    syncHash();
    renderAll();
    scrollPageTo(0);
    focusMainHeading();
    announce(viewAnnouncement());
  }
  function goBack() {
    if (historyStack.length) {
      const originSelector = focusStack.pop();
      const snap = historyStack.pop();
      restore(snap);
      syncHash();
      renderAll();
      const returnScroll = typeof snap.scrollY === 'number' ? snap.scrollY : 0;
      scrollPageTo(returnScroll);
      updateStatsSectionFromScroll();
      const target = originSelector ? document.querySelector(originSelector) : null;
      if (target) target.focus({ preventScroll: true });
      else focusMainHeading();
      announce(viewAnnouncement());
      return;
    }
    state.view = 'overview'; state.record = null;
    state.section = null;
    focusStack = [];
    syncHash(); renderAll();
    scrollPageTo(0);
    focusMainHeading();
    announce(viewAnnouncement());
  }
  function setScope(scope) {
    state.scope = normScope(scope);
    state.view = 'overview'; state.record = null;
    state.section = null;
    historyStack = []; focusStack = []; clearTransient(); state.compare = false;
    hideSearch(); syncHash(); renderAll();
    scrollPageTo(0);
    focusMainHeading();
    announce(viewAnnouncement());
  }
  function setMode(mode) {
    if (!MODES.includes(mode)) return;
    state.mode = mode;
    state.view = 'overview'; state.record = null;
    state.section = null;
    historyStack = []; focusStack = [];
    state.selectedDate = null; state.focusMonth = null; state.calMonth = null; state.slice = null;
    state.filmListExpanded = false; state.dirExpanded = false; state.expandedGroups = new Set();
    if (mode === 'all' || mode === 'films' || mode === 'directors' || mode === 'cast' || mode === 'world' || mode === 'watchlist') state.scope = 'all';
    if (mode === 'year' && (state.scope === 'all' || !D.years.includes(Number(state.scope)))) state.scope = D.years[D.years.length - 1];
    if (mode === 'calendar') state.scope = D.years[D.years.length - 1];
    if (mode === 'ratings') { state.scope = 'all'; state.selection = { row: null, col: null }; }
    hideSearch(); syncHash(); renderAll();
    scrollPageTo(0);
    focusMainHeading();
    announce(viewAnnouncement());
  }
  function home() {
    state.mode = 'all'; state.scope = 'all'; state.view = 'overview'; state.record = null; state.section = null;
    historyStack = []; focusStack = [];
    state.groupBy = 'rating'; state.sortBy = 'rating'; state.compare = false;
    clearTransient();
    hideSearch(); syncHash(); renderAll();
    scrollPageTo(0);
    focusMainHeading();
    announce(viewAnnouncement());
  }
  function setCalendarMonth(year, month) {
    state.scope = normScope(year); state.mode = 'calendar'; state.view = 'overview'; state.record = null;
    historyStack = []; focusStack = [];
    state.selectedDate = null; state.focusMonth = month; state.calMonth = month; state.slice = null; state.filmListExpanded = false; state.dirExpanded = false; state.expandedGroups = new Set();
    hideSearch(); syncHash(); renderAll();
    scrollPageTo(0);
    focusMainHeading();
    announce(`${D.months[month - 1]} ${year} in the diary panel.`);
  }
  function toggleSlice(kind, key) {
    if (isSlice(kind, key)) state.slice = null;
    else state.slice = { kind, key: String(key) };
    state.filmListExpanded = false;
    const scope = currentScope();
    const count = sliceFilms(scope, state.slice).length;
    const section = (state.mode === 'all' || state.mode === 'year') ? $('section[aria-labelledby="stats-breakdown"]') : null;
    if (section && updateBreakdownSlice(section, scope)) {
      if (!document.activeElement || document.activeElement === document.body) {
        focusHeading('#stats-breakdown');
      }
      announce(state.slice ? `Showing ${count} film${count === 1 ? '' : 's'} for ${sliceLabel(state.slice)}.` : `Filter cleared. Showing all ${scope.filmCount} films.`);
      return;
    }
    rerender({ scrollLive: !!state.slice, keepFocus: kind === 'rating' });
    focusHeading('#liveFilms .live-head h2');
    announce(state.slice ? `Showing ${count} film${count === 1 ? '' : 's'} for ${sliceLabel(state.slice)}.` : `Filter cleared. Showing all ${scope.filmCount} films.`);
  }
  function openSliceRecord() {
    if (!state.slice) return;
    const { kind, key } = state.slice;
    openRecord(kind === 'undated' ? 'undated' : kind, key);
  }
  function jumpRatings(kind, key) {
    closeData();
    state.mode = 'ratings'; state.scope = 'all'; state.view = 'overview'; state.record = null;
    historyStack = []; focusStack = [];
    state.selectedDate = null; state.focusMonth = null; state.slice = null;
    state.filmListExpanded = false; state.dirExpanded = false; state.expandedGroups = new Set();
    state.selection = kind === 'row' ? { row: String(key), col: null } : { row: null, col: String(key) };
    hideSearch(); syncHash(); renderAll();
    scrollPageTo(0);
    focusMainHeading();
    const count = selectionFilms(state.selection).length;
    announce(`Ratings over time. Selection: ${selectionText(state.selection)}. ${count} film${count === 1 ? '' : 's'} shown.`);
  }

  // ============================================================
  // EVENTS
  // ============================================================
  document.addEventListener('input', (e) => {
    if (e.target.matches && e.target.matches('[data-watchlist-runtime-slider]')) {
      const bounds = watchlistRuntimeBounds();
      if (!bounds) return;
      const which = e.target.dataset.watchlistRuntimeSlider;
      const values = watchlistRuntimeValues(state.watchlistFilters, bounds) || bounds;
      const value = Number(e.target.value);
      if (!Number.isFinite(value)) return;
      let min = values.min;
      let max = values.max;
      if (which === 'min') min = Math.min(Math.max(bounds.min, value), max);
      else max = Math.max(Math.min(bounds.max, value), min);
      state.watchlistFilters.runtimeMin = min > bounds.min ? min : null;
      state.watchlistFilters.runtimeMax = max < bounds.max ? max : null;
      refreshWatchlistView();
      return;
    }
    if (e.target.matches && e.target.matches('[data-watchlist-search]')) {
      const menu = e.target.closest('.watchlist-filter-menu');
      if (!menu) return;
      const query = norm(e.target.value.trim());
      let shown = 0;
      menu.querySelectorAll('.watchlist-option').forEach((row) => {
        const name = row.querySelector('.watchlist-option-name')?.textContent || '';
        const match = !query || norm(name).includes(query);
        row.hidden = !match;
        if (match) shown += 1;
      });
      const empty = menu.querySelector('[data-watchlist-noresults]');
      if (empty) empty.hidden = shown > 0;
    }
  });

  document.addEventListener('change', (e) => {
    if (e.target.matches && e.target.matches('[data-watchlist-option]')) {
      const key = e.target.dataset.watchlistOption;
      if (WATCHLIST_MULTI_KEYS.includes(key)) {
        const value = e.target.value;
        const list = state.watchlistFilters[key];
        if (e.target.checked) {
          if (!list.includes(value)) list.push(value);
        } else {
          state.watchlistFilters[key] = list.filter((item) => item !== value);
        }
        refreshWatchlistView();
        const shown = watchlistFilteredFilms().length;
        announce(`${shown} film${shown === 1 ? '' : 's'} shown.`);
      }
      return;
    }
    if (e.target.id === 'directorsSort' || e.target.id === 'castSort') {
      const kind = e.target.id === 'directorsSort' ? 'directors' : 'cast';
      const config = peopleKindConfig(kind);
      state[config.sortStateKey] = ['count', 'rating', 'az', 'za'].includes(e.target.value) ? e.target.value : 'count';
      updatePeopleResults(kind);
      const labels = { count: 'number of films watched', rating: 'average rating', az: 'alphabetical A to Z', za: 'alphabetical Z to A' };
      announce(`${config.title} sorted by ${labels[state[config.sortStateKey]]}.`);
      return;
    }
    if (e.target.id === 'hideDirectorsUnder3' || e.target.id === 'hideCastUnder3') {
      const kind = e.target.id === 'hideDirectorsUnder3' ? 'directors' : 'cast';
      const config = peopleKindConfig(kind);
      state[config.hideStateKey] = e.target.checked;
      updatePeopleResults(kind);
      const { groups } = sortedPeopleGroups(kind);
      announce(`${groups.length} ${config.plural} shown${e.target.checked ? ' with 3 or more films' : ''}.`);
      return;
    }
    if (e.target.id === 'watchlistSort') {
      state.watchlistSort = e.target.value;
      refreshWatchlistView({ rebuild: true });
      const select = $('#watchlistSort');
      if (select) select.focus({ preventScroll: true });
      const labels = { added: 'recently added', title: 'title', year: 'release year', runtime: 'shortest runtime' };
      announce(`Watchlist sorted by ${labels[state.watchlistSort] || state.watchlistSort}.`);
      return;
    }
    if (e.target.id === 'scopeSelect') { setScope(e.target.value); return; }
    if (e.target.id === 'groupSelect') {
      state.groupBy = e.target.value; state.expandedGroups = new Set();
      invalidate(); syncHash(); renderAll(); scrollPageTo(0);
      const el = $('#groupSelect'); if (el) el.focus({ preventScroll: true });
      announce(`Films grouped by ${state.groupBy === 'decade' ? 'release decade' : state.groupBy === 'country' ? 'primary country' : state.groupBy}.`);
      return;
    }
    if (e.target.id === 'sortSelect') {
      state.sortBy = e.target.value; invalidate(); syncHash(); renderAll();
      const el = $('#sortSelect'); if (el) el.focus({ preventScroll: true });
      const sortLabels = {
        rating: 'your highest rating',
        watched: 'newest watched',
        'release-desc': 'release date, newest to oldest',
        'release-asc': 'release date, oldest to newest',
        title: 'alphabetical A to Z',
        'title-desc': 'alphabetical Z to A',
      };
      announce(`Films sorted by ${sortLabels[state.sortBy] || state.sortBy}.`);
      return;
    }
  });

  document.addEventListener('click', (e) => {
    if (!e.target.closest('.search')) hideSearch();
    if (state.watchlistOpenFilter && !(e.target.closest && e.target.closest('.watchlist-filter'))) {
      closeWatchlistFilterMenus();
    }
    const el = e.target.closest('[data-action]');
    if (!el) {
      const personRow = e.target.closest && e.target.closest('[data-person-row]');
      if (personRow) { previewPerson(personRow.dataset.personKind, personRow.dataset.personKey); return; }
      const decadeRow = e.target.closest && e.target.closest('[data-decade-row]');
      if (decadeRow) { previewDecade(decadeRow.dataset.decadeKey); return; }
      const worldRow = e.target.closest && e.target.closest('.world-list-row[data-world-country]');
      if (worldRow) { setWorldFocus(worldRow.dataset.worldCountry); return; }
      return;
    }
    const action = el.dataset.action;
    if (action === 'home') { e.preventDefault(); home(); return; }
    if (action === 'mode') { setMode(el.dataset.mode); return; }
    if (action === 'toggle-cast') { toggleCastSection(el); return; }
    if (action === 'people-page') {
      const kind = el.dataset.kind === 'cast' ? 'cast' : 'directors';
      const page = Math.trunc(Number(el.dataset.page));
      if (!Number.isFinite(page) || state.mode !== kind || state.view !== 'overview') return;
      const config = peopleKindConfig(kind);
      const { groups } = sortedPeopleGroups(kind);
      const pageCount = Math.max(1, Math.ceil(groups.length / PEOPLE_PAGE_SIZE));
      const next = Math.min(pageCount, Math.max(1, page));
      if (state[config.pageStateKey] === next) return;
      state[config.pageStateKey] = next;
      updatePeopleResults(kind, { resetPage: false });
      scrollPageTo(0);
      const visibleButtons = $$('[data-action="people-page"]').filter((btn) => btn.dataset.page === String(next) && btn.getClientRects().length > 0 && !btn.disabled);
      const step = $$('.people-page-step').find((btn) => !btn.disabled);
      const focusEl = visibleButtons[0] || step;
      if (focusEl) focusEl.focus({ preventScroll: true });
      announce(`${config.title}, page ${next} of ${pageCount}.`);
      return;
    }
    if (action === 'watchlist-filter-toggle') { toggleWatchlistFilterMenu(el.dataset.filter); return; }
    if (action === 'watchlist-filter-close') { closeWatchlistFilterMenus({ focusButton: true }); return; }
    if (action === 'watchlist-pick') { pickWatchlistFilm(); return; }
    if (action === 'watchlist-pick-again') { pickAnotherWatchlistFilm(); return; }
    if (action === 'watchlist-film') { openWatchlistFilm(el.dataset.key); return; }
    if (action === 'watchlist-clear') {
      state.watchlistFilters = watchlistDefaultFilters();
      closeWatchlistFilterMenus();
      renderWatchlistInPlace();
      const first = $('.watchlist-filter-btn');
      if (first) first.focus({ preventScroll: true });
      announce(`Filters cleared. Showing all ${D.watchlistFilms.length} watchlist films.`);
      return;
    }
    if (action === 'scope') { setScope(el.dataset.scope); return; }
    if (action === 'focus-world') { setWorldFocus(el.dataset.worldCountry || null); return; }
    if (action === 'hero-favourite') {
      const key = el.dataset.key;
      const fav = D.filmById[key];
      if (!fav) return;
      state.heroFavorite = key;
      heroPreviewKey = null;
      restoreSelectedHeroBackdrop();
      announce(`${fav.title} is now the header background.`);
      return;
    }
    if (action === 'open-record') { openRecord(el.dataset.type, el.dataset.key); return; }
    if (action === 'search-pick') {
      const input = $('#globalSearch'); if (input) { input.value = ''; input.blur(); }
      openRecord(el.dataset.type, el.dataset.key, { scopeAll: true });
      return;
    }
    if (action === 'back') { goBack(); return; }
    if (action === 'toggle-compare') {
      state.compare = !state.compare; rerender();
      const btn = $('[data-action="toggle-compare"]'); if (btn) btn.focus({ preventScroll: true });
      announce(state.compare ? `Comparing ${state.scope} with ${state.scope - 1}.` : 'Comparison off.');
      return;
    }
    if (action === 'slice') { toggleSlice(el.dataset.kind, el.dataset.key); return; }
    if (action === 'world-zoom-in') { zoomWorldAt(1.4); return; }
    if (action === 'world-zoom-out') { zoomWorldAt(1 / 1.4); return; }
    if (action === 'world-zoom-reset') { resetWorldView(); return; }
    if (action === 'stats-rank') {
      const rank = el.dataset.rank === 'rated' ? 'rated' : 'watched';
      const section = ['discover', 'directors', 'actors', 'cast', 'crew'].includes(el.dataset.section) ? el.dataset.section : 'discover';
      if (state.statsRanks[section] !== rank) {
        state.statsRanks[section] = rank;
        const sectionEl = el.closest('.stats-section');
        if (sectionEl) updateStatsRankSection(sectionEl, section, rank);
        const label = section === 'discover' ? 'Genres, countries and languages' : section === 'directors' ? 'Directors' : section === 'actors' ? 'Cast' : section === 'cast' ? 'Cast and directors' : 'Crew and studios';
        announce(`${label} ranked by ${rank === 'rated' ? 'your highest rating' : 'your watch count'}.`);
      }
      return;
    }
    if (action === 'clear-slice') {
      state.slice = null; state.filmListExpanded = false; rerender();
      focusHeading('#liveFilms .live-head h2');
      announce(`Filter cleared. Showing all ${currentScope().filmCount} films.`);
      return;
    }
    if (action === 'open-slice-record') { openSliceRecord(); return; }
    if (action === 'toggle-film-list') {
      state.filmListExpanded = !state.filmListExpanded;
      const scope = currentScope();
      const section = (state.mode === 'all' || state.mode === 'year') ? $('section[aria-labelledby="stats-breakdown"]') : null;
      if (section && updateBreakdownSlice(section, scope, false)) {
        const btn = $('[data-action="toggle-film-list"]'); if (btn) btn.focus({ preventScroll: true });
        announce(state.filmListExpanded ? 'All films in this selection shown.' : 'Film list shortened to 12 films.');
        return;
      }
      const oldLive = $('#liveFilms');
      const oldHeight = oldLive ? Math.ceil(oldLive.getBoundingClientRect().height) : null;
      const y = window.scrollY; syncHash(); renderAll(); scrollPageTo(y);
      const newLive = $('#liveFilms');
      if (newLive && oldHeight != null) {
        animateHeight(newLive, oldHeight, Math.ceil(newLive.getBoundingClientRect().height));
      }
      const btn = $('[data-action="toggle-film-list"]'); if (btn) btn.focus({ preventScroll: true });
      announce(state.filmListExpanded ? 'All films in this selection shown.' : 'Film list shortened to 12 films.');
      return;
    }
    if (action === 'jump-group') {
      const index = Number(el.dataset.groupIndex);
      const target = document.getElementById(`group-${index}`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        announce(`Jumped to group ${index + 1}.`);
      }
      return;
    }
    if (action === 'set-film-layout') {
      const next = el.dataset.layout === 'wall' ? 'wall' : 'index';
      if (state.filmLayout !== next) {
        state.filmLayout = next;
        const y = window.scrollY; syncHash(); renderAll(); scrollPageTo(y);
        const btn = $(`[data-action="set-film-layout"][data-layout="${next}"]`);
        if (btn) btn.focus({ preventScroll: true });
        announce(next === 'wall' ? 'Poster wall.' : 'Film index.');
      }
      return;
    }
    if (action === 'toggle-group') {
      const index = Number(el.dataset.groupIndex);
      if (state.expandedGroups.has(index)) state.expandedGroups.delete(index); else state.expandedGroups.add(index);
      const y = window.scrollY; syncHash(); renderAll(); scrollPageTo(y);
      const btn = $(`[data-action="toggle-group"][data-group-index="${index}"]`);
      if (btn) btn.focus({ preventScroll: true });
      announce(state.expandedGroups.has(index) ? 'Group expanded.' : 'Group shortened.');
      return;
    }
    if (action === 'goto-undated') {
      state.mode = 'breakdown'; state.scope = 'all'; state.view = 'overview'; state.record = null; state.section = null;
      historyStack = []; focusStack = [];
      state.selectedDate = null; state.focusMonth = null; state.filmListExpanded = false; state.dirExpanded = false; state.expandedGroups = new Set();
      state.slice = { kind: 'undated', key: 'undated' };
      syncHash(); renderAll(); scrollPageTo(0);
      focusMainHeading();
      announce(`All time, undated films. ${D.totals.undatedFilms} films shown.`);
      return;
    }
    if (action === 'select-day') {
      const date = el.dataset.date;
      state.selectedDate = state.selectedDate === date ? null : date;
      state.focusMonth = null;
      rerender({ scrollDiary: isCompact() });
      focusHeading('.diary-head h2');
      announce(`${$('.diary-head h2')?.textContent || 'Diary'}. ${$('.diary-sub')?.textContent || ''}`);
      return;
    }
    if (action === 'focus-month') {
      const m = Number(el.dataset.month);
      state.selectedDate = null;
      state.focusMonth = state.focusMonth === m ? null : m;
      rerender({ scrollDiary: isCompact() });
      focusHeading('.diary-head h2');
      announce(`${$('.diary-head h2')?.textContent || 'Diary'}. ${$('.diary-sub')?.textContent || ''}`);
      return;
    }
    if (action === 'clear-focus') {
      state.selectedDate = null; state.focusMonth = null; rerender();
      focusHeading('.diary-head h2');
      announce(`${$('.diary-head h2')?.textContent || 'Diary'}. ${$('.diary-sub')?.textContent || ''}`);
      return;
    }
    if (action === 'calendar-month') {
      const step = Number(el.dataset.step) || 0;
      const scope = currentScope();
      const current = Number.isInteger(state.calMonth) && state.calMonth >= 1 && state.calMonth <= 12 ? state.calMonth : defaultCalendarMonth(scope);
      const next = Math.min(12, Math.max(1, current + step));
      if (next !== current) {
        state.calMonth = next;
        state.selectedDate = null;
        state.focusMonth = null;
        rerender();
        const nextBtn = $(`.cal-month-step[data-step="${step}"]`);
        if (nextBtn && !nextBtn.disabled) nextBtn.focus({ preventScroll: true });
        else { const fallback = $('.cal-month-step:not(:disabled)'); if (fallback) fallback.focus({ preventScroll: true }); }
        announce(`${D.months[next - 1]} ${scope.year}.`);
      }
      return;
    }
    if (action === 'matrix-cell') { setCalendarMonth(Number(el.dataset.year), Number(el.dataset.month)); return; }
    if (action === 'rating-year-all') {
      if (state.selection.row) setSelection({ row: null, col: state.selection.col });
      return;
    }
    if (action === 'rating-year-toggle') {
      const key = el.dataset.row;
      const same = state.selection.row === key;
      setSelection({ row: same ? null : key, col: state.selection.col });
      return;
    }
    if (action === 'rating-value-toggle') {
      const key = el.dataset.col;
      const same = state.selection.col === key;
      setSelection({ row: state.selection.row, col: same ? null : key });
      return;
    }
    if (action === 'rating-col') { setSelection({ row: null, col: el.dataset.col }); return; }
    if (action === 'rating-row') { setSelection({ row: el.dataset.row, col: null }); return; }
    if (action === 'rating-cell') { setSelection({ row: el.dataset.row, col: el.dataset.col }); return; }
    if (action === 'clear-rating-selection') {
      state.selection = { row: null, col: null }; state.filmListExpanded = false; rerender();
      focusHeading('#liveFilms .live-head h2');
      announce(`Selection cleared. All ${D.totals.films} films shown.`);
      return;
    }
    if (action === 'jump-ratings') { jumpRatings(el.dataset.kind, el.dataset.key); return; }
    if (action === 'toggle-dir') {
      state.dirExpanded = !state.dirExpanded; const y = window.scrollY; syncHash(); renderAll(); scrollPageTo(y);
      const btn = $('[data-action="toggle-dir"]'); if (btn) btn.focus({ preventScroll: true });
      announce(state.dirExpanded ? 'Showing all entries.' : 'Showing the first 20 entries.');
      return;
    }
    if (action === 'open-recap') { openRecap(); return; }
    if (action === 'recap-close') { closeRecap(); return; }
    if (action === 'recap-next') {
      if (recapIndex < recapCards.length - 1) { recapIndex += 1; renderRecap(); }
      else closeRecap();
      return;
    }
    if (action === 'recap-prev') {
      if (recapIndex > 0) { recapIndex -= 1; renderRecap(); }
      return;
    }
    if (action === 'open-data') { openData(); return; }
    if (action === 'close-data') { closeData(); return; }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.watchlistOpenFilter) {
        e.preventDefault();
        closeWatchlistFilterMenus({ focusButton: true });
        return;
      }
      hideSearch();
      return;
    }
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const el = e.target.closest && e.target.closest('[data-action][tabindex]');
    if (!el) return;
    const tag = el.tagName.toLowerCase();
    if (tag === 'button' || tag === 'input' || tag === 'select' || tag === 'a') return;
    e.preventDefault();
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window }));
  });

  function previewPerson(kind, key) {
    const sectionId = kind === 'director' ? 'directors' : 'actors';
    const sectionEl = $(`section[aria-labelledby="stats-${sectionId}"]`);
    if (!sectionEl) return;
    const preview = sectionEl.querySelector(`[data-person-preview="${kind}"]`);
    const current = sectionEl.querySelector(`.person-row.is-active[data-person-kind="${kind}"]`);
    if (current && current.dataset.personKey === key && preview && preview.dataset.personKey === key) return;
    const scope = currentScope();
    const groups = kind === 'director' ? scope.directors : scope.actors;
    if (!groups.some((g) => g.label === key)) return;
    if (preview) {
      preview.innerHTML = personPreviewHtml(kind, groups, scope, key);
      preview.dataset.personKey = key;
    }
    sectionEl.querySelectorAll(`.person-row[data-person-kind="${kind}"]`).forEach((row) => {
      row.classList.toggle('is-active', row.dataset.personKey === key);
    });
  }
  document.addEventListener('mouseover', (e) => {
    const row = e.target.closest && e.target.closest('[data-person-row]');
    if (row) previewPerson(row.dataset.personKind, row.dataset.personKey);
  });
  document.addEventListener('focusin', (e) => {
    const row = e.target.closest && e.target.closest('[data-person-row]');
    if (row) previewPerson(row.dataset.personKind, row.dataset.personKey);
  });
  document.addEventListener('mouseover', (e) => {
    const row = e.target.closest && e.target.closest('[data-decade-row]');
    if (row) previewDecade(row.dataset.decadeKey);
  });
  document.addEventListener('focusin', (e) => {
    const row = e.target.closest && e.target.closest('[data-decade-row]');
    if (row) previewDecade(row.dataset.decadeKey);
  });
  document.addEventListener('pointerdown', (e) => { lastPointerType = e.pointerType || 'mouse'; }, true);
  document.addEventListener('pointermove', (e) => { if (e.pointerType) lastPointerType = e.pointerType; }, true);
  document.addEventListener('mouseover', (e) => {
    const el = e.target.closest && e.target.closest('[data-world-country]');
    if (el) setWorldFocus(el.dataset.worldCountry);
  });
  document.addEventListener('mouseout', (e) => {
    if (lastPointerType === 'touch') return;
    const el = e.target.closest && e.target.closest('[data-world-country]');
    if (!el) return;
    const to = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('[data-world-country]') : null;
    if (to) return;
    setWorldFocus(null);
  });
  document.addEventListener('mouseover', (e) => {
    if (lastPointerType === 'touch') return;
    const btn = e.target.closest && e.target.closest('.fav-poster');
    if (btn) previewHeroFavourite(btn.dataset.key);
  });
  document.addEventListener('mouseout', (e) => {
    if (lastPointerType === 'touch') return;
    const btn = e.target.closest && e.target.closest('.fav-poster');
    if (!btn) return;
    const to = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('.fav-poster') : null;
    if (to === btn) return;
    if (to) previewHeroFavourite(to.dataset.key);
    else endHeroPreview();
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest && e.target.closest('[data-world-country]');
    if (el) setWorldFocus(el.dataset.worldCountry);
  });
  document.addEventListener('focusout', (e) => {
    if (lastPointerType === 'touch') return;
    const el = e.target.closest && e.target.closest('[data-world-country]');
    if (!el) return;
    const to = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('[data-world-country]') : null;
    if (to) return;
    setWorldFocus(null);
  });
  document.addEventListener('wheel', (e) => {
    const wrap = e.target.closest && e.target.closest('.world-map-wrap');
    if (!wrap) return;
    const section = wrap.closest('section[aria-labelledby="stats-world"]');
    if (!section) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.25 : 0.8;
    zoomWorldAt(factor, e.clientX, e.clientY);
  }, { passive: false });
  document.addEventListener('touchstart', (e) => {
    const track = e.target.closest && e.target.closest('.top-carousel-track');
    if (track) topTouchActive = true;
  }, { passive: true });
  document.addEventListener('touchend', (e) => {
    const track = e.target.closest && e.target.closest('.top-carousel-track');
    if (track) topTouchActive = false;
  }, { passive: true });
  document.addEventListener('touchcancel', (e) => {
    const track = e.target.closest && e.target.closest('.top-carousel-track');
    if (track) topTouchActive = false;
  }, { passive: true });
  document.addEventListener('pointerdown', (e) => {
    const track = e.target.closest && e.target.closest('.top-carousel-track');
    if (!track) return;
    if (e.pointerType === 'touch') return;
    if (e.button != null && e.button !== 0) return;
    topDrag = {
      pointerId: e.pointerId,
      track,
      startX: e.clientX,
      startScroll: track.scrollLeft,
      moved: false,
    };
    topDragMoved = false;
  });
  window.addEventListener('pointermove', (e) => {
    if (!topDrag || e.pointerId !== topDrag.pointerId) return;
    const dx = e.clientX - topDrag.startX;
    if (!topDrag.moved && Math.abs(dx) < 5) return;
    if (!topDrag.moved) {
      topDrag.moved = true;
      topDragMoved = true;
      topDrag.track.classList.add('is-dragging');
      try { topDrag.track.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    }
    topDrag.track.scrollLeft = topDrag.startScroll - dx;
  });
  function endTopDrag(e) {
    if (!topDrag) return;
    if (e && e.pointerId != null && e.pointerId !== topDrag.pointerId) return;
    const track = topDrag.track;
    const moved = topDrag.moved;
    track.classList.remove('is-grabbing', 'is-dragging');
    if (moved) {
      try { track.releasePointerCapture(topDrag.pointerId); } catch (err) { /* ignore */ }
    }
    topDrag = null;
    topFlowPos = track.scrollLeft;
    topFlowApplied = track.scrollLeft;
    if (moved) {
      window.setTimeout(() => { topDragMoved = false; }, 0);
    } else {
      topDragMoved = false;
    }
  }
  window.addEventListener('pointerup', endTopDrag);
  window.addEventListener('pointercancel', endTopDrag);
  document.addEventListener('dragstart', (e) => {
    if (e.target.closest && e.target.closest('.top-carousel-track')) e.preventDefault();
  });
  document.addEventListener('pointerdown', (e) => {
    const svg = e.target.closest && e.target.closest('.world-map');
    if (!svg) return;
    if (e.pointerType === 'touch') {
      worldTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (worldTouches.size === 2) {
        const pts = [...worldTouches.values()].slice(0, 2);
        const rect = svg.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        const startScale = worldView.scale;
        const w0 = worldView.baseW / startScale;
        const h0 = worldView.baseH / startScale;
        worldPinch = {
          startDist: Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
          startScale,
          anchorX: worldView.cx + ((midX - rect.left) / rect.width - 0.5) * w0,
          anchorY: worldView.cy + ((midY - rect.top) / rect.height - 0.5) * h0,
          rect,
          moved: false,
        };
        worldDrag = null;
        svg.classList.remove('is-dragging');
        svg.classList.add('is-pinching');
        return;
      }
      if (worldTouches.size > 2) return;
    }
    if (worldPinch) return;
    if (worldView.scale <= 1.001) return;
    if (e.button != null && e.button !== 0) return;
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    worldDrag = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startCx: worldView.cx,
      startCy: worldView.cy,
      rect,
      viewW: worldView.baseW / worldView.scale,
      viewH: worldView.baseH / worldView.scale,
      moved: false,
    };
    worldDragMoved = false;
    svg.classList.add('is-dragging');
    try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });
  window.addEventListener('pointermove', (e) => {
    if (worldTouches.has(e.pointerId)) worldTouches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (worldPinch && worldTouches.size >= 2) {
      const pts = [...worldTouches.values()].slice(0, 2);
      const rect = worldPinch.rect;
      const midX = (pts[0].x + pts[1].x) / 2;
      const midY = (pts[0].y + pts[1].y) / 2;
      const dist = Math.max(1, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const nextScale = Math.max(1, Math.min(8, worldPinch.startScale * (dist / worldPinch.startDist)));
      const w = worldView.baseW / nextScale;
      const h = worldView.baseH / nextScale;
      worldView.scale = nextScale;
      worldView.cx = worldPinch.anchorX - ((midX - rect.left) / rect.width - 0.5) * w;
      worldView.cy = worldPinch.anchorY - ((midY - rect.top) / rect.height - 0.5) * h;
      worldPinch.moved = true;
      worldDragMoved = true;
      applyWorldView();
      return;
    }
    if (!worldDrag || e.pointerId !== worldDrag.pointerId) return;
    const dx = e.clientX - worldDrag.startX;
    const dy = e.clientY - worldDrag.startY;
    if (!worldDrag.moved && Math.hypot(dx, dy) < 4) return;
    worldDrag.moved = true;
    worldDragMoved = true;
    worldView.cx = worldDrag.startCx - (dx / worldDrag.rect.width) * worldDrag.viewW;
    worldView.cy = worldDrag.startCy - (dy / worldDrag.rect.height) * worldDrag.viewH;
    applyWorldView();
  });
  function endWorldDrag(e) {
    if (e && e.pointerId != null && worldTouches.has(e.pointerId)) worldTouches.delete(e.pointerId);
    if (worldPinch && (!e || worldTouches.size < 2)) {
      const svg = $('section[aria-labelledby="stats-world"] .world-map');
      if (svg) svg.classList.remove('is-pinching');
      const moved = worldPinch.moved;
      worldPinch = null;
      if (moved) window.setTimeout(() => { worldDragMoved = false; }, 0);
      else worldDragMoved = false;
    }
    if (!worldDrag) return;
    if (e && e.pointerId != null && e.pointerId !== worldDrag.pointerId) return;
    const svg = $('section[aria-labelledby="stats-world"] .world-map');
    if (svg) {
      svg.classList.remove('is-dragging');
      try { svg.releasePointerCapture(worldDrag.pointerId); } catch (err) { /* ignore */ }
    }
    worldDrag = null;
    window.setTimeout(() => { worldDragMoved = false; }, 0);
  }
  window.addEventListener('pointerup', endWorldDrag);
  window.addEventListener('pointercancel', endWorldDrag);
  document.addEventListener('click', (e) => {
    if (worldDragMoved) {
      if (e.target.closest && e.target.closest('.world-map')) {
        e.preventDefault();
        e.stopPropagation();
      }
      worldDragMoved = false;
    }
    if (topDragMoved) {
      if (e.target.closest && e.target.closest('.top-carousel-track')) {
        e.preventDefault();
        e.stopPropagation();
      }
      topDragMoved = false;
    }
  }, true);

  // Re-render charts at their real container width on resize.
  let resizeTimer = null;
  window.addEventListener('resize', () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      if ($('#activityChart') || $('#weekChart') || $('#ratingChart')) {
        const scope = currentScope();
        if ($('#activityChart')) renderActivityChart(scope);
        if ($('#weekChart')) renderWeekChart(scope);
        if ($('#ratingChart')) renderRatingChart(scope);
      }
    }, 150);
  });

  // Dialog
  const dialog = $('#dataDialog');
  dialog.addEventListener('click', (e) => { if (e.target === dialog) closeData(); });
  dialog.addEventListener('close', () => { dialog.classList.remove('watchlist-pick-dialog'); delete dialog.dataset.filmId; });

  document.addEventListener('keydown', (e) => {
    if (!$('#recapOverlay')) return;
    if (e.key === 'Escape') { e.preventDefault(); closeRecap(); return; }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (recapIndex < recapCards.length - 1) { recapIndex += 1; renderRecap(); }
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (recapIndex > 0) { recapIndex -= 1; renderRecap(); }
    }
  });

  // Hash changes behave like deep links
  window.addEventListener('hashchange', () => {
    historyStack = [];
    focusStack = [];
    if (parseHash()) {
      state.selectedDate = null; state.focusMonth = null; state.slice = null;
      state.filmListExpanded = false; state.dirExpanded = false;
      state.selection = { row: null, col: null }; state.expandedGroups = new Set();
      hideSearch(); renderAll();
      if (state.section) {
        if (!scrollToStatsSection(state.section)) { state.section = null; syncHash(); }
      } else {
        scrollPageTo(0);
      }
      focusMainHeading();
      announce(viewAnnouncement());
    }
  });

  // Keep the highest-rated films flowing continuously; wrapped by one duplicated cycle.
  window.requestAnimationFrame(topCarouselFlowFrame);

  // Hide failed images so the title fallback behind them is visible.
  document.addEventListener('error', (e) => {
    const img = e.target;
    if (img && img.tagName === 'IMG') img.classList.add('is-broken');
  }, true);

  // Boot
  ensureLiveRegion();
  parseHash();
  syncHash();
  renderAll();
  if (state.section) {
    if (!scrollToStatsSection(state.section)) { state.section = null; syncHash(); }
  }

  const progressEl = $('.scroll-progress');
  let scrollTicking = false;
  function updateScrollChrome() {
    const doc = document.documentElement;
    const max = Math.max(1, doc.scrollHeight - window.innerHeight);
    const ratio = Math.max(0, Math.min(1, window.scrollY / max));
    if (progressEl) progressEl.style.transform = `scaleX(${ratio})`;
    document.body.classList.toggle('is-scrolled', window.scrollY > 10);
    scrollTicking = false;
  }
  window.addEventListener('scroll', () => {
    if (!scrollTicking) { scrollTicking = true; requestAnimationFrame(updateScrollChrome); }
    requestScrollMotion();
    requestStatsSectionSpy();
  }, { passive: true });
  window.addEventListener('resize', () => {
    if (!scrollTicking) { scrollTicking = true; requestAnimationFrame(updateScrollChrome); }
    requestScrollMotion();
  });
  updateScrollChrome();

  function renderWatchlistInPlace() {
    if (state.view !== 'overview' || state.mode !== 'watchlist') return;
    const y = window.scrollY;
    renderWatchlist();
    scrollPageTo(y);
  }
  return {
    setWatchlistJob(job) {
      const prev = state.watchlistJob;
      state.watchlistJob = job ? { ...job } : null;
      if (state.view !== 'overview' || state.mode !== 'watchlist') return;
      const prevRunning = prev && prev.status === 'running';
      const nextRunning = state.watchlistJob && state.watchlistJob.status === 'running';
      if (!prevRunning || !nextRunning) {
        renderWatchlistInPlace();
        return;
      }
      const detail = $('[data-watchlist-job-detail]');
      if (detail) detail.textContent = watchlistJobDetailText(state.watchlistJob);
      const bar = $('[data-watchlist-job-bar]');
      if (bar) {
        const total = state.watchlistJob.total || 0;
        const percent = total > 0 ? Math.min(100, Math.max(0, ((state.watchlistJob.done || 0) / total) * 100)) : 0;
        bar.style.transform = `scaleX(${(percent / 100).toFixed(3)})`;
      }
    },
    applyWatchlistData(watchlistFilms, watchlistById, job) {
      if (Array.isArray(watchlistFilms)) D.watchlistFilms = watchlistFilms;
      if (watchlistById && typeof watchlistById === 'object') D.watchlistById = watchlistById;
      state.watchlistJob = job ? { ...job } : null;
      renderWatchlistInPlace();
    },
  };
}
