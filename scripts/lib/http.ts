/**
 * Polite HTTP for collectors: identified User-Agent, hard timeout, one retry
 * on network errors and 5xx/429, a size cap, and nothing else. No cookies,
 * no auth, no anti-bot workarounds.
 */

export const USER_AGENT =
  'mthood-weather/0.1 (+https://github.com/FammyFams/mthood-weather; unofficial conditions site)';

const MAX_BYTES = 5_000_000;

export class FetchError extends Error {
  readonly status: number | null;
  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'FetchError';
    this.status = status;
  }
}

export interface FetchOptions {
  accept?: string;
  timeoutMs?: number;
  retries?: number;
  headers?: Record<string, string>;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchText(url: string, opts: FetchOptions = {}): Promise<string> {
  const { accept = '*/*', timeoutMs = 20_000, retries = 1, headers = {} } = opts;
  let lastError: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) await sleep(2_000 * attempt);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, Accept: accept, ...headers },
        signal: AbortSignal.timeout(timeoutMs),
        redirect: 'follow',
      });
      if (res.status === 429 || res.status >= 500) {
        lastError = new FetchError(`HTTP ${res.status} from ${new URL(url).host}`, res.status);
        continue;
      }
      if (!res.ok) throw new FetchError(`HTTP ${res.status} from ${new URL(url).host}`, res.status);
      const body = await res.text();
      if (body.length > MAX_BYTES) throw new FetchError(`Response too large from ${new URL(url).host}`);
      return body;
    } catch (err) {
      if (err instanceof FetchError && err.status !== null && err.status < 500 && err.status !== 429) throw err;
      lastError = err;
    }
  }
  if (lastError instanceof Error) {
    const msg = lastError.name === 'TimeoutError' ? `Timed out reaching ${new URL(url).host}` : lastError.message;
    throw new FetchError(msg);
  }
  throw new FetchError(`Could not reach ${new URL(url).host}`);
}

export async function fetchJson<T = unknown>(url: string, opts: FetchOptions = {}): Promise<T> {
  const text = await fetchText(url, { accept: 'application/json', ...opts });
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new FetchError(`Invalid JSON from ${new URL(url).host}`);
  }
}
