/** A pad in the menus: cross or stick goes from one button to the next, the lowest button presses, the right one goes back. Not looked at while she flies. Owner: O5. */
import { commands } from '../game/input/commands';

const UP = 1, DOWN = 2, LEFT = 4, RIGHT = 8, PRESS = 16, BACK = 32;
export class Steer {
  private was = 63;
  private again = 0;
  /** A menu has just opened: what is held from before does not count. */
  open(): void { this.was = 63; }
  /** `flies`: on this screen every button means fly, until the cross has chosen something. */
  step(sheet: HTMLElement, back: () => void, flies = false): void {
    if (commands.device !== 'pad') return;
    let now = 0;
    for (const p of navigator.getGamepads?.() ?? []) {
      if (!p?.connected) continue;
      const b = (i: number) => p.buttons[i]?.pressed ?? false, x = p.axes[0] ?? 0, y = p.axes[1] ?? 0;
      now |= (b(12) || y < -0.6 ? UP : 0) | (b(13) || y > 0.6 ? DOWN : 0) | (b(14) || x < -0.6 ? LEFT : 0) | (b(15) || x > 0.6 ? RIGHT : 0) | (b(0) ? PRESS : 0) | (b(1) ? BACK : 0);
    }
    const t = performance.now(), fresh = now & ~this.was, held = (now & 15) !== 0 && now === this.was && t > this.again;
    if (now !== this.was) this.again = t + 420; else if (held) this.again = t + 130;
    this.was = now;
    const go = held ? now : fresh;
    if (!go || (flies && !commands.menu && !(go & 15))) return;
    if (go & (PRESS | BACK)) commands.spent = true;
    commands.menu = true; // from here on the button presses what is chosen and does not fly
    const list = [...sheet.querySelectorAll<HTMLElement>('button,a,input')].filter((e) => e.offsetParent !== null && getComputedStyle(e).visibility !== 'hidden');
    const on = list.indexOf(document.activeElement as HTMLElement), e = list[on];
    if (e instanceof HTMLInputElement && go & (LEFT | RIGHT)) {
      e.value = String(Number(e.value) + (go & RIGHT ? 0.05 : -0.05));
      e.dispatchEvent(new Event('input'));
      e.dispatchEvent(new Event('change'));
      return;
    }
    if (go & BACK) return back();
    if (go & PRESS) return e ? e.click() : list[0]?.focus();
    list[on < 0 ? 0 : (on + (go & (DOWN | RIGHT) ? 1 : -1) + list.length) % list.length]?.focus();
  }
}
