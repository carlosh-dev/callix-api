import { createClient } from 'redis';
import { env } from '../config/env.js';

export const redis = createClient({ url: env.redisUrl }).on('error', (err) => {
  console.error('Redis Client Error', err);
});

export async function connectRedis(): Promise<void> {
  if (!redis.isOpen) await redis.connect();
}

export async function disconnectRedis(): Promise<void> {
  if (redis.isOpen) await redis.close();
}
