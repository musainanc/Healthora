import { once } from 'node:events';
import { createApp } from './app.js';
import { ConfigurationError, loadConfig } from './config/env.js';
import { createFirebaseIdTokenVerifier } from './config/firebase.js';
import { configureChatReply, configurePlanProposals } from './config/gemini.js';
import { configurePdfInsights } from './config/pdf-insights.js';
import { createPool } from './db/pool.js';

async function start() {
  const config = loadConfig();
  const verifyIdToken = createFirebaseIdTokenVerifier(config.firebaseProjectId);
  const pool = createPool(config.database);
  const [generateReply, planProposals] = await Promise.all([configureChatReply(pool), configurePlanProposals()]);
  const explainPdf = configurePdfInsights();
  const server = createApp({
    allowedOrigins: config.allowedOrigins, pool, verifyIdToken, generateReply, planProposals, explainPdf,
  }).listen(config.port, config.host);

  try {
    await once(server, 'listening');
  } catch {
    await pool.end();
    throw new ConfigurationError('HTTP listener failed to start. Check HOST and PORT.');
  }

  console.info(JSON.stringify({ event: 'server_listening', port: config.port }));

  async function shutdown() {
    process.off('SIGINT', shutdown);
    process.off('SIGTERM', shutdown);

    const deadline = setTimeout(() => {
      server.closeAllConnections();
      process.exit(1);
    }, 10000).unref();

    try {
      await new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
      });
    } catch {
      process.exitCode = 1;
    } finally {
      try {
        await pool.end();
      } catch {
        process.exitCode = 1;
      }
      clearTimeout(deadline);
    }
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((error) => {
  console.error(error instanceof ConfigurationError ? error.message : 'Backend startup failed.');
  process.exitCode = 1;
});
