import 'dotenv/config';
import { app } from './app.js';
import { env } from './config/env.js';
import { connectRedis, disconnectRedis } from './infra/redis.js';

await connectRedis();

const server = app.listen(env.port, env.host, () => {
  console.log(`Server listening on http://${env.host}:${env.port}`);
});

function shutdown(signal: string) {
  console.log(`${signal} received, shutting down`);
  server.close(async () => {
    await disconnectRedis();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
