import { expect, test } from 'vitest';
import { creditsPage, works } from './tools/credits.mjs';

const HEAD = 'file,what,source,author,licence,changes,owner\n';
const row = (file: string, licence: string, author = 'Ada') => `${file},Wood,https://a.org/x,"${author}",${licence},cut,S3\n`;

test('only what is shipped is named, once for each work, with its author', () => {
  const list = works(HEAD + row('out/ref.jpg', 'CC BY-NC 2.0') + row('public/a.ktx2', 'CC BY 4.0 https://c.org/', 'Ada, of York') + row('public/b.ktx2', 'CC BY 4.0 https://c.org/', 'Ada, of York'));
  expect(list.map((w) => w['author'])).toEqual(['Ada, of York']);
  expect(creditsPage(HEAD + row('public/a.ktx2', 'CC BY 4.0 https://c.org/'), [])).toContain('by Ada, <a href="https://c.org/" rel="noopener">CC BY 4.0</a>. Changes: cut');
});

test('a licence that forbids something stops the build', () => {
  for (const no of ['CC BY-NC 4.0', 'CC BY-SA 4.0', 'CC BY-ND 2.0', 'unknown', '']) expect(() => works(HEAD + row('public/a.glb', no)), no).toThrow('may not be shipped');
  expect(() => works(HEAD + row('public/a.glb', 'CC0 1.0', ''))).toThrow('no author');
  // A note behind the address became part of the link (S5, 27 Dec).
  expect(() => works(HEAD + row('public/a.glb', 'CC0 1.0').replace('https://a.org/x', 'https://a.org/x (commit 1)'))).toThrow('no plain address');
});
