// The commands of a picture in few lists instead of one for every pass.
//
// three opens, closes and hands over a list for each of its 25 passes. That makes 50 objects a picture which the browser only takes back
// when it tidies its memory, some hundred thousand at once, and the card's process then stands still for 10 to 25 ms (S5, 27 December: eight of
// nine late pictures came 55 to 104 ms after the collector). So passes share a list and are handed over together.
//
// What makes it delicate: a write into a buffer happens at once, a pass only when its list is handed over. If a pass writes a buffer that
// an earlier pass of the same list reads (the camera of the mirror and that of the picture lie in one buffer), the earlier one would see
// the new values. So a pass joins the list only after it has shown PROVEN times that it does no such thing, and never again once it does.

const PROVEN = 40;
/** What is noted on the card's own objects: the pass that used a buffer last, the buffers of a group, how often a target was drawn without a clash. */
interface Marked { used?: number; holds?: Marked[]; clean?: number }
type Any = Record<string, (...a: never[]) => unknown>;

export interface OneList {
  readonly stats: { passes: number; lists: number; clashes: number; nested: number };
  /** The first clashes: buffer, how often its pass had been clean. For looking after things, not for play. */
  readonly where: string[];
  /** False: three's own way, for comparing. */
  on: boolean;
  flush(): void;
}

export function oneList(device: GPUDevice): OneList {
  const { queue } = device, make = device.createCommandEncoder.bind(device), send = queue.submit.bind(queue), stats = { passes: 0, lists: 0, clashes: 0, nested: 0 };
  let list: GPUCommandEncoder | null = null, open = false, waiting = false, first = 1, pass = 1, target: Marked | null = null;
  const graves: Array<() => void> = [];
  const where: string[] = [], self: OneList = { stats, where, on: true, flush };

  function flush(): void {
    if (!list || open) return;
    const done = list;
    list = null;
    first = pass + 1;
    stats.lists++;
    send([done.finish()]);
    if (graves.length) for (const bury of graves.splice(0)) bury();
  }
  const task = (): void => { waiting = false; open = false; flush(); };
  const into = (): GPUCommandEncoder => list ??= make({ label: 'picture' });
  const begin = (d: GPURenderPassDescriptor): GPURenderPassEncoder => {
    stats.passes++;
    const to = [...d.colorAttachments][0]?.view ?? d.depthStencilAttachment?.view;
    target = to ? to as Marked : null;
    if (!target || (target.clean ??= 0) < PROVEN) send1();
    if (target && target.clean! >= 0) target.clean!++;
    pass++;
    return into().beginRenderPass(d);
  };
  /** What is in the list goes now, although this pass has been asked for already: nothing of it is recorded yet. */
  function send1(): void { open = false; flush(); open = true; }

  // What three gets instead of a list of its own. It holds nothing, so one does for all.
  const lent = {
    label: 'lent',
    beginRenderPass: begin,
    beginComputePass: (d?: GPUComputePassDescriptor) => { send1(); target = null; pass++; return into().beginComputePass(d); },
    finish: () => { open = false; return lent; },
  } as unknown as GPUCommandEncoder;
  for (const name of ['copyBufferToBuffer', 'copyBufferToTexture', 'copyTextureToBuffer', 'copyTextureToTexture', 'clearBuffer', 'resolveQuerySet', 'pushDebugGroup', 'popDebugGroup', 'insertDebugMarker']) {
    (lent as unknown as Any)[name] = (...a: never[]) => (into() as unknown as Any)[name]!(...a);
  }

  device.createCommandEncoder = (descriptor) => {
    if (!self.on) { flush(); return make(descriptor); }
    if (open) { stats.nested++; return make(descriptor); } // a picture within a picture goes its own way, as before
    open = true;
    if (!waiting) { waiting = true; queueMicrotask(task); }
    return lent;
  };
  queue.submit = (lists) => {
    const own = [...lists].filter((l) => (l as unknown) !== lent);
    if (own.length) { flush(); send(own); }
  };

  // Who reads which buffer, in which pass.
  const group = device.createBindGroup.bind(device);
  device.createBindGroup = (d) => {
    const made = group(d), holds: Marked[] = [];
    for (const { resource } of d.entries) { const { buffer } = resource as GPUBufferBinding; if (buffer) holds.push(buffer as Marked); else if (typeof GPUBuffer !== 'undefined' && resource instanceof GPUBuffer) holds.push(resource as Marked); }
    if (holds.length) (made as Marked).holds = holds;
    return made;
  };
  const read = (b: Marked | null | undefined): void => {
    if (!b || b.used === pass) return;
    b.used = pass;
    if (b.holds) for (const h of b.holds) h.used = pass;
  };
  const reads = (proto: object, name: string, which: number): void => {
    const at = proto as Any, old = at[name] as (...a: unknown[]) => unknown;
    at[name] = function (this: unknown, a: unknown, b: unknown, c: unknown, d: unknown, e: unknown) {
      read((which ? b : a) as Marked);
      return e !== undefined ? old.call(this, a, b, c, d, e) : d !== undefined ? old.call(this, a, b, c, d) : c !== undefined ? old.call(this, a, b, c) : old.call(this, a, b);
    } as never;
  };
  const write = queue.writeBuffer.bind(queue) as (...a: unknown[]) => void;
  queue.writeBuffer = ((b: GPUBuffer, at: number, data: unknown, from?: number, size?: number) => {
    const { used } = b as Marked;
    if (list && used !== undefined && used >= first) {
      if (!open) flush();
      else if (used < pass) {
        // The earlier pass will see this. From the next picture on this one begins a list of its own.
        stats.clashes++;
        if (where.length < 40) where.push(`${b.label || 'buffer'} ${b.size} into pass ${pass - first}, used by ${used - first}, clean ${target?.clean}`);
        if (target) target.clean = -Infinity;
      }
    }
    if (size !== undefined) write(b, at, data, from, size); else if (from !== undefined) write(b, at, data, from); else write(b, at, data);
  }) as typeof queue.writeBuffer;

  for (const name of ['writeTexture', 'copyExternalImageToTexture', 'onSubmittedWorkDone']) {
    const at = queue as unknown as Any, old = at[name]!.bind(queue);
    at[name] = (...a: never[]) => { flush(); return old(...a); };
  }
  if (typeof GPUBuffer !== 'undefined') {
    for (const proto of [GPURenderPassEncoder.prototype, GPUComputePassEncoder.prototype]) reads(proto, 'setBindGroup', 1);
    reads(GPURenderPassEncoder.prototype, 'setVertexBuffer', 1);
    reads(GPURenderPassEncoder.prototype, 'setIndexBuffer', 0);
    const map = GPUBuffer.prototype.mapAsync;
    GPUBuffer.prototype.mapAsync = function (...a) { flush(); return map.apply(this, a); };
    // What the list still uses may only be given back after it has gone.
    for (const proto of [GPUBuffer.prototype, GPUTexture.prototype, GPUQuerySet.prototype] as Array<{ destroy(): undefined }>) {
      const old = proto.destroy;
      proto.destroy = function () { if (list) graves.push(() => { old.call(this); }); else old.call(this); return undefined; };
    }
  }
  return self;
}
