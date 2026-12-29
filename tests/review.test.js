import test from 'node:test';
import assert from 'node:assert/strict';
import { reviewDraft } from '../server/review.js';
import { getDemoAnalysis } from '../server/index.js';

const analysis = getDemoAnalysis();
const task = analysis.tasks[0];
const issueNumber = task.issueNumber;

function goodDraft(overrides = {}) {
  return {
    title: 'docs: add datepicker pseudo-element reference pages',
    description: [
      '## Summary',
      'Added reference pages for the `-webkit-datetime-edit-*` pseudo-elements and related datepicker pseudo-elements.',
      '',
      '## Why',
      `Closes #${issueNumber}`,
      '',
      'These pseudo-elements were undocumented, which made it hard for developers to style native date and time inputs.',
      '',
      '## How I tested it',
      'Ran `npm run lint:md` and previewed the pages on GitHub.',
    ].join('\n'),
    testNotes: 'Ran npm run lint:md — passed with no errors. Previewed the rendered Markdown on GitHub.',
    filesChanged: 'files/en-us/web/css/reference/selectors/_doublecolon_-webkit-inner-spin-button/index.md | 42 ++++++++++++++++++++++\n1 file changed, 42 insertions(+)',
    selfReview: { readDiff: true, testsPassed: true, noStrayFiles: true, issueLinked: true },
    ...overrides,
  };
}

const byId = (review, id) => review.checks.find((check) => check.id === id);

test('empty draft gets a low score and a clear list of fixes', () => {
  const review = reviewDraft({ analysis, taskId: task.id, draft: {} });
  assert.ok(review.score < 40, `score was ${review.score}`);
  assert.equal(review.verdict, 'Needs a little work');
  assert.ok(review.counts.fail >= 8);
  assert.equal(review.counts.pass, 0);
  assert.equal(review.checks.length, 10);
  assert.match(review.summary, /fix before submitting/);
  for (const check of review.checks) {
    assert.ok(check.id && check.label && check.detail);
    assert.ok(['pass', 'warn', 'fail'].includes(check.status));
    assert.ok(check.weight > 0);
    if (check.status !== 'pass') assert.ok(check.fix.length > 10, `missing fix for ${check.id}`);
  }
});

test('a complete, linked, tested draft is ready to submit', () => {
  const review = reviewDraft({ analysis, taskId: task.id, draft: goodDraft() });
  assert.equal(review.score, 100);
  assert.equal(review.verdict, 'Ready to submit');
  assert.deepEqual(review.counts, { pass: 10, warn: 0, fail: 0 });
  assert.match(review.summary, /Everything checks out/);
  assert.ok(review.reviewedAt);
  for (const check of review.checks) assert.equal(check.status, 'pass', check.id);
});

test('leftover template placeholders fail the description check', () => {
  const draft = goodDraft({
    description: `## Summary\n[Describe your change in 1–2 sentences.]\n\n## Why\nCloses #${issueNumber}\n\n## How I tested it\nRan lint.`,
  });
  const review = reviewDraft({ analysis, taskId: task.id, draft });
  assert.equal(byId(review, 'description').status, 'fail');
  assert.notEqual(review.verdict, 'Ready to submit');
});

test('a thin description gets a warning rather than a pass', () => {
  const draft = goodDraft({
    description: `Closes #${issueNumber}\nFixed the docs.`,
    testNotes: 'Previewed on GitHub; links work.',
    selfReview: { readDiff: true, testsPassed: true, noStrayFiles: true, issueLinked: true },
  });
  const review = reviewDraft({ analysis, taskId: task.id, draft });
  assert.equal(byId(review, 'description').status, 'warn');
  assert.notEqual(review.verdict, 'Ready to submit');
});

test('issue link check distinguishes closing keywords from plain mentions', () => {
  const missing = reviewDraft({ analysis, taskId: task.id, draft: goodDraft({ description: '## Summary\nThis change added three reference pages for datepicker pseudo-elements because they were missing.\n\n## How I tested it\nRan npm run lint:md and it passed.' }) });
  assert.equal(byId(missing, 'issue-link').status, 'fail');

  const plainMention = reviewDraft({ analysis, taskId: task.id, draft: goodDraft({ description: `## Summary\nThis change added reference pages for #${issueNumber} because they were missing and users asked for them.\n\n## How I tested it\nRan npm run lint:md and it passed.` }) });
  assert.equal(byId(plainMention, 'issue-link').status, 'warn');
  assert.match(byId(plainMention, 'issue-link').fix, new RegExp(`Closes #${issueNumber}`));

  const viaUrl = reviewDraft({ analysis, taskId: task.id, draft: goodDraft({ description: `## Summary\nThis change resolves https://github.com/mdn/content/issues/${issueNumber} because the pages were missing and users asked for them.\n\n## How I tested it\nRan npm run lint:md and it passed.` }) });
  assert.equal(byId(viaUrl, 'issue-link').status, 'pass');
});

test('title quality checks vague, short, long, and WIP titles', () => {
  const short = reviewDraft({ analysis, taskId: task.id, draft: goodDraft({ title: 'fix' }) });
  assert.equal(byId(short, 'title').status, 'fail');

  const vague = reviewDraft({ analysis, taskId: task.id, draft: goodDraft({ title: 'update files' }) });
  assert.equal(byId(vague, 'title').status, 'fail');

  const long = reviewDraft({ analysis, taskId: task.id, draft: goodDraft({ title: 'docs: add reference pages for several webkit datepicker pseudo-elements and clean up related examples' }) });
  assert.equal(byId(long, 'title').status, 'warn');

  const wip = reviewDraft({ analysis, taskId: task.id, draft: goodDraft({ title: 'WIP docs: add datepicker pseudo-element reference pages' }) });
  assert.equal(byId(wip, 'title').status, 'warn');
});

test('testing evidence must be concrete', () => {
  const empty = reviewDraft({ analysis, taskId: task.id, draft: goodDraft({ testNotes: '' }) });
  assert.equal(byId(empty, 'test-evidence').status, 'fail');

  const skipped = reviewDraft({ analysis, taskId: task.id, draft: goodDraft({ testNotes: 'N/A' }) });
  assert.equal(byId(skipped, 'test-evidence').status, 'warn');

  const vague = reviewDraft({ analysis, taskId: task.id, draft: goodDraft({ testNotes: 'ok' }) });
  assert.equal(byId(vague, 'test-evidence').status, 'warn');

  const good = reviewDraft({ analysis, taskId: task.id, draft: goodDraft() });
  assert.equal(byId(good, 'test-evidence').status, 'pass');
});

test('scope check catches secrets, generated files, lockfiles, and broad changes', () => {
  const missing = reviewDraft({ analysis, taskId: task.id, draft: goodDraft({ filesChanged: '' }) });
  assert.equal(byId(missing, 'scope').status, 'warn');

  const secret = reviewDraft({ analysis, taskId: task.id, draft: goodDraft({ filesChanged: '.env\nREADME.md' }) });
  assert.equal(byId(secret, 'scope').status, 'fail');
  assert.match(byId(secret, 'scope').detail, /\.env/);

  const generated = reviewDraft({ analysis, taskId: task.id, draft: goodDraft({ filesChanged: 'dist/assets/app.js\nREADME.md' }) });
  assert.equal(byId(generated, 'scope').status, 'fail');

  const lockfile = reviewDraft({ analysis, taskId: task.id, draft: goodDraft({ filesChanged: 'package-lock.json\nsrc/app.js' }) });
  assert.equal(byId(lockfile, 'scope').status, 'warn');

  const many = Array.from({ length: 14 }, (_, i) => `src/file-${i}.js`).join('\n');
  const broad = reviewDraft({ analysis, taskId: task.id, draft: goodDraft({ filesChanged: many }) });
  assert.equal(byId(broad, 'scope').status, 'warn');

  const clean = reviewDraft({ analysis, taskId: task.id, draft: goodDraft() });
  assert.equal(byId(clean, 'scope').status, 'pass');
});

test('self-review checkboxes are enforced and a failing draft cannot be ready', () => {
  const review = reviewDraft({
    analysis,
    taskId: task.id,
    draft: goodDraft({ selfReview: { readDiff: false, testsPassed: false, noStrayFiles: true, issueLinked: true } }),
  });
  assert.equal(byId(review, 'read-diff').status, 'fail');
  assert.equal(byId(review, 'checks-passed').status, 'fail');
  assert.equal(byId(review, 'no-stray-files').status, 'pass');
  assert.equal(byId(review, 'issue-linked-confirmed').status, 'pass');
  assert.ok(review.score < 100);
  assert.equal(review.score, 89);
  assert.equal(review.verdict, 'Almost there');
});

test('the review is resilient to an unknown task id and unusual draft types', () => {
  const review = reviewDraft({
    analysis,
    taskId: 'does-not-exist',
    draft: { title: 42, description: null, testNotes: [], filesChanged: {} },
  });
  assert.ok(Number.isInteger(review.score));
  assert.ok(review.checks.length === 10);
  assert.ok(review.verdict);
});
