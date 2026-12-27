import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const usual = path.join(os.homedir(), 'agent-skills/skills/gpu-turns/turn.mjs');
/** An optional script that lets one heavy job run at a time on this machine, or null: then everything runs directly. */
export const QUEUE = process.env.GPU_TURNS || (fs.existsSync(usual) ? usual : null);

const tickets = () => {
  const dir = path.join(process.env.GPU_TURNS_DIR || path.join(os.homedir(), '.gpu-turns'), 'tickets');
  try {
    return fs.readdirSync(dir).flatMap((f) => { try { return [JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))]; } catch { return []; } }).filter((t) => t.startedAt);
  } catch { return []; }
};
const ticketOf = (pids) => tickets().find((t) => pids.includes(t.pid) || pids.includes(t.childPid));
const holds = (pids) => !!ticketOf(pids);

/** The process that holds our turn, for tools started further down: hand it on as BLUEHOUR_TURN. Empty without a turn, on a machine that has the queue. */
export const turnHolder = () => process.env.BLUEHOUR_TURN || String(ticketOf([process.pid, process.ppid])?.pid ?? (QUEUE ? '' : process.pid));

/** Four cores with a turn of the queue, two without (D23). */
export const cores = () => (process.env.BLUEHOUR_TURN || holds([process.pid, process.ppid]) ? 4 : 2);

/** On a machine with the render queue: says so when this process was not started by it. Never holds up the work. */
export function warnOutsideQueue(as, command) {
  if (!QUEUE || process.env.BLUEHOUR_TURN || holds([process.pid, process.ppid])) return;
  const warn = () => console.error(`
  !! NOT IN THE RENDER QUEUE. Run it like this:
  !! node ${QUEUE} --name bluehour-${as ?? 'O1'} -- ${command}
`);
  if (!tickets().length) return warn();
  // Perhaps through a script: look further up. That takes Windows a second or more, so the work goes on meanwhile.
  execFile('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process -Property ProcessId,ParentProcessId | ForEach-Object { "$($_.ProcessId) $($_.ParentProcessId)" }'], { windowsHide: true, timeout: 20000, maxBuffer: 1 << 22 }, (error, out) => {
    if (error) return warn();
    const parent = new Map(out.trim().split(/\r?\n/).map((l) => l.split(' ').map(Number)));
    const line = [];
    for (let p = process.pid; p && line.length < 20 && !line.includes(p); p = parent.get(p)) line.push(p);
    if (!holds(line)) warn();
  });
}

/** Names of other jobs that share the graphics card right now. A time measured beside them is not a time. */
export function neighbours() {
  const mine = [Number(process.env.BLUEHOUR_TURN) || 0, process.pid, process.ppid];
  return tickets().filter((t) => !mine.includes(t.pid) && !mine.includes(t.childPid)).map((t) => t.name);
}
