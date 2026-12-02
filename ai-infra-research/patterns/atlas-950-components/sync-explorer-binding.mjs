import { readFileSync, writeFileSync } from 'node:fs';

const binding = readFileSync(new URL('part-binding.js', import.meta.url), 'utf8').trimEnd();
const explorer = new URL('../../../atlas-950-explorer/index.html', import.meta.url);
const current = readFileSync(explorer, 'utf8');
const marker = /\/\* START ATLAS 950 PART BINDING \*\/[\s\S]*?\/\* END ATLAS 950 PART BINDING \*\//g;
if (Array.from(current.matchAll(marker)).length !== 1) throw new Error('Expected one Explorer binding marker');
const next = current.replace(marker, () => `/* START ATLAS 950 PART BINDING */\n${binding}\n/* END ATLAS 950 PART BINDING */`);
if (next !== current) {
  if (process.argv.includes('--check')) throw new Error('Explorer part binding is stale');
  writeFileSync(explorer, next);
}
