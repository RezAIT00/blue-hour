import { expect, test } from 'vitest';
import type { GameContext } from '../src/contracts';
import { Baked } from '../src/render/baked';

// The small proof block is retired as soon as its replacement lands.
type Loader = Pick<Baked, 'load'>;
const fixtures: [string, Loader][] = [['canalGrand', new Baked()]];
const legacy = import.meta.glob<{ Proof: new () => Loader }>('../src/render/proof.ts', { eager: true });
for (const { Proof } of Object.values(legacy)) fixtures.push(['proof', new Proof()]);

// A leading slash works on the dev server and drops the deployment folder.
// Intercept the real first request, before it needs a renderer or scene.
for (const [name, loader] of fixtures) {
  test(name + ' requests its lighting metadata inside the hosted game', async () => {
    const intercepted = new Error('First metadata request');
    const requests: string[] = [];
    const ctx = { assets: { json: async (path: string) => {
      requests.push(path);
      throw intercepted;
    } } } as unknown as GameContext;
    await expect(loader.load(ctx, {} as Parameters<typeof loader.load>[1])).rejects.toBe(intercepted);
    expect(requests).toHaveLength(1);
    const base = new URL('https://example.invalid/one/more/');
    expect(new URL(requests[0]!, base).href).toMatch(/^https:\/\/example\.invalid\/one\/more\/light\/.*\.json$/);
  });
}
