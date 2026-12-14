/**
 * Publishes the snapshot at /data/snapshot.json. The next scheduled run reads it back as
 * the last known good data, so nothing is ever committed to git.
 */
import { snapshot } from '../../lib/data.ts';

export const prerender = true;

export function GET() {
  return new Response(JSON.stringify(snapshot), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
}
