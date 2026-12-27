/**
 * The workshop between two runs: three machines, their finishes, a jacket, and the small jobs that pay. Owner: O5.
 * She wears what is touched, also before it is paid. One tap for everything, nothing to scroll, one large button.
 */
import { buy, JACKETS, type Job, JOBS, OFFERS, openJobs, tryFinish, tryJacket, tryTurbine, unpaid, wearOwn, worn } from '../game/workshop';
import { type Turbine, TURBINES } from '../game/flight';
import { kept } from '../game/kept';
import { bench as near } from '../camera/bench';
import { grouped } from './glyphs';
import { CHECK } from './icons';
import { count } from './words';

type Sound = 'move' | 'press' | 'back' | 'buy' | 'refused';
export interface Shop { readonly el: HTMLElement; open(): void; close(): void }

/** What the three bars say, 0 to 1, straight from the numbers she flies with. The longest is the strongest, heaviest and quickest of the three. */
const most = (f: (t: Turbine) => number) => Math.max(...TURBINES.map(f)), LEAST = 27;
const BARS: ReadonlyArray<{ readonly name: string; of(t: Turbine): number }> = [
  { name: 'Push', of: (t) => (t.push - LEAST) / (most((o) => o.push) - LEAST) },
  { name: 'Weight', of: (t) => t.die / most((o) => o.die) },
  { name: 'Answer', of: (t) => 1 / (t.slow + t.quick) / most((o) => 1 / (o.slow + o.quick)) },
];

export function shop(sound: (kind: Sound, turbine?: number) => void, leave: () => void, fly: () => void): Shop {
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', html = ''): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    e.className = className;
    e.innerHTML = html;
    return e;
  };
  const put = (e: Element, text: string) => { if (e.textContent !== text) e.textContent = text; };
  const button = (className: string, act: () => void) => {
    const b = make('button', className);
    b.type = 'button';
    b.onclick = act;
    return b;
  };
  /** A number with the sign of the claim check before it. */
  const price = (className = 'cost') => { const el = make('span', className, CHECK), n = make('span'); el.append(n); return { el, n }; };
  /** A line with a name on the left and what it costs on the right. */
  const line = (act: () => void) => {
    const b = button('item', act), name = make('span'), cost = price();
    b.append(name, cost.el);
    return { b, name, cost };
  };
  const el = make('section', 'sheet shop'), head = make('div', 'heads'), purse = make('p', 'purse', CHECK), sum = make('span');
  const tabs = ['Workshop', 'Jobs'].map((text, i) => { const b = button('tab', () => { sound('move'); show(i); }); b.textContent = text; return b; });
  const bench = make('div', 'bench'), low = make('div', 'bench low'), jobs = make('div', 'bench jobs');
  const machines = OFFERS.map((_, i) => line(() => { sound('press', i); tryTurbine(i); refresh(); }));
  const bars = make('div', 'bars'), says = make('p', 'soft says');
  const fills = BARS.map(({ name }) => { const track = make('div', 'bar', '<i></i><b></b>'); bars.append(make('span', '', name), track); return { track, fill: track.children[0] as HTMLElement, own: track.children[1] as HTMLElement }; });
  const choice = (label: string, act: (i: number) => void) => {
    const row = make('div', 'choice', `<span class="what">${label}</span>`), all = make('div');
    const two = [0, 1].map((i) => { const b = button('', () => { sound('press'); act(i); refresh(); }), name = make('span'), cost = price('extra'); b.append(name, cost.el); return { b, name, cost }; });
    all.append(...two.map((t) => t.b));
    row.append(all);
    all.setAttribute('role', 'group');
    all.setAttribute('aria-label', label);
    return { row, two };
  };
  const finish = choice('Finish', tryFinish), jacket = choice('Jacket', tryJacket);
  const list = [0, 1, 2].map(() => { const p = make('p', 'item'), name = make('span'), cost = price(); p.append(name, cost.el); return { p, name, cost }; }), done = make('p', 'soft says');
  /** One large button. It takes what she tries on when that can be paid, else it flies. */
  const nav = make('nav'), main = button('main', () => {
    const { turbine } = worn, u = unpaid();
    if (u && kept.checks >= u.price && !bench.hidden) { if (buy()) sound('buy', turbine); refresh(); return; }
    sound('press');
    close();
    fly();
  }), mainText = make('span'), mainCost = price('extra'), back = button('', () => { sound('back'); close(); leave(); });
  main.append(mainText, mainCost.el);
  back.textContent = 'Back';
  purse.append(sum);
  head.append(...tabs, purse);
  bench.append(...machines.map((m) => m.b), bars, says);
  low.append(finish.row, jacket.row);
  jobs.append(...list.map((l) => l.p), done);
  nav.append(main, back);
  const top = make('div');
  top.append(head, bench, jobs);
  el.append(top, low, nav); // on a phone held up the machine stands between the two halves
  // The hand with the lamp: wherever the mouse or a finger goes.
  el.addEventListener('pointermove', (e) => { near.hand.x = (e.clientX / innerWidth) * 2 - 1; near.hand.y = 1 - (e.clientY / innerHeight) * 2; near.hand.since = 0; });

  function refresh(): void {
    const offer = OFFERS[worn.turbine]!, u = unpaid(), short = u ? u.price - kept.checks : 0;
    put(sum, grouped(kept.checks));
    purse.setAttribute('aria-label', count(kept.checks, 'claim check'));
    machines.forEach((m, i) => {
      const own = kept.turbines[i]!;
      put(m.name, OFFERS[i]!.name);
      put(m.cost.n, own ? (i === kept.turbine ? 'on her back' : 'yours') : grouped(OFFERS[i]!.price));
      m.cost.el.classList.toggle('own', own);
      m.b.setAttribute('aria-pressed', String(i === worn.turbine));
    });
    BARS.forEach(({ of }, i) => {
      const { track, fill, own } = fills[i]!, now = of(TURBINES[worn.turbine]!), hers = of(TURBINES[kept.turbine]!);
      fill.style.transform = `scaleX(${now.toFixed(3)})`;
      own.style.left = `${(hers * 100).toFixed(1)}%`;
      own.hidden = worn.turbine === kept.turbine;
      track.setAttribute('role', 'img');
      track.setAttribute('aria-label', `${BARS[i]!.name} ${Math.round(now * 10)} of 10`);
    });
    put(says, u && short > 0 ? `${u.name}: ${count(short, 'claim check')} to go` : offer.says);
    finish.two.forEach((t, i) => {
      const f = offer.finishes[i]!, own = kept.finishes[worn.turbine]![i]! || i === 0;
      put(t.name, f.name);
      put(t.cost.n, String(f.price));
      t.cost.el.hidden = own;
      t.b.setAttribute('aria-pressed', String(i === worn.finish));
    });
    jacket.two.forEach((t, i) => {
      put(t.name, JACKETS[i]!.name);
      put(t.cost.n, String(JACKETS[i]!.price));
      t.cost.el.hidden = kept.jackets[i]!;
      t.b.setAttribute('aria-pressed', String(i === worn.jacket));
    });
    const takes = !!u && short <= 0 && !bench.hidden;
    put(mainText, takes ? (u.what === 'turbine' ? `Take the ${u.name}` : `Take ${u.name}`) : u && !bench.hidden ? (u.what === 'turbine' ? `Fly with ${OFFERS[kept.turbine]!.name}` : 'Fly without it') : 'Fly');
    put(mainCost.n, takes ? grouped(u.price) : '');
    mainCost.el.hidden = !takes;
    const open = openJobs();
    list.forEach((l, i) => {
      const j = open[i] as Job | undefined;
      l.p.hidden = !j;
      if (j) { put(l.name, j.says); put(l.cost.n, String(j.pays)); }
    });
    put(done, open.length ? `${kept.done.length} of ${JOBS.length} done. Each one within a single flight.` : 'Every job is done.');
  }
  function show(tab: number): void {
    bench.hidden = low.hidden = tab !== 0;
    jobs.hidden = tab !== 1;
    tabs.forEach((b, i) => { b.setAttribute('aria-pressed', String(i === tab)); });
    refresh();
  }
  function close(): void { wearOwn(); }
  return { el, close, open() { wearOwn(); show(0); } };
}
