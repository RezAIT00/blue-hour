export function turnBudget(run:{
  quality:string; seeds:number[]; seconds:number; cpuRate:number;
  g4?:boolean; lists?:string; air?:boolean;
}):{lastStart:number; deadline:number};

type Samples = { intervals:number[]; cpu:number[]; gpu:number[] };
type Summary = { frames:number; p95:number|null; max:number|null };
export function timings(samples:Samples, ignoredSeconds:number): {
  display:Summary; cpu:Summary; gpu:Summary; elapsed:number;
  over16:number; over33:number; over16_7:number|null;
};

type Transfer = { name:string; bytes:number };
export function loadingImageBytes(files:Transfer[]):number;
export function initialPayload(files:Transfer[],assets:number): {
  code:number; assets:number; loadingImage:number; ready:number; measured:number;
};
export function nestedBytes(record:{first?:{measured:number;loadingImage?:number};traffic?:Transfer[]}):number|null;
