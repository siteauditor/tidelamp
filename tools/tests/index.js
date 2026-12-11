// Entry for `node --test tools/tests/`: Node runs a directory as its index module, so this imports every
// *.test.mjs beside it and their tests register with the runner. The glob form, node --test
// "tools/tests/*.test.mjs", runs each file in its own process and never loads this one.

import { readdirSync } from 'node:fs';

const here = new URL('./', import.meta.url);
for (const name of readdirSync(here).filter((file) => file.endsWith('.test.mjs')).sort()) {
  await import(new URL(name, here));
}
