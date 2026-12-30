'use strict';

const crypto = require('node:crypto');

const ALLOWED_GRID_SIZES = [3, 4, 5];
const FREE_CELL_LABEL = '🥂 PROST!';

const DEFAULT_WORDS = [
  'Dinner for One',
  'Sektkorken knallt',
  'Countdown verpasst',
  'Wunderkerze geht aus',
  'Bleigießen / Wachsgießen',
  'Raclette-Pfännchen vergessen',
  'Gute Vorsätze',
  'Frohes Neues!',
  'Feuerwerk vom Balkon',
  'Berliner / Pfannkuchen',
  'Glücksbringer',
  'Champagner-Anstoß',
  'Mitternachts-Umarmung',
  'Konfetti überall',
  'Letztes Jahr war so schnell',
  'Nächstes Jahr mehr Sport',
  'Fondue-Gabel verloren',
  'Uhrzeit falsch geschätzt',
  'Akku fast leer',
  'Gruppenfoto um 0 Uhr',
  'Rakete fliegt schief',
  'Glückskeks-Spruch',
  'Laute Böller vor 0 Uhr',
  'Sekt statt Wasser',
  'Lieblingslied läuft',
  'Bowle nachfüllen',
  'Schornsteinfeger-Spruch',
  'Mitternachts-Snack',
  'Wetter-Check für 0 Uhr',
  'Nachbarn stoßen an'
];

function normalizeUsername(raw) {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ');
}

function usernameToId(username) {
  return normalizeUsername(username).toLocaleLowerCase('de-DE');
}

function validateUsername(raw) {
  const name = normalizeUsername(raw);
  if (name.length < 1) {
    return { ok: false, error: 'Bitte gib einen Benutzernamen ein.' };
  }
  if (name.length > 32) {
    return { ok: false, error: 'Der Benutzername darf maximal 32 Zeichen lang sein.' };
  }
  return { ok: true, name, id: usernameToId(name) };
}

function sanitizeWords(rawWords) {
  if (!Array.isArray(rawWords)) return [];
  const seen = new Set();
  const result = [];
  for (const item of rawWords) {
    if (typeof item !== 'string') continue;
    const cleaned = item.trim().replace(/\s+/g, ' ');
    if (!cleaned || cleaned.length > 80) continue;
    const key = cleaned.toLocaleLowerCase('de-DE');
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

function isValidGridSize(size) {
  return Number.isInteger(size) && ALLOWED_GRID_SIZES.includes(size);
}

function hasFreeCenterTile(gridSize, freeCenter) {
  return Boolean(freeCenter) && gridSize % 2 === 1;
}

function getCenterIndex(gridSize) {
  if (gridSize % 2 === 0) return -1;
  return Math.floor((gridSize * gridSize) / 2);
}

function getRequiredWordCount(gridSize, freeCenter) {
  const total = gridSize * gridSize;
  return hasFreeCenterTile(gridSize, freeCenter) ? total - 1 : total;
}

function shuffleArray(items) {
  const arr = items.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function generateCard(words, gridSize, freeCenter) {
  const useFreeCenter = hasFreeCenterTile(gridSize, freeCenter);
  const required = getRequiredWordCount(gridSize, useFreeCenter);
  if (words.length < required) {
    throw new Error(
      `Mindestens ${required} Wörter erforderlich für ein ${gridSize}×${gridSize}-Feld (aktuell ${words.length}).`
    );
  }

  const chosen = shuffleArray(words).slice(0, required);
  const centerIdx = useFreeCenter ? getCenterIndex(gridSize) : -1;
  const total = gridSize * gridSize;
  const cells = [];
  let wordCursor = 0;

  for (let i = 0; i < total; i += 1) {
    if (i === centerIdx) {
      cells.push({
        text: FREE_CELL_LABEL,
        checked: true,
        free: true
      });
    } else {
      cells.push({
        text: chosen[wordCursor],
        checked: false,
        free: false
      });
      wordCursor += 1;
    }
  }

  return cells;
}

function getWinningLines(gridSize) {
  const lines = [];
  // Rows
  for (let r = 0; r < gridSize; r += 1) {
    const row = [];
    for (let c = 0; c < gridSize; c += 1) {
      row.push(r * gridSize + c);
    }
    lines.push({ type: 'row', index: r, cells: row });
  }
  // Columns
  for (let c = 0; c < gridSize; c += 1) {
    const col = [];
    for (let r = 0; r < gridSize; r += 1) {
      col.push(r * gridSize + c);
    }
    lines.push({ type: 'col', index: c, cells: col });
  }
  // Diagonals
  const diag1 = [];
  const diag2 = [];
  for (let i = 0; i < gridSize; i += 1) {
    diag1.push(i * gridSize + i);
    diag2.push(i * gridSize + (gridSize - 1 - i));
  }
  lines.push({ type: 'diag', index: 0, cells: diag1 });
  lines.push({ type: 'diag', index: 1, cells: diag2 });

  return lines;
}

function evaluateBoard(cells, gridSize) {
  const total = gridSize * gridSize;
  const lines = getWinningLines(gridSize);
  const completedLines = [];
  const winningCellSet = new Set();

  for (const line of lines) {
    const isComplete = line.cells.every((idx) => Boolean(cells[idx] && cells[idx].checked));
    if (isComplete) {
      completedLines.push(line);
      for (const idx of line.cells) {
        winningCellSet.add(idx);
      }
    }
  }

  const checkedCount = cells.reduce((acc, cell) => acc + (cell && cell.checked ? 1 : 0), 0);
  const bingoCount = completedLines.length;
  const fullHouse = total > 0 && checkedCount === total;

  return {
    checkedCount,
    totalCells: total,
    bingoCount,
    hasBingo: bingoCount > 0,
    fullHouse,
    completedLines,
    winningCells: Array.from(winningCellSet).sort((a, b) => a - b)
  };
}

module.exports = {
  ALLOWED_GRID_SIZES,
  FREE_CELL_LABEL,
  DEFAULT_WORDS,
  normalizeUsername,
  usernameToId,
  validateUsername,
  sanitizeWords,
  isValidGridSize,
  hasFreeCenterTile,
  getCenterIndex,
  getRequiredWordCount,
  shuffleArray,
  generateCard,
  getWinningLines,
  evaluateBoard
};
