/**
 * Local "live" mode: runs the dev server and re-collects every 15 minutes, so the
 * open page refreshes itself (Astro reloads when src/data/snapshot.json changes).
 *
 *   npm run live
 *
 * The published site does the same job with the scheduled GitHub Actions workflow.
 */
import { spawn } from 'node:child_process';

const EVERY_MIN = Number(process.env.COLLECT_EVERY_MIN ?? 15);

function run(cmd: string, args: string[]): Promise<number> {
  return new Promise((resolve) => {
    // No shell: process.execPath may contain spaces ("C:\Program Files\nodejs\node.exe").
    const p = spawn(cmd, args, { stdio: 'inherit' });
    p.on('exit', (code) => resolve(code ?? 1));
  });
}

async function collect() {
  const stamp = new Date().toLocaleTimeString('en-US', { timeZone: 'America/Los_Angeles' });
  console.log(`\n[live] collecting at ${stamp} Pacific`);
  await run(process.execPath, ['scripts/collect.ts']);
}

await collect();
const dev = spawn('npx', ['astro', 'dev', '--host', '127.0.0.1'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
const timer = setInterval(collect, EVERY_MIN * 60_000);
console.log(`[live] re-collecting every ${EVERY_MIN} min. Ctrl+C to stop.`);

const stop = () => {
  clearInterval(timer);
  dev.kill();
  process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
dev.on('exit', () => {
  clearInterval(timer);
  process.exit(0);
});
