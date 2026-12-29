/**
 * Pre-flight review for a pull request draft. FirstPatch cannot see the
 * learner's local diff, so this reviews what a maintainer sees first — the
 * title, description, linked issue, test evidence, scope notes and checklist.
 */

const PLACEHOLDER = /\[(what|why|how|describe|insert|your|add|e\.g|replace|todo|explain|list)[^\]]*\]|\b(TODO|FIXME|TBD)\b|\b(lorem ipsum)\b/i;

function countWords(text) {
  return String(text || '').trim().split(/\s+/).filter(Boolean).length;
}

function stripFences(text) {
  return String(text || '').replace(/```[\s\S]*?```/g, ' ');
}

function checkTitle(title, task) {
  const value = String(title || '').trim();
  const base = { id: 'title', label: 'PR title is clear and specific', weight: 15 };
  if (!value) {
    return { ...base, status: 'fail', detail: 'The PR title is empty.', fix: 'Write a short title that names the change, e.g. “docs: fix broken install link in README”.' };
  }
  if (value.length < 12) {
    return { ...base, status: 'fail', detail: 'The title is too short to tell a reviewer what changed.', fix: 'Aim for 20–72 characters that summarize the actual change.' };
  }
  if (/^(update|fix|changes?|done|pr|pull request|first pr|contribution|update code|fixed|my changes?|test)$/i.test(value) || /^(update|fix|change)\s+(code|files?|stuff|things?)$/i.test(value)) {
    return { ...base, status: 'fail', detail: 'The title is too vague — a reviewer cannot guess what changed.', fix: `Name the change itself, for example: “${task?.prTitle || 'docs: clarify setup steps for new contributors'}”.` };
  }
  if (value.length > 90) {
    return { ...base, status: 'warn', detail: 'The title is long; reviewers scan titles quickly.', fix: 'Trim it to about 72 characters, keeping the most important words first.' };
  }
  if (/^(wip|draft)\b/i.test(value) || /\bwip\b/i.test(value)) {
    return { ...base, status: 'warn', detail: 'The title is marked as work in progress.', fix: 'Remove WIP/draft when you are ready for review — or open it as a draft PR instead.' };
  }
  return { ...base, status: 'pass', detail: 'Short, specific, and easy to scan in a PR list.', fix: '' };
}

function checkDescription(description) {
  const base = { id: 'description', label: 'PR description is filled in', weight: 15 };
  const value = String(description || '').trim();
  const plain = stripFences(value);
  if (!value) {
    return { ...base, status: 'fail', detail: 'The PR description is empty.', fix: 'Use the generated template and replace every bracketed placeholder with your own words.' };
  }
  if (PLACEHOLDER.test(plain)) {
    return { ...base, status: 'fail', detail: 'The description still contains bracketed placeholders or TODO text.', fix: 'Replace placeholders like [what changed] with what you actually did, and delete any sections that do not apply.' };
  }
  if (countWords(plain) < 25) {
    return { ...base, status: 'warn', detail: 'The description is a little thin — reviewers may have to ask follow-up questions.', fix: 'Add a sentence about what changed, why, and how you checked it.' };
  }
  return { ...base, status: 'pass', detail: 'Enough detail for a reviewer to understand the change without guessing.', fix: '' };
}

function checkIssueLink(description, task) {
  const base = { id: 'issue-link', label: 'PR is linked to the issue', weight: 15 };
  const value = String(description || '');
  if (!task?.issueNumber) {
    const hasLink = /https?:\/\/github\.com\/[^\s)]+/.test(value) || /\b(issue|discussion)\s*#?\d+/i.test(value) || /\b(approved|discussed|maintainer)\b/i.test(value);
    if (hasLink) {
      return { ...base, status: 'pass', detail: 'The description references where this starter idea was discussed.', fix: '' };
    }
    return { ...base, status: 'warn', detail: 'This started as a starter idea with no issue number. Link the issue or discussion where a maintainer approved it, if one exists.', fix: 'Add a line such as “Discussed in #12” or link the issue you opened to propose the idea.' };
  }
  const issue = `#${task.issueNumber}`;
  const hasNumber = new RegExp(`(^|[^\\d])#${task.issueNumber}(?!\\d)`).test(value);
  const hasClosingKeyword = new RegExp(`\\b(close[sd]?|fix(e[sd])?|resolve[sd]?)\\s*:?\\s*(?:https?:\\/\\/github\\.com\\/[^\\s]+\\/issues\\/${task.issueNumber}|${issue})`, 'i').test(value);
  if (hasClosingKeyword) {
    return { ...base, status: 'pass', detail: `Uses a closing keyword with #${task.issueNumber}, so GitHub will link and close the issue when merged.`, fix: '' };
  }
  if (hasNumber) {
    return { ...base, status: 'warn', detail: `The description mentions #${task.issueNumber}, but without a closing keyword GitHub will not auto-close the issue.`, fix: `Change it to “Closes #${task.issueNumber}”.` };
  }
  return { ...base, status: 'fail', detail: `The description does not reference the issue (#${task.issueNumber}).`, fix: `Add “Closes #${task.issueNumber}” on its own line — e.g. under a “Why” heading.` };
}

function checkExplanation(description) {
  const base = { id: 'explanation', label: 'Description explains what changed and why', weight: 10 };
  const value = stripFences(description);
  if (!value.trim()) {
    return { ...base, status: 'fail', detail: 'There is no description to explain the change.', fix: 'Fill in the Summary and Why sections.' };
  }
  const hasStructure = /(^|\n)\s*#{1,4}\s*(summary|what|what changed|changes|why|motivation|context|description)/i.test(value)
    || /(^|\n)\s*\*\*(summary|what|why|what changed)/i.test(value);
  const hasReasoning = /\b(because|so that|so users|so contributors|in order to|fixes|resolves|closes|this (pr|change|fix|adds|updates)|the issue)\b/i.test(value);
  if (hasStructure && hasReasoning && countWords(value) >= 35) {
    return { ...base, status: 'pass', detail: 'A reviewer can see both what changed and the reason for it.', fix: '' };
  }
  if (hasStructure || hasReasoning) {
    return { ...base, status: 'warn', detail: 'The description has some context, but the what/why could be clearer.', fix: 'Add one sentence starting with “This change…” (what) and one starting with “because…” or “so that…” (why).' };
  }
  return { ...base, status: 'fail', detail: 'The description does not clearly say what changed or why.', fix: 'Use the “Summary” and “Why” sections: one or two plain sentences each.' };
}

function checkTestEvidence(draft, task) {
  const base = { id: 'test-evidence', label: 'Testing is documented', weight: 15 };
  const notes = String(draft.testNotes || '').trim();
  const evidence = `${notes}\n${stripFences(draft.description || '')}`;
  const mentionsTests = /\b(test|tests|tested|testing|pytest|jest|vitest|cargo test|go test|npm test|pnpm test|yarn test|suite|manual|verified|checked|preview|screenshot|lint|build)\b/i.test(evidence);
  const negative = /^(n\/?a|none|no|nothing|not run|didn'?t run|couldn'?t run|untested|skip(ped)?)[.!\s]*$/i.test(notes);

  if (!notes) {
    return { ...base, status: 'fail', detail: 'The “How I tested it” field is empty.', fix: 'Run the relevant check and paste the command plus the result (or explain exactly why you could not run it).' };
  }
  if (negative) {
    const area = task?.guidance?.area;
    const fix = area === 'docs'
      ? 'For docs, preview the rendered Markdown and say so — e.g. “Previewed README on GitHub; all links open correctly.”'
      : 'Run the test command from the guide and write what happened. If it truly cannot run, say what you tried and what is blocking you.';
    return { ...base, status: 'warn', detail: 'You noted that nothing was tested or checked, which makes the PR harder to trust.', fix };
  }
  if (notes.length < 12 || !mentionsTests) {
    return { ...base, status: 'warn', detail: 'Testing evidence is too brief to reassure a reviewer.', fix: 'Name the command or check you ran and the result, e.g. “Ran npm test — 42 passed” or “Previewed README on GitHub; links work”.' };
  }
  return { ...base, status: 'pass', detail: 'Concrete evidence of what you ran and what happened.', fix: '' };
}

function checkFiles(draft) {
  const base = { id: 'scope', label: 'Changes stay focused and clean', weight: 10 };
  const raw = String(draft.filesChanged || '').trim();
  if (!raw) {
    return { ...base, status: 'warn', detail: 'No changed-file summary provided, so scope could not be checked.', fix: 'Paste the output of `git diff --stat` (or list your changed files) so the pre-flight check can spot stray files.' };
  }
  const lines = raw.split('\n').map((line) => line.trim()).filter(Boolean);
  const files = lines
    .map((line) => line.replace(/^\s*[AMDR?]{1,2}\s+/, '').split('|')[0].trim())
    .filter((file) => file && !/^\d+ files? changed/i.test(file) && !/^git diff --stat$/i.test(file));

  const sensitive = files.filter((file) => /(^|\/)\.env(\.(?!example|sample|template)[^/]*)?$/i.test(file) || /(^|\/)(id_rsa|id_ed25519|\.npmrc|\.pypirc|credentials\.json)$/i.test(file));
  if (sensitive.length) {
    return { ...base, status: 'fail', detail: `Potentially sensitive file(s) detected: ${sensitive.join(', ')}.`, fix: `Unstage those files immediately (\`git restore --staged ${sensitive[0]}\`), rotate any real secret, and add the file to .gitignore if needed. Never commit credentials.` };
  }
  const generated = files.filter((file) => /(^|\/)(node_modules|dist|build|coverage|__pycache__|\.venv|venv)\//i.test(file) || /\.(log|pyc)$/i.test(file));
  if (generated.length) {
    return { ...base, status: 'fail', detail: `Generated or log file(s) look staged: ${generated.slice(0, 2).join(', ')}.`, fix: 'Unstage them (`git restore --staged <file>`) and add build output/logs to .gitignore only if the project does not already ignore them.' };
  }
  const lockfiles = files.filter((file) => /(^|\/)(package-lock\.json|pnpm-lock\.yaml|yarn\.lock|poetry\.lock|Cargo\.lock|composer\.lock|Gemfile\.lock)$/i.test(file));
  if (lockfiles.length) {
    return { ...base, status: 'warn', detail: `A lockfile changed (${lockfiles[0]}). Reviewers will want to know why.`, fix: 'Only include lockfile changes if you added/updated a dependency that the issue requires — otherwise restore it with `git checkout -- <lockfile>`.' };
  }
  if (files.length === 0) {
    return { ...base, status: 'warn', detail: 'Could not read any file paths from “git diff --stat”.', fix: 'Paste the full output of `git diff --stat` or list one changed file path per line.' };
  }
  if (files.length > 12 || lines.length > 25) {
    return { ...base, status: 'warn', detail: `This touches ${files.length || lines.length} files/lines of summary — possibly broader than a first contribution should be.`, fix: 'Check that every changed file is needed for this issue. Move refactors, formatting, or unrelated fixes to a separate PR.' };
  }
  return { ...base, status: 'pass', detail: `Focused scope: ${files.length} changed file${files.length === 1 ? '' : 's'}, none of them secrets or build output.`, fix: '' };
}

function checkChecklist(draft, task) {
  const self = draft.selfReview || {};
  const checks = [];
  checks.push({
    id: 'read-diff',
    label: 'You read your own diff line by line',
    weight: 7,
    status: self.readDiff ? 'pass' : 'fail',
    detail: self.readDiff ? 'Self-review is the best way to catch stray edits before a reviewer does.' : 'You have not confirmed reading your own diff.',
    fix: self.readDiff ? '' : 'Run `git diff` (or look at the Files changed tab) and read every line you are about to submit.',
  });

  const noStray = Boolean(self.noStrayFiles);
  checks.push({
    id: 'no-stray-files',
    label: 'No unrelated, generated, or secret files are included',
    weight: 6,
    status: noStray ? 'pass' : 'fail',
    detail: noStray ? 'Only files needed for this task are staged.' : 'You have not confirmed the diff is free of unrelated files.',
    fix: noStray ? '' : 'Run `git status` and `git diff --cached --name-only`; unstage anything not needed for the issue.',
  });

  const issueLinked = Boolean(self.issueLinked);
  checks.push({
    id: 'issue-linked-confirmed',
    label: task?.issueNumber ? 'You linked the issue in the PR description' : 'You linked the issue/discussion where the idea was approved',
    weight: 3,
    status: issueLinked ? 'pass' : 'fail',
    detail: issueLinked ? 'The issue link is confirmed.' : 'The issue link is not confirmed in your self-review.',
    fix: issueLinked ? '' : 'Tick the issue-link checkbox on this page and make sure the description includes the link.',
  });

  const testsPassed = Boolean(self.testsPassed);
  const docsOnly = task?.guidance?.area === 'docs';
  checks.push({
    id: 'checks-passed',
    label: docsOnly ? 'You previewed the docs change' : 'Your tests/checks pass (or failures are explained)',
    weight: 4,
    status: testsPassed ? 'pass' : 'fail',
    detail: testsPassed ? 'You confirmed the relevant checks.' : 'You have not confirmed the checks.',
    fix: testsPassed ? '' : (docsOnly ? 'Preview the rendered Markdown and click any new links, then tick the box.' : 'Run the project’s test command. If something fails and you cannot fix it, explain exactly what fails in the PR before ticking this.'),
  });

  return checks;
}

export function reviewDraft({ analysis, taskId, draft = {} }) {
  const tasks = analysis?.tasks || [];
  const task = tasks.find((t) => t.id === taskId) || tasks[0] || null;

  const checks = [
    checkTitle(draft.title, task),
    checkDescription(draft.description),
    checkIssueLink(draft.description, task),
    checkExplanation(draft.description),
    checkTestEvidence(draft, task),
    checkFiles(draft),
    ...checkChecklist(draft, task),
  ];

  let earned = 0;
  let possible = 0;
  for (const check of checks) {
    possible += check.weight;
    earned += check.weight * (check.status === 'pass' ? 1 : check.status === 'warn' ? 0.5 : 0);
  }
  const score = Math.round((earned / possible) * 100);
  const failures = checks.filter((c) => c.status === 'fail');
  const warnings = checks.filter((c) => c.status === 'warn');

  const verdict = failures.length === 0 && score >= 85
    ? 'Ready to submit'
    : score >= 65
      ? 'Almost there'
      : 'Needs a little work';

  const summary = failures.length === 0 && warnings.length === 0
    ? 'Everything checks out. Your PR is focused, explained, linked, and tested — go ahead and submit it.'
    : failures.length > 0
      ? `${failures.length} thing${failures.length === 1 ? '' : 's'} to fix before submitting${warnings.length ? ` and ${warnings.length} suggestion${warnings.length === 1 ? '' : 's'}` : ''}. Work through the red items first.`
      : `${warnings.length} suggestion${warnings.length === 1 ? '' : 's'} to make this PR easier to review. Nothing is blocking, but a quick polish helps.`;

  return {
    score,
    verdict,
    summary,
    checks,
    counts: {
      pass: checks.filter((c) => c.status === 'pass').length,
      warn: warnings.length,
      fail: failures.length,
    },
    reviewedAt: new Date().toISOString(),
  };
}
