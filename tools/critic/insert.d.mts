import type { ShotSpec } from '../../src/contracts';
type AlternateLens =
  | { name:'pavement'; at:number; side:number; focalLengthMm:number }
  | { name:'nozzles'; focalLengthMm:number }
  | { name:'parcel'; focalLengthMm:number; delivery:number };
export function installInsert(config:{first:number; back:number; spec:(ShotSpec & { advance?:number; lift?:number; tiltAt?:number; tiltTime?:number }) | AlternateLens}):void;
