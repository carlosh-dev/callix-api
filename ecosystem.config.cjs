// Configuração do PM2 para produção.
// Uso na VPS: npm ci && npm run build && pm2 startOrReload ecosystem.config.cjs
// Variáveis sensíveis/específicas do ambiente ficam no .env (lido pelo dotenv).
module.exports = {
  apps: [
    {
      name: 'callix-api',
      script: 'dist/server.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      max_memory_restart: '300M',
      kill_timeout: 10000,
      env: {
        NODE_ENV: 'production',
      },
    },
  ],
};
