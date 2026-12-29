/**
 * Plain-English explanations of the words beginners bump into on their first
 * open-source contribution. `match` lets the mentor find a term inside a
 * beginner's question ("what's the difference between origin and upstream?").
 */
export const GLOSSARY = {
  repository: {
    term: 'Repository (repo)',
    match: ['repository', 'repo'],
    simple: 'A project folder that Git watches over time. It holds the files plus the full history of who changed what and why.',
    example: 'github.com/firstcontributions/first-contributions is a repository.',
    tip: 'On GitHub, the repo page is the project’s home base.',
  },
  fork: {
    term: 'Fork',
    match: ['fork', 'forking'],
    simple: 'Your own copy of someone else’s repository on GitHub. You can change it freely without touching the original.',
    example: 'Forking owner/project creates github.com/you/project under your account.',
    tip: 'A fork is a copy on GitHub; a clone is a copy on your computer.',
  },
  clone: {
    term: 'Clone',
    match: ['clone', 'cloning'],
    simple: 'Downloading a repository (including its history) from GitHub to your computer so you can edit it.',
    example: 'git clone https://github.com/you/project.git downloads it into a folder named project.',
    tip: 'Clone your fork, not the original repo, when you plan to contribute.',
  },
  remote: {
    term: 'Remote',
    match: ['remote', 'remotes'],
    simple: 'A short nickname for a repository URL that your local Git knows about. It lets you push and pull without typing full URLs.',
    example: 'git remote -v lists your remotes, usually origin and upstream.',
    tip: 'origin is normally your fork; upstream is the original project.',
  },
  origin: {
    term: 'origin',
    match: ['origin'],
    simple: 'The default nickname Git gives to the repository you cloned from. For contributors, that is usually your own fork.',
    example: 'git push origin my-branch sends your branch to your fork.',
    tip: 'Run git remote -v if you forget what origin points to.',
  },
  upstream: {
    term: 'upstream',
    match: ['upstream'],
    simple: 'A common nickname for the original project’s repository, added so you can pull in other people’s latest changes.',
    example: 'git remote add upstream https://github.com/owner/project.git',
    tip: 'You normally have read access to upstream; you push your work to origin.',
  },
  branch: {
    term: 'Branch',
    match: ['branch', 'branching'],
    simple: 'A separate line of work. Create one for your change so the main branch stays clean while you experiment.',
    example: 'git checkout -b fix/issue-42 creates and switches to a new branch.',
    tip: 'One issue, one branch, one pull request is a healthy habit.',
  },
  issue: {
    term: 'Issue',
    match: ['issue', 'issues'],
    simple: 'A tracked task, bug report, or idea on GitHub. It is a conversation where maintainers describe what needs doing and contributors ask questions.',
    example: '“Add installation steps for Windows” is an issue. Fixing it in code or docs closes it.',
    tip: 'Read the whole thread before starting — someone may have shared useful context or a plan.',
  },
  'good first issue': {
    term: 'Good first issue',
    match: ['good first issue', 'good-first-issue', 'gfi'],
    simple: 'A label maintainers put on issues they think are a good size and clear enough for someone making their first contribution.',
    example: 'You will see a green “good first issue” badge next to the issue title.',
    tip: 'It is a hint, not a guarantee. Still read the thread and ask if anything is unclear.',
  },
  'pull request': {
    term: 'Pull request (PR)',
    match: ['pull request', 'pr', 'prs'],
    simple: 'A request asking the project to review and merge the changes from your branch. It shows exactly what you changed and lets maintainers discuss it with you.',
    example: 'After pushing your branch, GitHub shows a “Compare & pull request” button.',
    tip: 'A PR is a conversation, not an exam. Feedback means people are helping you get it merged.',
  },
  commit: {
    term: 'Commit',
    match: ['commit', 'commits', 'committing'],
    simple: 'A saved snapshot of your changes with a short message explaining why. Commits are the building blocks of a project’s history.',
    example: 'git add README.md then git commit -m "docs: clarify setup steps"',
    tip: 'Stage only the files you mean to include before committing.',
  },
  push: {
    term: 'Push',
    match: ['push', 'pushing', 'pushed'],
    simple: 'Sending your local commits to a remote repository such as your fork on GitHub.',
    example: 'git push -u origin fix/issue-42',
    tip: 'If push is rejected, someone else changed the remote — pull or rebase first.',
  },
  pull: {
    term: 'Pull',
    match: ['pull', 'pulling'],
    simple: 'Fetching changes from a remote and merging them into your current local branch.',
    example: 'git pull upstream main brings the latest main-branch work into your copy.',
    tip: 'Stay on your feature branch when pulling from upstream; merge or rebase main in deliberately.',
  },
  'merge conflict': {
    term: 'Merge conflict',
    match: ['merge conflict', 'conflict', 'conflicts'],
    simple: 'Git found two different edits to the same lines and needs you to choose what the final version should be. It is normal and fixable.',
    example: '<<<<<<< HEAD ... ======= ... >>>>>>> branch-name marks the two versions in the file.',
    tip: 'Edit the file to the version you want, delete the markers, then git add the file and continue.',
  },
  rebase: {
    term: 'Rebase',
    match: ['rebase', 'rebasing'],
    simple: 'Replaying your commits on top of the latest version of another branch so your work looks like it was written just now.',
    example: 'git fetch upstream && git rebase upstream/main',
    tip: 'Only rebase branches you own and have not shared widely without checking with the maintainer.',
  },
  dependency: {
    term: 'Dependency',
    match: ['dependency', 'dependencies', 'package'],
    simple: 'Code written by someone else that the project relies on. Dependencies are listed in a manifest file and installed by a package manager.',
    example: 'React is a dependency in a web app’s package.json.',
    tip: 'Avoid adding a new dependency for a small contribution unless the issue asks for it.',
  },
  'package manager': {
    term: 'Package manager',
    match: ['package manager', 'npm', 'yarn', 'pnpm', 'pip', 'poetry', 'cargo', 'composer', 'bundler'],
    simple: 'A tool that downloads a project’s dependencies and runs its scripts. Each language has favourites: npm/pnpm/yarn for JavaScript, pip/uv/poetry for Python, Cargo for Rust.',
    example: 'npm install reads package.json and fills the node_modules folder.',
    tip: 'Use the one the project already uses — the lockfile in the repo tells you which.',
  },
  'environment variable': {
    term: 'Environment variable',
    match: ['environment variable', 'env file', '.env', 'env var'],
    simple: 'A setting kept outside the code, such as an API key or database address. It lets the same code run in different environments without hard-coding secrets.',
    example: 'A .env file might hold DATABASE_URL=postgres://localhost/app.',
    tip: 'Never commit .env or real secrets. Copy .env.example when one exists.',
  },
  'virtual environment': {
    term: 'Virtual environment',
    match: ['virtual environment', 'venv', 'virtualenv'],
    simple: 'A private folder of Python packages for one project, so installing things here does not affect your other projects.',
    example: 'python -m venv .venv creates one; activate it before installing dependencies.',
    tip: 'If pip says a package is missing, check that the environment is activated first.',
  },
  test: {
    term: 'Test',
    match: ['test', 'tests', 'testing', 'unit test', 'test suite'],
    simple: 'Code that runs your code and checks the result automatically. Tests tell you whether a change broke something and give reviewers confidence.',
    example: 'A test might call add(2, 3) and expect 5.',
    tip: 'Run the existing tests before you change anything so you know the starting point.',
  },
  regression: {
    term: 'Regression',
    match: ['regression', 'regression test'],
    simple: 'A bug that comes back, or a new bug caused by a change. A regression test is written to catch that exact bug next time.',
    example: 'Fix a crash on empty input, then add a test that submits empty input.',
    tip: 'A good regression test fails before your fix and passes after it.',
  },
  lint: {
    term: 'Lint / Linter',
    match: ['lint', 'linter', 'linting'],
    simple: 'A tool that scans code for style problems and likely mistakes without running it.',
    example: 'ESLint for JavaScript, Ruff or Flake8 for Python.',
    tip: 'Run the lint command before pushing if the project has one.',
  },
  ci: {
    term: 'CI (Continuous Integration)',
    match: ['ci', 'continuous integration', 'github actions', 'workflow', 'checks'],
    simple: 'Automated checks that run on GitHub every time you push or open a pull request. They usually install the project and run its tests.',
    example: 'A yellow dot means checks are running; a red cross means one failed — click “Details” to see why.',
    tip: 'Failing CI on a PR is normal. Read the log, fix locally, and push again.',
  },
  'stack trace': {
    term: 'Stack trace',
    match: ['stack trace', 'traceback', 'error message'],
    simple: 'The list of function calls that led to an error, from the most recent call at the top or bottom back to where it started.',
    example: 'File "app.py", line 12, in <module> tells you exactly where Python stopped.',
    tip: 'Read the last line first (it names the error), then find the first line that points at your own code.',
  },
  readme: {
    term: 'README',
    match: ['readme'],
    simple: 'The front-page document of a repository. It usually explains what the project does and how to install, run, and contribute to it.',
    example: 'README.md is rendered automatically on the repository’s GitHub page.',
    tip: 'When you join a project, the README and CONTRIBUTING files are the two best places to start.',
  },
  contributing: {
    term: 'CONTRIBUTING guide',
    match: ['contributing', 'contribution guide', 'contributing.md'],
    simple: 'The project’s rulebook for contributors: how to set up, what style to follow, how to run checks, and how to propose changes.',
    example: 'It often lives at CONTRIBUTING.md or in the .github folder.',
    tip: 'Following it closely makes maintainers’ review much faster.',
  },
  markdown: {
    term: 'Markdown',
    match: ['markdown', '.md'],
    simple: 'A simple way to format plain text. # makes a heading, **stars** make text bold, and [text](url) makes a link.',
    example: '## Installation is a level-two heading; - item is a bullet.',
    tip: 'Preview your Markdown on GitHub or in your editor to catch broken formatting.',
  },
  api: {
    term: 'API',
    match: ['api', 'endpoint', 'rest'],
    simple: 'An agreed way for two pieces of software to talk. One side asks for something at an address (an endpoint), the other answers with data.',
    example: 'GET /api/users/42 returns information about user 42.',
    tip: 'When an issue mentions an endpoint, find the route first, then follow it to the function that does the work.',
  },
  frontend: {
    term: 'Frontend',
    match: ['frontend', 'front-end', 'ui', 'user interface'],
    simple: 'The part of an application people see and interact with in a browser or app — buttons, pages, forms and styles.',
    example: 'React components and CSS files are usually frontend code.',
    tip: 'UI changes should be checked in a browser at different screen sizes, not just in the code.',
  },
  backend: {
    term: 'Backend',
    match: ['backend', 'back-end', 'server-side', 'server'],
    simple: 'The part that runs behind the scenes: handling requests, storing data, and applying rules the user never sees directly.',
    example: 'An Express server that saves a form submission to a database is backend code.',
    tip: 'Trace a request from its route into the function that handles it.',
  },
  framework: {
    term: 'Framework',
    match: ['framework'],
    simple: 'A ready-made structure that gives a project its shape and handles common jobs, so developers fill in the project-specific parts.',
    example: 'React structures user interfaces; Django structures Python web apps; Express structures Node.js servers.',
    tip: 'Follow the patterns already in the repo instead of fighting the framework.',
  },
  library: {
    term: 'Library',
    match: ['library', 'package'],
    simple: 'Reusable code other developers install and call from their own projects. Libraries do a job; your code decides when to use them.',
    example: 'date-fns is a library for formatting and manipulating dates.',
    tip: 'Changes to a library’s public functions can affect many users — keep backwards compatibility in mind.',
  },
  cli: {
    term: 'CLI (Command-Line Interface)',
    match: ['cli', 'command-line', 'command line', 'terminal', 'shell'],
    simple: 'A program you run by typing commands in a terminal instead of clicking buttons.',
    example: 'git, npm and python are all CLIs.',
    tip: 'If a command says “not recognized”, the tool is usually not installed or not on your PATH.',
  },
  dco: {
    term: 'DCO / Sign-off',
    match: ['dco', 'sign-off', 'signoff', 'signed-off-by'],
    simple: 'Some projects ask every commit to carry a “Signed-off-by” line confirming you have the right to submit it.',
    example: 'git commit -s -m "docs: fix typo" adds the sign-off automatically.',
    tip: 'Check CONTRIBUTING for DCO rules before you commit.',
  },
  'draft pr': {
    term: 'Draft pull request',
    match: ['draft pr', 'draft pull request', 'draft'],
    simple: 'A pull request marked “work in progress”. It lets you share early progress and ask questions before it is ready for review.',
    example: 'On GitHub’s PR form, choose “Create draft pull request”.',
    tip: 'Great for getting feedback early if you are unsure about the approach.',
  },
  lockfile: {
    term: 'Lockfile',
    match: ['lockfile', 'package-lock', 'pnpm-lock', 'yarn.lock'],
    simple: 'A file that records the exact versions of dependencies that were installed, so everyone gets the same setup.',
    example: 'package-lock.json for npm, pnpm-lock.yaml for pnpm, yarn.lock for Yarn.',
    tip: 'Do not delete it or switch package managers for a small contribution.',
  },
  build: {
    term: 'Build',
    match: ['build', 'building', 'compile'],
    simple: 'Turning source code into the files that actually run or ship — for example bundling a web app or compiling Rust.',
    example: 'npm run build creates a dist/ folder ready to deploy.',
    tip: 'A failing build often names the file and line to look at. Fix the first error before the others.',
  },
  'code review': {
    term: 'Code review',
    match: ['code review', 'review', 'reviewer', 'feedback'],
    simple: 'Maintainers read your pull request, ask questions or suggest tweaks, and eventually approve and merge it.',
    example: '“Could you add a test for the empty case?” is a normal review comment.',
    tip: 'Reply to every comment, even briefly, and mark conversations resolved once addressed.',
  },
};

const AREA_CONCEPTS = {
  docs: ['issue', 'markdown', 'readme', 'pull request', 'commit', 'branch'],
  tests: ['issue', 'test', 'regression', 'ci', 'commit', 'pull request'],
  bug: ['issue', 'stack trace', 'regression', 'test', 'branch', 'pull request'],
  frontend: ['issue', 'frontend', 'test', 'ci', 'branch', 'pull request'],
  backend: ['issue', 'backend', 'api', 'test', 'ci', 'pull request'],
  ci: ['issue', 'ci', 'test', 'lint', 'commit', 'pull request'],
  general: ['issue', 'branch', 'commit', 'test', 'ci', 'pull request'],
};

const STACK_CONCEPTS = {
  JavaScript: ['dependency', 'package manager', 'lockfile'],
  TypeScript: ['dependency', 'package manager'],
  Python: ['virtual environment', 'dependency', 'package manager'],
  Rust: ['build', 'dependency'],
  Go: ['build', 'test'],
  Ruby: ['dependency', 'package manager'],
  PHP: ['dependency', 'package manager'],
  Java: ['build', 'dependency'],
};

export function conceptsForTask(area, stack = []) {
  const keys = [...(AREA_CONCEPTS[area] || AREA_CONCEPTS.general)];
  for (const tech of stack) {
    for (const key of STACK_CONCEPTS[tech] || []) {
      if (!keys.includes(key)) keys.push(key);
    }
  }
  const seen = new Set();
  return keys
    .filter((key) => GLOSSARY[key] && !seen.has(key) && seen.add(key))
    .slice(0, 8)
    .map((key) => ({ key, ...GLOSSARY[key] }));
}

export function findGlossaryTerms(text) {
  const lower = String(text || '').toLowerCase();
  const hits = [];
  for (const [key, entry] of Object.entries(GLOSSARY)) {
    for (const alias of entry.match) {
      const escaped = alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const pattern = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, 'i');
      if (pattern.test(lower)) {
        hits.push({ key, ...entry, alias });
        break;
      }
    }
  }
  // Prefer longer, more specific matches first (e.g. "pull request" before "test").
  return hits.sort((a, b) => b.alias.length - a.alias.length);
}
