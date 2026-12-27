// Asks Windows to keep the screen awake while something is measured, and writes down what the screen did. Changes no setting; the request ends with the process.
// It cannot switch on a screen that is off already: then somebody has to move the mouse before the run.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** Starts the watch. The answer ends it and returns [{ at: '16:38:28.989', state: 'on' | 'off' | 'dimmed' }], the first entry is the state at the start. */
export function awake(log) {
  fs.mkdirSync(path.dirname(log), { recursive: true });
  const p = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(import.meta.dirname, 'awake.ps1')], { windowsHide: true, stdio: ['ignore', fs.openSync(log, 'w'), 'ignore'] });
  return () => {
    p.kill();
    return fs.readFileSync(log, 'utf8').split(/\r?\n/).map((l) => l.trim().match(/T([\d:.]+)\S* screen (on|off|dimmed)$/)).filter(Boolean).map((m) => ({ at: m[1], state: m[2] }));
  };
}
