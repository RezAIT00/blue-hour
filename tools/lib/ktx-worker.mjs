// Encodes one strip of pixels. See impl/ktx.mjs.
import { parentPort } from 'node:worker_threads';
import { read } from 'ktx-parse';

console.log = () => {}; // the encoder reports every step
const { NodeBasisEncoder } = await import('ktx2-encoder');

/** The package does not pass on every setting of the encoder, so they are set here on each new one. */
class Encoder extends NodeBasisEncoder {
  setup = null;
  async init() {
    const { setup } = this;
    const module = await super.init();
    return { BasisEncoder: function BasisEncoder() { const e = new module.BasisEncoder(); setup?.(e); return e; } };
  }
}
const encoder = new Encoder();

parentPort.on('message', async ({ id, pixels, width, height, settings }) => {
  try {
    encoder.setup = (e) => { e.setMipSRGB(settings.srgb); };
    const bytes = await encoder.encode(new Uint8Array(4), {
      isUASTC: settings.uastc, isPerceptual: settings.srgb, isSetKTX2SRGBTransferFunc: settings.srgb, isNormalMap: settings.normal,
      uastcLDRQualityLevel: settings.effort, enableRDO: settings.rdo > 0, rdoQualityLevel: settings.rdo > 0 ? settings.rdo : undefined,
      qualityLevel: settings.quality, compressionLevel: 2, generateMipmap: settings.whole, needSupercompression: settings.sample ?? false,
      imageDecoder: async () => ({ width, height, data: pixels }),
    });
    const out = settings.whole || settings.sample ? bytes : read(bytes).levels[0].levelData.slice();
    parentPort.postMessage({ id, out }, [out.buffer]);
  } catch (e) {
    parentPort.postMessage({ id, error: String(e?.message ?? e) });
  }
});
