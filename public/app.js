'use strict';

(function initSilvesterBingoApp() {
  const STORAGE_KEY_USER = 'silvester_bingo_username';
  const STORAGE_KEY_SOUND = 'silvester_bingo_sound';

  const state = {
    round: 1,
    gridSize: 5,
    freeCenter: true,
    requiredWords: 24,
    words: [],
    defaultWords: [],
    settingsProtected: false,
    leaderboard: [],
    player: null,
    soundEnabled: localStorage.getItem(STORAGE_KEY_SOUND) !== 'off',
    inspectedPlayerId: null
  };

  let eventSource = null;
  let audioCtx = null;

  // DOM References
  const el = {
    roundBadge: document.getElementById('round-badge'),
    countdownLabel: document.getElementById('countdown-label'),
    countdownValue: document.getElementById('countdown-value'),
    btnOpenWords: document.getElementById('btn-open-words'),
    btnSwitchPlayer: document.getElementById('btn-switch-player'),
    activeUserLabel: document.getElementById('active-user-label'),
    btnToggleFireworks: document.getElementById('btn-toggle-fireworks'),
    fireworksText: document.getElementById('fireworks-text'),
    btnToggleSound: document.getElementById('btn-toggle-sound'),
    soundIcon: document.getElementById('sound-icon'),
    toastRegion: document.getElementById('toast-region'),

    joinSection: document.getElementById('join-section'),
    joinForm: document.getElementById('join-form'),
    usernameInput: document.getElementById('username-input'),
    joinError: document.getElementById('join-error'),
    existingPlayersBox: document.getElementById('existing-players-box'),
    existingPlayersChips: document.getElementById('existing-players-chips'),
    joinWordSummary: document.getElementById('join-word-summary'),
    btnWelcomeWords: document.getElementById('btn-welcome-words'),

    gameSection: document.getElementById('game-section'),
    playerAvatar: document.getElementById('player-avatar'),
    playerHeading: document.getElementById('player-heading'),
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
    leaderboardSubtitle: document.getElementById('leaderboard-subtitle'),
    leaderboardList: document.getElementById('leaderboard-list'),
    btnNewRound: document.getElementById('btn-new-round'),

    wordsDialog: document.getElementById('words-dialog'),
    wordsForm: document.getElementById('words-form'),
    gridSizeSelect: document.getElementById('grid-size-select'),
    freeCenterCheckbox: document.getElementById('free-center-checkbox'),
    freeCenterHint: document.getElementById('free-center-hint'),
    quickWordInput: document.getElementById('quick-word-input'),
    btnQuickAdd: document.getElementById('btn-quick-add'),
    wordsCounter: document.getElementById('words-counter'),
    wordsTextarea: document.getElementById('words-textarea'),
    btnLoadDefaults: document.getElementById('btn-load-defaults'),
    btnClearWords: document.getElementById('btn-clear-words'),
    btnExportWords: document.getElementById('btn-export-words'),
    btnImportWords: document.getElementById('btn-import-words'),
    importFileInput: document.getElementById('import-file-input'),
    resetRoundCheckbox: document.getElementById('reset-round-checkbox'),
    adminPasswordGroup: document.getElementById('admin-password-group'),
    adminPasswordInput: document.getElementById('admin-password-input'),
    wordsError: document.getElementById('words-error'),

    switchDialog: document.getElementById('switch-dialog'),
    switchForm: document.getElementById('switch-form'),
    switchUsernameInput: document.getElementById('switch-username-input'),
    switchError: document.getElementById('switch-error'),
    switchPlayersBox: document.getElementById('switch-players-box'),
    switchPlayersChips: document.getElementById('switch-players-chips'),
    btnLogoutPlayer: document.getElementById('btn-logout-player'),

    inspectDialog: document.getElementById('inspect-dialog'),
    inspectTitle: document.getElementById('inspect-dialog-title'),
    inspectMeta: document.getElementById('inspect-dialog-meta'),
    inspectGrid: document.getElementById('inspect-grid'),
    btnDeleteInspected: document.getElementById('btn-delete-inspected'),

    confirmDialog: document.getElementById('confirm-dialog'),
    confirmTitle: document.getElementById('confirm-dialog-title'),
    confirmMessage: document.getElementById('confirm-dialog-message'),
    confirmAdminGroup: document.getElementById('confirm-admin-group'),
    confirmAdminPassword: document.getElementById('confirm-admin-password'),
    confirmOk: document.getElementById('confirm-dialog-ok')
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

  // Web Audio API Festive Chimes (zero external audio files)
  function playTone(type) {
    if (!state.soundEnabled) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!audioCtx) audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime;
      const notes = type === 'bingo'
        ? [523.25, 659.25, 783.99, 1046.5]
        : type === 'check'
          ? [659.25, 880]
          : [440];

      notes.forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.type = type === 'bingo' ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);

        gain.gain.setValueAtTime(0.001, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(type === 'bingo' ? 0.14 : 0.07, now + idx * 0.08 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + (type === 'bingo' ? 0.45 : 0.18));

        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + (type === 'bingo' ? 0.5 : 0.22));
      });
    } catch {
      // Ignore audio errors on restricted devices
    }
  }

  // API Helper
  async function api(path, options = {}) {
    const res = await fetch(path, {
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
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
    }, variant === 'bingo' ? 6000 : 3500);
  }

  // Countdown to next New Year (Jan 1, 00:00:00 local time)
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

  // Parse unique words from textarea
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

  // Render Helpers
  function syncFireworksButton() {
    const running = window.SilvesterFireworks ? window.SilvesterFireworks.isRunning() : false;
    el.fireworksText.textContent = running ? 'Feuerwerk aus' : 'Feuerwerk an';
    el.btnToggleFireworks.title = running ? 'Feuerwerk pausieren' : 'Feuerwerk starten';
  }

  function syncSoundButton() {
    el.soundIcon.textContent = state.soundEnabled ? '🔊' : '🔇';
    el.btnToggleSound.setAttribute('aria-pressed', String(state.soundEnabled));
  }

  function renderPlayerChips(container, wrapper, players, onPick) {
    container.innerHTML = '';
    if (!players || players.length === 0) {
      wrapper.classList.add('hidden');
      return;
    }
    wrapper.classList.remove('hidden');
    for (const p of players) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.textContent = p.hasBingo ? `🏆 ${p.username}` : p.username;
      btn.addEventListener('click', () => onPick(p.username));
      container.appendChild(btn);
    }
  }

  function renderBoard(gridEl, cells, gridSize, winningCells, interactive) {
    gridEl.style.setProperty('--grid-size', String(gridSize));
    gridEl.dataset.size = String(gridSize);
    gridEl.innerHTML = '';

    const winningSet = new Set(winningCells || []);

    cells.forEach((cell, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bingo-cell';
      if (cell.checked) btn.classList.add('is-checked');
      if (cell.free) btn.classList.add('is-free');
      if (winningSet.has(idx)) btn.classList.add('is-winning');

      btn.setAttribute('aria-pressed', String(Boolean(cell.checked)));
      if (!interactive || cell.free) {
        btn.disabled = !interactive;
      }

      const textSpan = document.createElement('span');
      textSpan.className = 'bingo-cell-text';
      textSpan.textContent = cell.text;

      const stampSpan = document.createElement('span');
      stampSpan.className = 'bingo-cell-stamp';
      stampSpan.setAttribute('aria-hidden', 'true');
      stampSpan.textContent = winningSet.has(idx) ? '🏆' : '✨';

      btn.appendChild(textSpan);
      if (!cell.free) {
        btn.appendChild(stampSpan);
      }

      if (interactive && !cell.free) {
        btn.addEventListener('click', () => handleToggleCell(idx));
      }

      gridEl.appendChild(btn);
    });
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

  function renderAll() {
    el.roundBadge.textContent = `Runde ${state.round}`;
    el.joinWordSummary.textContent = `${state.words.length} Wörter im Pool · ${state.gridSize}×${state.gridSize} Spielfeld`;

    renderPlayerChips(el.existingPlayersChips, el.existingPlayersBox, state.leaderboard, (name) => {
      joinWithUsername(name);
    });
    renderPlayerChips(el.switchPlayersChips, el.switchPlayersBox, state.leaderboard, (name) => {
      el.switchDialog.close();
      joinWithUsername(name);
    });

    if (!state.player) {
      el.joinSection.classList.remove('hidden');
      el.gameSection.classList.add('hidden');
      el.btnSwitchPlayer.classList.add('hidden');
      return;
    }

    el.joinSection.classList.add('hidden');
    el.gameSection.classList.remove('hidden');
    el.btnSwitchPlayer.classList.remove('hidden');

    const p = state.player;
    const stats = p.stats;

    el.activeUserLabel.textContent = p.username;
    el.playerAvatar.textContent = p.username.charAt(0).toUpperCase();
    el.playerHeading.textContent = p.username;
    el.statChecked.textContent = `${stats.checkedCount} / ${stats.totalCells} abgehakt`;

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

  // Word Editor Sync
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

    const words = parseTextareaWords(el.wordsTextarea.value);
    const required = getRequiredForConfig(gridSize, el.freeCenterCheckbox.checked);

    el.wordsCounter.textContent = `${words.length} / mind. ${required} Wörter`;
    el.wordsCounter.className = words.length >= required
      ? 'pill pill-emerald'
      : 'pill pill-rose';
  }

  function openWordsDialog() {
    el.wordsError.hidden = true;
    el.gridSizeSelect.value = String(state.gridSize);
    el.freeCenterCheckbox.checked = Boolean(state.freeCenter);
    el.wordsTextarea.value = state.words.join('\n');
    el.resetRoundCheckbox.checked = true;
    el.adminPasswordInput.value = '';
    el.adminPasswordGroup.classList.toggle('hidden', !state.settingsProtected);
    updateWordsEditorValidation();
    el.wordsDialog.showModal();
  }

  function openSwitchDialog() {
    el.switchError.hidden = true;
    el.switchUsernameInput.value = '';
    renderPlayerChips(el.switchPlayersChips, el.switchPlayersBox, state.leaderboard, (name) => {
      el.switchDialog.close();
      joinWithUsername(name);
    });
    el.switchDialog.showModal();
  }

  async function openInspectDialog(playerId) {
    try {
      const data = await api(`/api/players/${encodeURIComponent(playerId)}`);
      const p = data.player;
      state.inspectedPlayerId = p.id;
      el.inspectTitle.textContent = `Karte von ${p.username}`;
      el.inspectMeta.textContent = p.stats.fullHouse
        ? `👑 Full House · ${p.stats.checkedCount}/${p.stats.totalCells} Felder`
        : p.stats.hasBingo
          ? `🏆 ${p.stats.bingoCount}× BINGO · ${p.stats.checkedCount}/${p.stats.totalCells} Felder`
          : `${p.stats.checkedCount}/${p.stats.totalCells} Felder abgehakt`;

      renderBoard(el.inspectGrid, p.cells, state.gridSize, p.stats.winningCells, false);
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

  // Server Actions
  async function loadState(usernameOverride = null) {
    const savedName = usernameOverride !== null
      ? usernameOverride
      : (state.player ? state.player.username : localStorage.getItem(STORAGE_KEY_USER) || '');
    const query = savedName ? `?user=${encodeURIComponent(savedName)}` : '';
    const data = await api(`/api/state${query}`);

    state.round = data.round;
    state.gridSize = data.gridSize;
    state.freeCenter = data.freeCenter;
    state.requiredWords = data.requiredWords;
    state.words = data.words;
    if (Array.isArray(data.defaultWords)) {
      state.defaultWords = data.defaultWords;
    }
    state.settingsProtected = Boolean(data.settingsProtected);
    state.leaderboard = data.leaderboard || [];
    state.player = data.player || null;

    if (savedName && !state.player) {
      localStorage.removeItem(STORAGE_KEY_USER);
    }

    renderAll();
  }

  async function joinWithUsername(rawName, errorTarget = el.joinError) {
    errorTarget.hidden = true;
    const trimmed = String(rawName || '').trim();
    if (!trimmed) {
      errorTarget.textContent = 'Bitte gib einen Benutzernamen ein.';
      errorTarget.hidden = false;
      return false;
    }

    try {
      const data = await api('/api/players/join', {
        method: 'POST',
        body: JSON.stringify({ username: trimmed })
      });
      localStorage.setItem(STORAGE_KEY_USER, data.player.username);
      state.player = data.player;
      if (data.state) {
        state.round = data.state.round;
        state.gridSize = data.state.gridSize;
        state.freeCenter = data.state.freeCenter;
        state.words = data.state.words;
        state.leaderboard = data.state.leaderboard;
      }
      renderAll();
      showToast(
        data.created
          ? `🎆 Willkommen, ${data.player.username}! Deine Karte wurde gemischt.`
          : `✨ Willkommen zurück, ${data.player.username}!`
      );
      return true;
    } catch (err) {
      errorTarget.textContent = err.message;
      errorTarget.hidden = false;
      return false;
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

      if (data.newFullHouse || data.newBingo) {
        playTone('bingo');
        if (window.SilvesterFireworks) window.SilvesterFireworks.celebrate();
        showToast(
          data.newFullHouse
            ? `👑 FULL HOUSE! Wahnsinn, ${state.player.username}!`
            : `🏆 BINGO! Glückwunsch, ${state.player.username}!`,
          'bingo'
        );
      } else {
        const isNowChecked = Boolean(state.player.cells[index] && state.player.cells[index].checked);
        playTone(isNowChecked ? 'check' : 'uncheck');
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
      requireAdmin: state.settingsProtected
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
    const words = parseTextareaWords(el.wordsTextarea.value);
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
    if (!state.inspectedPlayerId) return;
    const targetId = state.inspectedPlayerId;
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
        localStorage.removeItem(STORAGE_KEY_USER);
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
    eventSource = new EventSource('/api/events');

    eventSource.addEventListener('connected', () => {
      el.liveStatus.textContent = '● Live';
      el.liveStatus.classList.remove('offline');
    });

    eventSource.addEventListener('state', (e) => {
      try {
        const data = JSON.parse(e.data);
        if (Array.isArray(data.leaderboard)) {
          state.leaderboard = data.leaderboard;
          renderLeaderboard();
          renderPlayerChips(el.existingPlayersChips, el.existingPlayersBox, state.leaderboard, (name) => {
            joinWithUsername(name);
          });
        }
        // If current player was modified from another tab/device, refresh card
        if (state.player && data.playerId === state.player.id) {
          loadState();
        }
      } catch {
        // ignore parse errors
      }
    });

    eventSource.addEventListener('bingo', (e) => {
      try {
        const data = JSON.parse(e.data);
        if (!state.player || data.playerId !== state.player.id) {
          playTone('bingo');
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
    // Close buttons for native dialogs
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

    el.switchForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const ok = await joinWithUsername(el.switchUsernameInput.value, el.switchError);
      if (ok) el.switchDialog.close();
    });

    el.btnLogoutPlayer.addEventListener('click', () => {
      state.player = null;
      localStorage.removeItem(STORAGE_KEY_USER);
      el.switchDialog.close();
      el.usernameInput.value = '';
      renderAll();
    });

    el.btnOpenWords.addEventListener('click', openWordsDialog);
    el.btnWelcomeWords.addEventListener('click', openWordsDialog);
    el.btnSwitchPlayer.addEventListener('click', openSwitchDialog);
    el.btnShuffleMine.addEventListener('click', handleShuffleMyBoard);
    el.btnNewRound.addEventListener('click', handleNewRound);
    el.btnDeleteInspected.addEventListener('click', handleDeleteInspectedPlayer);

    el.btnCelebrate.addEventListener('click', () => {
      playTone('bingo');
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

    el.btnToggleSound.addEventListener('click', () => {
      state.soundEnabled = !state.soundEnabled;
      localStorage.setItem(STORAGE_KEY_SOUND, state.soundEnabled ? 'on' : 'off');
      syncSoundButton();
      if (state.soundEnabled) playTone('check');
    });

    // Word Editor interactions
    el.gridSizeSelect.addEventListener('change', updateWordsEditorValidation);
    el.freeCenterCheckbox.addEventListener('change', updateWordsEditorValidation);
    el.wordsTextarea.addEventListener('input', updateWordsEditorValidation);
    el.wordsForm.addEventListener('submit', handleSaveWords);

    const appendQuickWord = () => {
      const value = el.quickWordInput.value.trim().replace(/\s+/g, ' ');
      if (!value) return;
      const existing = parseTextareaWords(el.wordsTextarea.value);
      const exists = existing.some((w) => w.toLocaleLowerCase('de-DE') === value.toLocaleLowerCase('de-DE'));
      if (!exists) {
        const prefix = el.wordsTextarea.value.trim();
        el.wordsTextarea.value = prefix ? `${prefix}\n${value}` : value;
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
        el.wordsTextarea.value = state.defaultWords.join('\n');
        updateWordsEditorValidation();
      }
    });

    el.btnClearWords.addEventListener('click', () => {
      el.wordsTextarea.value = '';
      updateWordsEditorValidation();
      el.wordsTextarea.focus();
    });

    el.btnExportWords.addEventListener('click', () => {
      const words = parseTextareaWords(el.wordsTextarea.value);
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
        if (file.name.toLowerCase().endsWith('.json')) {
          const parsed = JSON.parse(text);
          const importedWords = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed.words)
              ? parsed.words
              : [];
          el.wordsTextarea.value = importedWords.join('\n');
          if (parsed && [3, 4, 5].includes(Number(parsed.gridSize))) {
            el.gridSizeSelect.value = String(parsed.gridSize);
          }
          if (parsed && typeof parsed.freeCenter === 'boolean') {
            el.freeCenterCheckbox.checked = parsed.freeCenter;
          }
        } else {
          el.wordsTextarea.value = text;
        }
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
  syncSoundButton();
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
