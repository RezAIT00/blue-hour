import { DataUtils } from 'three';
import { describe, expect, it } from 'vitest';
import { openBlocks } from './bc6h';

// Written by art/light/bc6h.py from 8 x 4 texels: left warm and rising along x, right black but for one lamp. Beside them what its own decoder reads.
const BLOCKS = '63258c0e922c2d8780eb81ec92fc92fc0300000008f1bfe000000000000f0000', READS: readonly number[] = JSON.parse('[0.0166626, 0.0116501, 0.0077209, 0.053833, 0.0280304, 0.0085068, 0.0847778, 0.0403748, 0.0088425, 0.1243286, 0.0559387, 0.0091782, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0197144, 0.0128479, 0.0077744, 0.053833, 0.0280304, 0.0085068, 0.0969238, 0.045166, 0.0089493, 0.1243286, 0.0559387, 0.0091782, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0235138, 0.0143433, 0.0078659, 0.0599365, 0.030426, 0.0086136, 0.0969238, 0.045166, 0.0089493, 0.1480713, 0.06073, 0.009285, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 3.0273438, 1.484375, 0.4018555, 0.0, 0.0, 0.0, 0.0235138, 0.0143433, 0.0078659, 0.0599365, 0.030426, 0.0086136, 0.0969238, 0.045166, 0.0089493, 0.1480713, 0.06073, 0.009285, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]');

describe('light maps without BC6H', () => {
  it('reads the blocks as the writer meant them', () => {
    const got = openBlocks(Uint8Array.from(BLOCKS.match(/../g)!, (h) => parseInt(h, 16)), 8, 4);
    for (let t = 0; t < 32; t++) for (let c = 0; c < 3; c++) expect(DataUtils.fromHalfFloat(got[t * 4 + c]!)).toBeCloseTo(READS[t * 3 + c]!, 5);
  });
});
