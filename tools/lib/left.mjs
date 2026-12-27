// What a commit would leave out although its author may think that it is in: the tongue of A03 lay in a file that the list gave to A18, and the commit said it was mended (ORCH, 26 December).

/**
 * `named`: files or folders the author wrote behind the message. `inside`: changed files of others that lie in the author's own folders.
 * `leave`: files of others that the author has seen and leaves out on purpose. Gives back a line for each file that would be missing, and for each
 * of the author's own files under `leave`: a commit always takes all of them, so that what was checked is what is committed (O1, 26 December).
 */
export function leftOut(own, { named = [], inside = [], leave = [], exists = () => true }) {
  const lines = [], who = own.ids.join(' and '), shared = own.table.shared, holder = (f) => own.ownerOf(f) ?? own.ownerOf(`${f}/`); // a folder may be named without its last stroke
  for (const f of named) {
    if (!exists(f)) lines.push(`${f}: there is no such file`);
    else if (!own.ids.includes(holder(f)) && !shared.includes(f)) lines.push(`${f} belongs to ${holder(f) ?? 'nobody'}, not to ${who}`);
  }
  for (const f of inside) if (!leave.includes(f) && !named.includes(f)) lines.push(`${f} is changed, lies in a folder of ${who} and belongs to ${own.ownerOf(f)}`);
  for (const f of leave) if (own.ids.includes(holder(f))) lines.push(`${f} is under --leave but belongs to ${who} itself: it would be committed all the same. Finish it or undo it first`);
  return lines;
}
