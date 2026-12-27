import type { GameEvents, GameModule } from '../contracts';
import { newFrame, readFrame, placeMic, type Frame } from './frame';
import type { Controls } from './mixer';
import { Listener } from './listener';
import { packet, pack } from './packet';
import processorURL from './processor.ts?worker&url';

export const audioEvents = [
  'runStarted', 'burnStarted', 'burnEnded', 'tookOff', 'landed', 'footContact', 'footLift',
  'hazardAhead', 'lifted', 'broke', 'hit', 'touched', 'menu', 'runOver', 'nearMiss', 'parcelThrown', 'delivered',
  'deliveryMissed', 'tokenTaken', 'helperTaken', 'helperEnded', 'jobDone', 'qualityRequested',
] as const satisfies readonly (keyof GameEvents)[];
const gestures = ['pointerdown', 'touchend', 'keydown'] as const;
type Capture = Window & { __bluehourAudioFrames?: Frame[] };

// The playback and silent picture-log paths share the same state reader.
export function create(): GameModule {
  const off: Array<() => void> = [];
  const frame = newFrame(), listener = new Listener(), wire = packet();
  const controls: Controls = { all: 1, music: 1, effects: 1, paused: false, hidden: false };
  const pending: Array<{ at: number; packet: { type: keyof GameEvents; data: unknown } }> = [];
  let context: AudioContext | undefined, node: AudioWorkletNode | undefined;
  let disposed = false, loading = false, loaded = false;

  // A browser can accept the module while still denying playback. Wait for
  // both before starting the processor. Never spool a queue of old impacts.
  function connect() {
    const ac = context;
    if (!ac || ac.state !== 'running' || !loaded || disposed) return;
    if (!node) {
      try {
        const player = new AudioWorkletNode(ac, 'bluehour', {
          numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2], processorOptions: { frame, controls },
        });
        player.onprocessorerror = () => {
          console.warn('[audio] Worklet failed');
          player.disconnect();
          player.port.close();
          if (node === player) node = undefined;
        };
        player.connect(ac.destination);
        node = player;
      } catch (error) {
        console.warn('[audio] Could not start worklet', error);
        return;
      }
    } else {
      node.port.postMessage(controls);
      node.port.postMessage(pack(frame, wire));
    }
    const now = performance.now();
    for (const message of pending)
      if (!controls.hidden && now - message.at < 120) node.port.postMessage(message.packet);
    pending.length = 0;
  }
  function unlock() {
    if (disposed || (window as Capture).__bluehourAudioFrames || typeof AudioContext === 'undefined') return;
    if (!context) {
      try { context = new AudioContext({ latencyHint: 'interactive' }); } catch { return; }
      context.onstatechange = connect;
    }
    const ac = context;
    if (ac.state !== 'running') void ac.resume().catch(() => { /* retry on next press */ });
    if (node || loading || !ac.audioWorklet) return;
    if (loaded) { connect(); return; }
    loading = true;
    void ac.audioWorklet.addModule(processorURL).then(() => {
      loaded = true;
      loading = false;
      connect();
    }).catch((error: unknown) => {
      loading = false;
      pending.length = 0;
      console.warn('[audio] Worklet unavailable', error);
    });
  }
  function visibility() {
    controls.hidden = document.hidden;
    if (controls.hidden) pending.length = 0;
    node?.port.postMessage(controls);
    if (!document.hidden && context && context.state !== 'running') void context.resume().catch(() => {});
  }
  return {
    name: 'audio',
    async init(ctx) {
      listener.init(ctx.hazards);
      // Fetch and parse the code on the title, without evaluating it or
      // opening a device. In development this also warms Vite's imports.
      if (typeof AudioContext !== 'undefined') {
        const link = document.createElement('link');
        link.rel = 'modulepreload';
        link.href = processorURL;
        document.head.append(link);
        off.push(() => link.remove());
      }
      for (const name of gestures) window.addEventListener(name, unlock, true);
      document.addEventListener('visibilitychange', visibility);
      controls.hidden = document.hidden;
      off.push(ctx.events.on('runReset', ({ seed }) => {
        pending.length = 0;
        frame.seed = seed;
        node?.port.postMessage(seed);
      }));
      for (const type of audioEvents) {
        const packet: { type: keyof GameEvents; data: unknown } = { type, data: null };
        off.push(ctx.events.on(type, data => {
          // A pad edge can last just one simulation tick. A fresh burn
          // can also retry a context blocked since the initial confirm.
          const menuPress = type === 'menu' && (data as GameEvents['menu']).sound !== 'move';
          const play = type === 'runStarted' && ctx.input.confirm;
          const retry = type === 'burnStarted' && context && ctx.input.burn;
          if ((menuPress || play || retry) && (!node || context?.state !== 'running')) unlock();
          packet.data = data;
          if (node && context?.state === 'running') node.port.postMessage(packet);
          else if ((loading || loaded) && !controls.hidden) {
            if (pending.length === 16) pending.shift();
            pending.push({ at: performance.now(), packet: structuredClone(packet) });
          }
        }));
      }
    },
    render(ctx, f) {
      const capture = (window as Capture).__bluehourAudioFrames;
      const input = ctx.input, settings = input.audio;
      const all = settings?.all ?? 1, music = settings?.music ?? 1, effects = settings?.effects ?? 1;
      if (controls.paused !== input.pause || controls.all !== all || controls.effects !== effects || controls.music !== music) {
        controls.paused = input.pause;
        controls.all = all;
        controls.music = music;
        controls.effects = effects;
        node?.port.postMessage(controls);
      }
      // Gamepad confirmation need not dispatch a DOM event.
      if (input.confirm && !node && !loading && !capture) unlock();
      if (!node && !loading && !loaded && !capture) return;
      readFrame(frame, ctx, f.time);
      frame.water = listener.water(ctx);
      frame.waterPan = listener.waterPan;
      frame.waterLeft = listener.waterLeft;
      frame.waterRight = listener.waterRight;
      if (frame.flying || frame.stopping) listener.read(frame.sources, ctx, f.time, !!capture);
      else frame.sources.length = 0;
      // The engine draws a hidden, zero-dt warm-up before the first
      // recorded picture after load/skip. It must not add 800 audio samples.
      if (capture) {
        placeMic(frame, ctx);
        if (f.renderDt > 0 || input.pause) capture.push({ ...frame,
          sources: frame.sources.map(v => ({ ...v })), people: frame.people.slice(0, 4).map(v => ({ ...v })) });
      } else if (context?.state === 'running' && !controls.paused && !controls.hidden) node?.port.postMessage(pack(frame, wire));
    },
    dispose() {
      disposed = true;
      for (const fn of off) fn();
      for (const name of gestures) window.removeEventListener(name, unlock, true);
      document.removeEventListener('visibilitychange', visibility);
      const ac = context, player = node;
      if (ac) {
        ac.onstatechange = null;
        player?.port.postMessage(true);
        window.setTimeout(() => {
          player?.disconnect();
          player?.port.close();
          void ac.close().catch(() => {});
        }, 32);
      }
    },
  };
}
