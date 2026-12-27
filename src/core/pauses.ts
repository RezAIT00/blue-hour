// When long work beside the game hands the page back.

const PLAY_MS = 4; // long work after each picture
const WAIT_MS = 50; // long work in one piece while nobody plays
/** So long without a picture means that nobody is there whom the work could disturb: a hidden window, a restart, a tool that draws by itself. */
export const NO_PICTURE_MS = 200;

export interface Play {
  /** She runs and pictures are due. Not while a new run is being set up. */
  running(): boolean;
  /** How many pictures have been drawn. */
  pictures(): number;
}

/**
 * Long work asks after every step whether it should hand the page back. In play it gets PLAY_MS after each picture, all of it
 * together, otherwise WAIT_MS at a time, so that the page answers and shows how far it is.
 *
 * No wait in here depends on a picture alone. Until 26 December it did: "again" waits for the pieces that are still being built, draws no
 * picture meanwhile, and the second of two pieces that had not had its turn yet waited for one for ever.
 */
export class Pauses {
  private gap = { from: 0, picture: -1 };
  private stretch = 0;
  private readonly waiting = new Set<() => void>();
  constructor(private readonly play: Play) {}

  /** A picture has been handed over, or a restart begins: whoever waits may look again. */
  wake(): void {
    for (const go of [...this.waiting]) setTimeout(go, 0);
    this.waiting.clear();
  }

  pause(): Promise<void> | null {
    if (this.play.running()) return performance.now() - this.gap.from < PLAY_MS ? null : this.next();
    if (performance.now() - this.stretch < WAIT_MS) return null;
    return new Promise((done) => setTimeout(() => { this.stretch = performance.now(); done(); }, 0));
  }

  /** Right after a picture has been handed over, unless somebody else has used that time already. */
  private async next(): Promise<void> {
    for (;;) {
      const before = this.play.pictures();
      await new Promise<void>((done) => {
        const go = () => { clearTimeout(late); this.waiting.delete(go); done(); }, late = setTimeout(go, NO_PICTURE_MS);
        this.waiting.add(go);
      });
      if (!this.play.running()) return;
      const now = performance.now(), drawn = this.play.pictures();
      if (drawn !== this.gap.picture || drawn === before) {
        this.gap = { from: now, picture: drawn };
        return;
      }
      if (now - this.gap.from < PLAY_MS) return;
    }
  }
}
