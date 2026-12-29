import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { branchNameFor, makeCommitMessage, makePrTitle } from '../server/analyzer.js';
import { getDemoAnalysis } from '../server/index.js';

const analysis = getDemoAnalysis();
const tasks = analysis.tasks;
const demoFiles = new Set(JSON.parse(readFileSync(new URL('../server/fixtures/demo-bundle.json', import.meta.url), 'utf8')).files);

test('demo analysis is a complete, demo-flagged analysis', () => {
  assert.equal(analysis.isDemo, true);
  assert.equal(analysis.version, 1);
  assert.equal(analysis.repo.fullName, 'mdn/content');
  assert.equal(analysis.repo.url, 'https://github.com/mdn/content');
  assert.match(analysis.repo.description || '', /MDN|web/i);
  assert.ok(analysis.stack.length > 0);
  assert.ok(analysis.summary.whatItIs.length > 40);
  assert.ok(analysis.summary.oneLiner.length > 20);
  assert.ok(analysis.summary.howItsOrganised.length > 20);
  assert.ok(Array.isArray(analysis.summary.features));
  assert.ok(analysis.beginnerFit.score >= 0 && analysis.beginnerFit.score <= 100);
  assert.ok(analysis.beginnerFit.reasons.length > 0);
  assert.ok(analysis.architecture.directories.length > 0);
  assert.ok(analysis.keyFiles.length > 0);
  assert.ok(analysis.setup.test && analysis.setup.test.command);
  assert.ok(analysis.git && analysis.git.forkUrl && analysis.git.upstreamUrl);
  assert.ok(analysis.community && typeof analysis.community.hasContributing === 'boolean');
  assert.ok(Array.isArray(analysis.glossary));
});

test('tasks are ranked, explained, and cover issues plus the starter idea', () => {
  assert.ok(tasks.length >= 5, 'expected a shortlist of tasks');
  assert.equal(tasks[0].recommended, true);

  for (const task of tasks) {
    const guide = task.guidance;
    assert.ok(task.id, 'task id');
    assert.ok(task.title.length > 5, `title for ${task.id}`);
    assert.ok(['issue', 'starter'].includes(task.source));
    assert.ok(guide.meaning.length > 20, `plain-English meaning for ${task.id}`);
    assert.ok(guide.deliverable.length > 10, `deliverable for ${task.id}`);
    assert.equal(guide.hints.length, 3, `three staged hints for ${task.id}`);
    for (const hint of guide.hints) {
      assert.ok(hint.label && hint.text.length > 20);
    }
    assert.ok(Array.isArray(guide.relevantFiles));
    assert.ok(guide.testPlan.length > 0, `test plan for ${task.id}`);
    assert.ok(Array.isArray(guide.concepts));
    assert.ok(task.branchName && !/\s/.test(task.branchName), `branch name for ${task.id}`);
    assert.ok(task.commitMessage.length > 10 && task.commitMessage.length <= 72, `commit message for ${task.id}`);
    assert.ok(task.prTitle.length > 5 && task.prTitle.length <= 72, `PR title for ${task.id}`);
    assert.ok(task.claimComment.length > 20, `claim comment for ${task.id}`);
  }

  const issueTasks = tasks.filter((task) => task.source === 'issue');
  assert.ok(issueTasks.length >= 4);
  for (const task of issueTasks) {
    assert.ok(Number.isInteger(task.issueNumber) && task.issueNumber > 0);
    assert.equal(task.url, `https://github.com/mdn/content/issues/${task.issueNumber}`);
  }

  const starter = tasks.find((task) => task.source === 'starter');
  assert.ok(starter, 'expected a starter task when no new issue fits');
  assert.equal(starter.issueNumber, null);
  assert.match(starter.branchName, /^docs\/starter-/);
});

test('key files and task file maps explain why each file matters', () => {
  for (const file of analysis.keyFiles) {
    assert.ok(file.path && file.reason, `reason for ${file.path}`);
    assert.ok(file.role && file.role.length > 3, `role for ${file.path}`);
    assert.ok(file.lookFor && file.lookFor.length > 20, `lookFor for ${file.path}`);
    // Preview and GitHub links are case-sensitive: key file paths must match the repo exactly.
    assert.ok(demoFiles.has(file.path), `key file path casing matches the repo: ${file.path}`);
  }
  assert.equal(analysis.community.contributingPath, 'CONTRIBUTING.md');

  for (const task of tasks) {
    const files = task.guidance.relevantFiles;
    assert.ok(files.length > 0, `relevant files for ${task.id}`);
    for (const file of files) {
      assert.ok(file.path && file.why && file.tag, `file shape for ${task.id}`);
      assert.ok(demoFiles.has(file.path), `relevant file path casing matches the repo: ${file.path}`);
      assert.ok(['edit', 'read', 'reference'].includes(file.action), `action for ${file.path}`);
      assert.ok(['Likely to edit', 'Read first', 'Reference'].includes(file.actionLabel), `label for ${file.path}`);
      assert.ok(file.category && file.category.length > 0, `category for ${file.path}`);
      assert.ok(file.lookFor && file.lookFor.length > 20, `lookFor for ${file.path}`);
    }
  }
});

test('every task names a likely edit target and README starter ideas start at the README', () => {
  for (const task of tasks) {
    assert.ok(task.guidance.relevantFiles.some((file) => file.action === 'edit'), `edit target for ${task.id}`);
  }
  const starter = tasks.find((task) => task.id === 'starter-readme');
  assert.ok(starter, 'expected the README starter idea');
  const first = starter.guidance.relevantFiles[0];
  assert.equal(first.path, 'README.md');
  assert.equal(first.action, 'edit');
  assert.equal(first.actionLabel, 'Likely to edit');
  assert.ok(!starter.guidance.relevantFiles.some((file) => /\.test\.|\.spec\./.test(file.path)), 'no test files on a README task');
});

test('task scores are sorted high to low', () => {
  for (let i = 1; i < tasks.length; i += 1) {
    assert.ok(tasks[i - 1].score >= tasks[i].score, `task ${i - 1} should score at least as high as task ${i}`);
  }
});

test('analysis is deterministic', () => {
  const again = getDemoAnalysis();
  assert.deepEqual(
    again.tasks.map((task) => [task.id, task.score, task.branchName, task.prTitle]),
    tasks.map((task) => [task.id, task.score, task.branchName, task.prTitle]),
  );
});

test('PR titles, commit messages, and branch names stay within sane limits', () => {
  const longTask = {
    source: 'issue',
    issueNumber: 42,
    area: 'docs',
    title: 'Add documentation for the extremely long pseudo-element name that keeps going and going and going forever',
  };
  assert.ok(makePrTitle(longTask).length <= 72);
  assert.match(makePrTitle(longTask), /^docs: /);
  assert.ok(makeCommitMessage(longTask).length <= 72);
  assert.match(makeCommitMessage(longTask), /^docs: /);

  const starter = { source: 'starter', area: 'docs', title: 'Make the README easier for a brand-new contributor' };
  assert.ok(makePrTitle(starter).length <= 72);
  assert.equal(makePrTitle(starter), 'Make the README easier for a brand-new contributor');

  assert.equal(branchNameFor({ source: 'issue', issueNumber: 6778, area: 'docs' }), 'docs/issue-6778');
  assert.equal(branchNameFor({ source: 'issue', issueNumber: 12, area: 'code' }), 'fix/issue-12');
});
