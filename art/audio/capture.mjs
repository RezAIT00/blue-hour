// Opt-in picture log for films. It never opens a playback device.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export async function arm(page) {
  await page.evaluate(() => { window.__bluehourAudioFrames = []; });
}

export async function save(page, path, fps = 60, trim = 0) {
  const { frames, events } = await page.evaluate(() => {
    const frames = window.__bluehourAudioFrames;
    delete window.__bluehourAudioFrames;
    return { frames, events: window.__bluehour.eventLog() };
  });
  if (!frames?.length || trim >= frames.length) throw Error('No audio frames. Arm after load, include S1 in the build.');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify({ version: 1, fps, trim, frames, events }));
  return frames.length - trim;
}
