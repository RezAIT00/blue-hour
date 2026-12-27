/** --name value, --flag, and positional files. */
export function parseArgs(argv, flags = []) {
  const out = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('-')) out._.push(a);
    else {
      const name = a.replace(/^-+/, '');
      if (flags.includes(name)) out[name] = true;
      else {
        if (argv[i + 1] === undefined) throw new Error(`${a} needs a value`);
        out[name] = argv[++i];
      }
    }
  }
  return out;
}
export const list = (text) => (text ? text.split(',').map((s) => s.trim()).filter(Boolean) : []);
