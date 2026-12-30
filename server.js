'use strict';

const http = require('node:http');
const path = require('node:path');
const { BingoStore } = require('./src/store');
const { createApp } = require('./src/app');

const PORT = Number(process.env.PORT) || 3002;
const HOST = process.env.HOST || '0.0.0.0';
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data', 'bingo.json');

async function start() {
  const store = new BingoStore(DATA_FILE);
  await store.init();

  const handler = createApp({ store });
  const server = http.createServer(handler);

  server.listen(PORT, HOST, () => {
    const displayHost = HOST === '0.0.0.0' ? 'localhost' : HOST;
    console.log(`\n🎆 Silvester-Bingo läuft auf http://${displayHost}:${PORT}`);
    if (process.env.ADMIN_PASSWORD) {
      console.log('🔐 Wort-Editor ist über ADMIN_PASSWORD geschützt.');
    }
    console.log(`💾 Datendatei: ${store.filePath}\n`);
  });

  const shutdown = () => {
    handler.closeAllStreams();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

if (require.main === module) {
  start().catch((err) => {
    console.error('Fehler beim Starten des Servers:', err);
    process.exit(1);
  });
}

module.exports = { start };
