import path from 'node:path';
import fs from 'node:fs';
import os from 'node:os';
import { chromium } from 'playwright';
import { createServer } from 'vite';

/** Serves a view. `onSave(name, bytes)` receives what the page posts to /__save/<name>. */
export async function serve(root, dir, { port = 0, watch = false, onSave } = {}) {
  const save = {
    name: 'bluehour-save',
    configureServer(server) {
      server.middlewares.use('/__save', (req, res) => {
        const parts = [];
        req.on('data', (d) => parts.push(d));
        req.on('end', async () => {
          try {
            await onSave?.(decodeURIComponent(req.url.slice(1)), Buffer.concat(parts));
            res.end('ok');
          } catch (e) {
            res.statusCode = 500;
            res.end(String(e));
          }
        });
      });
    },
  };
  const server = await createServer({
    root: dir, configFile: path.join(dir, 'vite.config.mjs'), logLevel: watch ? 'info' : 'error', clearScreen: false, plugins: [save],
    server: { host: '127.0.0.1', port: port || 5400 + (process.pid % 400), strictPort: Boolean(port), hmr: watch ? undefined : false, forwardConsole: false, watch: watch ? undefined : null, fs: { strict: true, allow: [root] } },
  });
  await server.listen();
  return { server, url: server.resolvedUrls.local[0] };
}

/**
 * Playwright's own Chromium with a new temporary profile. Never the user's browser. `shaders` is a folder: the shaders the card's
 * compiler translated last time are laid into the new profile and fetched back at the end. That saves a third of the processor
 * time of a start. Leave it out for anything that measures how long loading takes.
 */
export async function launch({ headed = false, uncapped = false, shaders } = {}) {
  const options = {
    channel: 'chromium', headless: !headed,
    args: [
      '--enable-webgpu-developer-features', '--force-color-profile=srgb', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
      ...(uncapped ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : []),
    ],
  };
  if (!shaders) return chromium.launch(options);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'bluehour-')), cache = path.join(profile, 'Default', 'DawnWebGPUCache');
  if (fs.existsSync(shaders)) fs.cpSync(shaders, cache, { recursive: true });
  const context = await chromium.launchPersistentContext(profile, { ...options, viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  return {
    context,
    async newPage({ viewport }) {
      const page = await context.newPage();
      await page.setViewportSize(viewport);
      return page;
    },
    async close() {
      await context.close();
      // Two of your jobs may end together: each lays its folder beside the old one first, and the last one wins.
      const mine = `${shaders}.${process.pid}`;
      try {
        fs.cpSync(cache, mine, { recursive: true });
        fs.rmSync(shaders, { recursive: true, force: true });
        fs.renameSync(mine, shaders);
      } catch { fs.rmSync(mine, { recursive: true, force: true }); }
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    },
  };
}

/**
 * Why a page stopped. A browser that is closed, or ended by somebody's time limit, tells its pages "crash" as well (O1, 26 December: five
 * false ones). So the word is only used while the browser itself lives on. `settle`: how long its own end may take to arrive.
 */
export const CRASHED = 'the page crashed, its browser lives on';
export const ENDED = 'the browser itself was gone: time limit, closed from outside or no memory. No proof that the game crashed';
const ends = new WeakMap();
export function watchEnd(page, problems = [], settle = 1500) {
  const state = { crashed: false, gone: false }, context = page.context(), gone = () => { state.gone = true; };
  context.on('close', gone); context.browser()?.on('disconnected', gone);
  state.why = () => (state.gone ? ENDED : state.crashed ? CRASHED : null);
  state.settled = () => new Promise((r) => setTimeout(() => r(state.why()), settle));
  page.on('crash', () => {
    state.crashed = true;
    const at = problems.push('the page stopped, cause not known yet') - 1;
    void state.settled().then((why) => { problems[at] = why; });
  });
  ends.set(page, state);
}
/** After an error: CRASHED, ENDED, or null when the page still stands. */
export const whyStopped = async (page) => (page && ends.has(page) ? ends.get(page).settled() : null);

/** Opens the game and waits until it has loaded. Everything that goes wrong in the page ends up in `problems`. */
export async function openGame(browser, url, { width, height, query, touch = false, opened }) {
  // `touch`: a device with fingers and no mouse. The game asks for that once, while it loads.
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  if (touch) { // the profile with the shaders knows no phones, so the page itself is told (found by A07)
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
  }
  const problems = [];
  page.on('console', (m) => {
    // three only warns when the card refuses a texture, and draws with an empty one instead (R-A11-7).
    if (m.type() === 'error' || /Failed to create texture|Texture format not supported|Texture marked for update but image is/.test(m.text())) problems.push(m.text());
    else if (m.type() === 'warning' && process.env.BLUEHOUR_WARN) console.log(`  warning: ${m.text().slice(0, 400)}`);
  });
  page.on('response', (r) => { if (r.status() >= 400) problems.push(`missing file: ${new URL(r.url()).pathname} ${r.status()}`); });
  page.on('requestfailed', (r) => { if (!/ERR_ABORTED/.test(r.failure()?.errorText ?? '')) problems.push(`missing file: ${r.url().slice(0, 200)} ${r.failure()?.errorText}`); });
  page.on('pageerror', (e) => problems.push(String(e.stack ?? e)));
  watchEnd(page, problems);
  opened?.(page);
  await page.goto(`${url}${String(query) ? `?${query}` : ''}`, { waitUntil: 'load' });
  try {
    await page.waitForFunction(() => '__bluehourReady' in window, null, { timeout: 60000 });
    await page.evaluate(() => Promise.race([window.__bluehourReady, new Promise((_, no) => setTimeout(() => no(new Error('not ready after 150 s')), 150000))]));
  } catch (e) {
    throw new Error(`the game did not start: ${e.message}\n${problems.join('\n')}`);
  }
  const info = await page.evaluate(() => window.__bluehour.info());
  return { page, info, problems };
}

export function reportInfo(info) {
  console.log(`adapter   ${info.adapter}\ncard      ${info.card}\nbackend   ${info.backend}   quality ${info.quality}`);
  if (info.software) console.error('!! SOFTWARE RENDERER. These pictures and times prove nothing.');
}

/** Exit code: 0 good, 1 errors in the page, 3 software renderer or the wrong backend. */
export function verdict(info, problems, wanted) {
  for (const p of problems.slice(0, 12)) console.error(`  error: ${p.slice(0, 1200)}`);
  if (problems.length > 12) console.error(`  ... and ${problems.length - 12} more`);
  if (info.software) return 3;
  if (info.backend !== wanted) {
    console.error(`!! asked for ${wanted} but got ${info.backend}`);
    return 3;
  }
  return problems.length || info.faults.length ? 1 : 0;
}

export function write(file, bytes) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, bytes);
}
