import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import { credits } from './src/core/tools/credits.mjs';
import { pack, smallOnes } from './src/core/tools/packing.mjs';

/**
 * `virtual:files`: every file under public/ with its size in bytes, relative to public/. A plain web host cannot list a folder,
 * so the game learns here which 4K versions exist and how much there is to download.
 * In a build, models and light files are packed in the copy that goes to players (src/core/packed.ts), and the sizes are those.
 * `virtual:small`: a tiny version of every texture of the first download, about 1.5 KB each. The game sets itself up with them while the real ones
 * are still on the line (src/core/assets.ts).
 */
function fileList() {
  const id = '\0virtual:files', small = '\0virtual:small';
  let dir = '', out = null, packed = new Map();
  const walk = (rel, out) => {
    for (const e of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const file = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(file, out);
      else out[file] = fs.statSync(path.join(dir, file)).size;
    }
    return out;
  };
  return {
    name: 'bluehour-files',
    // out/ holds the views of every builder, films, and whole second trees of the project. Nothing in there is a source of this one.
    // A tool that switches watching off (null) keeps it off, so this cannot stand in the plain settings below.
    config: ({ server }) => (server?.watch === null ? undefined : { server: { watch: { ignored: [`${import.meta.dirname.replaceAll('\\', '/')}/out/**`] } } }),
    configResolved(config) { dir = config.publicDir; if (config.command === 'build') out = path.resolve(config.root, config.build.outDir); },
    resolveId: (name) => (name === 'virtual:files' ? id : name === 'virtual:small' ? small : null),
    async load(name) {
      if (name === small) return `export default ${JSON.stringify(dir ? smallOnes(dir, JSON.parse(fs.readFileSync(path.join(import.meta.dirname, 'src/core/first.json'), 'utf8'))) : {})};`;
      if (name !== id) return null;
      const sizes = dir && fs.existsSync(dir) ? walk('', {}) : {};
      if (out) for (const [file, data] of (packed = await pack(dir, sizes))) sizes[file] = data.length;
      return `export default ${JSON.stringify(sizes)};`;
    },
    // Last of all, when the copy of public/ lies there. Never a file of public/ itself.
    closeBundle() {
      if (!out || path.resolve(dir).startsWith(out)) return;
      for (const [file, data] of packed) if (fs.existsSync(path.join(out, file))) fs.writeFileSync(path.join(out, file), data);
    },
    configureServer(server) {
      const changed = (file) => {
        if (!path.resolve(file).startsWith(path.resolve(dir))) return;
        for (const known of [id, small].map((name) => server.moduleGraph.getModuleById(name))) if (known) server.moduleGraph.invalidateModule(known);
      };
      for (const event of ['add', 'change', 'unlink']) server.watcher.on(event, changed);
    },
  };
}

export default defineConfig({
  base: './', // runs from any folder on any plain web host
  plugins: [fileList(), credits(import.meta.dirname)],
  build: { target: 'es2023', sourcemap: false, assetsInlineLimit: 0, chunkSizeWarningLimit: 4000 },
  optimizeDeps: { entries: ['index.html'], include: ['three', 'three/webgpu', 'three/tsl', 'three/addons/loaders/GLTFLoader.js', 'three/addons/loaders/KTX2Loader.js', 'meshoptimizer/decoder'] },
  // Four processes, not one per core: a dozen builders test at the same time, and the queue opens its other places only while the processor has room.
  test: { setupFiles: ['src/core/tools/shader-words.mjs'], include: ['src/**/*.test.ts', 'tests/**/*.test.ts', 'art/**/*.test.ts'], environment: 'node', testTimeout: 20000, maxWorkers: 4 },
});
