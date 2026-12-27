/** What the page really holds on the graphics card, counted where it is allocated. Only while building and testing. */

const BLOCK: ReadonlyArray<[RegExp, number, number]> = [ // format, bytes in a block, pixels along its edge
  [/^bc[14]-|^etc2-rgb8|^eac-r11/, 8, 4], [/^bc|^etc2|^eac-rg|^astc-4x4/, 16, 4],
  [/^rgba32/, 16, 1], [/^rgba16|^rg32/, 8, 1], [/^rgba8|^bgra8|^rgb10|^rg11|^rgb9|^rg16|^r32|^depth24|^depth32float$/, 4, 1],
  [/^depth32float-stencil8/, 8, 1], [/^rg8|^r16|^depth16/, 2, 1], [/^r8|^stencil8/, 1, 1],
];
function textureBytes(t: GPUTexture): number {
  const [, bytes, edge] = BLOCK.find(([format]) => format.test(t.format)) ?? [null, 4, 1];
  let sum = 0;
  for (let i = 0; i < t.mipLevelCount; i++) {
    const w = Math.max(1, t.width >> i), h = Math.max(1, t.height >> i);
    const d = t.dimension === '3d' ? Math.max(1, t.depthOrArrayLayers >> i) : t.depthOrArrayLayers;
    sum += Math.ceil(w / edge) * Math.ceil(h / edge) * bytes * d;
  }
  return sum * t.sampleCount;
}

export interface Allocation { kind: 'texture' | 'target' | 'buffer'; label: string; bytes: number; by: string; what: string }

export class GpuMemory {
  readonly live = new Map<object, Allocation>();
  /** `by` names the module that is running when something is allocated. */
  constructor(device: GPUDevice, by: () => string) {
    const watch = (thing: GPUTexture | GPUBuffer, a: Allocation) => {
      this.live.set(thing, a);
      const destroy = thing.destroy.bind(thing) as () => undefined;
      (thing as { destroy: () => undefined }).destroy = () => {
        this.live.delete(thing);
        return destroy();
      };
    };
    const createTexture = device.createTexture.bind(device);
    device.createTexture = (d) => {
      const t = createTexture(d);
      const drawnTo = (t.usage & (GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.STORAGE_BINDING)) !== 0;
      watch(t, { kind: drawnTo ? 'target' : 'texture', label: d.label ?? '', bytes: textureBytes(t), by: by(), what: `${t.width}x${t.height}${t.depthOrArrayLayers > 1 ? `x${t.depthOrArrayLayers}` : ''} ${t.format}${t.sampleCount > 1 ? ` ${t.sampleCount}x` : ''}` });
      return t;
    };
    const createBuffer = device.createBuffer.bind(device);
    device.createBuffer = (d) => {
      const b = createBuffer(d);
      watch(b, { kind: 'buffer', label: d.label ?? '', bytes: b.size, by: by(), what: `${b.size} bytes` });
      return b;
    };
  }
  bytes(filter: (a: Allocation) => boolean = () => true): number {
    let sum = 0;
    for (const a of this.live.values()) if (filter(a)) sum += a.bytes;
    return sum;
  }
}
