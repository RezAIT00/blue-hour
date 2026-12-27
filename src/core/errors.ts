/** Errors a person can see. Everything is also written to the console, where tools/shoot.mjs counts it. */

export function describe(error: unknown): string {
  return error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}

/** The game cannot start. Replaces the loading screen. */
export function showFatal(title: string, detail: string): void {
  const box = document.getElementById('boot');
  if (!box) return;
  box.hidden = false;
  box.classList.remove('gone');
  box.classList.add('failed');
  box.querySelector('[data-status]')!.textContent = title;
  box.querySelector('[data-detail]')!.textContent = detail;
}

const badges = new Map<string, { count: number; line: HTMLElement }>();
/** One module misbehaves and the rest keep going. Shown only while building the game. */
export function showBadge(key: string, text: string): void {
  let badge = badges.get(key);
  if (!badge) {
    let list = document.getElementById('faults');
    if (!list) {
      list = document.createElement('div');
      list.id = 'faults';
      document.body.append(list);
    }
    badge = { count: 0, line: document.createElement('div') };
    list.append(badge.line);
    badges.set(key, badge);
  }
  badge.count++;
  badge.line.textContent = badge.count > 1 ? `${text} (x${badge.count})` : text;
}
