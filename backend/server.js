const http = require('http');
const mongoose = require('mongoose');
const config = require('./src/config');
const { createApp } = require('./src/app');
const { attachRealtime } = require('./src/socket');

async function main() {
  await mongoose.connect(config.mongoUri);
  console.log('[DB] MongoDB connected');

  const app = createApp();
  const server = http.createServer(app);
  app.locals.realtime = attachRealtime(server);

  server.listen(config.port, () => console.log(`[Server] Todo Collab running on port ${config.port}`));
}

main().catch((err) => {
  console.error('[Server] Failed to start:', err);
  process.exit(1);
});
