'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const {
  DEFAULT_WORDS,
  validateUsername,
  sanitizeWords,
  generateCard,
  evaluateBoard
} = require('../src/bingo');
const { BingoStore } = require('../src/store');
const { createApp } = require('../src/app');
const {
  parseCountText,
  formatGermanViews,
  matchVideoToCityId,
  computeCityMidnightInfo,
  createShowsService
} = require('../src/shows');

async function createTempDataFile() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'silvester-bingo-test-'));
  return { dir, filePath: path.join(dir, 'bingo.json') };
}

function startTestServer(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${port}`
      });
    });
  });
}

test('validateUsername normalizes whitespace and rejects empty/oversized names', () => {
  const valid = validateUsername('  Flo   Riyan  ');
  assert.equal(valid.ok, true);
  assert.equal(valid.name, 'Flo Riyan');
  assert.equal(valid.id, 'flo riyan');

  assert.equal(validateUsername('   ').ok, false);
  assert.equal(validateUsername('a'.repeat(33)).ok, false);
});

test('sanitizeWords trims, deduplicates case-insensitively, and drops empty entries', () => {
  const longValidWord = 'Jemand sagt „Das war\'s jetzt wirklich mit Alkohol“ und trinkt fünf Minuten später weiter';
  const tooLongWord = 'x'.repeat(121);
  const cleaned = sanitizeWords(['  Sekt ', 'sekt', '', '  ', 'Feuerwerk', 'FEUERWERK', 'Raclette', longValidWord, tooLongWord]);
  assert.deepEqual(cleaned, ['Sekt', 'Feuerwerk', 'Raclette', longValidWord]);
  assert.equal(DEFAULT_WORDS.length, 29);
});

test('generateCard creates 5x5 with free center and evaluates rows, cols, diagonals, and full house', () => {
  const card = generateCard(DEFAULT_WORDS, 5, true);
  assert.equal(card.length, 25);
  assert.equal(card[12].free, true);
  assert.equal(card[12].checked, true);

  let stats = evaluateBoard(card, 5);
  assert.equal(stats.checkedCount, 1);
  assert.equal(stats.hasBingo, false);

  // Complete top row (0..4)
  for (let i = 0; i < 5; i += 1) card[i].checked = true;
  stats = evaluateBoard(card, 5);
  assert.equal(stats.hasBingo, true);
  assert.equal(stats.bingoCount, 1);
  assert.deepEqual(stats.winningCells, [0, 1, 2, 3, 4]);

  // Complete main diagonal (0, 6, 12, 18, 24)
  for (const idx of [0, 6, 12, 18, 24]) card[idx].checked = true;
  stats = evaluateBoard(card, 5);
  assert.equal(stats.bingoCount, 2);

  // Complete all cells -> Full House (12 lines in 5x5)
  for (const cell of card) cell.checked = true;
  stats = evaluateBoard(card, 5);
  assert.equal(stats.fullHouse, true);
  assert.equal(stats.bingoCount, 12);
});

test('BingoStore assigns first login as host, persists permissions, and handles custom words', async () => {
  const { dir, filePath } = await createTempDataFile();
  try {
    const store = new BingoStore(filePath);
    await store.init();

    // First user becomes Host with word edit permission
    const first = await store.joinPlayer('Flo');
    assert.equal(first.created, true);
    assert.ok(first.token);
    assert.equal(first.player.isHost, true);
    assert.equal(first.player.canEditWords, true);
    assert.equal(store.isTokenHost(first.token), true);
    assert.equal(store.canTokenEditWords(first.token), true);

    // Subsequent users are NOT host and cannot edit words by default
    const second = await store.joinPlayer('Lisa');
    assert.equal(second.created, true);
    assert.ok(second.token);
    assert.equal(second.player.isHost, false);
    assert.equal(second.player.canEditWords, false);
    assert.equal(store.canTokenEditWords(second.token), false);

    // Rejoining existing user without token does NOT leak token or authenticate
    const impersonate = await store.joinPlayer('flo');
    assert.equal(impersonate.created, false);
    assert.equal(impersonate.token, null);
    assert.equal(impersonate.player.authenticated, false);

    // Rejoining with valid token authenticates cleanly
    const authenticRejoin = await store.joinPlayer('Flo', first.token);
    assert.equal(authenticRejoin.player.authenticated, true);

    // Host grants Lisa editor permission
    const unlocked = await store.setPlayerEditorPermission('lisa', true);
    assert.equal(unlocked.canEditWords, true);
    assert.equal(store.canTokenEditWords(second.token), true);

    // Cannot revoke host's own edit permission
    await assert.rejects(
      () => store.setPlayerEditorPermission('flo', false),
      /Host/i
    );

    // Custom words + persistence across reload
    const customWords = [
      'Wort 1', 'Wort 2', 'Wort 3', 'Wort 4',
      'Wort 5', 'Wort 6', 'Wort 7', 'Wort 8',
      'Wort 9', 'Wort 10'
    ];
    await store.updateSettings({
      words: customWords,
      gridSize: 3,
      freeCenter: true,
      resetRound: true
    });

    const reloaded = new BingoStore(filePath);
    await reloaded.init();
    assert.equal(reloaded.isTokenHost(first.token), true);
    assert.equal(reloaded.canTokenEditWords(second.token), true);
    assert.equal(reloaded.getPlayer('flo').cells.length, 9);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('HTTP API enforces first-login Host permissions and Host unlocking other players', async () => {
  const { dir, filePath } = await createTempDataFile();
  const store = new BingoStore(filePath);
  await store.init();
  const handler = createApp({ store, adminPassword: '' });
  const { server, baseUrl } = await startTestServer(handler);

  try {
    // 0. Before any login, words cannot be edited and welcome HTML hides edit buttons
    const homeRes = await fetch(`${baseUrl}/`);
    assert.equal(homeRes.status, 200);
    const homeHtml = await homeRes.text();
    assert.match(homeHtml, /id="btn-open-words"[^>]*hidden/);
    assert.doesNotMatch(homeHtml, /btn-welcome-words|btn-switch-player|btn-toggle-sound/);

    // 0b. Supports subpaths behind reverse proxy (e.g. /bingo)
    const subpathRedirect = await fetch(`${baseUrl}/bingo`, { redirect: 'manual' });
    assert.equal(subpathRedirect.status, 301);
    assert.equal(subpathRedirect.headers.get('location'), '/bingo/');

    const subpathCss = await fetch(`${baseUrl}/bingo/styles.css`);
    assert.equal(subpathCss.status, 200);
    assert.match(subpathCss.headers.get('content-type'), /text\/css/);

    const subpathApi = await fetch(`${baseUrl}/bingo/api/state`);
    assert.equal(subpathApi.status, 200);
    const subpathState = await subpathApi.json();
    assert.equal(Array.isArray(subpathState.words), true);

    const preLoginWords = Array.from({ length: 12 }, (_, i) => `Vor Login ${i + 1}`);
    const preLoginEdit = await fetch(`${baseUrl}/api/words`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ words: preLoginWords, gridSize: 3, freeCenter: true })
    });
    assert.equal(preLoginEdit.status, 403);

    // 1. First login: Anna becomes Host
    const joinAnna = await fetch(`${baseUrl}/api/players/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Anna' })
    });
    assert.equal(joinAnna.status, 201);
    const dataAnna = await joinAnna.json();
    assert.equal(dataAnna.player.isHost, true);
    assert.equal(dataAnna.state.permissions.isHost, true);
    assert.equal(dataAnna.state.permissions.canEditWords, true);
    const annaToken = dataAnna.token;

    // 2. Second login: Ben is normal player (cannot edit words)
    const joinBen = await fetch(`${baseUrl}/api/players/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Ben' })
    });
    assert.equal(joinBen.status, 201);
    const dataBen = await joinBen.json();
    assert.equal(dataBen.player.isHost, false);
    assert.equal(dataBen.state.permissions.isHost, false);
    assert.equal(dataBen.state.permissions.canEditWords, false);
    const benToken = dataBen.token;

    const customWords = Array.from({ length: 12 }, (_, i) => `Eigenes Wort ${i + 1}`);

    // 3. Unauthenticated request & Ben's request to edit words are rejected (403)
    const anonEdit = await fetch(`${baseUrl}/api/words`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ words: customWords, gridSize: 3, freeCenter: true, resetRound: true })
    });
    assert.equal(anonEdit.status, 403);

    const benEditBefore = await fetch(`${baseUrl}/api/words`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Player-Token': benToken
      },
      body: JSON.stringify({ words: customWords, gridSize: 3, freeCenter: true, resetRound: true })
    });
    assert.equal(benEditBefore.status, 403);

    // 4. Ben cannot unlock himself (403)
    const benSelfUnlock = await fetch(`${baseUrl}/api/players/ben/editor`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Player-Token': benToken
      },
      body: JSON.stringify({ canEditWords: true })
    });
    assert.equal(benSelfUnlock.status, 403);

    // 5. Anna (Host) CAN edit words
    const annaEdit = await fetch(`${baseUrl}/api/words`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Player-Token': annaToken
      },
      body: JSON.stringify({ words: customWords, gridSize: 3, freeCenter: true, resetRound: true })
    });
    assert.equal(annaEdit.status, 200);

    // 6. Anna (Host) unlocks Ben to edit words
    const unlockBen = await fetch(`${baseUrl}/api/players/ben/editor`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Player-Token': annaToken
      },
      body: JSON.stringify({ canEditWords: true })
    });
    assert.equal(unlockBen.status, 200);
    const unlockData = await unlockBen.json();
    assert.equal(unlockData.player.canEditWords, true);

    // 7. Now Ben CAN edit words with his own token
    const customWords2 = Array.from({ length: 12 }, (_, i) => `Bens Wort ${i + 1}`);
    const benEditAfter = await fetch(`${baseUrl}/api/words`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Player-Token': benToken
      },
      body: JSON.stringify({ words: customWords2, gridSize: 3, freeCenter: true, resetRound: true })
    });
    assert.equal(benEditAfter.status, 200);

    // 8. Anna (Host) revokes Ben's permission -> Ben gets 403 again
    const lockBen = await fetch(`${baseUrl}/api/players/ben/editor`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Player-Token': annaToken
      },
      body: JSON.stringify({ canEditWords: false })
    });
    assert.equal(lockBen.status, 200);

    const benEditRevoked = await fetch(`${baseUrl}/api/words`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Player-Token': benToken
      },
      body: JSON.stringify({ words: customWords, gridSize: 3, freeCenter: true, resetRound: true })
    });
    assert.equal(benEditRevoked.status, 403);

    // 9. Score a Bingo for Anna (top row: 0, 1, 2 on 3x3)
    await fetch(`${baseUrl}/api/players/anna/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Player-Token': annaToken },
      body: JSON.stringify({ index: 0 })
    });
    await fetch(`${baseUrl}/api/players/anna/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Player-Token': annaToken },
      body: JSON.stringify({ index: 1 })
    });
    const winRes = await fetch(`${baseUrl}/api/players/anna/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Player-Token': annaToken },
      body: JSON.stringify({ index: 2 })
    });
    const winData = await winRes.json();
    assert.equal(winData.newBingo, true);
    assert.equal(winData.player.stats.bingoCount, 1);
    assert.equal(winData.leaderboard[0].username, 'Anna');
  } finally {
    handler.closeAllStreams();
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('HTTP API with ADMIN_PASSWORD requires Host password instead of first-login auto-host', async () => {
  const { dir, filePath } = await createTempDataFile();
  const store = new BingoStore(filePath);
  await store.init();
  const handler = createApp({ store, adminPassword: '1234' });
  const { server, baseUrl } = await startTestServer(handler);

  try {
    // 1. First login does NOT automatically become Host when ADMIN_PASSWORD is configured
    const joinFirst = await fetch(`${baseUrl}/api/players/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Gast1' })
    });
    assert.equal(joinFirst.status, 201);
    const dataFirst = await joinFirst.json();
    assert.equal(dataFirst.state.settingsProtected, true);
    assert.equal(dataFirst.state.permissions.isHost, false);
    assert.equal(dataFirst.state.permissions.canEditWords, false);

    // 2. /api/host/verify rejects wrong password and accepts 1234
    const wrongVerify = await fetch(`${baseUrl}/api/host/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: '9999' })
    });
    assert.equal(wrongVerify.status, 401);

    const okVerify = await fetch(`${baseUrl}/api/host/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: '1234' })
    });
    assert.equal(okVerify.status, 200);

    // 3. GET /api/state with X-Admin-Password grants Host permissions on any device
    const stateHost = await fetch(`${baseUrl}/api/state?user=Gast1`, {
      headers: {
        'X-Player-Token': dataFirst.token,
        'X-Admin-Password': '1234'
      }
    });
    const hostStateData = await stateHost.json();
    assert.equal(hostStateData.permissions.isHost, true);
    assert.equal(hostStateData.permissions.canEditWords, true);

    // 4. Host with password can unlock Gast1 for word editing
    const unlock = await fetch(`${baseUrl}/api/players/gast1/editor`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Password': '1234'
      },
      body: JSON.stringify({ canEditWords: true })
    });
    assert.equal(unlock.status, 200);

    // 5. Gast1 can now edit words with their own token (without needing the Host password)
    const customWords = Array.from({ length: 10 }, (_, i) => `Party Wort ${i + 1}`);
    const editAsUnlocked = await fetch(`${baseUrl}/api/words`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Player-Token': dataFirst.token
      },
      body: JSON.stringify({ words: customWords, gridSize: 3, freeCenter: true, resetRound: true })
    });
    assert.equal(editAsUnlocked.status, 200);
  } finally {
    handler.closeAllStreams();
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('shows service parses view counts, matches global cities, and serves /api/shows', async () => {
  assert.equal(parseCountText('8,991 watching'), 8991);
  assert.equal(parseCountText('1.4M views'), 1400000);
  assert.equal(parseCountText('250K views'), 250000);
  assert.equal(parseCountText('12.345 Aufrufe'), 12345);
  assert.equal(formatGermanViews(8991, true), '8.991 Zuschauer live');
  assert.equal(formatGermanViews(1400000, false), '1,4 Mio. Aufrufe');

  assert.equal(matchVideoToCityId({ title: 'Sydney Harbour Bridge Fireworks LIVE', channel: 'ABC' }), 'sydney');
  assert.equal(matchVideoToCityId({ title: 'Burj Khalifa Dubai Laser Show 2027', channel: 'Emaar' }), 'dubai');
  assert.equal(matchVideoToCityId({ title: 'Brandenburger Tor Berlin Silvester', channel: 'ZDF' }), 'berlin');
  assert.equal(matchVideoToCityId({ title: 'Global New Year Celebrations Worldwide', channel: 'News' }), 'global');

  const sampleMidnight = computeCityMidnightInfo(11, new Date('2026-12-31T13:02:00Z'));
  assert.equal(sampleMidnight.status, 'now');

  const fakeYtJson = {
    contents: {
      twoColumnSearchResultsRenderer: {
        primaryContents: {
          sectionListRenderer: {
            contents: [
              {
                itemSectionRenderer: {
                  contents: [
                    {
                      videoRenderer: {
                        videoId: 'TESTSYD0001',
                        title: { runs: [{ text: 'LIVE Sydney Harbour Fireworks 2027' }] },
                        ownerText: { runs: [{ text: 'ABC News' }] },
                        viewCountText: { runs: [{ text: '12,500 watching' }] },
                        badges: [{ metadataBadgeRenderer: { style: 'LIVE' } }]
                      }
                    },
                    {
                      videoRenderer: {
                        videoId: 'TESTDUB0002',
                        title: { runs: [{ text: 'Dubai Burj Khalifa 2027 Fireworks Full Show' }] },
                        ownerText: { runs: [{ text: 'Emaar' }] },
                        viewCountText: { simpleText: '2.1M views' },
                        lengthText: { simpleText: '14:20' }
                      }
                    }
                  ]
                }
              }
            ]
          }
        }
      }
    }
  };

  const mockFetch = async () => ({
    ok: true,
    text: async () => `<script>var ytInitialData = ${JSON.stringify(fakeYtJson)};</script>`
  });

  const { dir, filePath } = await createTempDataFile();
  const store = new BingoStore(filePath);
  await store.init();
  const showsService = createShowsService({ fetchImpl: mockFetch });
  const handler = createApp({ store, showsService });
  const { server, baseUrl } = await startTestServer(handler);

  try {
    const res = await fetch(`${baseUrl}/api/shows`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.liveTotal, 1);
    assert.ok(Array.isArray(data.shows) && data.shows.length >= 12);

    const sydney = data.shows.find((s) => s.id === 'sydney');
    assert.equal(sydney.hasLive, true);
    assert.equal(sydney.primaryStream.videoId, 'TESTSYD0001');
    assert.equal(sydney.primaryStream.locationLabel, '🇦🇺 Sydney Harbour');
    assert.equal(sydney.topViews, 12500);

    const dubai = data.shows.find((s) => s.id === 'dubai');
    assert.equal(dubai.primaryStream.videoId, 'TESTDUB0002');
    assert.equal(dubai.primaryStream.locationLabel, '🇦🇪 Burj Khalifa, Dubai');
    assert.equal(dubai.topViews, 2100000);

    // Auto-TV state is present with replays pool & nextLiveCity
    assert.ok(data.autoTv);
    assert.ok(data.autoTv.mode === 'live_midnight' || data.autoTv.mode === 'replay_random');
    assert.ok(Array.isArray(data.autoTv.replaysThisYear) && data.autoTv.replaysThisYear.length >= 1);
  } finally {
    handler.closeAllStreams();
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(dir, { recursive: true, force: true });
  }
});
