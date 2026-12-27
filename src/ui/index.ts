/**
 * The screens: the name at the start line, the few numbers while she flies, the end of a run, the pause. Owner: O5.
 * glyphs.ts draws the numerals, words.ts says what is said and when, style.ts how it looks. Nothing is written to the page that has not changed.
 */
import type { PerspectiveCamera } from 'three';
import type { DeliverySpec, GameContext, GameEvents, GameModule, HazardKind, Quality } from '../contracts';
import { commands } from '../game/input/commands';
import { grouped, Sign } from './glyphs';
import { CHECK, PARCEL } from './icons';
import { load, save, settings } from './kept';
import { CSS } from './style';
import { type HourName, now } from '../game/hours';
import { forget, kept } from '../game/kept';
import { affordable, JOBS, nearest } from '../game/workshop';
import { address, BUTTON, count, HOLD, HOUR, Lessons, stoppedBy } from './words';
import { bench as near } from '../camera/bench';
import { photo } from '../camera/photo';
import { photoSheet } from './photo';
import { Steer } from './steer';
import { shop } from './workshop';

type Screen = 'title' | 'play' | 'over' | 'pause' | 'shop' | 'photo';
const RING = '<circle class="ring" cx="20" cy="37" r="15"/><circle class="fill" cx="20" cy="37" r="10"/>';
const HELP = { longExposure: 'Long exposure: time slows', secondSkin: 'Second skin: one hit forgiven', coil: 'Coil: claim checks come to you' } as const;
const LEVELS: ReadonlyArray<Quality> = ['low', 'medium', 'high', 'ultra'];
/** Metres before an address from which its number is shown. */
const SEEN = 60;

export function create(): GameModule {
  if (typeof document === 'undefined') return { name: 'ui', init: async () => {}, dispose() {} };
  const root = document.getElementById('ui')!, stop: Array<() => void> = [];
  const make = <K extends keyof HTMLElementTagNameMap>(tag: K, className = '', html = ''): HTMLElementTagNameMap[K] => {
    const e = document.createElement(tag);
    e.className = className;
    e.innerHTML = html;
    return e;
  };
  /** Sets the text of a line only when it is another one. */
  const put = (e: Element, text: string) => { if (e.textContent !== text) e.textContent = text; };
  const sheets = {} as Record<Screen, HTMLElement>, style = make('style');
  let ctx: GameContext, hour: HourName | null = null, screen: Screen | null = null, lessons = new Lessons(), said = 0, stoppedKind: HazardKind | 'street' = 'street', ended = false, record = false, device = '', reached = 0, last = 0, /** Metres at the hit: where she slides to does not count. */ stopped = -1;

  // ---------- The start line ----------
  const name = make('div', 'name'), titleHold = make('b'), titleBest = make('p', 'soft');
  sheets.title = make('section', 'sheet title');
  {
    const head = make('div', 'pool'), foot = make('div', 'pool'), teach = make('div', 'teach', `<svg viewBox="0 0 162 76" aria-hidden="true">${RING}<path class="line" d="M52 62C74 62 82 12 104 12S136 62 158 62"/><circle class="she" r="4.5"/></svg>`), text = make('p'), nav = make('nav');
    for (const word of ['BLUE', 'HOUR']) { const s = new Sign('word', 1.45); s.show(word, word[0] + word.slice(1).toLowerCase()); name.append(s.el); }
    head.append(name, make('p', 'place', 'Night courier, Greene Street, after the rain'), titleBest);
    text.append(titleHold, make('span', 'soft', 'Let go to fall. There is no other button.'));
    teach.append(text);
    nav.append(button('Workshop', () => { enter(); }), button('Settings', () => { commands.pause(); }), link());
    nav.style.marginTop = '1.2em';
    foot.append(teach, nav);
    sheets.title.append(head, foot);
  }
  // ---------- While she flies ----------
  const far = new Sign('far', 1.7), parcels = make('span'), checks = make('span'), say = make('p', 'say off'), help = make('div', 'help', '<i></i>'), hint = make('p', 'hint off', `<svg viewBox="4 21 32 32" aria-hidden="true">${RING}</svg><span></span>`), hintText = hint.querySelector('span')!, helpBar = help.firstElementChild as HTMLElement;
  sheets.play = make('section', 'play');
  {
    const row = make('div', 'row', PARCEL), halt = make('button', 'halt', '<svg viewBox="0 0 18 20" aria-hidden="true"><path d="M4 1V19M14 1V19"/></svg>');
    halt.setAttribute('aria-label', 'Pause');
    halt.onclick = () => { sound('press'); commands.pause(); halt.blur(); };
    row.append(parcels);
    row.insertAdjacentHTML('beforeend', CHECK);
    row.append(checks);
    help.hidden = true;
    sheets.play.append(far.el, row, help, say, hint, halt);
  }
  // ---------- The end of a run ----------
  const end = new Sign('far', 1.35), endBest = make('p'), endWhy = make('p', 'soft'), endGot = make('p', 'soft'), endJob = make('p'), again = make('p', 'again', '<i></i><span></span>');
  sheets.over = make('section', 'sheet over');
  {
    const head = make('div'), foot = make('div'), nav = make('nav');
    head.append(end.el, endBest, endWhy, endGot, endJob);
    nav.append(button('Workshop', () => { enter(); }), button('Take a picture', () => { shoot(true); }), button('Settings', () => { commands.pause(); }), link());
    foot.append(again, nav);
    sheets.over.append(head, foot);
  }
  // ---------- Pause and settings ----------
  const heading = make('h2'), levels = new Map<Quality, HTMLButtonElement>(), goOn = button('Go on', () => { commands.goOn(ctx.run.phase === 'flying'); }, 'back');
  /** Metres, checks, machines, jobs and the lessons. Asked twice, for there is no way back. */
  const CLEAN = 'Forget everything', SURE = 'Sure? Flights and purchases go', clean = button(CLEAN, () => {
    if (clean.textContent !== SURE) return put(clean, SURE);
    forget();
    settings.learnt = 0;
    save();
    location.reload(); // the street that lies there already is not the one of a first flight
  });
  sheets.pause = make('section', 'sheet pause');
  {
    const top = make('div'), nav = make('nav'), choice = make('div', 'choice', '<span>Picture</span>'), all = make('div');
    top.append(heading);
    for (const [key, text] of [['all', 'Sound'], ['music', 'Music'], ['effects', 'Effects']] as const) {
      const label = make('label', '', `<span>${text}</span>`), slider = make('input');
      Object.assign(slider, { type: 'range', min: '0', max: '1', step: '0.05', value: String(load()[key]) });
      const move = () => { commands.volume[key] = settings[key] = Number(slider.value); slider.style.setProperty('--v', `${settings[key] * 100}%`); };
      slider.oninput = move;
      // A finger or mouse lets go of it and the space bar is the button again. Keys and pad stay on it, the pad says `change` after every step.
      slider.onchange = () => { save(); sound('move'); };
      slider.onpointerup = slider.onpointercancel = () => { slider.blur(); };
      move();
      label.append(slider);
      top.append(label);
    }
    for (const q of LEVELS) {
      const b = button(q[0]!.toUpperCase() + q.slice(1), () => { settings.quality = q; save(); ctx.events.emit('qualityRequested', { quality: q }); mark(q); });
      levels.set(q, b);
      all.append(b);
    }
    choice.append(all);
    top.append(choice);
    nav.append(goOn, button('Start again', () => { commands.start(); }), button('Take a picture', () => { shoot(false); }), link());
    clean.classList.add('clean');
    top.append(nav, clean);
    sheets.pause.append(top);
  }

  // ---------- The workshop ----------
  const steer = new Steer();
  let inShop = false, earned: string[] = [];
  const bench = shop((kind, turbine) => { ctx.events.emit('menu', turbine === undefined ? { sound: kind } : { sound: kind, turbine }); }, () => { inShop = commands.menu = false; }, () => { inShop = false; commands.start(); });
  sheets.shop = bench.el;
  function enter(): void {
    // She stands at the start line beside the bench, not on the stones where she fell.
    if (ctx.run.phase === 'over') { commands.home(); wantsShop = true; return; }
    inShop = commands.menu = true;
    bench.open();
  }
  // ---------- The picture ----------
  let inPhoto = false, fromEnd = false, wantsShop = false;
  const lens = photoSheet(() => ctx, sound, () => { commands.menu = false; });
  sheets.photo = lens.el;
  function shoot(end: boolean): void {
    fromEnd = end;
    inPhoto = commands.menu = commands.paused = true;
    photo.enter(ctx, ctx.camera as PerspectiveCamera);
    lens.open();
  }

  function sound(kind: GameEvents['menu']['sound']): void { ctx?.events.emit('menu', { sound: kind }); }
  function button(text: string, act: () => void, kind: 'press' | 'back' = 'press'): HTMLButtonElement {
    const b = make('button', '', text);
    b.type = 'button';
    b.onclick = () => { sound(kind); act(); b.blur(); };
    return b;
  }
  function link(): HTMLAnchorElement {
    const a = make('a', '', 'Credits');
    a.href = './credits.html';
    a.target = '_blank';
    a.rel = 'noopener';
    return a;
  }
  function mark(q: Quality): void { for (const [k, b] of levels) b.setAttribute('aria-pressed', String(k === q)); }
  function show(next: Screen): void {
    if (screen === next) return;
    for (const k of Object.keys(sheets) as Screen[]) {
      sheets[k].classList.toggle('on', k === next);
      sheets[k].inert = k !== next;
    }
    if (next === 'pause') {
      put(heading, ctx.run.phase === 'flying' ? 'Paused' : 'Settings');
      put(goOn, ctx.run.phase === 'flying' ? 'Go on' : 'Back');
      put(clean, CLEAN);
      clean.hidden = ctx.run.phase === 'flying';
      mark(settings.quality && ctx.qualities.includes(settings.quality) ? settings.quality : ctx.quality);
    }
    if (commands.device === 'pad' && next !== 'play') sound('press');
    if (next !== 'play') steer.open();
    screen = next;
  }
  /** The pad chooses nothing any more: the button flies again. */
  const letBe = () => { (document.activeElement as HTMLElement | null)?.blur(); commands.menu = false; };
  /** The names of the button, when the player takes another one. */
  function name_(): void {
    if (device === commands.device) return;
    device = commands.device;
    root.classList.toggle('pad', device === 'pad');
    put(titleHold, `${HOLD[commands.device]} to rise`);
    put(again.querySelector('span')!, `${commands.device === 'touch' ? 'Touch' : 'Press'} ${BUTTON[commands.device]} to fly again`);
  }
  const tell = (text: string, time: number, seconds: number) => {
    if (text) put(say, text);
    say.classList.toggle('off', !text);
    said = time + seconds;
  };
  const find = (id: number): DeliverySpec | undefined => { for (const p of ctx.pieces) for (const a of p.deliveries) if (a.id === id) return a; return undefined; };

  return {
    name: 'ui',
    async init(c) {
      ctx = c;
      style.textContent = CSS;
      document.head.append(style);
      root.append(sheets.title, sheets.play, sheets.over, sheets.pause, sheets.shop, sheets.photo);
      lessons = new Lessons(settings.learnt);
      // Only what this browser can do. One alone is no choice.
      for (const [q, b] of levels) b.style.display = c.qualities.includes(q) ? '' : 'none';
      levels.get('low')!.closest<HTMLElement>('.choice')!.style.display = c.qualities.length > 1 ? '' : 'none';
      const { events } = c;
      stop.push(
        events.on('runReset', () => { commands.resume(); ended = record = inShop = inPhoto = false; earned = []; stoppedKind = 'street'; said = last = 0; stopped = -1; hour = null; lessons.begin(); tell('', 0, 0); }),
        events.on('hit', ({ kind, forgiven }) => {
          if (!forgiven) { stoppedKind = kind; stopped = ctx.courier.distance; }
          // One feels it in the hand.
          if (commands.device === 'touch') navigator.vibrate?.(forgiven ? 25 : 70);
          else if (commands.device === 'pad') for (const p of navigator.getGamepads?.() ?? []) p?.vibrationActuator?.playEffect?.('dual-rumble', { duration: forgiven ? 60 : 180, strongMagnitude: forgiven ? 0.3 : 0.9, weakMagnitude: 0.4 }).catch(() => {});
        }),
        events.on('delivered', ({ delivery }) => {
          const a = find(delivery);
          lessons.delivered();
          if (a) tell(`${address(a.hatch.name)}: delivered`, last, 2.2);
        }),
        events.on('jobDone', ({ job }) => {
          const j = JOBS.find((o) => o.id === job);
          if (!j) return;
          earned.push(j.says);
          tell(`${j.says}: done, ${j.pays} claim checks`, last, 2.6);
        }),
        events.on('helperEnded', ({ helper }) => { if (helper === 'secondSkin' && ctx.courier.hit?.forgiven) tell('That was the second skin', last, 1.8); }),
        events.on('deliveryMissed', ({ delivery }) => { const a = find(delivery); if (a) tell(`${address(a.hatch.name)}: missed`, last, 1.6); }),
        events.on('runOver', (e) => {
          ended = true;
          record = e.best;
          reached = e.distance;
          if (lessons.learnt !== settings.learnt) { settings.learnt = lessons.learnt; save(); }
          end.show(grouped(reached), `${grouped(reached)} meters`);
          const short = Math.floor(ctx.run.best) - Math.floor(reached), n = (v: number) => grouped(v).replace(',', ' ');
          put(endBest, record ? 'meters, farther than ever' : short > 0 && short <= Math.max(60, ctx.run.best * 0.2) ? `meters, ${n(short)} short of your farthest` : `meters. The farthest was ${n(ctx.run.best)}`);
          endBest.classList.toggle('best', record);
          put(endWhy, stoppedBy(stoppedKind));
          const mine = affordable();
          put(endGot, `${count(e.deliveries, 'parcel')} delivered, ${count(e.tokens, 'claim check')} picked up. ${n(kept.checks)} in all${mine ? `, enough for the ${mine}` : ''}`);
          const next = nearest();
          put(endJob, earned.length ? `Done: ${earned.join(', ')}` : next ? `Next job: ${next.job.says}${next.got > 0 ? ` (this\u00a0time\u00a0${n(next.got)})` : ''}` : '');
        }),
      );
    },
    render(c, f) {
      const { run, courier } = c, { phase } = run;
      name_();
      if (inPhoto && !(commands.menu && commands.paused)) {
        inPhoto = false;
        photo.leave();
        sound('back');
        if (fromEnd) commands.resume();
      }
      if (inPhoto) {
        show('photo');
        lens.step();
        return steer.step(sheets.photo, () => { commands.menu = false; });
      }
      if (wantsShop && phase === 'ready') {
        wantsShop = false;
        enter();
      }
      if (commands.paused && commands.ready) {
        show('play');
        put(hintText, `${HOLD[commands.device]} to go on`);
        hint.classList.remove('off');
        return;
      }
      if (commands.paused) {
        show('pause');
        return steer.step(sheets.pause, () => { sound('back'); commands.goOn(phase === 'flying'); });
      }
      if (inShop && !commands.menu) { // Escape
        inShop = false;
        sound('back');
        bench.close();
      }
      near.on = inShop;
      if (inShop) {
        show('shop');
        return steer.step(sheets.shop, () => { commands.menu = false; });
      }
      if (phase === 'ready') {
        put(titleBest, run.best > 0 ? `Farthest flight: ${grouped(run.best).replace(',', ' ')} m` : '');
        show('title');
        return steer.step(sheets.title, letBe, true);
      }
      if (phase === 'over' && ended) {
        show('over');
        return steer.step(sheets.over, letBe, true);
      }
      show('play');
      const dt = Math.max(0, f.time - last);
      last = f.time;
      const metres = stopped < 0 ? courier.distance : stopped;
      far.show(grouped(metres), `${Math.floor(metres)} meters`);
      put(parcels, run.multiplier > 1 ? `${run.deliveries}\u2009\u00d7\u2009${run.multiplier}` : String(run.deliveries));
      put(checks, String(run.tokens));
      // The next address, as it is written on the parcel: it says how high.
      let next: DeliverySpec | null = null;
      for (const p of c.pieces) for (const a of p.deliveries) if (a.state === 'open' && a.at > courier.distance && (!next || a.at < next.at)) next = a;
      const away = next ? next.at - courier.distance : Infinity;
      // One thing at a time: what has just happened, then what is to be learnt, then the next address.
      const word = phase === 'flying' ? lessons.step({ burning: courier.burning, altitude: courier.altitude, climb: courier.velocity.y, time: f.time, address: away }, dt, commands.device) : '';
      let busy = f.time < said;
      // A new stretch of the night says once what it is about.
      if (now.hour !== hour && !busy) { hour = now.hour; if (hour && !word && phase === 'flying') { tell(HOUR[hour], f.time, 2.6); busy = true; } }
      if (!busy) tell(!word && away < SEEN && phase === 'flying' ? address(next!.hatch.name) : '', f.time, 0);
      if (help.hidden !== !run.helper) help.hidden = !run.helper;
      if (run.helper) {
        helpBar.style.transform = `scaleX(${(run.helper.left / run.helper.length).toFixed(3)})`;
        if (!busy && !word) tell(HELP[run.helper.kind], f.time, 0);
      }
      if (word && !busy) put(hintText, word);
      hint.classList.toggle('off', !word || busy);
      hint.classList.toggle('down', courier.burning);
    },
    dispose() {
      for (const off of stop) off();
      style.remove();
      for (const s of Object.values(sheets)) s.remove();
    },
  };
}
