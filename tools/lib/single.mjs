// Tests of several people at once keep the whole processor busy, and then the queue of the graphics card opens no second place. So they run one after the other.
import fs from 'node:fs';
import path from 'node:path';

const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
const read = (lock) => { try { return Number(fs.readFileSync(lock, 'utf8')) || 0; } catch { return -1; } };

/** Does `work` when nobody else on this PC holds `lock`. After `patience` it goes ahead all the same: crowded is better than never. */
export async function single(lock, work, { patience = 240_000, step = 400, say = (text) => console.error(text) } = {}) {
  fs.mkdirSync(path.dirname(lock), { recursive: true });
  const began = Date.now();
  let mine = false, said = false;
  while (!mine && Date.now() - began < patience) {
    try {
      fs.writeFileSync(lock, String(process.pid), { flag: 'wx' });
      mine = true;
    } catch (e) {
      if (!['EEXIST', 'EPERM', 'EBUSY'].includes(e.code)) throw e;
      const pid = read(lock);
      // Whoever held it is gone. Of several who see that only one can move the file away.
      if (pid > 0 && !alive(pid)) try { fs.renameSync(lock, `${lock}.${process.pid}`); fs.rmSync(`${lock}.${process.pid}`, { force: true }); continue; } catch { /* somebody was faster */ }
      if (!said && Date.now() - began > 3000) { said = true; say(`waiting for the tests of somebody else (process ${pid}), at most ${patience / 60_000} min`); }
      await new Promise((done) => setTimeout(done, step * (0.5 + Math.random())));
    }
  }
  try {
    return await work();
  } finally {
    if (mine && read(lock) === process.pid) fs.rmSync(lock, { force: true });
  }
}
