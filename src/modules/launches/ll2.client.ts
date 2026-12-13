import { env } from '../../config/env.js';
import type { Ll2Launch, Ll2LaunchKind, Ll2Page } from './ll2.types.js';

const SPACEX_LSP_ID = 121;
const WINDOW_SIZE = 100;
const TIMEOUT_MS = 10_000;

export class Ll2Error extends Error {
  constructor(
    message: string,
    public readonly status?: number,
  ) {
    super(message);
    this.name = 'Ll2Error';
  }
}

export async function fetchLaunches(kind: Ll2LaunchKind): Promise<Ll2Launch[]> {
  const params = new URLSearchParams({
    lsp__id: String(SPACEX_LSP_ID),
    limit: String(WINDOW_SIZE),
    ordering: kind === 'upcoming' ? 'net' : '-net',
    mode: 'normal',
    format: 'json',
  });
  const url = `${env.ll2BaseUrl}/launches/${kind}/?${params}`;

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    throw new Ll2Error(`LL2 request failed: ${(err as Error).message}`);
  }

  if (!response.ok) {
    throw new Ll2Error(`LL2 responded ${response.status}`, response.status);
  }

  const body = (await response.json()) as Ll2Page<Ll2Launch>;
  return body.results;
}
