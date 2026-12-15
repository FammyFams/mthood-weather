import { backupDue } from '../src/lib/refresh.ts';

const url = new URL('data/snapshot.json', process.argv[2]);
url.searchParams.set('check', String(Date.now()));
let checked: unknown;
try {
  const response = await fetch(url, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(String(response.status));
  checked = (await response.json()).generatedAt;
} catch {
  console.error('Could not verify the live snapshot. Attempting a collection.');
}
const due = backupDue(checked);
console.error(due ? 'Backup collection due.' : 'Published check is under 30 minutes old.');
console.log('due=' + due);
