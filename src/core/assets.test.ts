import { describe, expect, it } from 'vitest';
// @ts-expect-error comes without types
import { createDefaultContainer, read, write } from 'three/addons/libs/ktx-parse.module.js';
import { levelsToLeaveOut } from './assets';
// @ts-expect-error a tool in plain JavaScript
import { cutKtx2 } from './tools/packing.mjs';

const chain = (width: number, height: number) => {
  const levels = [{ width, height }];
  while (width > 1 || height > 1) levels.push({ width: width = Math.max(1, width >> 1), height: height = Math.max(1, height >> 1) });
  return levels;
};
const first = (width: number, height: number, limit: number) => {
  const levels = chain(width, height);
  const { width: w, height: h } = levels[levelsToLeaveOut(levels, limit)]!;
  return `${w}x${h}`;
};

describe('texture levels a tier leaves out', () => {
  it('ends at the limit', () => {
    expect(first(4096, 4096, 1024)).toBe('1024x1024');
    expect(first(8192, 1408, 1024)).toBe('1024x176');
    expect(first(2048, 1024, 4096)).toBe('2048x1024');
  });
  it('never starts at a size the card refuses for compressed blocks', () => {
    expect(first(8192, 1400, 1024)).toBe('4096x700');
    expect(first(8192, 1400, 4096)).toBe('4096x700');
  });
  it('leaves a texture with one level alone', () => {
    expect(levelsToLeaveOut([{ width: 4096, height: 4096 }], 1024)).toBe(0);
  });
});

describe('a tiny texture cut out of a large one', () => {
  it('keeps format and the small levels, byte for byte', () => {
    const container = createDefaultContainer();
    const level = (w: number, h: number, i: number) => new Uint8Array(Math.max(1, w >> 2) * Math.max(1, h >> 2) * 16).fill(i + 1);
    Object.assign(container, { pixelWidth: 512, pixelHeight: 1024, levelCount: 11, keyValue: { KTXorientation: 'rd' } });
    container.levels = Array.from({ length: 11 }, (_, i) => { const levelData = level(512 >> i, 1024 >> i, i); return { levelData, uncompressedByteLength: levelData.length }; });
    const large = write(container) as Uint8Array, tiny = read(cutKtx2(large, 32)), whole = read(large);
    expect([tiny.pixelWidth, tiny.pixelHeight, tiny.levels.length]).toEqual([16, 32, 6]);
    expect(tiny.dataFormatDescriptor).toEqual(whole.dataFormatDescriptor);
    expect(tiny.keyValue).toEqual(whole.keyValue);
    expect(tiny.levels).toEqual(whole.levels.slice(5));
    expect(cutKtx2(large, 1024)).toBeNull();
  });
});
