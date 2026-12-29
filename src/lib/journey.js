export const STAGES = [
  {
    id: 'understand',
    n: 1,
    label: 'Understand',
    title: 'Understand the repo',
    time: '5 min',
    lede: 'Before touching a single file, get the gist. Here is what this project is, how it is organised, and where a newcomer should look first.',
  },
  {
    id: 'task',
    n: 2,
    label: 'Pick a task',
    title: 'Pick a task you’ll actually enjoy',
    time: '5 min',
    lede: 'FirstPatch scanned the open issues for newcomer-friendly work and explained each one in plain English. Choose the problem that makes sense to you.',
  },
  {
    id: 'setup',
    n: 3,
    label: 'Set up',
    title: 'Set up your workshop',
    time: '15–30 min',
    lede: 'Fork the project, get it onto your computer, and prove it runs before you change anything. Copy-paste commands are tailored to this repo.',
  },
  {
    id: 'build',
    label: 'Make the change',
    n: 4,
    title: 'Make the change — with hints, not answers',
    time: '20–60 min',
    lede: 'Here is what the issue is really asking, which files matter, and what “done” looks like. Hints unlock one at a time so you do the thinking.',
  },
  {
    id: 'test',
    label: 'Test & debug',
    n: 5,
    title: 'Test it, break it, fix it',
    time: '10–20 min',
    lede: 'Run the checks, try the change yourself, and read your diff. If something fails, paste the error — Patch will help you decode it instead of handing over a fix.',
  },
  {
    id: 'ship',
    label: 'Commit & push',
    n: 6,
    title: 'Save your work on a branch',
    time: '5–10 min',
    lede: 'A clean branch and a clear commit message make reviewers happy. These commands are ready for your fork.',
  },
  {
    id: 'review',
    label: 'Review & submit',
    n: 7,
    title: 'Review it like a maintainer, then submit',
    time: '10 min',
    lede: 'A great pull request is small, explained, linked, and tested. Build yours here, run the pre-flight review, then open it on GitHub.',
  },
];

export const CHECKLISTS = {
  understand: [
    { id: 'understand-read', label: 'I read the plain-English explanation' },
    { id: 'understand-folders', label: 'I know where the main code and docs live' },
    { id: 'understand-github', label: 'I opened the repo on GitHub' },
  ],
  task: [
    { id: 'task-pick', label: 'I picked a task' },
    { id: 'task-read', label: 'I read the issue and its comments' },
    { id: 'task-claim', label: 'I said hello on the issue (or proposed the starter idea)' },
  ],
  setup: [
    { id: 'setup-fork', label: 'I forked the repository' },
    { id: 'setup-clone', label: 'I cloned my fork and connected upstream' },
    { id: 'setup-install', label: 'Dependencies are installed (or none are needed)' },
    { id: 'setup-test', label: 'I ran the tests before changing anything' },
  ],
  build: [
    { id: 'build-issue', label: 'I re-read the issue and know what “done” means' },
    { id: 'build-files', label: 'I opened the relevant files and read the surrounding code' },
    { id: 'build-change', label: 'I made a small, focused change' },
    { id: 'build-hint', label: 'I tried at least one hint before asking for the answer' },
  ],
  test: [
    { id: 'test-run', label: 'I ran the test or check command' },
    { id: 'test-manual', label: 'I did the manual check for my task' },
    { id: 'test-diff', label: 'I checked git diff for stray or accidental changes' },
  ],
  ship: [
    { id: 'ship-branch', label: 'I created a branch for this task' },
    { id: 'ship-commit', label: 'I staged only my files and wrote a clear commit message' },
    { id: 'ship-pushed', label: 'I pushed the branch to my fork' },
  ],
  review: [
    { id: 'review-draft', label: 'I filled in the PR title and description in my own words' },
    { id: 'review-checks', label: 'All four self-review boxes are ticked' },
    { id: 'review-preflight', label: 'I ran the pre-flight review and fixed blocking issues' },
    { id: 'review-submitted', label: 'I opened the pull request on GitHub (or copied everything ready to submit)' },
  ],
};

export const ALL_CHECK_IDS = Object.values(CHECKLISTS).flat().map((item) => item.id);

export const STAGE_PROMPTS = {
  understand: ['Explain this repo like I’m completely new', 'What do these folders do?', 'Which file should I read first?'],
  task: ['Why was this task picked for me?', 'What is this issue really asking?', 'What does “good first issue” mean?'],
  setup: ['Walk me through the setup commands', 'What is a fork vs a clone?', 'I got an error during setup'],
  build: ['Give me a hint, not the code', 'What files should I open first?', 'What does “done” look like?'],
  test: ['How do I test my change?', 'I got an error — help me debug', 'What is a failing test telling me?'],
  ship: ['What should my commit message say?', 'How do I push my branch?', 'What is origin vs upstream?'],
  review: ['Review my PR description', 'What do maintainers look for?', 'How do I link the issue in my PR?'],
};

export function stageIndex(stageId) {
  return Math.max(0, STAGES.findIndex((stage) => stage.id === stageId));
}

export function stageProgress(stageId, progress) {
  const items = CHECKLISTS[stageId] || [];
  const done = items.filter((item) => progress[item.id]).length;
  return { done, total: items.length, complete: items.length > 0 && done === items.length, pct: items.length ? Math.round((done / items.length) * 100) : 0 };
}

export function overallProgress(progress) {
  const total = ALL_CHECK_IDS.length;
  const done = ALL_CHECK_IDS.filter((id) => progress[id]).length;
  return { done, total, pct: Math.round((done / total) * 100) };
}
