/**
 * Decides whether a new snapshot is worth deploying.
 *
 *   node scripts/changed.ts <new.json> <live-url-or-file>
 *
 * Prints "changed=true|false" (for $GITHUB_OUTPUT) and why. Deploys when:
 * - the data changed (timestamps of our own checks are ignored), or
 * - the live copy is over an hour old, so the page's "checked" time stays honest, or
 * - the live copy can't be read (first deploy, or the site is down).
 */
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const HEARTBEAT_MIN = 60;

/** Drop the fields that change on every run without the data changing. */
export function semantic(snapshot: unknown): unknown {
  return JSON.parse(
    JSON.stringify(snapshot, (key, value) =>
      key === 'generatedAt' || key === 'attemptedAt' || key === 'collectedAt' ? undefined : value,
    ),
  );
}

export const hash = (v: unknown) => createHash('sha256').update(JSON.stringify(semantic(v))).digest('hex');

async function load(from: string): Promise<{ generatedAt?: string } | null> {
  try {
    const text = /^https?:\/\//.test(from)
      ? await (await fetch(from, { signal: AbortSignal.timeout(15_000) })).text()
      : await readFile(from, 'utf8');
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function main() {
  const [nextPath, livePath] = process.argv.slice(2);
  if (!nextPath || !livePath) throw new Error('usage: changed.ts <new.json> <live-url-or-file>');
  const next = await load(nextPath);
  const live = await load(livePath);
  let changed = true;
  let why = 'live snapshot unreadable';
  if (next && live) {
    const ageMin = live.generatedAt ? (Date.now() - Date.parse(live.generatedAt)) / 60_000 : Infinity;
    if (hash(next) !== hash(live)) why = 'data changed';
    else if (ageMin > HEARTBEAT_MIN) why = `live copy is ${Math.round(ageMin)} min old`;
    else {
      changed = false;
      why = 'no change';
    }
  }
  console.log(`changed=${changed}`);
  console.error(`deploy decision: ${why}`);
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('changed.ts')) {
  main().catch((err) => {
    console.error(err);
    console.log('changed=true');
  });
}
