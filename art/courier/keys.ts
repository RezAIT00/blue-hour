// Finds joint angles for the throw: where elbow and hand shall be, told in metres against the soles. npx esbuild art/courier/keys.ts --bundle --platform=node --format=esm | node --input-type=module - . O4.
import { A, ANGLES, B, PER, Pose, S, turn } from '../../src/courier/rig';
import { Shapes } from '../../src/courier/shapes';
const R = PER, pose = new Pose(), body = new Shapes(), id = new Float64Array([0, 0, 0, 1]), v = new Float64Array(3);
type Goal = { name: string; trunk: Partial<Record<keyof typeof A, number>>; elbow?: number[]; hand: number[]; start: number[] };
const keys = ['CU', 'CF', 'AA', 'AF', 'AT', 'EL'] as const, lo = [-0.05, -0.15, -0.35, -0.7, -1.5, 0.05], hi = [0.35, 0.45, 1.75, 1.6, 1.3, 2.35], calm = [0.05, 0, 0.6, 0.4, -0.2, 1.0];
const goals: Goal[] = [
  { name: 'GRAB', trunk: { PP: -0.40, SP: -0.20, SW: 0.42, HP: 0.35, HW: -0.45 }, hand: [-0.20, 1.02, -0.26], start: [0.05, 0.3, 0.1, 0.7, 0.5, 1.4] },
  { name: 'COCK', trunk: { PP: -0.32, SP: -0.04, SW: -0.42, HP: 0.25, HW: -0.35 }, elbow: [0.46, 1.42, 0.06], hand: [0.46, 1.66, 0.04], start: [0.2, 0, 1.4, 0, -1.2, 1.7] },
  { name: 'LET', trunk: { PP: -0.46, SP: -0.24, SW: 0.12, HP: 0.42, HW: -0.35 }, elbow: [0.40, 1.42, -0.30], hand: [0.52, 1.52, -0.56], start: [0.2, 0.3, 1.3, 1.0, -0.6, 0.4] },
  { name: 'AFTER', trunk: { PP: -0.50, SP: -0.30, SW: 0.30, HP: 0.46, HW: -0.40 }, hand: [0.34, 1.05, -0.66], start: [0.1, 0.3, 0.7, 0.8, 0, 0.3] },
];
for (const g of goals) {
  const d = new Float64Array(ANGLES); for (const k in g.trunk) d[A[k as keyof typeof A]] = g.trunk[k as keyof typeof A]!; d[R + S.GR] = 0.8;
  const place = (x: number[]) => { keys.forEach((k, i) => { d[R + S[k]] = x[i]!; }); pose.set(d); pose.solve(0, 0, 0, id); turn(v, 0, pose.g, B.hand[1] * 4, 0, -0.08, 0); const h = B.hand[1] * 3, e = B.farm[1] * 3; return { hand: [pose.p[h]! + v[0]!, pose.p[h + 1]! + v[1]!, pose.p[h + 2]! + v[2]!], elbow: [pose.p[e]!, pose.p[e + 1]!, pose.p[e + 2]!] }; };
  const far = (a: number[], b: number[]) => a.reduce((s, x, i) => s + (x - b[i]!) ** 2, 0);
  const cost = (x: number[]) => { const p = place(x); body.place(pose); const deep = body.inside(1); return far(p.hand, g.hand) * 100 + (g.elbow ? far(p.elbow, g.elbow) * 60 : 0) + (deep * 30) ** 2 + x.reduce((s, y, i) => s + 0.02 * (y - calm[i]!) ** 2, 0); };
  let best = g.start.slice(), c = cost(best), step = 0.4, seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 * 2 - 1; };
  for (let n = 0; n < 12000; n++) { const x = best.map((y, i) => Math.min(hi[i]!, Math.max(lo[i]!, y + rnd() * step * (rnd() > 0 ? 1 : 0)))), k = cost(x); if (k < c) { c = k; best = x; } if (n % 1500 === 1499) step *= 0.55; }
  const p = place(best); body.place(pose); console.log(g.name, JSON.stringify(g.trunk), keys.map((k, i) => `${k}: ${best[i]!.toFixed(2)}`).join(', '), '| hand', p.hand.map((x) => x.toFixed(2)).join(' '), 'elbow', p.elbow.map((x) => x.toFixed(2)).join(' '), 'in body', (body.inside(1) * 100).toFixed(1), 'cm');
}
