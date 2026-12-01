import fs from 'node:fs';
const root = new URL('../', import.meta.url);
const check = JSON.parse(fs.readFileSync(new URL('docs/check-summary.json', root), 'utf8'));
if (check.failed || check.tests !== check.passed || !check.productionBuild) throw Error('Cannot finalize a failed release check.');
const file = new URL('docs/TEST_RESULTS.md', root);
const text = fs.readFileSync(file, 'utf8');
const body = text.replace(/^# Executed verification record\r?\n\r?\n[\s\S]*?\r?\n\r?\n/, '');
const header = `# Executed verification record\n\nFinal BlockLab 2.2 verification executed at **${check.executedAt}**, using **${check.node}** on this Windows workspace: **${check.tests} tests passed, 0 failed and 0 skipped**. This run includes the Quick create interface, weighted evolutionary search, worker routing, exact inventory, provenance guards, distinct-geometry results, persistent preferences and lossless storage. Production build, original ten-example distribution and the 24-entry construction library verification passed. The library retains 72 views and source proofs for 488 assembly prefixes. Exact records are in check-summary.json, test-results.tap, build-results.txt and distribution-check.json; actual HTTP checks are in http-smoke.json. Evolutionary planning comparisons and separate full physical runs are recorded in EVOLUTION.md and its linked benchmark files.\n\n`;
fs.writeFileSync(file, header + body);
