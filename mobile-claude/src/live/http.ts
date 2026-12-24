/**
 * Requests from the phone. Same names as the website's scripts/lib/http.ts, so the shared readers
 * can use it. No cookies, no cached copies, a hard timeout and a size cap.
 */
export const USER_AGENT = 'HoodSnowline/1.1 (+https://github.com/FammyFams/mthood-weather; unofficial conditions app)';
const MAX_BYTES = 5_000_000;

export class FetchError extends Error {
  readonly status: number | null;
  constructor(message: string, status: number | null = null) {
    super(message);
    this.name = 'FetchError';
    this.status = status;
  }
}

export type FetchOptions = { accept?: string; timeoutMs?: number; retries?: number; retryDelayMs?: number; headers?: Record<string, string> };

/** Only 429, 5xx, timeouts and connection errors are tried again. */
export async function fetchText(url: string, options: FetchOptions = {}): Promise<string> {
  const { retries = 0, retryDelayMs = 1000 } = options;
  for (let attempt = 0; ; attempt++) {
    try {
      return await once(url, options);
    } catch (e) {
      const error = e instanceof FetchError ? e : new FetchError(e instanceof Error ? e.message : String(e));
      const passing = error.status == null || error.status === 429 || error.status >= 500;
      if (!passing || attempt >= retries) throw error;
      await new Promise(done => setTimeout(done, retryDelayMs));
    }
  }
}

export async function fetchJson<T = unknown>(url: string, options: FetchOptions = {}): Promise<T> {
  const text = await fetchText(url, { accept: 'application/json', ...options });
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new FetchError(`Invalid JSON from ${new URL(url).hostname}`);
  }
}

async function once(url: string, { accept = '*/*', timeoutMs = 10_000, headers }: FetchOptions): Promise<string> {
  const host = new URL(url).hostname;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  // Raced as well as aborted: React Native can leave a body read hanging after an abort.
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new FetchError(`Timed out reaching ${host}`));
      controller.abort();
    }, timeoutMs);
  });
  const read = async () => {
    const response = await fetch(url, {
      headers: { 'User-Agent': USER_AGENT, Accept: accept, ...headers },
      cache: 'no-store',
      credentials: 'omit',
      signal: controller.signal,
    });
    if (!response.ok) throw new FetchError(`HTTP ${response.status} from ${host}`, response.status);
    const text = await response.text();
    if (text.length > MAX_BYTES) throw new FetchError(`Response too large from ${host}`);
    return text;
  };
  try {
    return await Promise.race([read(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
