'use strict';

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

function createInitialState() {
  return {
    version: 1,
    round: 1,
    gridSize: 5,
    freeCenter: true,
    words: DEFAULT_WORDS.slice(),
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
          cells: player.cells.map((c) => ({
            text: String(c && c.text ? c.text : ''),
            checked: Boolean(c && c.checked),
            free: Boolean(c && c.free)
          }))
        };
      }
    }

    return {
      version: 1,
      round: Number.isInteger(parsed.round) && parsed.round > 0 ? parsed.round : 1,
      gridSize,
      freeCenter: hasFreeCenterTile(gridSize, freeCenter),
      words: safeWords,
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

  _formatPlayer(player) {
    const stats = evaluateBoard(player.cells, this.state.gridSize);
    return {
      id: player.id,
      username: player.username,
      joinedAt: player.joinedAt,
      updatedAt: player.updatedAt,
      firstBingoAt: player.firstBingoAt,
      cells: player.cells,
      stats
    };
  }

  getLeaderboard() {
    const list = Object.values(this.state.players).map((player) => {
      const stats = evaluateBoard(player.cells, this.state.gridSize);
      return {
        id: player.id,
        username: player.username,
        joinedAt: player.joinedAt,
        updatedAt: player.updatedAt,
        firstBingoAt: player.firstBingoAt,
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

  getPublicState(activePlayerId = null) {
    const activePlayer = activePlayerId && this.state.players[activePlayerId]
      ? this._formatPlayer(this.state.players[activePlayerId])
      : null;

    return {
      round: this.state.round,
      gridSize: this.state.gridSize,
      freeCenter: this.state.freeCenter,
      requiredWords: getRequiredWordCount(this.state.gridSize, this.state.freeCenter),
      words: this.state.words.slice(),
      updatedAt: this.state.updatedAt,
      playerCount: Object.keys(this.state.players).length,
      leaderboard: this.getLeaderboard(),
      player: activePlayer
    };
  }

  getPlayer(playerId) {
    const player = this.state.players[playerId];
    if (!player) return null;
    return this._formatPlayer(player);
  }

  async joinPlayer(rawUsername) {
    const validated = validateUsername(rawUsername);
    if (!validated.ok) {
      const err = new Error(validated.error);
      err.statusCode = 400;
      throw err;
    }

    const { id, name } = validated;
    const existing = this.state.players[id];
    if (existing) {
      // Update display casing if user typed a slightly different capitalization
      if (existing.username !== name) {
        existing.username = name;
        existing.updatedAt = new Date().toISOString();
        await this._persist();
      }
      return { created: false, player: this._formatPlayer(existing) };
    }

    const now = new Date().toISOString();
    const cells = generateCard(this.state.words, this.state.gridSize, this.state.freeCenter);
    const player = {
      id,
      username: name,
      joinedAt: now,
      updatedAt: now,
      firstBingoAt: null,
      cells
    };
    this.state.players[id] = player;
    this.state.updatedAt = now;
    await this._persist();

    return { created: true, player: this._formatPlayer(player) };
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
