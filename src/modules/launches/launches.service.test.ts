import { beforeEach, describe, expect, it, vi } from 'vitest';
import { redis } from '../../infra/redis.js';
import { HttpError } from '../../shared/http-error.js';
import type { LaunchDTO } from './launch.mapper.js';
import { launchesService } from './launches.service.js';
import { fetchLaunches } from './ll2.client.js';
import type { Ll2Launch } from './ll2.types.js';

vi.mock('../../config/env.js', () => ({
  env: { ll2CacheTtlSeconds: 600 },
}));

vi.mock('../../infra/redis.js', () => ({
  redis: { get: vi.fn(), set: vi.fn() },
}));

vi.mock('./ll2.client.js', () => ({
  fetchLaunches: vi.fn(),
}));

const redisGet = vi.mocked(redis.get);
const redisSet = vi.mocked(redis.set);
const fetchLaunchesMock = vi.mocked(fetchLaunches);

function ll2Launch(id: string): Ll2Launch {
  return {
    id,
    name: `Launch ${id}`,
    net: '2026-12-13T00:00:00Z',
    status: { id: 1, name: 'Go for Launch', abbrev: 'Go' },
    rocket: { configuration: { name: 'Falcon 9' } },
    pad: { name: 'SLC-40', location: { name: 'Cape Canaveral' } },
    mission: { name: 'Starlink', description: null, orbit: { name: 'LEO' } },
    image: 'https://img/1.png',
    webcast_live: false,
  };
}

function dto(id: string): LaunchDTO {
  return {
    id,
    name: `Launch ${id}`,
    net: '2026-12-13T00:00:00Z',
    status: { id: 1, name: 'Go for Launch', abbrev: 'Go' },
    rocket: 'Falcon 9',
    pad: { name: 'SLC-40', location: 'Cape Canaveral' },
    mission: { name: 'Starlink', description: null, orbit: 'LEO' },
    image: 'https://img/1.png',
    webcastLive: false,
  };
}

const ids = (n: number) => Array.from({ length: n }, (_, i) => String(i + 1));

function seedRedis(entries: Record<string, unknown>) {
  redisGet.mockImplementation(async (key) => {
    const value = entries[String(key)];
    return value === undefined ? null : JSON.stringify(value);
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  seedRedis({});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('launchesService', () => {
  describe('cache', () => {
    it('devolve o cache sem chamar a LL2 quando a chave existe', async () => {
      seedRedis({ 'll2:spacex:upcoming': [dto('a')] });

      await expect(launchesService.getNext()).resolves.toEqual(dto('a'));
      expect(fetchLaunchesMock).not.toHaveBeenCalled();
      expect(redisSet).not.toHaveBeenCalled();
    });

    it('busca na LL2, mapeia e grava cache com TTL e backup sem TTL', async () => {
      fetchLaunchesMock.mockResolvedValue([ll2Launch('a'), ll2Launch('b')]);

      const result = await launchesService.listUpcoming(1, 10);

      expect(fetchLaunchesMock).toHaveBeenCalledWith('upcoming');
      expect(result.data).toEqual([dto('a'), dto('b')]);

      const json = JSON.stringify([dto('a'), dto('b')]);
      expect(redisSet).toHaveBeenCalledWith('ll2:spacex:upcoming', json, {
        expiration: { type: 'EX', value: 600 },
      });
      expect(redisSet).toHaveBeenCalledWith('ll2:spacex:upcoming:backup', json);
    });
  });

  describe('fallback', () => {
    it('devolve o backup quando a LL2 falha', async () => {
      fetchLaunchesMock.mockRejectedValue(new Error('timeout'));
      seedRedis({ 'll2:spacex:previous:backup': [dto('old')] });

      await expect(launchesService.getLatest()).resolves.toEqual(dto('old'));
      expect(redisSet).not.toHaveBeenCalled();
    });

    it('lança HttpError 503 quando a LL2 falha e não há backup', async () => {
      fetchLaunchesMock.mockRejectedValue(new Error('timeout'));

      const error = await launchesService.listPast(1, 10).catch((e) => e);

      expect(error).toBeInstanceOf(HttpError);
      expect(error.status).toBe(503);
    });
  });

  describe('getNext / getLatest', () => {
    it('devolve o primeiro lançamento da lista', async () => {
      seedRedis({ 'll2:spacex:previous': [dto('1'), dto('2')] });

      await expect(launchesService.getLatest()).resolves.toEqual(dto('1'));
    });

    it('lança HttpError 404 quando a lista está vazia', async () => {
      fetchLaunchesMock.mockResolvedValue([]);

      const error = await launchesService.getNext().catch((e) => e);

      expect(error).toBeInstanceOf(HttpError);
      expect(error.status).toBe(404);
    });
  });

  describe('paginação', () => {
    beforeEach(() => {
      seedRedis({ 'll2:spacex:upcoming': ids(25).map(dto) });
    });

    it('devolve a primeira página', async () => {
      const result = await launchesService.listUpcoming(1, 10);

      expect(result).toMatchObject({ page: 1, limit: 10, total: 25 });
      expect(result.data.map((l) => l.id)).toEqual(ids(10));
    });

    it('devolve uma página do meio', async () => {
      const result = await launchesService.listUpcoming(2, 10);

      expect(result.data.map((l) => l.id)).toEqual(ids(20).slice(10));
    });

    it('devolve a última página parcial', async () => {
      const result = await launchesService.listUpcoming(3, 10);

      expect(result.data.map((l) => l.id)).toEqual([
        '21',
        '22',
        '23',
        '24',
        '25',
      ]);
      expect(result.total).toBe(25);
    });

    it('devolve data vazia para página além do total', async () => {
      const result = await launchesService.listUpcoming(4, 10);

      expect(result).toEqual({ data: [], page: 4, limit: 10, total: 25 });
    });
  });
});
