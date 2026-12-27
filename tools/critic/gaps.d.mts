type Span = { start:number; end:number };
type Duration = Span & { ms:number };
type Preparation = { id:number; module:string; block:string; start:number; end:number|null; syncMs:number };
type Recording = { gaps:Duration[]; tasks:Duration[]; pieces:Preparation[]; animations:(Span & { scripts:Duration[] })[] };
type Correlation = Duration & { inFlight:string[]; synchronous:{id:number;block:string;module:string;ms:number}[];
  task:Duration|null; nearbyTask:Duration|null; script:Duration|null };
export function correlate(probe:Recording):Correlation[];
