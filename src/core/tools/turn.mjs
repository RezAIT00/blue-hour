// `await takeTurn()` as the first line of a tool that opens a browser: outside the shared render queue it starts itself again inside it (R-A04-9).
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { QUEUE } from '../../../tools/lib/queue.mjs';

const TICKETS = path.join(process.env.GPU_TURNS_DIR || path.join(os.homedir(), '.gpu-turns'), 'tickets');

function inQueue() {
  if (process.env.BLUEHOUR_TURN) return true;
  let holders = [];
  try {
    holders = fs.readdirSync(TICKETS).flatMap((f) => { try { return [JSON.parse(fs.readFileSync(path.join(TICKETS, f), 'utf8'))]; } catch { return []; } }).filter((t) => t.startedAt).flatMap((t) => [t.pid, t.childPid]);
  } catch { /* nobody has ever queued */ }
  if (!holders.length) return false;
  if (holders.includes(process.ppid)) return true;
  // Through npm or a script there are processes in between. A second turn inside a turn could wait for ever.
  const parent = new Map(execFileSync('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId)" }'], { encoding: 'utf8', windowsHide: true, maxBuffer: 1 << 22 }).trim().split(/\r?\n/).map((l) => l.split(' ').map(Number)));
  const line = [];
  for (let p = process.pid; p && line.length < 20 && !line.includes(p); p = parent.get(p)) line.push(p);
  return line.some((p) => holders.includes(p));
}

export async function takeTurn() {
  if (process.platform !== 'win32' || !QUEUE || inQueue()) return;
  const as = process.argv[process.argv.indexOf('--as') + 1], who = process.argv.includes('--as') ? as : 'main';
  console.log(`Not in the render queue yet: taking a turn as bluehour-${who} ...`);
  const child = spawn(process.execPath, [QUEUE, '--name', `bluehour-${who}`, '--', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit' });
  process.exit(await new Promise((done) => child.on('exit', (code) => done(code ?? 1))));
}
