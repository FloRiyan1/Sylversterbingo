'use strict';

const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const path = require('node:path');
const { URL } = require('node:url');
const { usernameToId, DEFAULT_WORDS } = require('./bingo');
const { createShowsService } = require('./shows');

const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const MAX_BODY_BYTES = 512 * 1024;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json'
};

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        const err = new Error('Anfrage ist zu groß.');
        err.statusCode = 413;
        reject(err);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(JSON.parse(text));
      } catch {
        const err = new Error('Ungültiges JSON-Format.');
        err.statusCode = 400;
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function getPlayerToken(req, body = null) {
  const headerToken = req.headers['x-player-token'];
  if (typeof headerToken === 'string' && headerToken.trim()) {
    return headerToken.trim();
  }
  if (body && typeof body.token === 'string' && body.token.trim()) {
    return body.token.trim();
  }
  return '';
}

function createApp({ store, adminPassword = process.env.ADMIN_PASSWORD || '', showsService = null }) {
  const sseClients = new Set();
  const shows = showsService || createShowsService();

  function broadcast(eventName, payload) {
    const frame = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
    for (const res of sseClients) {
      try {
        res.write(frame);
      } catch {
        sseClients.delete(res);
      }
    }
  }

  function hasAdminPasswordConfigured() {
    return Boolean(adminPassword && adminPassword.trim().length > 0);
  }

  function matchesAdminPassword(req, body) {
    if (!hasAdminPasswordConfigured()) return false;
    const headerPin = req.headers['x-admin-password'] || '';
    const provided = typeof headerPin === 'string' && headerPin
      ? headerPin
      : (body && typeof body.adminPassword === 'string' ? body.adminPassword : (body && typeof body.password === 'string' ? body.password : ''));
    if (!provided) return false;
    const a = Buffer.from(adminPassword, 'utf8');
    const b = Buffer.from(provided, 'utf8');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  }

  function isHostRequest(req, body) {
    if (hasAdminPasswordConfigured()) {
      return matchesAdminPassword(req, body);
    }
    const token = getPlayerToken(req, body);
    return store.isTokenHost(token);
  }

  function canEditWords(req, body) {
    if (isHostRequest(req, body)) return true;
    const token = getPlayerToken(req, body);
    if (hasAdminPasswordConfigured()) {
      const player = store.findPlayerByToken(token);
      return Boolean(player && player.canEditWords);
    }
    return store.canTokenEditWords(token);
  }

  function applyRequestPermissions(req, state) {
    const adminConfigured = hasAdminPasswordConfigured();
    state.settingsProtected = adminConfigured;
    if (adminConfigured) {
      const adminOk = matchesAdminPassword(req);
      const unlockedEditor = Boolean(state.player && state.player.authenticated && state.player.canEditWords);
      state.permissions = {
        isHost: adminOk,
        canEditWords: adminOk || unlockedEditor
      };
    }
    return state;
  }

  async function serveStatic(res, rawPathname) {
    const ext = path.extname(rawPathname);
    if (!ext && rawPathname !== '/' && !rawPathname.endsWith('/')) {
      res.writeHead(301, { Location: `${rawPathname}/` });
      res.end();
      return;
    }

    let targetFile = rawPathname;
    if (!ext || rawPathname.endsWith('/')) {
      targetFile = '/index.html';
    } else {
      const baseName = path.posix.basename(rawPathname);
      targetFile = `/${baseName}`;
    }

    const safePath = path.normalize(targetFile).replace(/^(\.\.[/\\])+/, '');
    const fullPath = path.resolve(PUBLIC_DIR, `.${path.sep}${safePath}`);

    if (!fullPath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Forbidden');
      return;
    }

    try {
      const stat = await fs.stat(fullPath);
      if (!stat.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      const fileExt = path.extname(fullPath).toLowerCase();
      const contentType = MIME_TYPES[fileExt] || 'application/octet-stream';
      const data = await fs.readFile(fullPath);
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache'
      });
      res.end(data);
    } catch (err) {
      if (err && err.code === 'ENOENT') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Not Found');
        return;
      }
      throw err;
    }
  }

  async function handler(req, res) {
    try {
      const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const rawPathname = url.pathname;
      const apiIdx = rawPathname.indexOf('/api/');
      const pathname = apiIdx !== -1 ? rawPathname.slice(apiIdx) : rawPathname;
      const method = req.method || 'GET';

      // SSE endpoint for real-time updates
      if (method === 'GET' && pathname === '/api/events') {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive'
        });
        res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
        sseClients.add(res);

        const heartbeat = setInterval(() => {
          try {
            res.write(': ping\n\n');
          } catch {
            clearInterval(heartbeat);
            sseClients.delete(res);
          }
        }, 25000);

        req.on('close', () => {
          clearInterval(heartbeat);
          sseClients.delete(res);
        });
        return;
      }

      // Verify Host password (for multi-device Host unlock)
      if (method === 'POST' && pathname === '/api/host/verify') {
        const body = await readJsonBody(req);
        if (!hasAdminPasswordConfigured()) {
          sendJson(res, 400, { error: 'Kein Host-Passwort auf dem Server konfiguriert.' });
          return;
        }
        if (!matchesAdminPassword(req, body)) {
          sendJson(res, 401, { error: 'Falsches Host-Passwort.' });
          return;
        }
        sendJson(res, 200, { ok: true, isHost: true });
        return;
      }

      // Global NYE Fireworks & Shows feed (cached live discovery + catalog)
      if (method === 'GET' && pathname === '/api/shows') {
        const forceRefresh = url.searchParams.get('refresh') === '1';
        const data = await shows.getShows({ forceRefresh });
        sendJson(res, 200, data);
        return;
      }

      // Health / State
      if (method === 'GET' && pathname === '/api/state') {
        const rawUser = url.searchParams.get('user');
        const playerId = rawUser ? usernameToId(rawUser) : null;
        const token = getPlayerToken(req);
        const state = store.getPublicState(playerId, token);
        applyRequestPermissions(req, state);
        state.defaultWords = DEFAULT_WORDS;
        sendJson(res, 200, state);
        return;
      }

      // Join or resume player by username
      if (method === 'POST' && pathname === '/api/players/join') {
        const body = await readJsonBody(req);
        const providedToken = getPlayerToken(req, body);
        const result = await store.joinPlayer(body.username, providedToken, {
          autoAssignHost: !hasAdminPasswordConfigured()
        });
        const activeToken = result.token || providedToken;
        const publicState = store.getPublicState(result.player.id, activeToken);
        applyRequestPermissions(req, publicState);

        if (result.created) {
          broadcast('state', {
            reason: 'player_joined',
            username: result.player.username,
            hostPlayerId: publicState.hostPlayerId,
            hostUsername: publicState.hostUsername,
            leaderboard: publicState.leaderboard,
            playerCount: publicState.playerCount
          });
        }
        sendJson(res, result.created ? 201 : 200, {
          created: result.created,
          token: result.token,
          player: result.player,
          state: publicState
        });
        return;
      }

      // Player-specific routes: /api/players/:id(/toggle|/shuffle|/editor)?
      const playerMatch = pathname.match(/^\/api\/players\/([^/]+)(?:\/(toggle|shuffle|editor))?$/);
      if (playerMatch) {
        const rawId = decodeURIComponent(playerMatch[1]);
        const playerId = usernameToId(rawId);
        const action = playerMatch[2] || '';

        if (method === 'GET' && !action) {
          const player = store.getPlayer(playerId);
          if (!player) {
            sendJson(res, 404, { error: 'Spieler wurde nicht gefunden.' });
            return;
          }
          sendJson(res, 200, { player });
          return;
        }

        if (method === 'POST' && action === 'toggle') {
          const body = await readJsonBody(req);
          const token = getPlayerToken(req, body);
          const result = await store.toggleCell(playerId, Number(body.index));
          const refreshedPlayer = store.getPlayer(playerId, token);
          const leaderboard = store.getLeaderboard();

          broadcast('state', {
            reason: 'cell_toggled',
            playerId: refreshedPlayer.id,
            username: refreshedPlayer.username,
            leaderboard,
            playerCount: leaderboard.length
          });

          if (result.newBingo || result.newFullHouse) {
            broadcast('bingo', {
              playerId: refreshedPlayer.id,
              username: refreshedPlayer.username,
              bingoCount: refreshedPlayer.stats.bingoCount,
              fullHouse: result.newFullHouse
            });
          }

          sendJson(res, 200, {
            player: refreshedPlayer,
            newBingo: result.newBingo,
            newFullHouse: result.newFullHouse,
            leaderboard
          });
          return;
        }

        if (method === 'POST' && action === 'shuffle') {
          const token = getPlayerToken(req);
          await store.shufflePlayerBoard(playerId);
          const player = store.getPlayer(playerId, token);
          const leaderboard = store.getLeaderboard();
          broadcast('state', {
            reason: 'player_shuffled',
            playerId: player.id,
            username: player.username,
            leaderboard,
            playerCount: leaderboard.length
          });
          sendJson(res, 200, { player, leaderboard });
          return;
        }

        if (method === 'POST' && action === 'editor') {
          const body = await readJsonBody(req);
          if (!isHostRequest(req, body)) {
            sendJson(res, 403, {
              error: 'Nur der Host (erster Login) darf andere Spieler zum Bearbeiten freischalten.'
            });
            return;
          }
          const updated = await store.setPlayerEditorPermission(playerId, Boolean(body.canEditWords));
          const leaderboard = store.getLeaderboard();
          broadcast('permissions_updated', {
            playerId: updated.id,
            username: updated.username,
            canEditWords: updated.canEditWords,
            leaderboard
          });
          sendJson(res, 200, { player: updated, leaderboard });
          return;
        }

        if (method === 'DELETE' && !action) {
          const token = getPlayerToken(req);
          const caller = store.findPlayerByToken(token);
          const allowed = isHostRequest(req) || (caller && caller.id === playerId);
          if (!allowed) {
            sendJson(res, 403, {
              error: 'Nur der Host darf andere Spieler aus der Runde entfernen.'
            });
            return;
          }
          await store.deletePlayer(playerId);
          const state = store.getPublicState();
          broadcast('state', {
            reason: 'player_removed',
            playerId,
            hostPlayerId: state.hostPlayerId,
            hostUsername: state.hostUsername,
            leaderboard: state.leaderboard,
            playerCount: state.playerCount
          });
          sendJson(res, 200, { deleted: true, leaderboard: state.leaderboard });
          return;
        }
      }

      // Update custom words & game settings (Host or unlocked Editor only)
      if (method === 'PUT' && pathname === '/api/words') {
        const body = await readJsonBody(req);
        if (!canEditWords(req, body)) {
          sendJson(res, 403, {
            error: 'Nur der Host (erster Login) oder freigeschaltete Spieler dürfen die Wörter bearbeiten.'
          });
          return;
        }
        const result = await store.updateSettings({
          words: body.words,
          gridSize: body.gridSize,
          freeCenter: body.freeCenter,
          resetRound: body.resetRound
        });
        result.state.settingsProtected = hasAdminPasswordConfigured();
        broadcast('words_updated', {
          roundReset: result.roundReset,
          round: result.state.round,
          gridSize: result.state.gridSize,
          freeCenter: result.state.freeCenter,
          wordCount: result.state.words.length,
          leaderboard: result.state.leaderboard
        });
        sendJson(res, 200, result);
        return;
      }

      // Reset round (new cards for everyone — Host or unlocked Editor only)
      if (method === 'POST' && pathname === '/api/round/reset') {
        const body = await readJsonBody(req);
        if (!canEditWords(req, body)) {
          sendJson(res, 403, {
            error: 'Nur der Host oder freigeschaltete Spieler dürfen eine neue Runde starten.'
          });
          return;
        }
        const state = await store.resetRound();
        state.settingsProtected = hasAdminPasswordConfigured();
        broadcast('round_reset', {
          round: state.round,
          leaderboard: state.leaderboard
        });
        sendJson(res, 200, { state });
        return;
      }

      // Static frontend files
      if (method === 'GET' || method === 'HEAD') {
        await serveStatic(res, rawPathname);
        return;
      }

      sendJson(res, 405, { error: 'Method Not Allowed' });
    } catch (err) {
      const status = err && err.statusCode ? err.statusCode : 500;
      const message = status >= 500 ? 'Interner Serverfehler.' : err.message;
      if (status >= 500) {
        console.error('[Silvester-Bingo] Server error:', err);
      }
      sendJson(res, status, { error: message });
    }
  }

  handler.closeAllStreams = () => {
    for (const res of sseClients) {
      try {
        res.end();
      } catch {
        // ignore
      }
    }
    sseClients.clear();
  };

  return handler;
}

module.exports = { createApp };
