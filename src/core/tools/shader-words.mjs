// For every test. three does not throw when it cannot write a line of a shader: it says so on the console and leaves the line out, or it writes `null` where a value is
// missing. In the game the stone is black then. So both make the test fail in which they happen. A test that listens to the console itself (`vi.spyOn`) is not disturbed.
// What only the graphics card can tell, a name that is not known at that place for example, is found by the start of the game (`main-boot`), not here.
import fs from 'node:fs';
import { afterEach, expect } from 'vitest';

/** @type {string[]} */
const found = [];
const speak = console.error;
console.error = (...words) => {
  const text = words.map((w) => (w instanceof Error ? w.message : String(w))).join(' ');
  if (/\bTSL\b/.test(text)) found.push(text.slice(0, 400));
  speak(...words);
};

// Only the tests that build shaders load three for it.
const file = expect.getState().testPath;
if (file && fs.readFileSync(file, 'utf8').includes('createNodeBuilder')) {
  const { NodeBuilder } = await import('three/webgpu');
  const kind = NodeBuilder.prototype, build = kind.build;
  kind.build = function (...a) {
    const back = build.apply(this, a);
    for (const part of ['vertexShader', 'fragmentShader', 'computeShader']) {
      const hole = /^.*\b(?:null|undefined|NaN)\b.*$/m.exec((this[part] ?? '').replace(/\/\/.*$/gm, ''));
      if (hole) found.push(`${part}: ${hole[0].trim().slice(0, 300)}`);
    }
    return back;
  };
}

afterEach(() => {
  const words = found.splice(0);
  if (words.length) throw new Error(`three could not write a shader: ${words.slice(0, 3).join(' | ')}`);
});
