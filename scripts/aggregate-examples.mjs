import fs from 'node:fs';
import assert from 'node:assert/strict';
import {DEFAULT_CATALOG} from '../src/catalog.js';
import {inventoryCheck} from '../src/inventory.js';
const root = new URL('../', import.meta.url);
const read = name => JSON.parse(fs.readFileSync(new URL(name, root), 'utf8'));
const base = read('examples/validated-examples.json');
const medium = read('examples/large-25.json');
const large = read('examples/large-50.json');
assert.equal(medium.results.length, 3);
assert.equal(large.results.length, 3);
const results = [...base.results, ...medium.results, ...large.results];
assert.equal(new Set(results.map(r => r.id)).size, 10);
for (const r of results) {
  assert(r.validation.passed, r.name);
  assert(r.validation.gates.every(g => g.passed), r.name);
  assert.equal(r.validation.assembly.steps.length, r.instances.length, r.name);
  assert(inventoryCheck(r.instances, DEFAULT_CATALOG).passed, r.name);
}
const output = {...base, results, independentAlternatives: true};
// The gallery imports these as drafts. Keep every gate, metric and prefix result,
// but omit per-frame traces from this presentation copy to fit browser storage.
// The full, unchanged reports remain in examples/all-examples.json.
const galleryCopy = JSON.parse(JSON.stringify(output, (key, value) => key === 'traces' ? [] : value));
galleryCopy.presentationCopy = {omitted: 'Per-frame traces only', fullReports: 'examples/all-examples.json'};
fs.writeFileSync(new URL('public/examples.json', root), JSON.stringify(galleryCopy));
fs.writeFileSync(new URL('examples/all-examples.json', root), JSON.stringify(output, null, 2));
fs.copyFileSync(new URL('src/inventory.json', root), new URL('public/inventory.json', root));
console.log(JSON.stringify({referenceExamples: results.map(r => ({name: r.name, pieces: r.instances.length})), colorVariations: output.colorVariations.results.length, simultaneousMembers: output.simultaneous.results.length}, null, 2));
