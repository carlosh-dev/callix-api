export const env = {
  port: Number(process.env.PORT) || 8080,
  host: process.env.HOST || '0.0.0.0',
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  ll2BaseUrl: (
    process.env.LL2_BASE_URL || 'https://ll.thespacedevs.com/2.3.0'
  ).replace(/\/+$/, ''),
  ll2CacheTtlSeconds: process.env.LL2_CACHE_TTL_SECONDS
    ? Number(process.env.LL2_CACHE_TTL_SECONDS)
    : 600,
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean),
};
