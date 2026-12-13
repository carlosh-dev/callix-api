import { env } from '../../config/env.js';
import { redis } from '../../infra/redis.js';
import { HttpError } from '../../shared/http-error.js';
import { toLaunchDTO, type LaunchDTO } from './launch.mapper.js';
import { fetchLaunches } from './ll2.client.js';
import type { Ll2LaunchKind } from './ll2.types.js';

async function getLaunches(kind: Ll2LaunchKind): Promise<LaunchDTO[]> {
  const key = `ll2:spacex:${kind}`;
  const backupKey = `${key}:backup`;

  const cached = await redis.get(key);
  if (cached) return JSON.parse(cached);

  try {
    const launches = (await fetchLaunches(kind)).map(toLaunchDTO);
    const json = JSON.stringify(launches);
    await redis.set(key, json, {
      expiration: { type: 'EX', value: env.ll2CacheTtlSeconds },
    });
    await redis.set(backupKey, json);
    return launches;
  } catch (err) {
    console.warn(`[ll2] falha ao buscar "${kind}":`, (err as Error).message);
    const backup = await redis.get(backupKey);
    if (backup) return JSON.parse(backup);
    throw new HttpError(503, 'Launch data temporarily unavailable');
  }
}

function paginate(items: LaunchDTO[], page: number, limit: number) {
  const start = (page - 1) * limit;
  return {
    data: items.slice(start, start + limit),
    page,
    limit,
    total: items.length,
  };
}

async function first(kind: Ll2LaunchKind): Promise<LaunchDTO> {
  const [launch] = await getLaunches(kind);
  if (!launch) throw new HttpError(404, 'Launch not found');
  return launch;
}

export const launchesService = {
  getNext: () => first('upcoming'),
  getLatest: () => first('previous'),
  listUpcoming: async (page: number, limit: number) =>
    paginate(await getLaunches('upcoming'), page, limit),
  listPast: async (page: number, limit: number) =>
    paginate(await getLaunches('previous'), page, limit),
};
