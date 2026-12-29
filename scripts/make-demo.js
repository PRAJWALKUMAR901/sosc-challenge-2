/**
 * Captures a real public repository snapshot so FirstPatch's "Explore the demo"
 * works even when GitHub's anonymous rate limit is exhausted or the machine is offline.
 *
 * Usage: node scripts/make-demo.js [owner/repo]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchRepoBundle } from '../server/github.js';
import { analyzeRepository } from '../server/analyzer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoArg = process.argv[2] || 'firstcontributions/first-contributions';
const outDir = path.resolve(__dirname, '..', 'server', 'fixtures');
fs.mkdirSync(outDir, { recursive: true });

console.log(`Fetching ${repoArg} …`);
const bundle = await fetchRepoBundle(repoArg);
const outFile = path.join(outDir, 'demo-bundle.json');
fs.writeFileSync(outFile, JSON.stringify(bundle, null, 2));

const analysis = analyzeRepository(bundle);
console.log(`Saved ${outFile}`);
console.log(JSON.stringify({
  repo: analysis.repo.fullName,
  type: analysis.projectType.label,
  stack: analysis.stack.map((s) => s.name),
  files: bundle.files.length,
  issues: bundle.issues.length,
  tasks: analysis.tasks.map((t) => ({ id: t.id, title: t.title, area: t.areaLabel, difficulty: t.difficulty })),
  setup: analysis.setup.platform,
  fit: analysis.beginnerFit.label,
}, null, 2));
