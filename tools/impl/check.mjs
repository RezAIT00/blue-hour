import { parseArgs } from '../lib/args.mjs';
import { check, report } from '../lib/check.mjs';
import { findRoot } from '../lib/view.mjs';

const args = parseArgs(process.argv.slice(2));
const result = await check(findRoot(import.meta.dirname), args.as);
report(result, args.as);
process.exit(result.ok ? 0 : 1);
