'use strict';

(function initSilvesterBingoApp() {
  const STORAGE_KEY_USER = 'silvester_bingo_username';
  const STORAGE_KEY_TOKENS = 'silvester_bingo_tokens';
  const STORAGE_KEY_HOST_PW = 'silvester_bingo_host_password';

  const state = {
    round: 1,
    gridSize: 5,
    freeCenter: true,
    requiredWords: 24,
    words: [],
    defaultWords: [],
    hostPlayerId: null,
    hostUsername: null,
    settingsProtected: false,
    leaderboard: [],
    player: null,
    permissions: {
      isHost: false,
      canEditWords: false
    },
    mobileTab: 'board',
    activeView: 'bingo',
    inspectedPlayer: null,
    editorWords: [],
    showsData: null,
    showsLoading: false,
    showsSort: 'views',
    showsGroupMode: 'region',
    showsRegionFilter: 'Alle',
    activeStream: null,
    autoTvEnabled: true,
    autoTvCurrentMode: null,
    lastReplayRotationAt: 0
  };

  let eventSource = null;
  let activePeek = null;
  let autoTvTimer = null;

  // Safe localStorage helpers (never crash in strict private-browsing modes)
  function storageGet(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  function storageSet(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {
      // ignore storage quota/privacy errors
    }
  }

  function storageRemove(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }

  // Token Storage per Player ID
  function loadTokens() {
    try {
      const raw = storageGet(STORAGE_KEY_TOKENS);
      const parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function savePlayerToken(playerId, token) {
    if (!playerId || !token) return;
    const map = loadTokens();
    map[playerId] = token;
    storageSet(STORAGE_KEY_TOKENS, JSON.stringify(map));
  }

  function getStoredTokenForUsername(username) {
    if (!username) return '';
    const key = String(username).trim().replace(/\s+/g, ' ').toLocaleLowerCase('de-DE');
    const map = loadTokens();
    return typeof map[key] === 'string' ? map[key] : '';
  }

  function getActiveToken() {
    if (state.player && state.player.id) {
      const map = loadTokens();
      return typeof map[state.player.id] === 'string' ? map[state.player.id] : '';
    }
    const savedName = storageGet(STORAGE_KEY_USER) || '';
    return getStoredTokenForUsername(savedName);
  }

  function getSavedHostPassword() {
    return storageGet(STORAGE_KEY_HOST_PW) || '';
  }

  // DOM References
  const el = {
    brandTitle: document.getElementById('brand-title'),
    roundBadge: document.getElementById('round-badge'),
    countdownLabel: document.getElementById('countdown-label'),
    countdownValue: document.getElementById('countdown-value'),
    btnToggleShows: document.getElementById('btn-toggle-shows'),
    showsToggleLabel: document.getElementById('shows-toggle-label'),
    btnOpenWords: document.getElementById('btn-open-words'),
    btnManageEditors: document.getElementById('btn-manage-editors'),
    btnToggleFireworks: document.getElementById('btn-toggle-fireworks'),
    fireworksText: document.getElementById('fireworks-text'),
    toastRegion: document.getElementById('toast-region'),

    joinSection: document.getElementById('join-section'),
    joinForm: document.getElementById('join-form'),
    usernameInput: document.getElementById('username-input'),
    joinError: document.getElementById('join-error'),
    joinWordSummary: document.getElementById('join-word-summary'),

    gameSection: document.getElementById('game-section'),
    playerAvatar: document.getElementById('player-avatar'),
    playerHeading: document.getElementById('player-heading'),
    statRole: document.getElementById('stat-role'),
    statChecked: document.getElementById('stat-checked'),
    statBingos: document.getElementById('stat-bingos'),
    liveStatus: document.getElementById('live-status'),
    btnShuffleMine: document.getElementById('btn-shuffle-mine'),
    btnCelebrate: document.getElementById('btn-celebrate'),
    bingoBanner: document.getElementById('bingo-banner'),
    bingoBannerTitle: document.getElementById('bingo-banner-title'),
    bingoBannerDesc: document.getElementById('bingo-banner-desc'),
    bingoHeader: document.getElementById('bingo-header'),
    bingoGrid: document.getElementById('bingo-grid'),
    lastTileFeedback: document.getElementById('last-tile-feedback'),
    leaderboardSubtitle: document.getElementById('leaderboard-subtitle'),
    leaderboardList: document.getElementById('leaderboard-list'),
    btnNewRound: document.getElementById('btn-new-round'),

    mobileNav: document.getElementById('mobile-nav'),
    navTabBoard: document.getElementById('nav-tab-board'),
    navTabLeaderboard: document.getElementById('nav-tab-leaderboard'),
    navTabShows: document.getElementById('nav-tab-shows'),
    navPlayerCount: document.getElementById('nav-player-count'),
    navOpenWords: document.getElementById('nav-open-words'),
    navManageEditors: document.getElementById('nav-manage-editors'),

    showsSection: document.getElementById('shows-section'),
    showsLivePill: document.getElementById('shows-live-pill'),
    showsSubtitle: document.getElementById('shows-subtitle'),
    btnStartAutoTv: document.getElementById('btn-start-auto-tv'),
    btnRefreshShows: document.getElementById('btn-refresh-shows'),
    btnShowsBack: document.getElementById('btn-shows-back'),
    showsSortSelect: document.getElementById('shows-sort-select'),
    showsGroupSelect: document.getElementById('shows-group-select'),
    showsRegionChips: document.getElementById('shows-region-chips'),
    showsPlayerCard: document.getElementById('shows-player-card'),
    autoTvModeBadge: document.getElementById('auto-tv-mode-badge'),
    autoTvNextLive: document.getElementById('auto-tv-next-live'),
    btnAutoTvToggle: document.getElementById('btn-auto-tv-toggle'),
    btnRandomReplay: document.getElementById('btn-random-replay'),
    showsPlayerTitle: document.getElementById('shows-player-title'),
    showsPlayerInfo: document.getElementById('shows-player-info'),
    showsPlayerYtLink: document.getElementById('shows-player-yt-link'),
    btnClosePlayer: document.getElementById('btn-close-player'),
    showsPlayerIframe: document.getElementById('shows-player-iframe'),
    showsLoading: document.getElementById('shows-loading'),
    showsError: document.getElementById('shows-error'),
    showsGroupsContainer: document.getElementById('shows-groups-container'),
    showsTopStreamsSection: document.getElementById('shows-top-streams-section'),
    showsTopStreamsCount: document.getElementById('shows-top-streams-count'),
    showsTopStreamsGrid: document.getElementById('shows-top-streams-grid'),

    wordsDialog: document.getElementById('words-dialog'),
    wordsForm: document.getElementById('words-form'),
    gridSizeSelect: document.getElementById('grid-size-select'),
    freeCenterCheckbox: document.getElementById('free-center-checkbox'),
    freeCenterHint: document.getElementById('free-center-hint'),
    quickWordInput: document.getElementById('quick-word-input'),
    btnQuickAdd: document.getElementById('btn-quick-add'),
    wordsCounter: document.getElementById('words-counter'),
    wordsTableWrap: document.getElementById('words-table-wrap'),
    wordsTableBody: document.getElementById('words-table-body'),
    wordsTableEmpty: document.getElementById('words-table-empty'),
    btnLoadDefaults: document.getElementById('btn-load-defaults'),
    btnClearWords: document.getElementById('btn-clear-words'),
    btnExportWords: document.getElementById('btn-export-words'),
    btnImportWords: document.getElementById('btn-import-words'),
    importFileInput: document.getElementById('import-file-input'),
    resetRoundCheckbox: document.getElementById('reset-round-checkbox'),
    adminPasswordGroup: document.getElementById('admin-password-group'),
    adminPasswordInput: document.getElementById('admin-password-input'),
    wordsError: document.getElementById('words-error'),

    inspectDialog: document.getElementById('inspect-dialog'),
    inspectTitle: document.getElementById('inspect-dialog-title'),
    inspectMeta: document.getElementById('inspect-dialog-meta'),
    inspectGrid: document.getElementById('inspect-grid'),
    btnToggleInspectedEditor: document.getElementById('btn-toggle-inspected-editor'),
    btnDeleteInspected: document.getElementById('btn-delete-inspected'),

    editorsDialog: document.getElementById('editors-dialog'),
    editorsList: document.getElementById('editors-list'),
    editorsEmpty: document.getElementById('editors-empty'),

    confirmDialog: document.getElementById('confirm-dialog'),
    confirmTitle: document.getElementById('confirm-dialog-title'),
    confirmMessage: document.getElementById('confirm-dialog-message'),
    confirmAdminGroup: document.getElementById('confirm-admin-group'),
    confirmAdminPassword: document.getElementById('confirm-admin-password'),
    confirmOk: document.getElementById('confirm-dialog-ok'),

    tilePeekLayer: document.getElementById('tile-peek-layer'),
    tilePeekCard: document.getElementById('tile-peek-card'),
    tilePeekStamp: document.getElementById('tile-peek-stamp'),
    tilePeekText: document.getElementById('tile-peek-text'),
    tilePeekStatus: document.getElementById('tile-peek-status'),

    hostLoginDialog: document.getElementById('host-login-dialog'),
    hostLoginForm: document.getElementById('host-login-form'),
    hostLoginUnlockView: document.getElementById('host-login-unlock-view'),
    hostLoginActiveView: document.getElementById('host-login-active-view'),
    hostLoginPassword: document.getElementById('host-login-password'),
    hostLoginError: document.getElementById('host-login-error'),
    btnHostLogout: document.getElementById('btn-host-logout')
  };

  // Fallback for light-dismiss on browsers lacking HTMLDialogElement.closedBy
  function setupDialogLightDismissFallback() {
    if ('closedBy' in HTMLDialogElement.prototype) return;
    const outside = (e, dialog) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
      let pressedOutside = false;
      dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e, dialog);
      });
      dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e, dialog)) dialog.close();
      });
    }
  }

  // API Helper (automatically attaches X-Player-Token and verified X-Admin-Password)
  async function api(path, options = {}, explicitToken = null) {
    const relativePath = path.startsWith('/') ? path.slice(1) : path;
    const token = explicitToken !== null ? explicitToken : getActiveToken();
    const hostPassword = getSavedHostPassword();
    const headers = {
      'Content-Type': 'application/json',
      ...(options.headers || {})
    };
    if (token) {
      headers['X-Player-Token'] = token;
    }
    if (hostPassword && !headers['X-Admin-Password']) {
      headers['X-Admin-Password'] = hostPassword;
    }

    const res = await fetch(relativePath, {
      ...options,
      headers
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Fehler (${res.status})`);
    }
    return data;
  }

  // Toast helper
  function showToast(message, variant = 'default') {
    const toast = document.createElement('div');
    toast.className = variant === 'bingo' ? 'toast toast-bingo' : 'toast';
    toast.textContent = message;
    el.toastRegion.appendChild(toast);

    window.setTimeout(() => {
      toast.remove();
    }, variant === 'bingo' ? 6000 : 3800);
  }

  // Countdown to next New Year
  function updateCountdown() {
    const now = new Date();
    const isNewYearDay = now.getMonth() === 0 && now.getDate() === 1;

    if (isNewYearDay) {
      el.countdownLabel.textContent = `Neujahr ${now.getFullYear()}`;
      el.countdownValue.textContent = `🎆 Frohes ${now.getFullYear()}! 🥂`;
      return;
    }

    const targetYear = now.getFullYear() + 1;
    const target = new Date(targetYear, 0, 1, 0, 0, 0, 0);
    const diff = Math.max(0, target.getTime() - now.getTime());

    const totalSeconds = Math.floor(diff / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    const pad = (n) => String(n).padStart(2, '0');
    el.countdownLabel.textContent = `Countdown bis ${targetYear}`;
    el.countdownValue.textContent = days > 0
      ? `${days}T ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
      : `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  }

  function parseTextareaWords(text) {
    const seen = new Set();
    const words = [];
    for (const line of text.split(/\r?\n/)) {
      const cleaned = line.trim().replace(/\s+/g, ' ');
      if (!cleaned) continue;
      const key = cleaned.toLocaleLowerCase('de-DE');
      if (seen.has(key)) continue;
      seen.add(key);
      words.push(cleaned);
    }
    return words;
  }

  function getRequiredForConfig(gridSize, freeCenter) {
    const total = gridSize * gridSize;
    const hasFree = freeCenter && gridSize % 2 === 1;
    return hasFree ? total - 1 : total;
  }

  // Smart German Syllable Hyphenation (works for default AND arbitrary custom words)
  const GERMAN_VOWELS = 'aeiouyäöü';
  const isGermanVowel = (ch) => GERMAN_VOWELS.includes(ch);
  const GERMAN_COMPOUND_PARTS = [
    'überraschenden', 'überraschungs', 'stockbesoffen', 'glücksbringer',
    'mitternachts', 'überraschung', 'mitternacht', 'schornstein', 'pfannkuchen',
    'wunderkerze', 'wachsgießen', 'gruppenfoto', 'glasflasche', 'belangloses',
    'ausversehen', 'verwechselt', 'verschüttet', 'verschwinden', 'mitzusingen',
    'rechtzeitig', 'lebenskrise', 'champagner', 'bleigießen', 'glückskeks',
    'sektkorken', 'accessoire', 'eigentlich', 'diskutiert', 'geschichte',
    'silvester', 'kleidungs', 'countdown', 'feuerwerk', 'pfännchen',
    'plötzlich', 'betrunken', 'frühstück', 'abschuss', 'raclette',
    'zusammen', 'einander', 'komplett', 'trichter', 'toilette',
    'verlässt', 'kleckert', 'zerstört', 'vergisst', 'verliert',
    'verpasst', 'besoffen', 'konfetti', 'vorsätze', 'nachbarn',
    'alkohol', 'komischen', 'mischen', 'erzählt', 'wünscht',
    'getränk', 'minuten', 'konzert', 'raketen', 'freunde', 'familie',
    'belang', 'glücks', 'lebens', 'gruppen', 'wunder', 'schuss',
    'zimmer', 'spruch', 'flasche', 'kuchen', 'gießen', 'korken',
    'bringer', 'stunde', 'minute', 'balkon', 'garten', 'morgen',
    'wasser', 'rakete', 'böller', 'besuch', 'pfann', 'feuer',
    'wachs', 'stock', 'rampe', 'stück', 'krise', 'kerze',
    'nacht', 'party', 'musik', 'tisch', 'abend', 'bowle',
    'früh', 'werk', 'foto', 'kuss', 'keks'
  ];
  const GERMAN_ONSET_2 = new Set([
    'ch', 'ck', 'ph', 'th', 'qu', 'st', 'sp', 'pf', 'tz',
    'tr', 'dr', 'br', 'pr', 'kr', 'gr', 'fr', 'bl', 'pl', 'kl', 'gl', 'fl'
  ]);
  const GERMAN_CODA_LEFT = new Set(['ng', 'nk', 'ch', 'ck', 'pf', 'tz', 'ts', 'gs', 'ns', 'ds', 'ks', 'fs']);
  const GERMAN_DIPHTHONGS = new Set(['ie', 'ei', 'eu', 'äu', 'au', 'ai', 'oi', 'aa', 'ee', 'oo']);

  function isBadGermanCut(lower, pos) {
    const pair = lower.slice(pos - 1, pos + 1);
    if (pair === 'ch' || pair === 'ck' || pair === 'ph' || pair === 'th' || pair === 'qu') return true;
    if (lower.slice(pos - 1, pos + 2) === 'sch' || lower.slice(pos - 2, pos + 1) === 'sch') return true;
    return false;
  }

  function hyphenateGermanWord(word) {
    const match = word.match(/^([^A-Za-zÄÖÜäöüß]*)([A-Za-zÄÖÜäöüß]+)([^A-Za-zÄÖÜäöüß]*)$/);
    if (!match) return word;
    const [, lead, core, trail] = match;
    if (core.length < 7) return word;

    const lower = core.toLowerCase();
    const chosen = [];
    const canAdd = (pos) => {
      if (pos < 3 || core.length - pos < 3) return false;
      if (isBadGermanCut(lower, pos)) return false;
      return chosen.every((p) => Math.abs(p - pos) >= 3);
    };

    // 1. Compound & morpheme boundaries (longest parts first so Fugen-s stays on left!)
    for (const part of GERMAN_COMPOUND_PARTS) {
      let idx = lower.indexOf(part);
      while (idx !== -1) {
        if (canAdd(idx)) chosen.push(idx);
        const end = idx + part.length;
        if (canAdd(end)) chosen.push(end);
        idx = lower.indexOf(part, idx + 1);
      }
    }

    // 2. General German V-C*-V syllable rules for arbitrary custom words
    let i = 0;
    while (i < lower.length) {
      if (!isGermanVowel(lower[i])) {
        i += 1;
        continue;
      }
      let vEnd = i + 1;
      while (vEnd < lower.length && isGermanVowel(lower[vEnd]) && GERMAN_DIPHTHONGS.has(lower.slice(vEnd - 1, vEnd + 1))) {
        vEnd += 1;
      }
      const cStart = vEnd;
      let cEnd = cStart;
      while (cEnd < lower.length && !isGermanVowel(lower[cEnd])) {
        cEnd += 1;
      }
      if (cEnd < lower.length && cEnd > cStart) {
        const cluster = lower.slice(cStart, cEnd);
        const cLen = cluster.length;
        let splitAt = -1;
        if (cLen === 1) {
          splitAt = cStart;
        } else if (cLen === 2) {
          splitAt = (cluster === 'ch' || cluster === 'ck' || cluster === 'ph' || cluster === 'th' || cluster === 'qu')
            ? cStart
            : cStart + 1;
        } else {
          const first2 = cluster.slice(0, 2);
          const last3 = cluster.slice(-3);
          const last2 = cluster.slice(-2);
          if (first2[0] === first2[1] || GERMAN_CODA_LEFT.has(first2)) {
            splitAt = cStart + 2;
            if (splitAt < cEnd && cluster[2] === 's' && cEnd - splitAt >= 2) {
              splitAt += 1;
            }
          } else if (last3 === 'sch' && cEnd - 3 > cStart) {
            splitAt = cEnd - 3;
          } else if (GERMAN_ONSET_2.has(last2) && cEnd - 2 > cStart) {
            splitAt = cEnd - 2;
          } else {
            splitAt = cEnd - 1;
          }
        }
        if (canAdd(splitAt)) chosen.push(splitAt);
      }
      i = cEnd;
    }

    if (chosen.length === 0) return word;
    chosen.sort((a, b) => a - b);

    let out = '';
    let prev = 0;
    for (const pos of chosen) {
      out += core.slice(prev, pos) + '\u00AD';
      prev = pos;
    }
    out += core.slice(prev);
    return lead + out + trail;
  }

  function hyphenateGermanText(text) {
    return String(text || '')
      .split(/(\s+|-|\/)/)
      .map((token) => {
        if (token === '/') return '/\u200B';
        if (!token || /^[\s-]+$/.test(token)) return token;
        return hyphenateGermanWord(token);
      })
      .join('');
  }

  function fitBoardCellFonts(gridEl) {
    if (!gridEl) return;
    const cells = gridEl.querySelectorAll('.bingo-cell');
    for (const btn of cells) {
      const textSpan = btn.querySelector('.bingo-cell-text');
      if (!textSpan) continue;
      textSpan.style.fontSize = '';
      const maxWidth = btn.clientWidth - 4;
      if (maxWidth <= 0) continue;
      if (textSpan.scrollWidth <= maxWidth) continue;

      let sizePx = parseFloat(window.getComputedStyle(textSpan).fontSize) || 11;
      const minPx = 8;
      while (textSpan.scrollWidth > maxWidth && sizePx > minPx) {
        sizePx -= 0.5;
        textSpan.style.fontSize = `${sizePx}px`;
      }
    }
  }

  // Render Helpers
  function syncFireworksButton() {
    const running = window.SilvesterFireworks ? window.SilvesterFireworks.isRunning() : false;
    el.fireworksText.textContent = running ? 'Feuerwerk aus' : 'Feuerwerk an';
    el.btnToggleFireworks.title = running ? 'Feuerwerk pausieren' : 'Feuerwerk starten';
  }

  function hideTilePeek() {
    if (!activePeek) return;
    const { sourceBtn, startDx, startDy, startScale } = activePeek;
    activePeek = null;

    if (sourceBtn) {
      sourceBtn.classList.remove('is-peek-source', 'is-pressing');
    }

    el.tilePeekLayer.classList.remove('is-visible');
    el.tilePeekCard.style.transform = `translate3d(${startDx}px, ${startDy}px, 0) scale(${startScale})`;

    window.setTimeout(() => {
      if (activePeek) return;
      if (typeof el.tilePeekLayer.hidePopover === 'function') {
        try {
          if (el.tilePeekLayer.matches(':popover-open')) {
            el.tilePeekLayer.hidePopover();
          }
        } catch {
          // ignore
        }
      }
      el.tilePeekLayer.classList.remove('is-open');
    }, 170);
  }

  function showTilePeek({ sourceBtn, gridEl, cell, winning, pointerType }) {
    if (!el.tilePeekLayer || !sourceBtn || !cell) return;

    const tileRect = sourceBtn.getBoundingClientRect();
    const gridRect = gridEl.getBoundingClientRect();
    const vv = window.visualViewport;
    const vpLeft = vv ? vv.offsetLeft : 0;
    const vpTop = vv ? vv.offsetTop : 0;
    const vpWidth = Math.min(
      document.documentElement.clientWidth || window.innerWidth,
      vv ? vv.width : window.innerWidth
    );
    const vpHeight = Math.min(
      document.documentElement.clientHeight || window.innerHeight,
      vv ? vv.height : window.innerHeight
    );
    const margin = 16;

    // Configure card appearance & content to match the pressed tile
    el.tilePeekCard.className = 'tile-peek-card';
    if (cell.checked) el.tilePeekCard.classList.add('is-checked');
    if (cell.free) el.tilePeekCard.classList.add('is-free');
    if (winning) el.tilePeekCard.classList.add('is-winning');

    el.tilePeekText.textContent = hyphenateGermanText(cell.text);
    el.tilePeekStamp.textContent = winning ? '🏆' : '✨';
    el.tilePeekStamp.hidden = !cell.checked || cell.free;

    if (cell.free) {
      el.tilePeekStatus.textContent = '🥂 Freifeld';
    } else if (winning) {
      el.tilePeekStatus.textContent = '🏆 Teil eines BINGOs!';
    } else if (cell.checked) {
      el.tilePeekStatus.textContent = '✨ Abgehakt';
    } else {
      el.tilePeekStatus.textContent = 'Noch offen';
    }

    // Size the floating zoomed card strictly within the visible viewport
    const maxCardWidth = Math.max(180, vpWidth - margin * 2);
    const preferredWidth = Math.min(
      Math.max(tileRect.width * 2.85, 240),
      Math.min(gridRect.width - 8, maxCardWidth),
      330
    );
    const targetWidth = Math.round(Math.min(preferredWidth, maxCardWidth));

    // Reset position & transform before measuring so previous peeks never distort size
    el.tilePeekCard.style.transition = 'none';
    el.tilePeekCard.style.left = '0px';
    el.tilePeekCard.style.top = '0px';
    el.tilePeekCard.style.transform = 'none';
    el.tilePeekCard.style.width = `${targetWidth}px`;
    el.tilePeekCard.style.maxWidth = `${maxCardWidth}px`;
    el.tilePeekCard.style.minHeight = `${Math.round(Math.min(targetWidth * 0.62, 190))}px`;
    el.tilePeekCard.style.maxHeight = `${Math.max(140, Math.round(vpHeight - margin * 2))}px`;

    // Show layer in Top Layer so it floats cleanly above all tiles & open dialogs
    if (typeof el.tilePeekLayer.showPopover === 'function') {
      try {
        if (!el.tilePeekLayer.matches(':popover-open')) {
          el.tilePeekLayer.showPopover();
        }
      } catch {
        el.tilePeekLayer.classList.add('is-open');
      }
    } else {
      el.tilePeekLayer.classList.add('is-open');
    }

    // Measure actual card dimensions at (0, 0)
    const cardRect = el.tilePeekCard.getBoundingClientRect();
    const cardWidth = Math.min(cardRect.width || targetWidth, maxCardWidth);
    const cardHeight = Math.min(cardRect.height || Math.round(targetWidth * 0.68), vpHeight - margin * 2);

    const tileCenterX = tileRect.left + tileRect.width / 2;
    const tileCenterY = tileRect.top + tileRect.height / 2;

    // Horizontally: center nicely on narrow mobile screens, or follow tile on wide screens,
    // ALWAYS clamped strictly inside [vpLeft + margin, vpLeft + vpWidth - cardWidth - margin]
    const minLeft = vpLeft + margin;
    const maxLeft = Math.max(minLeft, vpLeft + vpWidth - cardWidth - margin);
    const desiredLeft = vpWidth <= 560
      ? vpLeft + (vpWidth - cardWidth) / 2
      : tileCenterX - cardWidth / 2;
    const targetLeft = Math.round(Math.max(minLeft, Math.min(desiredLeft, maxLeft)));

    // Vertically: always stay comfortably near the vertical center of the screen,
    // while nudging gently clear of the finger on touch devices (never jumping up over the header)
    const minTop = vpTop + margin;
    const maxTop = Math.max(minTop, vpTop + vpHeight - cardHeight - margin);
    const centerTop = vpTop + (vpHeight - cardHeight) / 2;
    let desiredTop = centerTop;

    if (pointerType === 'touch') {
      const vpMidY = vpTop + vpHeight * 0.48;
      if (tileCenterY < vpMidY) {
        // Upper rows: sit cleanly centered / gently below the finger
        desiredTop = Math.max(centerTop, Math.min(tileRect.bottom + 14, centerTop + 72));
      } else {
        // Lower rows: sit cleanly centered / gently above the finger
        const minMidBand = vpTop + vpHeight * 0.24;
        desiredTop = Math.min(centerTop, Math.max(tileRect.top - cardHeight - 14, minMidBand));
      }
    }
    const targetTop = Math.round(Math.max(minTop, Math.min(desiredTop, maxTop)));

    el.tilePeekCard.style.left = `${targetLeft}px`;
    el.tilePeekCard.style.top = `${targetTop}px`;

    // FLIP start transform from the exact source tile center & scale
    const targetCenterX = targetLeft + cardWidth / 2;
    const targetCenterY = targetTop + cardHeight / 2;
    const startDx = Math.round(tileCenterX - targetCenterX);
    const startDy = Math.round(tileCenterY - targetCenterY);
    const startScale = Number(Math.max(0.25, Math.min(tileRect.width / cardWidth, 0.75)).toFixed(3));

    sourceBtn.classList.add('is-peek-source');
    activePeek = { sourceBtn, startDx, startDy, startScale };

    // Apply starting transform, force reflow, then animate to full enlarged size
    el.tilePeekLayer.classList.remove('is-visible');
    el.tilePeekCard.style.transform = `translate3d(${startDx}px, ${startDy}px, 0) scale(${startScale})`;
    void el.tilePeekCard.offsetWidth;
    el.tilePeekCard.style.transition = '';

    window.requestAnimationFrame(() => {
      if (!activePeek || activePeek.sourceBtn !== sourceBtn) return;
      el.tilePeekLayer.classList.add('is-visible');
      el.tilePeekCard.style.transform = 'translate3d(0, 0, 0) scale(1)';
    });
  }

  function renderBoard(gridEl, cells, gridSize, winningCells, interactive) {
    gridEl.style.setProperty('--grid-size', String(gridSize));
    gridEl.dataset.size = String(gridSize);
    gridEl.innerHTML = '';

    const winningSet = new Set(winningCells || []);

    cells.forEach((cell, idx) => {
      const isWinning = winningSet.has(idx);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bingo-cell';
      if (cell.checked) btn.classList.add('is-checked');
      if (cell.free) btn.classList.add('is-free');
      if (isWinning) btn.classList.add('is-winning');

      btn.setAttribute('aria-pressed', String(Boolean(cell.checked)));
      btn.title = cell.text;

      const textSpan = document.createElement('span');
      textSpan.className = 'bingo-cell-text';
      textSpan.textContent = cell.free ? cell.text : hyphenateGermanText(cell.text);

      const stampSpan = document.createElement('span');
      stampSpan.className = 'bingo-cell-stamp';
      stampSpan.setAttribute('aria-hidden', 'true');
      stampSpan.textContent = isWinning ? '🏆' : '✨';

      btn.appendChild(textSpan);
      if (!cell.free) {
        btn.appendChild(stampSpan);
      }

      btn.addEventListener('contextmenu', (e) => e.preventDefault());

      let pressTimer = null;
      let peekTriggered = false;
      let startX = 0;
      let startY = 0;

      const cancelPendingPress = () => {
        if (pressTimer !== null) {
          window.clearTimeout(pressTimer);
          pressTimer = null;
        }
        btn.classList.remove('is-pressing');
      };

      const finishInteraction = () => {
        cancelPendingPress();
        if (activePeek && activePeek.sourceBtn === btn) {
          hideTilePeek();
        }
      };

      btn.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        peekTriggered = false;
        startX = e.clientX;
        startY = e.clientY;
        btn.classList.add('is-pressing');

        const delayMs = interactive ? 220 : 120;
        const pType = e.pointerType;

        pressTimer = window.setTimeout(() => {
          pressTimer = null;
          peekTriggered = true;
          btn.classList.remove('is-pressing');
          if (typeof navigator.vibrate === 'function') {
            navigator.vibrate(15);
          }
          showTilePeek({ sourceBtn: btn, gridEl, cell, winning: isWinning, pointerType: pType });
        }, delayMs);
      });

      btn.addEventListener('pointermove', (e) => {
        if (pressTimer === null) return;
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 14) {
          cancelPendingPress();
        }
      });

      btn.addEventListener('pointerup', finishInteraction);
      btn.addEventListener('pointercancel', finishInteraction);
      btn.addEventListener('pointerleave', () => {
        if (!peekTriggered) cancelPendingPress();
      });

      btn.addEventListener('click', (e) => {
        if (peekTriggered) {
          peekTriggered = false;
          e.preventDefault();
          return;
        }
        if (interactive && !cell.free) {
          handleToggleCell(idx);
        }
      });

      gridEl.appendChild(btn);
    });

    window.requestAnimationFrame(() => fitBoardCellFonts(gridEl));
  }

  function renderBingoHeader() {
    el.bingoHeader.style.setProperty('--grid-size', String(state.gridSize));
    el.bingoHeader.dataset.size = String(state.gridSize);
    el.bingoHeader.innerHTML = '';
    const letters = state.gridSize === 5
      ? ['B', 'I', 'N', 'G', 'O']
      : state.gridSize === 4
        ? ['✨', '2', '7', '✨']
        : ['✨', '🥂', '✨'];

    for (const ch of letters) {
      const span = document.createElement('span');
      span.className = 'bingo-header-letter';
      span.textContent = ch;
      el.bingoHeader.appendChild(span);
    }
  }

  function renderLeaderboard() {
    const count = state.leaderboard.length;
    el.leaderboardSubtitle.textContent = count === 1
      ? '1 Spieler dabei'
      : `${count} Spieler dabei`;
    if (el.navPlayerCount) {
      el.navPlayerCount.textContent = String(count);
    }

    el.leaderboardList.innerHTML = '';

    if (count === 0) {
      const empty = document.createElement('li');
      empty.className = 'muted-sm';
      empty.textContent = 'Noch keine Spieler angemeldet.';
      el.leaderboardList.appendChild(empty);
      return;
    }

    state.leaderboard.forEach((entry, index) => {
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'leaderboard-item-btn';
      if (state.player && state.player.id === entry.id) {
        btn.classList.add('is-me');
      }

      const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`;
      const pct = entry.totalCells > 0 ? Math.round((entry.checkedCount / entry.totalCells) * 100) : 0;

      const topRow = document.createElement('div');
      topRow.className = 'leaderboard-row-top';

      const nameWrap = document.createElement('div');
      nameWrap.className = 'leaderboard-name-wrap';

      const rankEl = document.createElement('span');
      rankEl.className = 'leaderboard-rank';
      rankEl.textContent = medal;

      const nameEl = document.createElement('span');
      nameEl.className = 'leaderboard-name';
      nameEl.textContent = state.player && state.player.id === entry.id
        ? `${entry.username} (Du)`
        : entry.username;

      nameWrap.append(rankEl, nameEl);

      if (!entry.isHost && entry.canEditWords) {
        const editTag = document.createElement('span');
        editTag.className = 'role-tag';
        editTag.title = 'Darf Wörter bearbeiten';
        editTag.textContent = '✏️';
        nameWrap.appendChild(editTag);
      }

      const badge = document.createElement('span');
      badge.className = entry.hasBingo
        ? 'leaderboard-badge badge-bingo'
        : 'leaderboard-badge badge-count';
      badge.textContent = entry.fullHouse
        ? '👑 FULL HOUSE'
        : entry.hasBingo
          ? `🏆 ${entry.bingoCount}× BINGO`
          : `${entry.checkedCount}/${entry.totalCells}`;

      topRow.append(nameWrap, badge);

      const track = document.createElement('div');
      track.className = 'progress-track';
      const fill = document.createElement('div');
      fill.className = entry.hasBingo ? 'progress-fill has-bingo' : 'progress-fill';
      fill.style.inlineSize = `${pct}%`;
      track.appendChild(fill);

      btn.append(topRow, track);
      btn.addEventListener('click', () => openInspectDialog(entry.id));

      li.appendChild(btn);
      el.leaderboardList.appendChild(li);
    });
  }

  function renderEditorsList() {
    const others = state.leaderboard.filter((p) => {
      if (state.settingsProtected) {
        return !state.player || p.id !== state.player.id;
      }
      return !p.isHost;
    });
    el.editorsList.innerHTML = '';

    if (others.length === 0) {
      el.editorsEmpty.classList.remove('hidden');
      return;
    }

    el.editorsEmpty.classList.add('hidden');
    for (const p of others) {
      const li = document.createElement('li');
      li.className = 'editor-row';

      const info = document.createElement('div');
      info.className = 'editor-row-info';

      const name = document.createElement('span');
      name.className = 'editor-row-name';
      name.textContent = p.username;

      const status = document.createElement('span');
      status.className = p.canEditWords ? 'editor-row-status is-unlocked' : 'editor-row-status';
      status.textContent = p.canEditWords
        ? '✏️ Freigeschaltet zum Wörter-Bearbeiten'
        : '🔒 Nur spielen (keine Wort-Bearbeitung)';

      info.append(name, status);

      const toggleBtn = document.createElement('button');
      toggleBtn.type = 'button';
      toggleBtn.className = p.canEditWords ? 'btn btn-danger-ghost btn-xs' : 'btn btn-gold btn-xs';
      toggleBtn.textContent = p.canEditWords ? '🔒 Sperren' : '🔓 Freischalten';
      toggleBtn.addEventListener('click', () => handleSetPlayerEditor(p.id, !p.canEditWords));

      li.append(info, toggleBtn);
      el.editorsList.appendChild(li);
    }
  }

  function syncMobileNavActive() {
    const isShows = state.activeView === 'shows';
    const isBoard = !isShows && state.mobileTab === 'board';
    const isLeaderboard = !isShows && state.mobileTab === 'leaderboard';

    el.navTabBoard.classList.toggle('is-active', isBoard);
    el.navTabLeaderboard.classList.toggle('is-active', isLeaderboard);
    el.navTabShows.classList.toggle('is-active', isShows);

    el.navTabBoard.removeAttribute('aria-current');
    el.navTabLeaderboard.removeAttribute('aria-current');
    el.navTabShows.removeAttribute('aria-current');
    if (isBoard) el.navTabBoard.setAttribute('aria-current', 'page');
    else if (isLeaderboard) el.navTabLeaderboard.setAttribute('aria-current', 'page');
    else if (isShows) el.navTabShows.setAttribute('aria-current', 'page');
  }

  function setMobileTab(tab) {
    if (tab === 'shows') {
      setActiveView('shows');
      return;
    }
    state.mobileTab = tab === 'leaderboard' ? 'leaderboard' : 'board';
    el.gameSection.dataset.mobileTab = state.mobileTab;
    setActiveView('bingo');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function setActiveView(view) {
    state.activeView = view === 'shows' ? 'shows' : 'bingo';
    const isShows = state.activeView === 'shows';

    el.showsToggleLabel.textContent = isShows ? 'Zum Bingo' : 'Welt-Shows';
    syncMobileNavActive();
    renderViewVisibility();

    if (isShows) {
      startAutoTvMonitor();
      if (!state.showsData && !state.showsLoading) {
        loadShows(false);
      } else if (state.showsData && state.autoTvEnabled && !state.activeStream) {
        runAutoTvDirector({ allowSwitchReplay: true });
      }
    } else {
      stopAutoTvMonitor();
    }
  }

  function renderViewVisibility() {
    const isShows = state.activeView === 'shows';
    el.showsSection.classList.toggle('hidden', !isShows);

    if (isShows) {
      el.joinSection.classList.add('hidden');
      el.gameSection.classList.add('hidden');
      if (state.player) {
        el.mobileNav.classList.remove('hidden');
        document.body.classList.add('has-mobile-nav');
      } else {
        el.mobileNav.classList.add('hidden');
        document.body.classList.remove('has-mobile-nav');
      }
      return;
    }

    if (!state.player) {
      el.joinSection.classList.remove('hidden');
      el.gameSection.classList.add('hidden');
      el.mobileNav.classList.add('hidden');
      document.body.classList.remove('has-mobile-nav');
    } else {
      el.joinSection.classList.add('hidden');
      el.gameSection.classList.remove('hidden');
      el.mobileNav.classList.remove('hidden');
      document.body.classList.add('has-mobile-nav');
    }
  }

  // Global NYE Shows Player & Auto-TV Director
  function syncAutoTvBar() {
    const autoTv = state.showsData && state.showsData.autoTv;
    el.btnAutoTvToggle.textContent = state.autoTvEnabled ? '📺 Auto-TV: AN' : '📺 Auto-TV: AUS';
    el.btnAutoTvToggle.setAttribute('aria-pressed', String(state.autoTvEnabled));
    el.btnAutoTvToggle.className = state.autoTvEnabled ? 'btn btn-gold btn-xs' : 'btn btn-ghost btn-xs';

    if (state.autoTvEnabled && state.autoTvCurrentMode === 'live_midnight') {
      el.autoTvModeBadge.className = 'pill pill-rose';
      el.autoTvModeBadge.textContent = '🔴 LIVE-MITTERNACHT';
    } else if (state.autoTvEnabled && state.autoTvCurrentMode === 'replay_random') {
      const year = (state.showsData && state.showsData.targetYear) || new Date().getFullYear();
      el.autoTvModeBadge.className = 'pill pill-gold';
      el.autoTvModeBadge.textContent = `🎲 Zufalls-Show ${year} (lief heute schon)`;
    } else {
      el.autoTvModeBadge.className = 'pill pill-subtle';
      el.autoTvModeBadge.textContent = '🎬 Manuelle Auswahl';
    }

    if (autoTv && autoTv.mode === 'live_midnight' && autoTv.activeMidnightCities && autoTv.activeMidnightCities.length > 0) {
      el.autoTvNextLive.textContent = `Gerade Mitternacht: ${autoTv.activeMidnightCities.join(', ')}`;
    } else if (autoTv && autoTv.nextLiveCity) {
      el.autoTvNextLive.textContent = `Nächstes Live: ${autoTv.nextLiveCity.flag} ${autoTv.nextLiveCity.city} (${autoTv.nextLiveCity.statusLabel})`;
    } else {
      el.autoTvNextLive.textContent = '';
    }
  }

  function pickRandomReplay(replays) {
    if (!Array.isArray(replays) || replays.length === 0) return null;
    const currentId = state.activeStream ? state.activeStream.videoId : null;
    const candidates = replays.length > 1
      ? replays.filter((r) => r.videoId !== currentId)
      : replays;
    const idx = Math.floor(Math.random() * candidates.length);
    return candidates[idx] || replays[0];
  }

  function playRandomReplayFromYear() {
    const autoTv = state.showsData && state.showsData.autoTv;
    if (!autoTv || !autoTv.replaysThisYear || autoTv.replaysThisYear.length === 0) {
      showToast('Aktuell noch keine Aufzeichnungen gefunden.');
      return;
    }
    const chosen = pickRandomReplay(autoTv.replaysThisYear);
    if (!chosen) return;
    state.autoTvCurrentMode = 'replay_random';
    state.lastReplayRotationAt = Date.now();
    openShowsPlayer({
      title: `${chosen.flag || '🎆'} ${chosen.city} — ${chosen.venue || 'Silvester-Feuerwerk'}`,
      subtitle: chosen.scaleInfo || chosen.title,
      stream: chosen,
      alternates: autoTv.replaysThisYear.slice(0, 6),
      manualSelection: false,
      scrollToPlayer: false
    });
    syncAutoTvBar();
  }

  function runAutoTvDirector({ allowSwitchReplay = false, notifyLiveSwitch = false } = {}) {
    if (!state.autoTvEnabled || !state.showsData || !state.showsData.autoTv) {
      syncAutoTvBar();
      return;
    }

    const autoTv = state.showsData.autoTv;

    // 1. Live midnight fireworks happening RIGHT NOW -> prioritize immediately!
    if (autoTv.mode === 'live_midnight' && autoTv.liveNow && autoTv.liveNow.length > 0) {
      const topLive = autoTv.liveNow[0];
      const alreadyPlayingLiveNow =
        state.autoTvCurrentMode === 'live_midnight' &&
        state.activeStream &&
        autoTv.liveNow.some((s) => s.videoId === state.activeStream.videoId);

      if (!alreadyPlayingLiveNow) {
        state.autoTvCurrentMode = 'live_midnight';
        openShowsPlayer({
          title: `${topLive.flag || '🎆'} ${topLive.city} — LIVE-MITTERNACHT`,
          subtitle: topLive.venue || topLive.scaleInfo,
          stream: topLive,
          alternates: autoTv.liveNow,
          manualSelection: false,
          scrollToPlayer: false
        });
        if (notifyLiveSwitch) {
          showToast(`🎆 LIVE-FEUERWERK: ${topLive.flag} ${topLive.city} startet jetzt!`, 'bingo');
        }
      }
      syncAutoTvBar();
      return;
    }

    // 2. No midnight fireworks live right now -> play a random show from this year!
    const REPLAY_ROTATE_MS = 8 * 60 * 1000;
    const needsReplay =
      allowSwitchReplay ||
      !state.activeStream ||
      state.autoTvCurrentMode !== 'replay_random' ||
      (Date.now() - state.lastReplayRotationAt >= REPLAY_ROTATE_MS);

    if (needsReplay && autoTv.replaysThisYear && autoTv.replaysThisYear.length > 0) {
      playRandomReplayFromYear();
    } else {
      syncAutoTvBar();
    }
  }

  function startAutoTvMonitor() {
    if (autoTvTimer) return;
    autoTvTimer = window.setInterval(() => {
      if (state.activeView !== 'shows') return;
      loadShows(false, { silent: true });
    }, 45000);
  }

  function stopAutoTvMonitor() {
    if (autoTvTimer) {
      window.clearInterval(autoTvTimer);
      autoTvTimer = null;
    }
  }

  function closeShowsPlayer() {
    state.activeStream = null;
    state.autoTvEnabled = false;
    state.autoTvCurrentMode = null;
    el.showsPlayerIframe.src = 'about:blank';
    el.showsPlayerCard.classList.add('hidden');
  }

  function openShowsPlayer({
    title,
    subtitle,
    stream,
    manualSelection = true,
    scrollToPlayer = true
  }) {
    if (!stream || !stream.embedUrl) return;
    if (manualSelection) {
      state.autoTvEnabled = false;
      state.autoTvCurrentMode = null;
    }
    state.activeStream = stream;
    el.showsPlayerTitle.textContent = title;
    el.showsPlayerInfo.textContent = [subtitle, stream.channel, stream.viewsLabel]
      .filter(Boolean)
      .join(' · ');
    el.showsPlayerYtLink.href = stream.watchUrl;
    el.showsPlayerIframe.src = stream.embedUrl;

    syncAutoTvBar();
    el.showsPlayerCard.classList.remove('hidden');
    if (scrollToPlayer) {
      el.showsPlayerCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function sortShowsList(shows) {
    const arr = shows.slice();
    if (state.showsSort === 'scale') {
      arr.sort((a, b) => (b.scaleScore - a.scaleScore) || (b.topViews - a.topViews));
    } else if (state.showsSort === 'midnight') {
      const rankMidnight = (s) => {
        const m = s.midnight;
        if (!m) return 999999999;
        if (m.status === 'now') return -1000000;
        if (m.status === 'upcoming') return m.msUntilMidnight;
        if (m.status === 'global') return 500000000;
        return 800000000 + Math.abs(m.msUntilMidnight);
      };
      arr.sort((a, b) => rankMidnight(a) - rankMidnight(b));
    } else {
      // Default: views & live viewers
      arr.sort((a, b) => {
        if (a.hasLive !== b.hasLive) return a.hasLive ? -1 : 1;
        if (b.topViews !== a.topViews) return b.topViews - a.topViews;
        return b.scaleScore - a.scaleScore;
      });
    }
    return arr;
  }

  function createShowCardElement(show) {
    const card = document.createElement('article');
    card.className = show.hasLive ? 'show-card is-live' : 'show-card';

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'show-thumb-wrap';

    if (show.primaryStream && show.primaryStream.thumbnail) {
      const img = document.createElement('img');
      img.className = 'show-thumb-img';
      img.src = show.primaryStream.thumbnail;
      img.alt = `${show.city} Silvester-Feuerwerk`;
      img.loading = 'lazy';
      thumbWrap.appendChild(img);
    } else {
      const fallback = document.createElement('div');
      fallback.className = 'show-thumb-fallback';
      const flagSpan = document.createElement('span');
      flagSpan.textContent = show.flag;
      const labelSpan = document.createElement('span');
      labelSpan.textContent = show.city;
      fallback.append(flagSpan, labelSpan);
      thumbWrap.appendChild(fallback);
    }

    const topLeft = document.createElement('span');
    topLeft.className = show.hasLive ? 'show-badge-top-left badge-live' : 'show-badge-top-left';
    topLeft.textContent = show.hasLive
      ? `🔴 LIVE${show.liveStreamsCount > 1 ? ` (${show.liveStreamsCount})` : ''}`
      : show.primaryStream
        ? '▶ Highlight'
        : '🔍 Suche';

    const topRight = document.createElement('span');
    topRight.className = 'show-badge-top-right';
    topRight.textContent = show.topViewsLabel;

    thumbWrap.append(topLeft, topRight);

    if (show.midnight && show.midnight.statusLabel) {
      const bottomLeft = document.createElement('span');
      bottomLeft.className = 'show-badge-bottom-left';
      bottomLeft.textContent = show.midnight.statusLabel;
      thumbWrap.appendChild(bottomLeft);
    }

    const body = document.createElement('div');
    body.className = 'show-card-body';

    const heading = document.createElement('h4');
    heading.className = 'show-card-heading';
    heading.textContent = `${show.flag} ${show.city} · ${show.country}`;

    const venue = document.createElement('p');
    venue.className = 'show-card-venue';
    venue.textContent = show.venue;

    const scaleRow = document.createElement('div');
    scaleRow.className = 'show-scale-row';
    const scalePill = document.createElement('span');
    scalePill.className = 'pill pill-gold';
    scalePill.textContent = `🎆 ${show.scaleTier}`;
    const scaleInfo = document.createElement('span');
    scaleInfo.className = 'show-scale-info';
    scaleInfo.textContent = show.scaleInfo;
    scaleRow.append(scalePill, scaleInfo);

    body.append(heading, venue, scaleRow);

    if (show.primaryStream && show.primaryStream.title) {
      const streamTitle = document.createElement('p');
      streamTitle.className = 'show-card-stream-title';
      streamTitle.textContent = show.primaryStream.title;
      body.appendChild(streamTitle);
    }

    const actions = document.createElement('div');
    actions.className = 'show-card-actions';

    if (show.primaryStream) {
      const watchBtn = document.createElement('button');
      watchBtn.type = 'button';
      watchBtn.className = 'btn btn-primary btn-sm btn-watch';
      watchBtn.textContent = show.hasLive ? '▶ Live ansehen' : '▶ Direkt ansehen';
      watchBtn.addEventListener('click', () => {
        openShowsPlayer({
          title: `${show.flag} ${show.city} — ${show.venue}`,
          subtitle: show.scaleInfo,
          stream: show.primaryStream,
          alternates: show.streams
        });
      });

      const ytLink = document.createElement('a');
      ytLink.className = 'btn btn-ghost btn-sm';
      ytLink.href = show.primaryStream.watchUrl;
      ytLink.target = '_blank';
      ytLink.rel = 'noopener noreferrer';
      ytLink.title = 'Auf YouTube öffnen';
      ytLink.textContent = '↗';

      actions.append(watchBtn, ytLink);
    } else {
      const searchLink = document.createElement('a');
      searchLink.className = 'btn btn-gold btn-sm btn-watch';
      searchLink.href = show.youtubeSearchUrl;
      searchLink.target = '_blank';
      searchLink.rel = 'noopener noreferrer';
      searchLink.textContent = '🔍 Streams auf YouTube öffnen ↗';
      actions.appendChild(searchLink);
    }

    body.appendChild(actions);
    card.append(thumbWrap, body);
    return card;
  }

  function createRawStreamCard(stream) {
    const card = document.createElement('article');
    card.className = stream.isLive ? 'show-card is-live' : 'show-card';

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'show-thumb-wrap';
    const img = document.createElement('img');
    img.className = 'show-thumb-img';
    img.src = stream.thumbnail;
    img.alt = stream.title;
    img.loading = 'lazy';

    const topLeft = document.createElement('span');
    topLeft.className = stream.isLive ? 'show-badge-top-left badge-live' : 'show-badge-top-left';
    topLeft.textContent = stream.isLive ? '🔴 LIVE' : (stream.duration || '▶ Video');

    const topRight = document.createElement('span');
    topRight.className = 'show-badge-top-right';
    topRight.textContent = stream.viewsLabel;

    thumbWrap.append(img, topLeft, topRight);

    const body = document.createElement('div');
    body.className = 'show-card-body';

    const heading = document.createElement('h4');
    heading.className = 'show-card-heading';
    heading.textContent = stream.title;

    const channel = document.createElement('p');
    channel.className = 'show-card-venue';
    channel.textContent = stream.channel || 'YouTube';

    const actions = document.createElement('div');
    actions.className = 'show-card-actions';

    const watchBtn = document.createElement('button');
    watchBtn.type = 'button';
    watchBtn.className = 'btn btn-primary btn-sm btn-watch';
    watchBtn.textContent = stream.isLive ? '▶ Live ansehen' : '▶ Ansehen';
    watchBtn.addEventListener('click', () => {
      openShowsPlayer({
        title: stream.title,
        subtitle: stream.channel,
        stream,
        alternates: [stream]
      });
    });

    const ytLink = document.createElement('a');
    ytLink.className = 'btn btn-ghost btn-sm';
    ytLink.href = stream.watchUrl;
    ytLink.target = '_blank';
    ytLink.rel = 'noopener noreferrer';
    ytLink.textContent = '↗';

    actions.append(watchBtn, ytLink);
    body.append(heading, channel, actions);
    card.append(thumbWrap, body);
    return card;
  }

  function renderShows() {
    const data = state.showsData;
    if (!data) return;

    if (data.liveTotal > 0) {
      el.showsLivePill.textContent = `🔴 ${data.liveTotal} Live-Streams`;
      el.showsLivePill.classList.remove('hidden');
    } else {
      el.showsLivePill.classList.add('hidden');
    }

    el.showsRegionChips.innerHTML = '';
    const regions = data.regions || ['Alle'];
    for (const region of regions) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = state.showsRegionFilter === region ? 'shows-chip is-active' : 'shows-chip';
      chip.textContent = region === 'Alle'
        ? '🌍 Alle'
        : region === 'Gerade LIVE'
          ? '🔴 Gerade LIVE'
          : region;
      chip.addEventListener('click', () => {
        state.showsRegionFilter = region;
        renderShows();
      });
      el.showsRegionChips.appendChild(chip);
    }

    let filtered = data.shows || [];
    if (state.showsRegionFilter === 'Gerade LIVE') {
      filtered = filtered.filter((s) => s.hasLive);
    } else if (state.showsRegionFilter !== 'Alle') {
      filtered = filtered.filter((s) => s.region === state.showsRegionFilter);
    }

    const sorted = sortShowsList(filtered);
    el.showsGroupsContainer.innerHTML = '';

    if (sorted.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'glass-card shows-empty-state';
      empty.textContent = 'Für diesen Filter wurden gerade keine Shows gefunden. Wähle „Alle“ oder klicke auf „Aktualisieren“.';
      el.showsGroupsContainer.appendChild(empty);
    } else if (state.showsGroupMode === 'region' && state.showsRegionFilter === 'Alle') {
      const regionOrder = ['Weltweit', 'Europa', 'Naher Osten', 'Asien & Ozeanien', 'Amerika'];
      const regionIcons = {
        Weltweit: '🌍',
        Europa: '🇪🇺',
        'Naher Osten': '🇦🇪',
        'Asien & Ozeanien': '🌏',
        Amerika: '🌎'
      };
      const grouped = new Map();
      for (const show of sorted) {
        if (!grouped.has(show.region)) grouped.set(show.region, []);
        grouped.get(show.region).push(show);
      }

      for (const regionName of regionOrder) {
        const items = grouped.get(regionName);
        if (!items || items.length === 0) continue;

        const groupEl = document.createElement('div');
        groupEl.className = 'shows-group';

        const header = document.createElement('div');
        header.className = 'shows-group-header';
        const title = document.createElement('h3');
        title.className = 'shows-group-title';
        title.textContent = `${regionIcons[regionName] || '🎆'} ${regionName}`;
        const badge = document.createElement('span');
        badge.className = 'pill pill-subtle';
        badge.textContent = items.length === 1 ? '1 Show' : `${items.length} Shows`;
        header.append(title, badge);

        const grid = document.createElement('div');
        grid.className = 'shows-grid';
        for (const show of items) {
          grid.appendChild(createShowCardElement(show));
        }

        groupEl.append(header, grid);
        el.showsGroupsContainer.appendChild(groupEl);
      }
    } else {
      const grid = document.createElement('div');
      grid.className = 'shows-grid';
      for (const show of sorted) {
        grid.appendChild(createShowCardElement(show));
      }
      el.showsGroupsContainer.appendChild(grid);
    }

    // Raw top live streams worldwide
    const topStreams = data.topStreams || [];
    if (topStreams.length > 0 && (state.showsRegionFilter === 'Alle' || state.showsRegionFilter === 'Gerade LIVE')) {
      const visibleTop = state.showsRegionFilter === 'Gerade LIVE'
        ? topStreams.filter((s) => s.isLive)
        : topStreams;
      el.showsTopStreamsSection.classList.toggle('hidden', visibleTop.length === 0);
      el.showsTopStreamsCount.textContent = `${visibleTop.length} Streams`;
      el.showsTopStreamsGrid.innerHTML = '';
      for (const stream of visibleTop) {
        el.showsTopStreamsGrid.appendChild(createRawStreamCard(stream));
      }
    } else {
      el.showsTopStreamsSection.classList.add('hidden');
    }
  }

  async function loadShows(forceRefresh = false, { silent = false } = {}) {
    state.showsLoading = true;
    if (!silent) {
      el.showsError.hidden = true;
      el.btnRefreshShows.disabled = true;
      if (!state.showsData) {
        el.showsLoading.classList.remove('hidden');
      }
    }

    try {
      const query = forceRefresh ? '?refresh=1' : '';
      const data = await api(`/api/shows${query}`);
      const prevMode = state.autoTvCurrentMode;
      state.showsData = data;
      renderShows();
      if (state.activeView === 'shows' && state.autoTvEnabled) {
        runAutoTvDirector({
          allowSwitchReplay: !state.activeStream,
          notifyLiveSwitch: prevMode === 'replay_random'
        });
      } else {
        syncAutoTvBar();
      }
      if (forceRefresh && !silent) {
        showToast(`🌍 Welt-Shows aktualisiert (${data.liveTotal} Live-Streams).`);
      }
    } catch (err) {
      if (!silent) {
        el.showsError.textContent = `Shows konnten nicht geladen werden: ${err.message}`;
        el.showsError.hidden = false;
      }
    } finally {
      state.showsLoading = false;
      el.showsLoading.classList.add('hidden');
      el.btnRefreshShows.disabled = false;
    }
  }

  function renderAll() {
    el.roundBadge.textContent = `Runde ${state.round}`;
    el.joinWordSummary.textContent = `${state.words.length} Wörter im Pool · ${state.gridSize}×${state.gridSize} Spielfeld`;

    const canEdit = Boolean(state.player && state.permissions && state.permissions.canEditWords);
    const isHost = Boolean(state.player && state.permissions && state.permissions.isHost);

    el.btnOpenWords.classList.toggle('hidden', !canEdit);
    el.btnManageEditors.classList.toggle('hidden', !isHost);
    el.btnNewRound.classList.toggle('hidden', !canEdit);
    el.navOpenWords.classList.toggle('hidden', !canEdit);
    el.navManageEditors.classList.toggle('hidden', !isHost);

    if (el.editorsDialog.open) {
      if (isHost) {
        renderEditorsList();
      } else {
        el.editorsDialog.close();
      }
    }

    if (el.wordsDialog.open && !canEdit) {
      el.wordsDialog.close();
    }

    renderViewVisibility();
    syncMobileNavActive();

    if (!state.player) {
      return;
    }

    const p = state.player;
    const stats = p.stats;

    el.playerAvatar.textContent = p.username.charAt(0).toUpperCase();
    el.playerHeading.textContent = p.username;
    el.statChecked.textContent = `${stats.checkedCount} / ${stats.totalCells} abgehakt`;

    if (!isHost && canEdit) {
      el.statRole.className = 'pill pill-emerald';
      el.statRole.textContent = '✏️ Darf Wörter bearbeiten';
      el.statRole.classList.remove('hidden');
    } else {
      el.statRole.classList.add('hidden');
    }

    if (stats.hasBingo) {
      el.statBingos.classList.remove('hidden');
      el.statBingos.textContent = stats.fullHouse
        ? '👑 FULL HOUSE!'
        : `🏆 ${stats.bingoCount}× BINGO`;
      el.btnCelebrate.classList.remove('hidden');
      el.bingoBanner.classList.remove('hidden');
      el.bingoBannerTitle.textContent = stats.fullHouse
        ? 'FULL HOUSE! 🎆🥂'
        : stats.bingoCount > 1
          ? `${stats.bingoCount}× BINGO! 🎆`
          : 'BINGO! 🎆';
      el.bingoBannerDesc.textContent = stats.fullHouse
        ? 'Unglaublich – jedes einzelne Feld abgehakt! Frohes neues Jahr!'
        : 'Stark! Du hast eine vollständige Bingo-Reihe geschafft – Prost!';
    } else {
      el.statBingos.classList.add('hidden');
      el.btnCelebrate.classList.add('hidden');
      el.bingoBanner.classList.add('hidden');
    }

    renderBingoHeader();
    renderBoard(el.bingoGrid, p.cells, state.gridSize, stats.winningCells, true);
    renderLeaderboard();
  }

  // Word Editor Sync (Structured Interactive Table)
  function getUniqueEditorWords() {
    return parseTextareaWords(state.editorWords.join('\n'));
  }

  function renderWordsTable() {
    el.wordsTableBody.innerHTML = '';
    const list = state.editorWords;
    el.wordsTableEmpty.classList.toggle('hidden', list.length > 0);

    list.forEach((word, idx) => {
      const tr = document.createElement('tr');

      const tdNum = document.createElement('td');
      tdNum.className = 'col-num';
      tdNum.textContent = String(idx + 1);

      const tdWord = document.createElement('td');
      tdWord.className = 'col-word';
      const input = document.createElement('textarea');
      input.className = 'word-row-input';
      input.rows = 1;
      input.maxLength = 120;
      input.value = word;
      input.setAttribute('aria-label', `Begriff ${idx + 1}`);
      const autoGrow = () => {
        if (!CSS.supports('field-sizing', 'content')) {
          input.style.height = 'auto';
          input.style.height = `${input.scrollHeight}px`;
        }
      };
      input.addEventListener('input', () => {
        const cleaned = input.value.replace(/\r?\n/g, ' ');
        if (cleaned !== input.value) input.value = cleaned;
        state.editorWords[idx] = cleaned;
        autoGrow();
        updateWordsEditorValidation();
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          input.blur();
        }
      });
      tdWord.appendChild(input);
      window.requestAnimationFrame(autoGrow);

      const tdAction = document.createElement('td');
      tdAction.className = 'col-action';
      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-row-delete';
      delBtn.title = 'Begriff entfernen';
      delBtn.setAttribute('aria-label', `Begriff „${word}“ entfernen`);
      delBtn.textContent = '🗑️';
      delBtn.addEventListener('click', () => {
        state.editorWords.splice(idx, 1);
        renderWordsTable();
        updateWordsEditorValidation();
      });
      tdAction.appendChild(delBtn);

      tr.append(tdNum, tdWord, tdAction);
      el.wordsTableBody.appendChild(tr);
    });
  }

  function updateWordsEditorValidation() {
    const gridSize = Number(el.gridSizeSelect.value);
    const isOdd = gridSize % 2 === 1;
    el.freeCenterCheckbox.disabled = !isOdd;
    if (!isOdd) {
      el.freeCenterCheckbox.checked = false;
      el.freeCenterHint.textContent = 'Nur bei ungerader Größe (3×3 oder 5×5) möglich.';
    } else {
      el.freeCenterHint.textContent = 'Das mittlere Feld ist automatisch abgehakt.';
    }

    const words = getUniqueEditorWords();
    const required = getRequiredForConfig(gridSize, el.freeCenterCheckbox.checked);

    el.wordsCounter.textContent = `${words.length} / mind. ${required} Wörter`;
    el.wordsCounter.className = words.length >= required
      ? 'pill pill-emerald'
      : 'pill pill-rose';
  }

  function openWordsDialog() {
    if (!state.player || !state.permissions.canEditWords) {
      showToast('🔒 Bitte zuerst mit Benutzernamen anmelden. Nur der Host oder freigeschaltete Spieler dürfen die Wörter bearbeiten.');
      return;
    }
    el.wordsError.hidden = true;
    el.gridSizeSelect.value = String(state.gridSize);
    el.freeCenterCheckbox.checked = Boolean(state.freeCenter);
    state.editorWords = state.words.slice();
    renderWordsTable();
    el.resetRoundCheckbox.checked = true;
    el.adminPasswordInput.value = '';
    el.adminPasswordGroup.classList.toggle('hidden', !state.settingsProtected || state.permissions.canEditWords);
    updateWordsEditorValidation();
    el.wordsDialog.showModal();
  }

  function openEditorsDialog() {
    if (!state.permissions.isHost) return;
    renderEditorsList();
    el.editorsDialog.showModal();
  }

  function syncInspectDialogButtons() {
    const p = state.inspectedPlayer;
    if (!p) return;
    const isHost = Boolean(state.permissions && state.permissions.isHost);
    const isSelf = Boolean(state.player && state.player.id === p.id);

    if (isHost && (state.settingsProtected ? !isSelf : !p.isHost)) {
      el.btnToggleInspectedEditor.classList.remove('hidden');
      el.btnToggleInspectedEditor.className = p.canEditWords ? 'btn btn-danger-ghost' : 'btn btn-gold';
      el.btnToggleInspectedEditor.textContent = p.canEditWords
        ? '🔒 Wort-Bearbeitung sperren'
        : '🔓 Zum Wörter-Bearbeiten freischalten';
    } else {
      el.btnToggleInspectedEditor.classList.add('hidden');
    }

    const canDelete = isHost || (isSelf && Boolean(state.player && state.player.authenticated));
    el.btnDeleteInspected.classList.toggle('hidden', !canDelete);
  }

  async function openInspectDialog(playerId) {
    try {
      const data = await api(`/api/players/${encodeURIComponent(playerId)}`);
      const p = data.player;
      state.inspectedPlayer = p;
      const roleNote = !p.isHost && p.canEditWords
        ? ' · ✏️ Darf Wörter bearbeiten'
        : '';
      el.inspectTitle.textContent = `Karte von ${p.username}`;
      el.inspectMeta.textContent = (p.stats.fullHouse
        ? `👑 Full House · ${p.stats.checkedCount}/${p.stats.totalCells} Felder`
        : p.stats.hasBingo
          ? `🏆 ${p.stats.bingoCount}× BINGO · ${p.stats.checkedCount}/${p.stats.totalCells} Felder`
          : `${p.stats.checkedCount}/${p.stats.totalCells} Felder abgehakt`) + roleNote;

      renderBoard(el.inspectGrid, p.cells, state.gridSize, p.stats.winningCells, false);
      syncInspectDialogButtons();
      el.inspectDialog.showModal();
    } catch (err) {
      showToast(err.message);
    }
  }

  function askConfirm({ title, message, okLabel = 'Bestätigen', requireAdmin = false }) {
    return new Promise((resolve) => {
      el.confirmTitle.textContent = title;
      el.confirmMessage.textContent = message;
      el.confirmOk.textContent = okLabel;
      el.confirmAdminPassword.value = '';
      el.confirmAdminGroup.classList.toggle('hidden', !requireAdmin);

      const onClose = () => {
        const accepted = el.confirmDialog.returnValue === 'confirm';
        const password = el.confirmAdminPassword.value;
        el.confirmDialog.returnValue = '';
        resolve({ accepted, password });
      };

      el.confirmDialog.addEventListener('close', onClose, { once: true });
      el.confirmDialog.showModal();
    });
  }

  function openHostLoginDialog() {
    if (!state.settingsProtected) return;
    el.hostLoginError.hidden = true;
    el.hostLoginPassword.value = '';
    const alreadyHost = Boolean(state.permissions && state.permissions.isHost);
    el.hostLoginUnlockView.classList.toggle('hidden', alreadyHost);
    el.hostLoginActiveView.classList.toggle('hidden', !alreadyHost);
    el.hostLoginDialog.showModal();
  }

  async function handleHostLoginSubmit(event) {
    event.preventDefault();
    el.hostLoginError.hidden = true;
    const password = el.hostLoginPassword.value;
    if (!password) {
      el.hostLoginError.textContent = 'Bitte gib das Host-Passwort ein.';
      el.hostLoginError.hidden = false;
      return;
    }

    try {
      await api('/api/host/verify', {
        method: 'POST',
        headers: { 'X-Admin-Password': password },
        body: JSON.stringify({ password })
      });
      storageSet(STORAGE_KEY_HOST_PW, password);
      el.hostLoginDialog.close();
      await loadState();
      showToast('✨ Host-Funktionen auf diesem Gerät aktiviert.');
    } catch (err) {
      el.hostLoginError.textContent = err.message;
      el.hostLoginError.hidden = false;
    }
  }

  function applyPublicState(data) {
    if (data.round !== state.round && el.lastTileFeedback) {
      el.lastTileFeedback.hidden = true;
      el.lastTileFeedback.textContent = '';
    }
    state.round = data.round;
    state.gridSize = data.gridSize;
    state.freeCenter = data.freeCenter;
    state.requiredWords = data.requiredWords;
    state.words = data.words;
    state.hostPlayerId = data.hostPlayerId || null;
    state.hostUsername = data.hostUsername || null;
    if (Array.isArray(data.defaultWords)) {
      state.defaultWords = data.defaultWords;
    }
    state.settingsProtected = Boolean(data.settingsProtected);
    state.leaderboard = data.leaderboard || [];
    state.player = data.player || null;
    state.permissions = data.permissions || { isHost: false, canEditWords: false };

    if (state.settingsProtected && getSavedHostPassword() && !state.permissions.isHost) {
      storageRemove(STORAGE_KEY_HOST_PW);
    }
  }

  // Server Actions
  async function loadState(usernameOverride = null) {
    const savedName = usernameOverride !== null
      ? usernameOverride
      : (state.player ? state.player.username : storageGet(STORAGE_KEY_USER) || '');
    const query = savedName ? `?user=${encodeURIComponent(savedName)}` : '';
    const tokenForUser = getStoredTokenForUsername(savedName);
    const data = await api(`/api/state${query}`, {}, tokenForUser);

    applyPublicState(data);

    if (savedName && !state.player) {
      storageRemove(STORAGE_KEY_USER);
    }

    renderAll();
  }

  let joiningInFlight = false;

  async function joinWithUsername(rawName, errorTarget = el.joinError) {
    if (joiningInFlight) return false;
    errorTarget.hidden = true;
    const trimmed = String(rawName || '').trim();
    if (!trimmed) {
      errorTarget.textContent = 'Bitte gib einen Benutzernamen ein.';
      errorTarget.hidden = false;
      return false;
    }

    const submitBtn = el.joinForm.querySelector('button[type="submit"]');
    joiningInFlight = true;
    if (submitBtn) submitBtn.disabled = true;

    try {
      const existingToken = getStoredTokenForUsername(trimmed);
      const data = await api(
        '/api/players/join',
        {
          method: 'POST',
          body: JSON.stringify({ username: trimmed, token: existingToken || undefined })
        },
        existingToken
      );

      if (data.token && data.player && data.player.id) {
        savePlayerToken(data.player.id, data.token);
      }

      storageSet(STORAGE_KEY_USER, data.player.username);
      if (data.state) {
        applyPublicState(data.state);
      } else {
        state.player = data.player;
      }

      renderAll();

      if (data.created) {
        showToast(`🎆 Willkommen, ${data.player.username}! Deine Bingo-Karte wurde gemischt.`);
      } else {
        showToast(`✨ Willkommen zurück, ${data.player.username}!`);
      }
      return true;
    } catch (err) {
      errorTarget.textContent = err.message;
      errorTarget.hidden = false;
      return false;
    } finally {
      joiningInFlight = false;
      if (submitBtn) submitBtn.disabled = false;
    }
  }

  async function handleSetPlayerEditor(targetPlayerId, canEditWords) {
    try {
      const data = await api(`/api/players/${encodeURIComponent(targetPlayerId)}/editor`, {
        method: 'POST',
        body: JSON.stringify({ canEditWords })
      });
      state.leaderboard = data.leaderboard;
      if (state.inspectedPlayer && state.inspectedPlayer.id === targetPlayerId) {
        state.inspectedPlayer = data.player;
        syncInspectDialogButtons();
      }
      renderLeaderboard();
      if (el.editorsDialog.open) {
        renderEditorsList();
      }
      showToast(
        canEditWords
          ? `🔓 ${data.player.username} darf jetzt Wörter bearbeiten!`
          : `🔒 Bearbeitungsrecht für ${data.player.username} entfernt.`
      );
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleToggleCell(index) {
    if (!state.player) return;
    try {
      const data = await api(`/api/players/${encodeURIComponent(state.player.id)}/toggle`, {
        method: 'POST',
        body: JSON.stringify({ index })
      });
      state.player = data.player;
      state.leaderboard = data.leaderboard;
      renderAll();

      const toggledCell = state.player.cells[index];
      if (toggledCell && el.lastTileFeedback) {
        el.lastTileFeedback.textContent = toggledCell.checked
          ? `✨ „${toggledCell.text}“ abgehakt`
          : `↩️ „${toggledCell.text}“ abgewählt`;
        el.lastTileFeedback.hidden = false;
      }

      if (data.newFullHouse || data.newBingo) {
        if (window.SilvesterFireworks) window.SilvesterFireworks.celebrate();
        showToast(
          data.newFullHouse
            ? `👑 FULL HOUSE! Wahnsinn, ${state.player.username}!`
            : `🏆 BINGO! Glückwunsch, ${state.player.username}!`,
          'bingo'
        );
      }
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleShuffleMyBoard() {
    if (!state.player) return;
    const { accepted } = await askConfirm({
      title: 'Eigene Karte neu mischen?',
      message: 'Deine bisherigen Häkchen werden zurückgesetzt und du erhältst eine frisch gemischte Karte aus der aktuellen Wortliste.',
      okLabel: 'Neu mischen'
    });
    if (!accepted) return;

    try {
      const data = await api(`/api/players/${encodeURIComponent(state.player.id)}/shuffle`, {
        method: 'POST'
      });
      state.player = data.player;
      state.leaderboard = data.leaderboard;
      if (el.lastTileFeedback) {
        el.lastTileFeedback.hidden = true;
        el.lastTileFeedback.textContent = '';
      }
      renderAll();
      showToast('🔀 Deine Bingo-Karte wurde neu gemischt!');
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleNewRound() {
    const { accepted, password } = await askConfirm({
      title: 'Neue Runde für alle starten?',
      message: 'Alle Spieler behalten ihren Benutzernamen, aber alle Bingo-Karten werden frisch gemischt und zurückgesetzt.',
      okLabel: 'Neue Runde starten',
      requireAdmin: state.settingsProtected && !state.permissions.canEditWords
    });
    if (!accepted) return;

    try {
      const headers = password ? { 'X-Admin-Password': password } : {};
      await api('/api/round/reset', {
        method: 'POST',
        headers,
        body: JSON.stringify({})
      });
      await loadState();
      if (window.SilvesterFireworks) window.SilvesterFireworks.celebrate();
      showToast(`🎆 Runde ${state.round} gestartet! Alle Karten wurden neu gemischt.`);
    } catch (err) {
      showToast(err.message);
    }
  }

  async function handleSaveWords(event) {
    event.preventDefault();
    el.wordsError.hidden = true;

    const gridSize = Number(el.gridSizeSelect.value);
    const freeCenter = el.freeCenterCheckbox.checked;
    const words = getUniqueEditorWords();
    const required = getRequiredForConfig(gridSize, freeCenter);

    if (words.length < required) {
      el.wordsError.textContent = `Bitte gib mindestens ${required} eindeutige Wörter ein (aktuell: ${words.length}).`;
      el.wordsError.hidden = false;
      return;
    }

    try {
      const headers = {};
      if (state.settingsProtected && el.adminPasswordInput.value) {
        headers['X-Admin-Password'] = el.adminPasswordInput.value;
      }
      const result = await api('/api/words', {
        method: 'PUT',
        headers,
        body: JSON.stringify({
          words,
          gridSize,
          freeCenter,
          resetRound: el.resetRoundCheckbox.checked
        })
      });
      el.wordsDialog.close();
      await loadState();
      showToast(
        result.roundReset
          ? `✨ ${words.length} Wörter gespeichert & Runde ${state.round} gestartet!`
          : `✨ ${words.length} Wörter gespeichert!`
      );
    } catch (err) {
      el.wordsError.textContent = err.message;
      el.wordsError.hidden = false;
    }
  }

  async function handleDeleteInspectedPlayer() {
    if (!state.inspectedPlayer) return;
    const targetId = state.inspectedPlayer.id;
    el.inspectDialog.close();

    const { accepted } = await askConfirm({
      title: 'Spieler entfernen?',
      message: 'Dieser Spieler und seine aktuelle Bingo-Karte werden aus der Runde entfernt.',
      okLabel: 'Entfernen'
    });
    if (!accepted) return;

    try {
      await api(`/api/players/${encodeURIComponent(targetId)}`, { method: 'DELETE' });
      if (state.player && state.player.id === targetId) {
        state.player = null;
        storageRemove(STORAGE_KEY_USER);
      }
      await loadState();
      showToast('Spieler wurde entfernt.');
    } catch (err) {
      showToast(err.message);
    }
  }

  // Real-time Server-Sent Events (SSE)
  function connectEvents() {
    if (eventSource) {
      eventSource.close();
    }
    eventSource = new EventSource('api/events');

    eventSource.addEventListener('connected', () => {
      el.liveStatus.textContent = '● Live';
      el.liveStatus.classList.remove('offline');
    });

    eventSource.addEventListener('state', (e) => {
      try {
        const data = JSON.parse(e.data);
        if (data.hostPlayerId !== undefined) {
          state.hostPlayerId = data.hostPlayerId;
          state.hostUsername = data.hostUsername || null;
        }
        if (Array.isArray(data.leaderboard)) {
          state.leaderboard = data.leaderboard;
          renderLeaderboard();
          if (el.editorsDialog.open && state.permissions.isHost) {
            renderEditorsList();
          }
        }
        if (!state.player) {
          renderAll();
        } else if (data.playerId === state.player.id || data.reason === 'player_removed') {
          loadState();
        }
      } catch {
        // ignore parse errors
      }
    });

    eventSource.addEventListener('permissions_updated', (e) => {
      try {
        const data = JSON.parse(e.data);
        if (Array.isArray(data.leaderboard)) {
          state.leaderboard = data.leaderboard;
        }
        if (state.player && data.playerId === state.player.id) {
          loadState().then(() => {
            if (data.canEditWords && state.permissions.canEditWords) {
              showToast('✨ Du wurdest vom Host zum Bearbeiten der Wörter freigeschaltet!', 'bingo');
            } else if (!data.canEditWords) {
              showToast('🔒 Deine Freigabe zum Bearbeiten der Wörter wurde aufgehoben.');
            }
          });
        } else {
          renderLeaderboard();
          if (el.editorsDialog.open && state.permissions.isHost) {
            renderEditorsList();
          }
        }
      } catch {
        loadState();
      }
    });

    eventSource.addEventListener('bingo', (e) => {
      try {
        const data = JSON.parse(e.data);
        if (!state.player || data.playerId !== state.player.id) {
          if (window.SilvesterFireworks) window.SilvesterFireworks.celebrate();
          showToast(
            data.fullHouse
              ? `👑 ${data.username} hat ein FULL HOUSE!`
              : `🏆 ${data.username} hat BINGO! (${data.bingoCount}×)`,
            'bingo'
          );
        }
      } catch {
        // ignore
      }
    });

    eventSource.addEventListener('words_updated', (e) => {
      try {
        const data = JSON.parse(e.data);
        loadState();
        if (data.roundReset) {
          showToast(`✨ Wortliste aktualisiert – Runde ${data.round} läuft!`);
        }
      } catch {
        loadState();
      }
    });

    eventSource.addEventListener('round_reset', (e) => {
      try {
        const data = JSON.parse(e.data);
        loadState();
        showToast(`🎆 Neue Runde (${data.round})! Alle Karten wurden neu gemischt.`);
      } catch {
        loadState();
      }
    });

    eventSource.onerror = () => {
      el.liveStatus.textContent = '○ Verbinde …';
      el.liveStatus.classList.add('offline');
    };
  }

  // Event Wiring
  function bindEvents() {
    document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = document.getElementById(btn.getAttribute('data-close-dialog'));
        if (target && typeof target.close === 'function') target.close();
      });
    });

    el.joinForm.addEventListener('submit', (e) => {
      e.preventDefault();
      joinWithUsername(el.usernameInput.value, el.joinError);
    });

    el.btnToggleShows.addEventListener('click', () => {
      setActiveView(state.activeView === 'shows' ? 'bingo' : 'shows');
    });
    el.btnShowsBack.addEventListener('click', () => setActiveView('bingo'));
    el.btnStartAutoTv.addEventListener('click', () => {
      state.autoTvEnabled = true;
      if (state.showsData) {
        runAutoTvDirector({ allowSwitchReplay: true });
        el.showsPlayerCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else {
        loadShows(false);
      }
    });
    el.btnAutoTvToggle.addEventListener('click', () => {
      state.autoTvEnabled = !state.autoTvEnabled;
      if (state.autoTvEnabled) {
        runAutoTvDirector({ allowSwitchReplay: true });
        showToast('📺 Auto-TV aktiviert — schaltet automatisch auf Live-Feuerwerke um.');
      } else {
        state.autoTvCurrentMode = null;
        syncAutoTvBar();
        showToast('📺 Auto-TV pausiert (manuelle Auswahl).');
      }
    });
    el.btnRandomReplay.addEventListener('click', () => {
      playRandomReplayFromYear();
    });
    el.btnRefreshShows.addEventListener('click', () => loadShows(true));
    el.btnClosePlayer.addEventListener('click', closeShowsPlayer);
    el.showsSortSelect.addEventListener('change', () => {
      state.showsSort = el.showsSortSelect.value;
      renderShows();
    });
    el.showsGroupSelect.addEventListener('change', () => {
      state.showsGroupMode = el.showsGroupSelect.value;
      renderShows();
    });

    el.btnOpenWords.addEventListener('click', openWordsDialog);
    el.btnManageEditors.addEventListener('click', openEditorsDialog);
    el.navTabBoard.addEventListener('click', () => setMobileTab('board'));
    el.navTabLeaderboard.addEventListener('click', () => setMobileTab('leaderboard'));
    el.navTabShows.addEventListener('click', () => setMobileTab('shows'));
    el.navOpenWords.addEventListener('click', openWordsDialog);
    el.navManageEditors.addEventListener('click', openEditorsDialog);
    el.btnShuffleMine.addEventListener('click', handleShuffleMyBoard);
    el.btnNewRound.addEventListener('click', handleNewRound);
    el.btnDeleteInspected.addEventListener('click', handleDeleteInspectedPlayer);
    el.btnToggleInspectedEditor.addEventListener('click', () => {
      if (!state.inspectedPlayer) return;
      handleSetPlayerEditor(state.inspectedPlayer.id, !state.inspectedPlayer.canEditWords);
    });

    window.addEventListener('pointerup', hideTilePeek);
    window.addEventListener('pointercancel', hideTilePeek);
    window.addEventListener('blur', hideTilePeek);
    window.addEventListener('scroll', hideTilePeek, { passive: true });
    window.addEventListener('resize', () => {
      fitBoardCellFonts(el.bingoGrid);
      if (el.inspectDialog.open) fitBoardCellFonts(el.inspectGrid);
    });

    // Stealth Host-Login: 3x tap/click on "Silvester-Bingo" title within 1.2s
    let titleTapCount = 0;
    let titleTapTimer = null;
    if (el.brandTitle) {
      el.brandTitle.addEventListener('click', () => {
        if (!state.settingsProtected) return;
        titleTapCount += 1;
        window.clearTimeout(titleTapTimer);
        if (titleTapCount >= 3) {
          titleTapCount = 0;
          openHostLoginDialog();
          return;
        }
        titleTapTimer = window.setTimeout(() => {
          titleTapCount = 0;
        }, 1200);
      });
    }

    el.hostLoginForm.addEventListener('submit', handleHostLoginSubmit);
    el.btnHostLogout.addEventListener('click', async () => {
      storageRemove(STORAGE_KEY_HOST_PW);
      el.hostLoginDialog.close();
      await loadState();
      showToast('🔒 Host-Modus auf diesem Gerät beendet.');
    });

    el.btnCelebrate.addEventListener('click', () => {
      if (window.SilvesterFireworks) {
        if (!window.SilvesterFireworks.isRunning()) {
          window.SilvesterFireworks.start();
          syncFireworksButton();
        }
        window.SilvesterFireworks.celebrate();
      }
    });

    el.btnToggleFireworks.addEventListener('click', () => {
      if (!window.SilvesterFireworks) return;
      if (window.SilvesterFireworks.isRunning()) {
        window.SilvesterFireworks.stop();
      } else {
        window.SilvesterFireworks.start();
      }
      syncFireworksButton();
    });

    window.addEventListener('fireworks:statechange', syncFireworksButton);

    // Word Editor interactions
    el.gridSizeSelect.addEventListener('change', updateWordsEditorValidation);
    el.freeCenterCheckbox.addEventListener('change', updateWordsEditorValidation);
    el.wordsForm.addEventListener('submit', handleSaveWords);

    const appendQuickWord = () => {
      el.wordsError.hidden = true;
      const value = el.quickWordInput.value.trim().replace(/\s+/g, ' ');
      if (!value) return;
      const existing = getUniqueEditorWords();
      const exists = existing.some((w) => w.toLocaleLowerCase('de-DE') === value.toLocaleLowerCase('de-DE'));
      if (exists) {
        el.wordsError.textContent = `„${value}“ ist bereits in der Wortliste enthalten.`;
        el.wordsError.hidden = false;
      } else {
        state.editorWords.push(value);
        renderWordsTable();
        el.wordsTableWrap.scrollTop = el.wordsTableWrap.scrollHeight;
        updateWordsEditorValidation();
      }
      el.quickWordInput.value = '';
      el.quickWordInput.focus();
    };

    el.btnQuickAdd.addEventListener('click', appendQuickWord);
    el.quickWordInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        appendQuickWord();
      }
    });

    el.btnLoadDefaults.addEventListener('click', () => {
      if (state.defaultWords.length > 0) {
        state.editorWords = state.defaultWords.slice();
        renderWordsTable();
        updateWordsEditorValidation();
      }
    });

    el.btnClearWords.addEventListener('click', () => {
      state.editorWords = [];
      renderWordsTable();
      el.quickWordInput.focus();
      updateWordsEditorValidation();
    });

    el.btnExportWords.addEventListener('click', () => {
      const words = getUniqueEditorWords();
      const payload = {
        gridSize: Number(el.gridSizeSelect.value),
        freeCenter: el.freeCenterCheckbox.checked,
        words
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'silvester-bingo-woerter.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    });

    el.btnImportWords.addEventListener('click', () => {
      el.importFileInput.click();
    });

    el.importFileInput.addEventListener('change', async () => {
      const file = el.importFileInput.files && el.importFileInput.files[0];
      el.importFileInput.value = '';
      if (!file) return;

      try {
        const text = await file.text();
        let importedWords = [];
        if (file.name.toLowerCase().endsWith('.json')) {
          const parsed = JSON.parse(text);
          importedWords = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed.words)
              ? parsed.words
              : [];
          if (parsed && [3, 4, 5].includes(Number(parsed.gridSize))) {
            el.gridSizeSelect.value = String(parsed.gridSize);
          }
          if (parsed && typeof parsed.freeCenter === 'boolean') {
            el.freeCenterCheckbox.checked = parsed.freeCenter;
          }
        } else {
          importedWords = parseTextareaWords(text);
        }
        state.editorWords = parseTextareaWords(importedWords.join('\n'));
        renderWordsTable();
        updateWordsEditorValidation();
        showToast('⬆️ Wortliste erfolgreich importiert.');
      } catch {
        el.wordsError.textContent = 'Die Datei konnte nicht gelesen werden (ungültiges JSON/Text-Format).';
        el.wordsError.hidden = false;
      }
    });
  }

  // Boot
  setupDialogLightDismissFallback();
  bindEvents();
  syncFireworksButton();
  updateCountdown();
  window.setInterval(updateCountdown, 1000);

  loadState()
    .then(() => {
      connectEvents();
    })
    .catch((err) => {
      showToast(`Verbindungsfehler: ${err.message}`);
    });
})();
