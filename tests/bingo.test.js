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
  const cleaned = sanitizeWords(['  Sekt ', 'sekt', '', '  ', 'Feuerwerk', 'FEUERWERK', 'Raclette']);
  assert.deepEqual(cleaned, ['Sekt', 'Feuerwerk', 'Raclette']);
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

test('BingoStore supports arbitrary users, custom words, persistence, and round resets', async () => {
  const { dir, filePath } = await createTempDataFile();
  try {
    const store = new BingoStore(filePath);
    await store.init();

    // Join multiple distinct users
    const users = ['Flo', 'Lisa', 'Max', 'Hannah', 'Tom'];
    for (const u of users) {
      const res = await store.joinPlayer(u);
      assert.equal(res.created, true);
      assert.equal(res.player.cells.length, 25);
    }

    // Re-joining same username with different casing returns existing user
    const rejoin = await store.joinPlayer('flo');
    assert.equal(rejoin.created, false);
    assert.equal(rejoin.player.id, 'flo');

    // Toggle a cell and verify persistence across reload
    const toggleRes = await store.toggleCell('flo', 0);
    assert.equal(toggleRes.player.cells[0].checked, true);

    // Define custom words on a 3x3 board with free center (needs >= 8 words)
    const customWords = [
      'Wort 1', 'Wort 2', 'Wort 3', 'Wort 4',
      'Wort 5', 'Wort 6', 'Wort 7', 'Wort 8',
      'Wort 9', 'Wort 10'
    ];
    const updated = await store.updateSettings({
      words: customWords,
      gridSize: 3,
      freeCenter: true,
      resetRound: true
    });
    assert.equal(updated.roundReset, true);
    assert.equal(updated.state.round, 2);
    assert.equal(updated.state.gridSize, 3);
    assert.deepEqual(updated.state.words, customWords);

    // Every player now has a 3x3 card composed strictly of custom words + free center
    const reloaded = new BingoStore(filePath);
    await reloaded.init();
    const floAfter = reloaded.getPlayer('flo');
    assert.equal(floAfter.cells.length, 9);
    assert.equal(floAfter.cells[4].free, true);
    for (const cell of floAfter.cells) {
      if (!cell.free) {
        assert.ok(customWords.includes(cell.text), `Unexpected word: ${cell.text}`);
      }
    }

    // Reject insufficient words
    await assert.rejects(
      () => reloaded.updateSettings({ words: ['Nur', 'Drei', 'Wörter'], gridSize: 3, freeCenter: true }),
      /mindestens 8/i
    );
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test('HTTP API serves frontend, handles multi-user gameplay, custom words, and optional admin protection', async () => {
  const { dir, filePath } = await createTempDataFile();
  const store = new BingoStore(filePath);
  await store.init();
  const handler = createApp({ store, adminPassword: 'secret' });
  const { server, baseUrl } = await startTestServer(handler);

  try {
    // 1. Serves index.html
    const htmlRes = await fetch(`${baseUrl}/`);
    assert.equal(htmlRes.status, 200);
    const html = await htmlRes.text();
    assert.match(html, /Silvester-Bingo/);

    // 2. Join two users
    const joinA = await fetch(`${baseUrl}/api/players/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Anna' })
    });
    assert.equal(joinA.status, 201);
    const dataA = await joinA.json();
    assert.equal(dataA.player.username, 'Anna');

    const joinB = await fetch(`${baseUrl}/api/players/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'Ben' })
    });
    assert.equal(joinB.status, 201);

    // 3. Updating words without admin password fails when ADMIN_PASSWORD is set
    const customWords = Array.from({ length: 12 }, (_, i) => `Eigenes Wort ${i + 1}`);
    const forbidden = await fetch(`${baseUrl}/api/words`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ words: customWords, gridSize: 3, freeCenter: true, resetRound: true })
    });
    assert.equal(forbidden.status, 403);

    // 4. Updating words with correct admin password succeeds
    const allowed = await fetch(`${baseUrl}/api/words`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'X-Admin-Password': 'secret'
      },
      body: JSON.stringify({ words: customWords, gridSize: 3, freeCenter: true, resetRound: true })
    });
    assert.equal(allowed.status, 200);
    const updatedState = await allowed.json();
    assert.equal(updatedState.state.gridSize, 3);
    assert.equal(updatedState.state.round, 2);

    // 5. Score a Bingo for Anna (top row: 0, 1, 2 on 3x3)
    await fetch(`${baseUrl}/api/players/anna/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ index: 0 })
    });
    await fetch(`${baseUrl}/api/players/anna/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ index: 1 })
    });
    const winRes = await fetch(`${baseUrl}/api/players/anna/toggle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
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
