# Callix API — Lançamentos da SpaceX

API em Node.js + TypeScript que expõe os lançamentos da SpaceX (próximo, último, futuros e passados) a partir da [Launch Library 2](https://thespacedevs.com/llapi) (LL2), da The Space Devs. Ela faz cache das respostas no Redis, normaliza os dados num formato enxuto e paginado, e continua respondendo mesmo quando a LL2 está fora do ar ou limitando requisições.

Projeto desenvolvido como parte do processo seletivo da **Callix**.

---

## Sumário

- [Stack](#stack)
- [Como rodar localmente](#como-rodar-localmente)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Testes](#testes)
- [Endpoints](#endpoints)
- [Arquitetura](#arquitetura)
- [Estratégia de cache](#estratégia-de-cache)
- [Outras decisões técnicas](#outras-decisões-técnicas)
- [Limitações conhecidas e próximos passos](#limitações-conhecidas-e-próximos-passos)

---

## Stack

| Camada         | Tecnologia                                    | Por quê                                                                                                   |
| -------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Runtime        | **Node.js** (ESM, `"type": "module"`)         | Já traz `fetch` e `AbortSignal.timeout`, e aceita top-level `await`. Não precisa de cliente HTTP externo. |
| Linguagem      | **TypeScript 6** (`strict`, `NodeNext`)       | Tipagem dos contratos da LL2 e do DTO público.                                                            |
| Framework HTTP | **Express 5**                                 | Simples e conhecido. Na v5, um erro lançado num handler `async` vai direto para o middleware de erro.     |
| Cache          | **Redis 8** (via `node-redis` v6)             | Cache compartilhado entre instâncias, TTL nativo e persistência (AOF).                                    |
| Infra local    | **Docker Compose**                            | Sobe o Redis com um único comando.                                                                        |
| Testes         | **Vitest**                                    | Roda TypeScript e ESM sem configuração extra, com mocks de módulos nativos.                               |
| Dev            | **tsx** (watch mode)                          | Roda o TypeScript direto, sem build, com reload automático.                                               |
| Qualidade      | **ESLint** (typescript-eslint) + **Prettier** | Lint e formatação padronizados.                                                                           |
| Configuração   | **dotenv**                                    | Lê o `.env` ao iniciar o servidor.                                                                        |

---

## Como rodar localmente

### Pré-requisitos

- **Node.js 20+** (recomendado: LTS mais recente)
- **npm**
- **Docker** com Docker Compose (para o Redis)

### Passo a passo

```bash
# 1. Instale as dependências
npm install

# 2. Crie o arquivo .env (veja a seção "Variáveis de ambiente")
cat > .env <<'EOF'
PORT=8080
REDIS_URL=redis://localhost:6379
LL2_BASE_URL=https://ll.thespacedevs.com/2.3.0
LL2_CACHE_TTL_SECONDS=600
EOF

# 3. Suba o Redis e a API em modo watch
npm run dev
```

O `npm run dev` sobe o container do Redis (`callix-redis`, porta `6379`) e depois inicia a API em `http://localhost:8080`.

Para testar:

```bash
curl http://localhost:8080/health
curl http://localhost:8080/launches/next
curl "http://localhost:8080/launches/upcoming?page=1&limit=5"
```

### Scripts disponíveis

| Script                  | O que faz                                            |
| ----------------------- | ---------------------------------------------------- |
| `npm run dev`           | Sobe o Redis e roda a API com `tsx watch`            |
| `npm run build`         | Compila o TypeScript para `dist/`                    |
| `npm start`             | Roda a versão compilada (`dist/server.js`)           |
| `npm run services:up`   | Sobe só o Redis (Docker Compose)                     |
| `npm run services:stop` | Para o container do Redis sem removê-lo              |
| `npm run services:down` | Remove o container (o volume com os dados é mantido) |
| `npm run typecheck`     | Checagem de tipos sem gerar arquivos                 |
| `npm run lint`          | ESLint                                               |
| `npm run format`        | Formata o código com Prettier                        |
| `npm run format:check`  | Verifica a formatação sem alterar arquivos           |
| `npm test`              | Roda os testes unitários uma vez                     |
| `npm run test:watch`    | Roda os testes em modo watch                         |

### Rodando em modo produção

```bash
npm run services:up   # ou aponte REDIS_URL para um Redis existente
npm run build
npm start
```

### Deploy na VPS (PM2 + nginx)

A API roda em produção em `https://callix.carlosh.dev.br`, com o PM2 gerenciando o processo e o nginx como proxy reverso com TLS (Let's Encrypt).

```bash
# Na VPS (primeira vez)
git clone https://github.com/carlosh-dev/callix-api.git /root/var/www/callix-api
cd /root/var/www/callix-api
cat > .env <<'EOF'
PORT=3500
HOST=127.0.0.1
REDIS_URL=redis://127.0.0.1:6379/1
CORS_ORIGIN=https://callix-web-kohl.vercel.app
EOF
npm ci && npm run build
pm2 startOrReload ecosystem.config.cjs && pm2 save

# nginx + HTTPS
cp deploy/nginx/callix.carlosh.dev.br.conf /etc/nginx/sites-available/callix
ln -s /etc/nginx/sites-available/callix /etc/nginx/sites-enabled/callix
nginx -t && systemctl reload nginx
certbot --nginx -d callix.carlosh.dev.br
```

Atualizações: `git pull && npm ci && npm run build && pm2 reload callix-api`.

---

## Variáveis de ambiente

Todas são opcionais. Sem `.env`, os valores padrão abaixo já funcionam localmente.

| Variável                | Padrão                              | Descrição                                                                         |
| ----------------------- | ----------------------------------- | --------------------------------------------------------------------------------- |
| `PORT`                  | `8080`                              | Porta HTTP da API.                                                                |
| `HOST`                  | `0.0.0.0`                           | Interface em que a API escuta. Em produção, `127.0.0.1` (atrás do nginx).         |
| `REDIS_URL`             | `redis://localhost:6379`            | Conexão com o Redis.                                                              |
| `LL2_BASE_URL`          | `https://ll.thespacedevs.com/2.3.0` | URL base da Launch Library 2. A barra final, se houver, é removida.               |
| `LL2_CACHE_TTL_SECONDS` | `600` (10 minutos)                  | TTL do cache "fresco" (veja [Estratégia de cache](#estratégia-de-cache)).         |
| `CORS_ORIGIN`           | `http://localhost:5173`             | Origens liberadas para chamar a API pelo navegador (CORS), separadas por vírgula. |

> Durante o desenvolvimento, dá para apontar `LL2_BASE_URL` para o servidor de desenvolvimento da The Space Devs (`https://lldev.thespacedevs.com/2.3.0`). Ele não tem o limite de requisições, mas os dados são desatualizados.

---

## Testes

Os testes unitários usam o [Vitest](https://vitest.dev) e exigem **Node.js 22.12+**.

```bash
npm test              # roda uma vez
npm run test:watch    # reexecuta a cada alteração
```

Eles cobrem o service de lançamentos ([`launches.service.test.ts`](src/modules/launches/launches.service.test.ts)). O Redis, o cliente da LL2 e a configuração são mockados, então não é preciso Docker nem acesso à rede, e nenhuma cota da LL2 é consumida.

| Grupo                  | O que é verificado                                                                        |
| ---------------------- | ----------------------------------------------------------------------------------------- |
| Cache                  | Cache hit não chama a LL2; cache miss busca, mapeia e grava o cache (com TTL) e a reserva |
| Fallback               | Falha da LL2 devolve a reserva; sem reserva, erro `503`                                   |
| `getNext`, `getLatest` | Devolve o primeiro item da lista; lista vazia gera `404`                                  |
| Paginação              | Primeira página, página do meio, última página parcial e página além do total             |

---

## Endpoints

| Método | Rota                 | Descrição                          |
| ------ | -------------------- | ---------------------------------- |
| GET    | `/health`            | Health check: `{ "status": "ok" }` |
| GET    | `/launches/next`     | Próximo lançamento da SpaceX       |
| GET    | `/launches/latest`   | Último lançamento realizado        |
| GET    | `/launches/upcoming` | Lançamentos futuros (paginado)     |
| GET    | `/launches/past`     | Lançamentos passados (paginado)    |

### Paginação

`/upcoming` e `/past` aceitam os parâmetros de query `page` e `limit`:

- `page`: padrão `1`, mínimo `1`
- `limit`: padrão `10`, entre `1` e `50`

Valores inválidos (texto, negativos, decimais) são normalizados para o padrão ou para o limite mais próximo, sem retornar erro.

```json
{
  "data": [/* LaunchDTO[] */],
  "page": 1,
  "limit": 10,
  "total": 100
}
```

### Formato de um lançamento (`LaunchDTO`)

```json
{
  "id": "f059c2c4-...",
  "name": "Falcon 9 Block 5 | Starlink Group 10-12",
  "net": "2026-12-15T03:20:00Z",
  "status": { "id": 1, "name": "Go for Launch", "abbrev": "Go" },
  "rocket": "Falcon 9",
  "pad": {
    "name": "Space Launch Complex 40",
    "location": "Cape Canaveral SFS, FL, USA"
  },
  "mission": {
    "name": "Starlink Group 10-12",
    "description": "...",
    "orbit": "Low Earth Orbit"
  },
  "image": "https://...",
  "webcastLive": false
}
```

O payload da LL2 é grande e profundamente aninhado. O mapper ([`launch.mapper.ts`](src/modules/launches/launch.mapper.ts)) reduz cada lançamento ao que o front-end usa, com campos em camelCase e `null` explícito quando um dado está ausente. O campo `image` da LL2 pode vir como objeto ou como string, conforme a versão da API, e o mapper trata os dois casos.

### Erros

As respostas de erro seguem sempre o formato `{ "error": "<mensagem>" }`:

| Status | Quando                                                  |
| ------ | ------------------------------------------------------- |
| `404`  | `/next` ou `/latest` sem nenhum lançamento na lista     |
| `503`  | A LL2 falhou **e** não existe cópia de reserva no Redis |
| `500`  | Erro inesperado (registrado no log do servidor)         |

---

## Arquitetura

```
src/
├── server.ts                  # Bootstrap: conecta no Redis, sobe o HTTP, graceful shutdown
├── app.ts                     # Express: rotas, /health e middleware de erro
├── config/env.ts              # Leitura e valores padrão das variáveis de ambiente
├── infra/
│   ├── compose.yml            # Redis para desenvolvimento local
│   └── redis.ts               # Cliente Redis compartilhado
├── shared/http-error.ts       # Erro com status HTTP, convertido pelo middleware
└── modules/launches/          # Módulo de lançamentos
    ├── launches.routes.ts     # Camada HTTP: parse de query e paginação
    ├── launches.service.ts    # Regra de negócio: cache, fallback e paginação
    ├── launches.service.test.ts # Testes unitários do service
    ├── ll2.client.ts          # Cliente HTTP da Launch Library 2 (timeout e erros)
    ├── ll2.types.ts           # Tipos do contrato externo (LL2)
    └── launch.mapper.ts       # LL2 → LaunchDTO (contrato público)
```

O código é organizado **por módulo** (`modules/launches`), e cada camada tem uma responsabilidade:

- **routes**: só HTTP. Lê a query e devolve JSON.
- **service**: decide de onde vêm os dados (cache, LL2 ou reserva) e pagina.
- **client**: só sabe falar com a LL2.
- **mapper/types**: separam o contrato externo (LL2) do contrato público (DTO). Se a LL2 mudar, só esses arquivos são afetados.

O fluxo de uma requisição:

```
GET /launches/upcoming
      │
      ▼
 launches.routes ──► launches.service.getLaunches('upcoming')
                          │
                          ├─ Redis "ll2:spacex:upcoming" existe? ──► retorna (cache hit)
                          │
                          ├─ não: busca na LL2 (ll2.client) ──► mapeia ──► grava cache + reserva ──► retorna
                          │
                          └─ LL2 falhou: Redis "ll2:spacex:upcoming:backup" existe? ──► retorna dado antigo
                                                                                    └─ não ──► 503
```

---

## Estratégia de cache

### O problema: o limite de requisições da LL2

O plano gratuito da Launch Library 2 permite **15 requisições por hora, por IP**. Sem cache, quinze acessos ao front-end bastariam para esgotar a cota, e a API passaria a receber `429` pelo resto da hora.

Por outro lado, os dados de lançamentos mudam devagar. Datas, status e janelas são atualizados em questão de horas ou dias, não de segundos. Por isso o cache aqui é obrigatório e quase não custa nada em atualidade dos dados.

### Por que 10 minutos de TTL

O cache guarda **duas chaves** com o TTL configurado: `ll2:spacex:upcoming` e `ll2:spacex:previous`. Cada uma gera no máximo uma chamada à LL2 a cada vez que expira:

```
TTL de 10 min ⇒ 60 / 10 = 6 chamadas/hora por chave
2 chaves      ⇒ 6 × 2   = 12 chamadas/hora no pior caso
Limite da LL2           = 15 chamadas/hora
Folga                   = 3 chamadas/hora
```

Os **10 minutos** são o menor TTL "redondo" que cabe na cota com folga:

- **Com 5 minutos** seriam 24 chamadas/hora, acima do limite. A API passaria a receber `429` com frequência e dependeria o tempo todo da reserva.
- **Com 8 minutos** seriam 15 chamadas/hora, exatamente no limite e sem margem nenhuma.
- **Com 10 minutos** sobram 3 chamadas por hora para imprevistos: reinício do servidor, Redis esvaziado, ou outra pessoa testando a partir do mesmo IP. Ao mesmo tempo, o dado mostrado tem no máximo 10 minutos de atraso, o que é aceitável para mudanças de status e de horário de lançamento.
- **Com TTLs maiores** (30 min, 1 h), a cota ficaria ainda mais folgada, mas o dado poderia ficar visivelmente desatualizado perto de um lançamento, justamente quando o status muda mais (_Go_, _Hold_, _Success_).

O TTL é configurável por `LL2_CACHE_TTL_SECONDS`. Com uma API key da LL2, que tem um limite maior, ele pode ser reduzido sem alterar o código.

### Uma busca serve a todos os endpoints

Em vez de chamar a LL2 a cada página ou endpoint, o serviço busca **uma janela de 100 lançamentos** por tipo (`limit=100`, filtrado por `lsp__id=121`, que é a SpaceX) e guarda a lista inteira já mapeada. A partir dela:

- `/next` é o primeiro item da lista `upcoming`, ordenada por `net` crescente;
- `/latest` é o primeiro item da lista `previous`, ordenada por `net` decrescente;
- `/upcoming` e `/past` paginam **em memória** sobre essas listas.

Assim o número de chamadas externas fica fixo em 2 por TTL, não importa quantos endpoints, páginas ou valores de `limit` os clientes usem. Sem isso, cada combinação de `page` e `limit` seria uma chave de cache diferente e uma chamada a mais contra a cota.

O cache guarda o **DTO já mapeado**, não o payload bruto da LL2. O valor no Redis fica bem menor e não é preciso mapear de novo a cada cache hit.

### Cópia de reserva (fallback)

A cada busca bem-sucedida, o mesmo JSON é gravado em duas chaves:

| Chave                      | TTL         | Papel                               |
| -------------------------- | ----------- | ----------------------------------- |
| `ll2:spacex:<tipo>`        | 10 min      | Cache "fresco", servido normalmente |
| `ll2:spacex:<tipo>:backup` | sem expirar | Última versão boa conhecida         |

Se a LL2 falhar (timeout de 10 s, erro de rede, `429` ou `5xx`), a API serve a cópia de reserva em vez de devolver erro. A escolha é deliberada: para quem acompanha lançamentos, um dado de alguns minutos atrás é muito melhor que uma tela de erro. A API só retorna `503` quando não existe nenhuma cópia salva, o que na prática só acontece no primeiro acesso, com o Redis vazio e a LL2 fora do ar ao mesmo tempo.

Quando a reserva é usada, a próxima requisição tenta a LL2 de novo (a chave "fresca" continua vazia). Isso permite que o serviço se recupere sozinho assim que a LL2 voltar.

### Por que Redis e não cache em memória

- **Sobrevive a reinícios**: o Redis roda com `--appendonly yes` e um volume Docker. Reiniciar a API, inclusive no `tsx watch` a cada alteração de código, não esvazia o cache nem gasta a cota da LL2.
- **Compartilhado entre instâncias**: com várias réplicas da API, todas usam o mesmo cache. Isso importa porque o limite da LL2 é **por IP**, e réplicas atrás do mesmo NAT dividem a mesma cota.
- **TTL nativo**: a expiração fica com o Redis (`SET ... EX`), sem timers na aplicação.

---

## Outras decisões técnicas

- **Timeout nas chamadas externas**: `AbortSignal.timeout(10s)` no `fetch`. Sem ele, uma LL2 lenta prenderia as requisições por tempo indeterminado. Com ele, a falha acontece rápido e cai na reserva.
- **Erros tipados**: `HttpError` carrega o status HTTP. O middleware central o converte em resposta, e os demais erros viram `500` sem expor detalhes internos ao cliente.
- **Express 5**: um erro lançado num handler `async` vai direto para o middleware de erro, sem `try/catch` em cada rota nem wrapper `asyncHandler`.
- **Graceful shutdown**: ao receber `SIGINT` ou `SIGTERM`, o servidor para de aceitar conexões, termina as requisições em andamento, fecha o Redis e só então encerra o processo.
- **Conexão ao Redis antes do `listen`**: a API só começa a aceitar requisições com o cache disponível.
- **Validação tolerante da paginação**: `page` e `limit` inválidos são ajustados em vez de rejeitados, e `limit` tem teto de 50 para proteger a resposta.
- **Sem dependências desnecessárias**: `fetch` nativo em vez de axios, e nenhum ORM ou framework de validação, porque o escopo não pede.

---

## Limitações conhecidas e próximos passos

Pontos que conheço e que melhoraria numa evolução do projeto:

- **Cache stampede**: se várias requisições chegarem juntas logo depois que o cache expira, cada uma chama a LL2. Um lock no Redis (`SET NX`) ou o compartilhamento da mesma promise em andamento ("single-flight") limitaria isso a uma chamada por chave.
- **Revalidação em segundo plano** (_stale-while-revalidate_): servir a cópia de reserva na hora e atualizar o cache em background deixaria a latência estável mesmo quando o cache expira.
- **Sinalizar dado antigo**: indicar ao cliente quando a resposta veio da reserva, por exemplo com um header `X-Cache: STALE` ou um campo `stale: true`.
- **Janela fixa de 100 lançamentos**: `/past` só alcança os 100 lançamentos mais recentes. Para o histórico completo, seria preciso paginar também contra a LL2, com cache por página.
- **Ampliar os testes**: unitários para o mapper, o cliente da LL2 e o parse da paginação nas rotas, e de integração com um Redis de teste.
- **Validação do `.env`**: usar um schema (ex.: Zod) para falhar no boot quando uma variável estiver inválida, como um TTL não numérico.
- **Observabilidade**: logs estruturados (pino) e métricas de cache hit/miss e de uso da reserva.
- **Dockerfile da API**, para subir tudo com um único `docker compose up`.
