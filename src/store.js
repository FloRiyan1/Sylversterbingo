'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const {
  DEFAULT_WORDS,
  validateUsername,
  sanitizeWords,
  isValidGridSize,
  hasFreeCenterTile,
  getRequiredWordCount,
  generateCard,
  evaluateBoard
} = require('./bingo');

function generateToken() {
  return crypto.randomBytes(24).toString('hex');
}

function createInitialState() {
  return {
    version: 2,
    round: 1,
    gridSize: 5,
    freeCenter: true,
    words: DEFAULT_WORDS.slice(),
    hostPlayerId: null,
    updatedAt: new Date().toISOString(),
    players: {}
  };
}

class BingoStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.state = createInitialState();
    this._writeQueue = Promise.resolve();
  }

  async init() {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      this.state = this._hydrate(parsed);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        this.state = createInitialState();
        await this._persist();
      } else {
        throw err;
      }
    }
  }

  _hydrate(parsed) {
    const base = createInitialState();
    if (!parsed || typeof parsed !== 'object') return base;

    const gridSize = isValidGridSize(parsed.gridSize) ? parsed.gridSize : base.gridSize;
    const freeCenter = typeof parsed.freeCenter === 'boolean' ? parsed.freeCenter : base.freeCenter;
    const words = sanitizeWords(parsed.words);
    const required = getRequiredWordCount(gridSize, freeCenter);
    const safeWords = words.length >= required ? words : base.words;

    const players = {};
    if (parsed.players && typeof parsed.players === 'object') {
      for (const [id, player] of Object.entries(parsed.players)) {
        if (!player || typeof player !== 'object' || !Array.isArray(player.cells)) continue;
        players[id] = {
          id,
          username: String(player.username || id),
          joinedAt: player.joinedAt || new Date().toISOString(),
          updatedAt: player.updatedAt || new Date().toISOString(),
          firstBingoAt: player.firstBingoAt || null,
          canEditWords: Boolean(player.canEditWords),
          token: typeof player.token === 'string' && player.token.length >= 16
            ? player.token
            : generateToken(),
          cells: player.cells.map((c) => ({
            text: String(c && c.text ? c.text : ''),
            checked: Boolean(c && c.checked),
            free: Boolean(c && c.free)
          }))
        };
      }
    }

    let hostPlayerId =
      typeof parsed.hostPlayerId === 'string' && players[parsed.hostPlayerId]
        ? parsed.hostPlayerId
        : null;

    if (!hostPlayerId) {
      const sortedPlayers = Object.values(players).sort((a, b) =>
        a.joinedAt.localeCompare(b.joinedAt)
      );
      if (sortedPlayers.length > 0) {
        hostPlayerId = sortedPlayers[0].id;
      }
    }

    if (hostPlayerId && players[hostPlayerId]) {
      players[hostPlayerId].canEditWords = true;
    }

    return {
      version: 2,
      round: Number.isInteger(parsed.round) && parsed.round > 0 ? parsed.round : 1,
      gridSize,
      freeCenter: hasFreeCenterTile(gridSize, freeCenter),
      words: safeWords,
      hostPlayerId,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      players
    };
  }

  _persist() {
    const snapshot = JSON.stringify(this.state, null, 2);
    const tmpPath = `${this.filePath}.${process.pid}.${Date.now()}.tmp`;

    this._writeQueue = this._writeQueue.then(async () => {
      await fs.mkdir(path.dirname(this.filePath), { recursive: true });
      await fs.writeFile(tmpPath, snapshot, 'utf8');
      await fs.rename(tmpPath, this.filePath);
    });

    return this._writeQueue;
  }

  _matchesToken(player, token) {
    if (!player || typeof token !== 'string' || !token || !player.token) return false;
    const a = Buffer.from(player.token, 'utf8');
    const b = Buffer.from(token, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  findPlayerByToken(token) {
    if (typeof token !== 'string' || !token) return null;
    for (const player of Object.values(this.state.players)) {
      if (this._matchesToken(player, token)) {
        return player;
      }
    }
    return null;
  }

  _formatPlayer(player, authToken = null) {
    const stats = evaluateBoard(player.cells, this.state.gridSize);
    const isHost = player.id === this.state.hostPlayerId;
    const canEditWords = isHost || Boolean(player.canEditWords);
    const authenticated = this._matchesToken(player, authToken);

    return {
      id: player.id,
      username: player.username,
      joinedAt: player.joinedAt,
      updatedAt: player.updatedAt,
      firstBingoAt: player.firstBingoAt,
      isHost,
      canEditWords,
      authenticated,
      cells: player.cells,
      stats
    };
  }

  getLeaderboard() {
    const list = Object.values(this.state.players).map((player) => {
      const stats = evaluateBoard(player.cells, this.state.gridSize);
      const isHost = player.id === this.state.hostPlayerId;
      return {
        id: player.id,
        username: player.username,
        joinedAt: player.joinedAt,
        updatedAt: player.updatedAt,
        firstBingoAt: player.firstBingoAt,
        isHost,
        canEditWords: isHost || Boolean(player.canEditWords),
        checkedCount: stats.checkedCount,
        totalCells: stats.totalCells,
        bingoCount: stats.bingoCount,
        hasBingo: stats.hasBingo,
        fullHouse: stats.fullHouse
      };
    });

    list.sort((a, b) => {
      if (b.fullHouse !== a.fullHouse) return b.fullHouse ? 1 : -1;
      if (b.bingoCount !== a.bingoCount) return b.bingoCount - a.bingoCount;
      if (a.firstBingoAt && b.firstBingoAt && a.firstBingoAt !== b.firstBingoAt) {
        return a.firstBingoAt.localeCompare(b.firstBingoAt);
      }
      if (b.checkedCount !== a.checkedCount) return b.checkedCount - a.checkedCount;
      return a.username.localeCompare(b.username, 'de-DE');
    });

    return list;
  }

  getPublicState(activePlayerId = null, authToken = null) {
    const rawActive = activePlayerId && this.state.players[activePlayerId]
      ? this.state.players[activePlayerId]
      : null;
    const activePlayer = rawActive ? this._formatPlayer(rawActive, authToken) : null;
    const hostPlayer = this.state.hostPlayerId ? this.state.players[this.state.hostPlayerId] : null;

    return {
      round: this.state.round,
      gridSize: this.state.gridSize,
      freeCenter: this.state.freeCenter,
      requiredWords: getRequiredWordCount(this.state.gridSize, this.state.freeCenter),
      words: this.state.words.slice(),
      hostPlayerId: this.state.hostPlayerId,
      hostUsername: hostPlayer ? hostPlayer.username : null,
      updatedAt: this.state.updatedAt,
      playerCount: Object.keys(this.state.players).length,
      leaderboard: this.getLeaderboard(),
      player: activePlayer,
      permissions: {
        isHost: Boolean(activePlayer && activePlayer.authenticated && activePlayer.isHost),
        canEditWords: Boolean(activePlayer && activePlayer.authenticated && activePlayer.canEditWords)
      }
    };
  }

  getPlayer(playerId, authToken = null) {
    const player = this.state.players[playerId];
    if (!player) return null;
    return this._formatPlayer(player, authToken);
  }

  canTokenEditWords(token) {
    const player = this.findPlayerByToken(token);
    if (!player) return false;
    return player.id === this.state.hostPlayerId || Boolean(player.canEditWords);
  }

  isTokenHost(token) {
    const player = this.findPlayerByToken(token);
    if (!player) return false;
    return player.id === this.state.hostPlayerId;
  }

  async joinPlayer(rawUsername, providedToken = null, { autoAssignHost = true } = {}) {
    const validated = validateUsername(rawUsername);
    if (!validated.ok) {
      const err = new Error(validated.error);
      err.statusCode = 400;
      throw err;
    }

    const { id, name } = validated;
    const existing = this.state.players[id];
    if (existing) {
      const authenticated = this._matchesToken(existing, providedToken);
      if (authenticated && existing.username !== name) {
        existing.username = name;
        existing.updatedAt = new Date().toISOString();
        await this._persist();
      }
      return {
        created: false,
        token: authenticated ? existing.token : null,
        player: this._formatPlayer(existing, providedToken)
      };
    }

    const now = new Date().toISOString();
    const isFirstPlayer =
      autoAssignHost && (!this.state.hostPlayerId || Object.keys(this.state.players).length === 0);
    const token = generateToken();
    const cells = generateCard(this.state.words, this.state.gridSize, this.state.freeCenter);

    const player = {
      id,
      username: name,
      joinedAt: now,
      updatedAt: now,
      firstBingoAt: null,
      canEditWords: isFirstPlayer,
      token,
      cells
    };

    this.state.players[id] = player;
    if (isFirstPlayer) {
      this.state.hostPlayerId = id;
    }
    this.state.updatedAt = now;
    await this._persist();

    return {
      created: true,
      token,
      player: this._formatPlayer(player, token)
    };
  }

  async setPlayerEditorPermission(targetPlayerId, canEditWords) {
    const player = this.state.players[targetPlayerId];
    if (!player) {
      const err = new Error('Spieler wurde nicht gefunden.');
      err.statusCode = 404;
      throw err;
    }

    if (player.id === this.state.hostPlayerId && !canEditWords) {
      const err = new Error('Dem Host können die Bearbeitungsrechte nicht entzogen werden.');
      err.statusCode = 400;
      throw err;
    }

    player.canEditWords = Boolean(canEditWords);
    const now = new Date().toISOString();
    player.updatedAt = now;
    this.state.updatedAt = now;
    await this._persist();

    return this._formatPlayer(player);
  }

  async toggleCell(playerId, index) {
    const player = this.state.players[playerId];
    if (!player) {
      const err = new Error('Spieler wurde nicht gefunden.');
      err.statusCode = 404;
      throw err;
    }

    if (!Number.isInteger(index) || index < 0 || index >= player.cells.length) {
      const err = new Error('Ungültige Feldposition.');
      err.statusCode = 400;
      throw err;
    }

    const cell = player.cells[index];
    if (cell.free) {
      return {
        player: this._formatPlayer(player),
        newBingo: false,
        newFullHouse: false
      };
    }

    const before = evaluateBoard(player.cells, this.state.gridSize);
    cell.checked = !cell.checked;
    const now = new Date().toISOString();
    player.updatedAt = now;
    this.state.updatedAt = now;

    const after = evaluateBoard(player.cells, this.state.gridSize);
    if (after.hasBingo && !player.firstBingoAt) {
      player.firstBingoAt = now;
    } else if (!after.hasBingo) {
      player.firstBingoAt = null;
    }

    await this._persist();

    return {
      player: this._formatPlayer(player),
      newBingo: after.bingoCount > before.bingoCount,
      newFullHouse: after.fullHouse && !before.fullHouse
    };
  }

  async shufflePlayerBoard(playerId) {
    const player = this.state.players[playerId];
    if (!player) {
      const err = new Error('Spieler wurde nicht gefunden.');
      err.statusCode = 404;
      throw err;
    }

    const now = new Date().toISOString();
    player.cells = generateCard(this.state.words, this.state.gridSize, this.state.freeCenter);
    player.firstBingoAt = null;
    player.updatedAt = now;
    this.state.updatedAt = now;

    await this._persist();
    return this._formatPlayer(player);
  }

  async deletePlayer(playerId) {
    if (!this.state.players[playerId]) {
      const err = new Error('Spieler wurde nicht gefunden.');
      err.statusCode = 404;
      throw err;
    }
    delete this.state.players[playerId];

    // If the host was removed, promote the earliest remaining editor or earliest remaining player
    if (this.state.hostPlayerId === playerId) {
      const remaining = Object.values(this.state.players).sort((a, b) => {
        if (Boolean(b.canEditWords) !== Boolean(a.canEditWords)) {
          return b.canEditWords ? 1 : -1;
        }
        return a.joinedAt.localeCompare(b.joinedAt);
      });
      if (remaining.length > 0) {
        this.state.hostPlayerId = remaining[0].id;
        remaining[0].canEditWords = true;
      } else {
        this.state.hostPlayerId = null;
      }
    }

    this.state.updatedAt = new Date().toISOString();
    await this._persist();
    return true;
  }

  async updateSettings({ words, gridSize, freeCenter, resetRound = false }) {
    const nextGridSize = gridSize !== undefined ? Number(gridSize) : this.state.gridSize;
    if (!isValidGridSize(nextGridSize)) {
      const err = new Error('Ungültige Spielfeldgröße. Erlaubt sind 3, 4 oder 5.');
      err.statusCode = 400;
      throw err;
    }

    const nextFreeCenter = hasFreeCenterTile(
      nextGridSize,
      freeCenter !== undefined ? Boolean(freeCenter) : this.state.freeCenter
    );

    const nextWords = words !== undefined ? sanitizeWords(words) : this.state.words.slice();
    const required = getRequiredWordCount(nextGridSize, nextFreeCenter);
    if (nextWords.length < required) {
      const err = new Error(
        `Für ein ${nextGridSize}×${nextGridSize}-Bingo ${nextFreeCenter ? 'mit Freifeld ' : ''}werden mindestens ${required} eindeutige Wörter benötigt (aktuell: ${nextWords.length}).`
      );
      err.statusCode = 400;
      throw err;
    }

    const layoutChanged =
      nextGridSize !== this.state.gridSize || nextFreeCenter !== this.state.freeCenter;
    const shouldReset = Boolean(resetRound) || layoutChanged;

    this.state.words = nextWords;
    this.state.gridSize = nextGridSize;
    this.state.freeCenter = nextFreeCenter;
    const now = new Date().toISOString();
    this.state.updatedAt = now;

    if (shouldReset) {
      this.state.round += 1;
      for (const player of Object.values(this.state.players)) {
        player.cells = generateCard(nextWords, nextGridSize, nextFreeCenter);
        player.firstBingoAt = null;
        player.updatedAt = now;
      }
    }

    await this._persist();
    return {
      roundReset: shouldReset,
      state: this.getPublicState()
    };
  }

  async resetRound() {
    const now = new Date().toISOString();
    this.state.round += 1;
    this.state.updatedAt = now;

    for (const player of Object.values(this.state.players)) {
      player.cells = generateCard(this.state.words, this.state.gridSize, this.state.freeCenter);
      player.firstBingoAt = null;
      player.updatedAt = now;
    }

    await this._persist();
    return this.getPublicState();
  }
}

module.exports = { BingoStore, createInitialState };
