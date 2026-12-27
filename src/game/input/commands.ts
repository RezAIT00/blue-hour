/** What the screens and the devices share. Owner: O5. */
export const commands = {
  paused: false,
  /** Still paused, but the menu is gone: the next press goes on, with her jets already burning. */
  ready: false,
  /** A screen with buttons has the keys (title sheet, workshop, settings, pause menu). */
  menu: false,
  /** The button of the pad that is down now has pressed something in a menu. Until it is let go it flies nothing and starts nothing. */
  spent: false,
  device: 'keys' as 'keys' | 'mouse' | 'touch' | 'pad',
  volume: { all: 1, music: 1, effects: 1 },
  wantsStart: false,
  wantsHome: false,
  pause(): void { commands.paused = true; commands.ready = false; },
  resume(): void { commands.paused = commands.menu = commands.ready = false; },
  /** Out of the pause. In the middle of a flight she would drop like a stone without a finger on the button, so there it waits for one. */
  goOn(flying: boolean): void { commands.menu = false; if (flying && !commands.ready) commands.ready = true; else commands.resume(); },
  start(): void { commands.resume(); commands.spent = false; commands.wantsStart = true; },
  /** Back to the start line, where she waits. */
  home(): void { commands.resume(); commands.wantsHome = true; },
  takeHome(): boolean { const h = commands.wantsHome; commands.wantsHome = false; return h; },
  takeStart(): boolean { const s = commands.wantsStart; commands.wantsStart = false; return s; },
};
