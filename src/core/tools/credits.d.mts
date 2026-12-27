export function rows(text: string): Array<Record<string, string>>;
export function works(csv: string): Array<Record<string, string> & { changes: Set<string> }>;
export function creditsPage(csv: string, software: ReadonlyArray<readonly [string, string]>): string;
