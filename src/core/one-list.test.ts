import { expect, test } from 'vitest';
import { oneList } from './one-list';

/** A card that writes down what it is told, in order. */
function card() {
  const told: string[] = [];
  let n = 0;
  const device = {
    createBindGroup: (d: GPUBindGroupDescriptor) => ({ d }),
    createCommandEncoder: () => {
      const id = ++n, held: string[] = [];
      return {
        beginRenderPass: (d: { name: string }) => { held.push(d.name); return { end() {} }; },
        beginComputePass: () => { held.push('compute'); return { end() {} }; },
        finish: () => ({ id, held }),
      };
    },
    queue: {
      submit: (lists: Array<{ held: string[] }>) => { for (const l of lists) told.push(l.held.join('+')); },
      writeBuffer: (_: unknown, at: number) => { told.push(`write ${at}`); },
      writeTexture: () => { told.push('texture'); }, copyExternalImageToTexture: () => {}, onSubmittedWorkDone: async () => {},
    },
  };
  return { told, device: device as unknown as GPUDevice };
}
const view = { road: {}, mirror: {} } as Record<string, object>;
function pass(device: GPUDevice, name: string, more?: () => void) {
  const e = device.createCommandEncoder();
  e.beginRenderPass({ name, colorAttachments: [{ view: view[name] ??= {} }] } as unknown as GPURenderPassDescriptor);
  more?.();
  device.queue.submit([e.finish()]);
}

test('a pass joins only after it has shown that it can, then all go together', () => {
  const { told, device } = card(), lists = oneList(device);
  pass(device, 'road'); pass(device, 'mirror'); lists.flush();
  expect(told).toEqual(['road', 'mirror']);
  for (let i = 0; i < 60; i++) { pass(device, 'road'); pass(device, 'mirror'); lists.flush(); }
  told.length = 0;
  pass(device, 'road'); pass(device, 'mirror'); lists.flush();
  expect(told).toEqual(['road+mirror']);
});

test('the list goes before a texture is written, and at the latest when the task ends', async () => {
  const { told, device } = card(), lists = oneList(device);
  pass(device, 'road');
  device.queue.writeTexture({} as never, new Uint8Array(4), {}, [1, 1]);
  expect(told).toEqual(['road', 'texture']);
  pass(device, 'road');
  await Promise.resolve();
  expect(told).toEqual(['road', 'texture', 'road']);
  expect(lists.stats.lists).toBe(2);
});

test("switched off it is three's own way", () => {
  const { told, device } = card(), lists = oneList(device);
  lists.on = false;
  pass(device, 'road'); pass(device, 'mirror');
  expect(told).toEqual(['road', 'mirror']);
  expect(lists.stats.passes).toBe(0);
});
