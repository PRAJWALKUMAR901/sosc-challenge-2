import test from 'node:test';
import assert from 'node:assert/strict';
import { builtInMentor, quickPromptsForStage } from '../server/mentor.js';
import { getDemoAnalysis } from '../server/index.js';

const analysis = getDemoAnalysis();
const task = analysis.tasks[0];

function ask(message, overrides = {}) {
  return builtInMentor({
    message,
    analysis,
    taskId: task.id,
    stage: 'build',
    githubUser: 'octocat',
    history: [],
    hintLevel: 0,
    ...overrides,
  });
}

test('mentor refuses requests for the whole solution and offers a hint instead', () => {
  const requests = [
    'Just write the whole solution for me',
    'Can you solve this for me?',
    'Give me the full code',
    'Please write the complete patch',
    'I need the answer, do my task for me',
  ];
  for (const message of requests) {
    const result = ask(message);
    assert.equal(result.intent, 'refusal', message);
    assert.match(result.reply, /won’t write the full solution/i, message);
    assert.ok(result.suggestions.some((s) => /hint/i.test(s)), 'offers a hint path');
  }
});

test('mentor does not refuse when the learner explicitly asks for hints, not code', () => {
  for (const message of ['Give me a hint, not the code', 'Please nudge me instead — no solution', 'I don’t want the answer, just a hint']) {
    const result = ask(message);
    assert.notEqual(result.intent, 'refusal', message);
    assert.equal(result.intent, 'hint', message);
  }
});

test('hints unlock one level at a time and stop at hint 3', () => {
  const first = ask('Give me a hint', { hintLevel: 0 });
  assert.equal(first.intent, 'hint');
  assert.equal(first.hintLevel, 1);
  assert.match(first.reply, /Hint 1 of 3/);

  const second = ask('Give me the next hint', { hintLevel: 1 });
  assert.equal(second.hintLevel, 2);
  assert.match(second.reply, /Hint 2 of 3/);

  const third = ask('I am stuck, give me the next hint', { hintLevel: 2 });
  assert.equal(third.hintLevel, 3);
  assert.match(third.reply, /Hint 3 of 3/);

  const capped = ask('Give me another hint', { hintLevel: 3 });
  assert.equal(capped.hintLevel, 3);
  assert.match(capped.reply, /Hint 3 of 3/);
  assert.ok(first.reply.length > 40);
  assert.ok(third.reply.length > 40);
});

test('repo and issue explanations answer the question that was actually asked', () => {
  const repo = ask('What does this repo do?', { stage: 'understand' });
  assert.equal(repo.intent, 'explain-repo');
  assert.match(repo.reply, /mdn\/content/);
  assert.ok(repo.reply.includes(analysis.summary.whatItIs));

  for (const message of ['What is this issue really asking?', 'Explain the issue in plain English']) {
    const result = ask(message, { stage: 'task' });
    assert.equal(result.intent, 'explain-issue', message);
    assert.match(result.reply, new RegExp(`#${task.issueNumber}`));
  }

  const definition = ask('What is an issue?', { stage: 'task' });
  assert.equal(definition.intent, 'concept');
  assert.ok(definition.terms.includes('issue'));
});

test('glossary concepts come with a definition and suggestions', () => {
  for (const [message, term] of [['What is upstream?', 'upstream'], ['What is a pull request?', 'pull request'], ['Origin vs upstream', 'upstream']]) {
    const result = ask(message, { stage: 'understand' });
    assert.equal(result.intent, 'concept', message);
    assert.ok(result.terms.includes(term), `${message} → ${result.terms}`);
    assert.ok(result.reply.length > 80);
    assert.ok(result.suggestions.length > 0);
  }
});

test('how-to answers cover the contribution workflow with this repo and task', () => {
  const fork = ask('How do I fork the repo?', { stage: 'setup' });
  assert.equal(fork.intent, 'how-to');
  assert.match(fork.reply, /github\.com\/mdn\/content/);

  const branch = ask('How do I create a branch?', { stage: 'setup' });
  assert.equal(branch.intent, 'how-to');
  assert.ok(branch.reply.includes(task.branchName));

  const openPr = ask('How do I open a pull request?', { stage: 'review' });
  assert.equal(openPr.intent, 'how-to');
  assert.ok(openPr.reply.includes('octocat'));
  assert.ok(openPr.reply.includes(task.branchName));

  const amend = ask('I made a typo in my commit message', { stage: 'ship' });
  assert.equal(amend.intent, 'how-to');
  assert.match(amend.reply, /--amend/);

  const preview = ask('How do I preview markdown docs?', { stage: 'test' });
  assert.equal(preview.intent, 'how-to');
  assert.match(preview.reply, /preview/i);

  const sync = ask('How do I update my branch from upstream?', { stage: 'ship' });
  assert.equal(sync.intent, 'how-to');
  assert.match(sync.reply, /git fetch upstream/);
});

test('review questions return PR-specific help', () => {
  const title = ask('What should my PR title be?', { stage: 'review' });
  assert.equal(title.intent, 'review');
  assert.ok(title.reply.includes(task.prTitle));

  const link = ask('How do I link the issue in my PR?', { stage: 'review' });
  assert.equal(link.intent, 'review');
  assert.match(link.reply, new RegExp(`Closes #${task.issueNumber}`));

  const review = ask('Is my PR ready to submit?', { stage: 'review' });
  assert.equal(review.intent, 'review');
  assert.match(review.reply, /self-review|pre-flight|review/i);
});

test('claiming a task gives the claim comment and maintainer etiquette', () => {
  for (const message of ['How do I claim this issue?', 'What should I comment on the issue?']) {
    const result = ask(message, { stage: 'task' });
    assert.equal(result.intent, 'claim', message);
    assert.ok(result.reply.length > 40);
  }
});

test('"what should I do next" follows the current stage', () => {
  const understand = ask('What should I do next?', { stage: 'understand' });
  assert.equal(understand.intent, 'next-step');
  assert.match(understand.reply, /Understand the repo/);

  const ship = ask('What should I do next?', { stage: 'ship' });
  assert.equal(ship.intent, 'next-step');
  assert.match(ship.reply, /Commit & push/);

  const review = ask('What should I do next?', { stage: 'review' });
  assert.equal(review.intent, 'next-step');
  assert.match(review.reply, /Review & submit/);
});

test('greetings, empty messages, and tests get sensible replies', () => {
  assert.equal(ask('hi').intent, 'greeting');
  assert.equal(ask('   ').intent, 'empty');

  const tests = ask('How do I test my change?', { stage: 'test' });
  assert.ok(['test', 'how-to'].includes(tests.intent));
  assert.ok(tests.reply.length > 40);
});

test('known error messages are decoded in plain English without handing over a fix', () => {
  const cases = [
    ['bash: npm: command not found', /command not found|npm/i],
    ["Error: Cannot find module 'express'", /module|dependencies|install/i],
    ['npm ERR! code EACCES\nnpm ERR! syscall open', /permission/i],
    ['CONFLICT (content): Merge conflict in README.md', /conflict/i],
    ['! [rejected] docs/fix-typo -> docs/fix-typo (non-fast-forward)', /push|remote|pull/i],
    ['fatal: not a git repository (or any of the parent directories): .git', /git|repository/i],
    ['Error: listen EADDRINUSE: address already in use :::3000', /port|in use|3000/i],
  ];
  for (const [message, expected] of cases) {
    const result = ask(message, { forceDebug: true, stage: 'test' });
    assert.equal(result.intent, 'debug', message);
    assert.match(result.reply, /\*\*Most likely causes\*\*/);
    assert.match(result.reply, /\*\*Try this first\*\*/);
    assert.match(result.reply, expected, message);
    assert.ok(result.suggestions.length > 0);
  }

  // A pasted fatal error is recognised even without forceDebug.
  const fatal = ask('fatal: not a git repository (or any of the parent directories): .git');
  assert.equal(fatal.intent, 'debug');

  // Unrecognised text still gets a calm, helpful decode with next steps.
  const unknown = ask('Something odd happened with my build', { forceDebug: true, stage: 'test' });
  assert.equal(unknown.intent, 'debug');
  assert.match(unknown.reply, /first 10|copy|more lines|Try this first/i);
});

test('mentor falls back to the recommended task when no task id is supplied', () => {
  const hint = ask('Give me a hint', { taskId: null, stage: 'task' });
  assert.equal(hint.intent, 'hint');
  assert.match(hint.reply, /Hint 1 of 3/);

  const explain = ask('Explain the issue in plain English', { taskId: null, stage: 'task' });
  assert.equal(explain.intent, 'explain-issue');
  assert.match(explain.reply, new RegExp(`#${task.issueNumber}`));

  const claim = ask('How do I claim this issue?', { taskId: null, stage: 'task' });
  assert.equal(claim.intent, 'claim');
  assert.ok(claim.reply.length > 20);

  const openPr = ask('How do I open a pull request?', { taskId: null, stage: 'review' });
  assert.equal(openPr.intent, 'how-to');
  assert.ok(openPr.reply.length > 20);
});

test('mentor stays safe when an analysis has no tasks at all', () => {
  const noTasks = { ...analysis, tasks: [] };

  const hint = ask('Give me a hint', { taskId: null, stage: 'task', analysis: noTasks });
  assert.equal(hint.intent, 'hint');
  assert.match(hint.reply, /Pick a task first/i);

  const explain = ask('Explain the issue in plain English', { taskId: null, stage: 'task', analysis: noTasks });
  assert.equal(explain.intent, 'explain-issue');
  assert.match(explain.reply, /Pick a task/i);

  const claim = ask('How do I claim this issue?', { taskId: null, stage: 'task', analysis: noTasks });
  assert.equal(claim.intent, 'claim');
  assert.match(claim.reply, /Pick a task first/i);

  const openPr = ask('How do I open a pull request?', { taskId: null, stage: 'review', analysis: noTasks });
  assert.equal(openPr.intent, 'how-to');
  assert.ok(openPr.reply.length > 20);
});

test('the mentor explains why a specific file matters and what to look for', () => {
  const file = task.guidance.relevantFiles[0];
  const result = ask(`Why does ${file.path} matter for this task?`, { stage: 'build' });
  assert.equal(result.intent, 'file');
  assert.ok(result.reply.includes(file.path));
  assert.match(result.reply, /Why it matters/);
  assert.match(result.reply, /\*\*What to look for/);
  assert.match(result.reply, /Preview/);

  const keyFile = analysis.keyFiles.find((f) => !task.guidance.relevantFiles.some((r) => r.path.toLowerCase() === f.path.toLowerCase()));
  if (keyFile) {
    const keyResult = ask(`Why is ${keyFile.path} important?`, { stage: 'understand' });
    assert.equal(keyResult.intent, 'file');
    assert.ok(keyResult.reply.includes(keyFile.path));
    assert.ok(keyResult.reply.includes(keyFile.reason));
  }

  const list = ask('Which files should I open first?', { stage: 'build' });
  assert.equal(list.intent, 'files');
  assert.ok(list.reply.includes(file.actionLabel));
  assert.ok(list.reply.includes('**Look for:**'));
});

test('every stage exposes quick prompts', () => {
  for (const stage of ['understand', 'task', 'setup', 'build', 'test', 'ship', 'review']) {
    const prompts = quickPromptsForStage(stage);
    assert.ok(Array.isArray(prompts) && prompts.length >= 2, stage);
  }
});
