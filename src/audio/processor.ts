import { Mixer, type SoundEvent, type Controls, type Stem } from './mixer';
import { newFrame, type Frame } from './frame';
import { receiver } from './packet';

declare const sampleRate: number;
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, processor: typeof BlueHour): void;

class BlueHour extends AudioWorkletProcessor {
  readonly mix: Mixer;
  constructor({ processorOptions: { frame, controls, solo } }: { processorOptions: { frame: Frame; controls: Controls; solo?: Stem } }) {
    super();
    const mix = this.mix = new Mixer(sampleRate, frame);
    mix.solo = solo ?? 'mix';
    mix.controls(controls, true);
    const unpack = receiver(newFrame());
    this.port.onmessage = (event: MessageEvent<Float64Array | SoundEvent | Controls | number | boolean>) => {
      const m = event.data;
      if (typeof m === 'boolean') mix.muted = m;
      else if (typeof m === 'number') mix.reset(m, true);
      else if ('all' in m) mix.controls(m);
      else if ('type' in m) mix.event(m);
      else mix.frame(unpack(m));
    };
  }
  process(_inputs: Float32Array[][], outputs: Float32Array[][]) {
    this.mix.process(outputs[0][0], outputs[0][1]);
    return true;
  }
}
registerProcessor('bluehour', BlueHour);
