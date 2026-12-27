/** Counts what goes to the card. Limit: 1 MB in one picture of play (CONTRACT 3). */
export const LIMIT_MB = 1;
const MB = 1048576;

export class Uploads {
  /** Pictures of play over the limit: megabytes and who sent the most. */
  readonly large: string[] = [];
  maxMB = 0;
  /** Bytes of the last picture. */
  last = 0;
  private bytes = 0;
  private total = 0;
  private pictures = 0;
  private readonly by = new Map<string, number>();

  constructor(device: GPUDevice, who: () => string) {
    const add = (n: number, what: string) => {
      this.bytes += n;
      const key = `${who()} ${what}`;
      this.by.set(key, (this.by.get(key) ?? 0) + n);
    };
    const { queue } = device;
    const writeBuffer = queue.writeBuffer.bind(queue), writeTexture = queue.writeTexture.bind(queue), copy = queue.copyExternalImageToTexture.bind(queue), create = device.createBuffer.bind(device);
    queue.writeBuffer = ((b: GPUBuffer, at: number, data: ArrayBufferView | ArrayBuffer, from?: number, size?: number) => {
      const each = (data as Uint8Array).BYTES_PER_ELEMENT ?? 1;
      add(size !== undefined ? size * each : data.byteLength - (from ?? 0) * each, 'buffer');
      writeBuffer(b, at, data as ArrayBuffer, from, size);
    }) as typeof queue.writeBuffer;
    queue.writeTexture = ((to: GPUTexelCopyTextureInfo, data: ArrayBuffer, layout: GPUTexelCopyBufferLayout, size: GPUExtent3D) => {
      const [, h = 1, d = 1] = Array.isArray(size) ? (size as number[]) : [(size as GPUExtent3DDict).width, (size as GPUExtent3DDict).height, (size as GPUExtent3DDict).depthOrArrayLayers];
      const rows = Math.min(layout.rowsPerImage ?? h, h);
      add(Math.min(data.byteLength, (layout.bytesPerRow ?? data.byteLength) * rows * d), `texture ${to.texture.label}`);
      writeTexture(to, data, layout, size);
    }) as typeof queue.writeTexture;
    queue.copyExternalImageToTexture = (from, to, size) => {
      const [w = 1, h = 1] = Array.isArray(size) ? (size as number[]) : [(size as GPUExtent3DDict).width, (size as GPUExtent3DDict).height];
      add(w * h * 4, `picture ${to.texture.label}`);
      copy(from, to, size as GPUExtent3DDict);
    };
    device.createBuffer = (d) => {
      if (d.mappedAtCreation) add(d.size, `new buffer ${d.label ?? ''}`);
      return create(d);
    };
  }

  /** Called once after every picture. Only pictures of play count. */
  picture(play: boolean): void {
    if (play) {
      const mb = this.bytes / MB;
      this.pictures++;
      this.total += this.bytes;
      this.maxMB = Math.max(this.maxMB, mb);
      if (mb > LIMIT_MB && this.large.length < 50) {
        const [who, most] = [...this.by].reduce((a, b) => (b[1] > a[1] ? b : a));
        this.large.push(`${mb.toFixed(2)} MB, most of it ${who} (${(most / MB).toFixed(2)})`);
      }
    }
    this.last = this.bytes;
    this.bytes = 0;
    this.by.clear();
  }
  get meanKB(): number { return this.pictures ? this.total / this.pictures / 1024 : 0; }
  reset(): void { this.large.length = this.maxMB = this.total = this.pictures = 0; }
}
