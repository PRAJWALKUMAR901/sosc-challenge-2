import { findGlossaryTerms } from './glossary.js';

const STAGE_LABELS = {
  understand: 'Understand the repo',
  task: 'Pick your task',
  setup: 'Set up your workshop',
  build: 'Make the change',
  test: 'Test & debug',
  ship: 'Commit & push',
  review: 'Review & submit',
};

const QUICK_PROMPTS = {
  understand: [
    'Explain this repo like I’m completely new',
    'What do these folders do?',
    'Which file should I read first?',
  ],
  task: [
    'Why was this task picked for me?',
    'What is this issue really asking?',
    'What does “good first issue” mean?',
  ],
  setup: [
    'Walk me through the setup commands',
    'What is a fork vs a clone?',
    'I got an error during setup',
  ],
  build: [
    'Give me a hint, not the code',
    'What files should I open first?',
    'What does “done” look like?',
  ],
  test: [
    'How do I test my change?',
    'I got an error — help me debug',
    'What is a failing test telling me?',
  ],
  ship: [
    'What should my commit message say?',
    'How do I push my branch?',
    'What is origin vs upstream?',
  ],
  review: [
    'Review my PR description',
    'What do maintainers look for?',
    'How do I link the issue in my PR?',
  ],
};

const AREA_BRANCH_HINTS = {
  docs: 'For a docs change, try a small edit first, then preview the rendered Markdown.',
  tests: 'For a test task, write one failing test first, then make it pass with the smallest change.',
  bug: 'For a bug fix, reproduce it first and let the error guide you to the exact line.',
  frontend: 'For a UI change, find the closest existing component and reuse its patterns.',
  backend: 'For a backend change, trace the request from its route to the function that handles it.',
  ci: 'For a tooling change, change only the step the issue names and watch CI on your PR.',
  general: 'Read the issue twice, then look for the nearest existing example of a similar change in the repo.',
};

export function quickPromptsForStage(stage) {
  return QUICK_PROMPTS[stage] || QUICK_PROMPTS.understand;
}

function resolveContext(analysis, taskId, stage, githubUser) {
  const tasks = analysis?.tasks || [];
  const task = tasks.find((t) => t.id === taskId) || tasks.find((t) => t.recommended) || tasks[0] || null;
  const setup = analysis?.setup || {};
  const repo = analysis?.repo || {};
  const username = String(githubUser || '').trim() || '<your-username>';
  const branch = task?.branchName || analysis?.git?.suggestedBranch || 'firstpatch/first-contribution';
  const jsPm = setup.packageManager === 'pnpm' || setup.packageManager === 'yarn' || setup.packageManager === 'bun' ? setup.packageManager : 'npm';
  const installCmd = setup.install?.length
    ? (setup.install.find((s) => s.command && /install|sync|build|download|bundle/i.test(s.command) && !/venv|activate/i.test(s.command))?.command || setup.install[setup.install.length - 1].command)
    : `${jsPm} install`;
  const cloneUrl = `https://github.com/${username}/${repo.name || 'repo'}.git`;
  return {
    analysis,
    setup,
    repo,
    task,
    stage: STAGE_LABELS[stage] ? stage : 'understand',
    username,
    branch,
    cloneUrl,
    installCmd,
    testCmd: setup.test?.command || null,
    runCmd: setup.run?.command || null,
    lintCmd: setup.lint?.command || null,
    commitMsg: task?.commitMessage || 'docs: make a small first contribution',
    compareUrl: `${repo.url || ''}/compare/${repo.defaultBranch || 'main'}...${githubUser ? encodeURIComponent(githubUser) + ':' : ''}${branch}?expand=1`,
  };
}

/* ------------------------------------------------------------------ */
/* Error decoder                                                       */
/* ------------------------------------------------------------------ */

function debugResult(title, what, causes, checks, hint) {
  return { matched: true, title, what, causes, checks, hint };
}

export function diagnoseError(rawError, ctx) {
  const text = String(rawError || '');
  const lower = text.toLowerCase();
  const code = (value) => `\`${value}\``;
  const install = code(ctx.installCmd || 'the install command from your setup guide');
  const test = ctx.testCmd ? code(ctx.testCmd) : 'the test command from your setup guide';
  const run = ctx.runCmd ? code(ctx.runCmd) : null;
  const has = (...tokens) => tokens.some((token) => lower.includes(token));

  // Windows / PowerShell script execution policy (before the generic "not recognized").
  if (/running scripts is disabled|psssecurityexception|unauthorizedaccess.*(npm|npx|pnpm|yarn)|cannot be loaded because running scripts is disabled/i.test(text)) {
    return debugResult(
      'PowerShell is blocking script files like npm',
      'Windows blocked a `.ps1` script because of its execution policy. Your Node install is fine — PowerShell is just being cautious about running scripts.',
      ['The terminal is PowerShell with a restrictive execution policy.', 'You may have typed `npm` instead of `npm.cmd`.'],
      ['For this terminal only, run `Set-ExecutionPolicy -Scope Process Bypass`, then retry your command.', 'Or simply call `npm.cmd install` / `npm.cmd test` instead of `npm install` / `npm test`.', 'Avoid changing the machine-wide policy unless you understand the security trade-off.'],
      '“Scope Process” lasts only until you close that terminal window — it is the safe way to unblock yourself.',
    );
  }

  if (/eaddrinuse|address already in use|port \d+.*(in use|already)/i.test(text)) {
    return debugResult(
      'Something is already using the port your app wants',
      'A previous dev server (or another app) is still listening on the same port, so the new one cannot start.',
      ['An earlier terminal is still running the app.', 'Another program on your computer uses the same port.'],
      ['Go to the other terminal and press Ctrl+C to stop the old server.', `Or start this app on a different port using the project’s env/config (look for PORT in README or .env.example).`, `Then start it again${run ? ` with ${run}` : ''}.`],
      'When in doubt, close every terminal running the app, open one fresh terminal, and start it again.',
    );
  }

  if (/module not found|err_module_not_found|cannot find module|can't resolve ['"]/i.test(text)) {
    return debugResult(
      'A module or file cannot be found',
      'The code asked for a package or local file that the tool could not locate. In JavaScript projects this usually means dependencies are missing or an import path is wrong.',
      ['Dependencies were not installed in this checkout.', 'The command is running from a subfolder instead of the project root.', 'An `import`/`require` path has a typo or uses the wrong capitalization.'],
      [`Make sure you are in the project root and run ${install}.`, 'If the missing thing starts with `.` or `/`, it is a local file: check its spelling, extension, and that you saved it.', 'If it is a package name, check it is listed in the manifest and that `node_modules` exists after installing. On CI, file paths are case-sensitive even if Windows is not.'],
      'Read the first stack-trace line that points to a file you edited — that import is usually the culprit.',
    );
  }

  if (/modulenotfounderror|no module named/i.test(text)) {
    return debugResult(
      'Python cannot find a package',
      'Python is running without access to a dependency (or without your project package installed). Nine times out of ten the virtual environment is not active or the package was installed into a different Python.',
      ['The virtual environment is not activated in this terminal.', 'Dependencies were installed with a different Python/pip than the one running the code.', 'The package is only listed in dev dependencies and was not installed.'],
      ['Check which Python is active: `python --version` (or `python3 --version`), then activate `.venv` as shown in Setup.', `Install dependencies in that activated environment with ${install}.`, 'Prefer `python -m pytest` over plain `pytest` so the test runner uses the same interpreter.'],
      'If the missing name is one of your own modules, check that you are running the command from the repository root.',
    );
  }

  if (/permission denied \(publickey\)|support for password authentication was removed|authentication failed|could not read username|terminal prompts disabled|http basic: access denied|403 forbidden.*github|bad credentials/i.test(text)) {
    return debugResult(
      'GitHub could not verify who you are',
      'GitHub needs proof that you are you before accepting a push. Passwords are no longer accepted for Git operations.',
      ['No credentials are stored on this computer.', 'You authenticated with an expired token, or a token without the right scope.', 'The remote URL points somewhere you do not have write access (for example the original repo instead of your fork).'],
      ['Run `git remote -v`: `origin` should point to **your fork** (`github.com/<you>/...`), not the original project.', 'The easiest fix is GitHub CLI: `gh auth login`, then choose GitHub.com → HTTPS → authenticate in browser.', 'Without gh, create a personal access token (classic) with `repo` scope and use it as the password when Git asks. Never paste a token into a file or chat.'],
      'If `origin` points to the original repository, rename it to `upstream` and add your fork as `origin` — you cannot push to someone else’s repo.',
    );
  }

  if (/updates were rejected|rejected.*fetch first|non-fast-forward|failed to push some refs|tip: updates were rejected/i.test(text)) {
    return debugResult(
      'Your push was rejected because the remote has newer commits',
      'Your fork’s branch contains work that your local branch does not have yet, so Git blocked the push instead of overwriting it.',
      ['You edited files or committed directly on GitHub (or from another machine).', 'You pushed earlier from a different clone.', 'You are pushing to `main` instead of your feature branch.'],
      ['Check your branch: `git status` and `git branch --show-current`. You should be on your feature branch.', 'Bring in the remote changes: `git pull --rebase origin ' + ctx.branch + '`. Resolve any conflicts your editor shows.', 'Push again with `git push -u origin ' + ctx.branch + '`. Never use `--force` here — it can erase work.'],
      'If you accidentally committed on `main`, create a branch now with `git checkout -b ' + ctx.branch + '`, then reset `main` to match the remote.',
    );
  }

  if (/merge conflict|automatic merge failed|fix conflicts|conflict \(content\)|both modified/i.test(text)) {
    return debugResult(
      'Git found a merge conflict',
      'Two versions of the same lines exist and Git needs a human to choose the final wording. This is normal, not a sign you broke something.',
      ['Your branch and the branch you are merging both edited the same lines.', 'A rebase or pull is paused halfway through.'],
      ['Run `git status` to see the conflicted files under “Unmerged paths”.', 'Open each file: keep the version you want and delete the `<<<<<<<`, `=======`, `>>>>>>>` markers.', 'Run `git add <file>` for each fixed file, then `git rebase --continue` (or `git commit` if you were merging).'],
      'If it feels messy, `git rebase --abort` (or `git merge --abort`) puts you back to where you started so you can ask for help cleanly.',
    );
  }

  if (/fatal: not a git repository/i.test(text)) {
    return debugResult(
      'You are not inside the cloned repository',
      'Git commands only work inside a folder that contains a `.git` directory. Your terminal is probably one level above or below the project.',
      ['You have not cloned the repository yet.', 'You are in your home folder, Desktop, or a parent folder.', 'The download was a ZIP instead of a clone.'],
      [`List the folder contents with \`ls\` (macOS/Linux) or \`dir\` (Windows) and look for the project folder.`, `Move into it with \`cd ${ctx.repo.name || 'repo'}\`.`, 'If there is no project folder yet, go back to Setup and run the `git clone` step.'],
      'Your prompt or `pwd` should end in the repository folder name before any Git command will work.',
    );
  }

  if (/enoent|no such file or directory|can't open file|cannot find the path/i.test(text)) {
    return debugResult(
      'A file or folder in the command does not exist',
      'The command pointed at a path that is not there from your current folder.',
      ['You are in the wrong directory.', 'The file name or extension has a typo, or the file has not been created/saved yet.', 'The file is in a subfolder, so the path needs to include that folder.'],
      ['Run `ls` (macOS/Linux) or `dir` (Windows) to see what is actually in the current folder.', 'Check spelling and case in the path from the error message; on Windows use backslashes or quotes around paths with spaces.', 'If the command names a script, confirm it exists in the manifest or README.'],
      '`cd` into the folder the README calls the project root; most commands in this guide assume you are there.',
    );
  }

  if (/eacces|eperm|operation not permitted|permission denied/i.test(text) && !/publickey/i.test(text)) {
    return debugResult(
      'The system denied permission to read or change a file',
      'A file or folder is locked, owned by another user, or in a protected location.',
      ['The project sits in a protected folder (like `C:\\Program Files` or a system directory).', 'Another process is using the file, or antivirus/OneDrive is syncing it.', 'Files were created by an administrator or another user.'],
      ['Move the project to your normal home/Documents folder and try again.', 'Close the dev server, editor terminals, and any running node/python process, then retry.', 'On Windows, avoid running `sudo`; instead run your terminal as your normal user. On macOS/Linux, never use `sudo npm install` — it creates root-owned files.'],
      'If OneDrive is syncing the folder, pause sync while running installs and tests to rule out file locks.',
    );
  }

  if (/command not found|is not recognized as an internal or external command|not recognized as the name of a cmdlet|: not found/i.test(text)) {
    const tool = (text.match(/(?:^|\s)([a-zA-Z0-9_.-]+):\s*(?:command )?not found/i) || text.match(/([a-zA-Z0-9_.-]+) (?:is not recognized|: not found)/i) || [])[1] || 'the command';
    return debugResult(
      `The terminal cannot find “${tool}”`,
      'Either the tool is not installed, or its folder is not on your PATH, or you need to activate an environment first.',
      ['The runtime/tool is not installed yet (check the prerequisites in Setup).', 'The terminal was opened before installing it — restart the terminal so PATH refreshes.', 'For Python tools, the virtual environment is not activated.'],
      ['Run the version check for the missing tool (for example `node -v`, `python --version`, or `git --version`).', `Check Setup’s prerequisites: ${(ctx.setup.prerequisites || []).map((p) => p.name).join(', ') || 'Git and the project runtime'}.`, 'If it is installed but still missing, close and reopen your terminal (or VS Code) and try again.'],
      '“not recognized” is a PATH problem, not a bug in the project — don’t edit project files to fix it.',
    );
  }

  if (/syntaxerror|unexpected token|unexpected identifier|parsing error|indentationerror|taberror|invalid syntax/i.test(text)) {
    return debugResult(
      'There is a syntax error in a file you edited',
      'The language could not parse the code — something like a missing bracket, quote, comma, or indentation is out of place.',
      ['A bracket, parenthesis, or quote was not closed.', 'A comma is missing between items in an object, list, or import.', 'Python indentation is inconsistent (mixed tabs/spaces), or JavaScript used a reserved word as a name.'],
      ['Open the file and line named in the error; the real mistake is often on that line or the line just above it.', 'Check the nearest bracket pair, quote, and comma around the highlighted spot.', 'Run the project’s build or lint command for a second opinion — it often pinpoints the exact character.'],
      'Undo your last small edit (Ctrl+Z) and re-apply it in smaller pieces to see which change introduced the error.',
    );
  }

  if (/cannot read propert|cannot read properties of undefined|cannot destructure|undefined is not an object|null is not an object|typeerror.*undefined|typeerror.*null/i.test(text)) {
    return debugResult(
      'Code tried to use a value that is undefined or null',
      'Something you expected to be an object or array was empty at the moment the code used it.',
      ['Data from an API, props, or a file is missing a field, or arrives later than expected.', 'An array lookup returned nothing, or a state variable was not initialised.', 'The shape of the data changed and a property name is now different.'],
      ['Find the file and line from the stack trace, then log the value just before it is used (for example `console.log(value)` or print in Python).', 'Confirm the exact property name and check for optional chaining / a default value where missing data is legitimate.', 'Trace where the value should come from: props, API response, state, or config. Fix the source rather than only hiding the symptom.'],
      'Add a temporary guard and log, rerun, and read the actual value — guessing the data shape wastes time.',
    );
  }

  if (/referenceerror|nameerror|is not defined/i.test(text)) {
    return debugResult(
      'The code used a name that has not been defined',
      'A variable, function, or import is misspelled or not available in that scope.',
      ['A typo in the name, or different capitalization than where it was declared.', 'A missing `import`, or an import that was removed/renamed.', 'The variable is declared inside another function or block and used outside it.'],
      ['Compare the exact name in the error with how it is declared — spelling and capitalization must match.', 'Check the top of the file for a missing import or declaration.', 'In Python, check for `self.` on instance attributes inside classes.'],
      'Search the project for the name (Ctrl+Shift+F in your editor) to find where it is actually defined.',
    );
  }

  if (/ts\d{4}|type .* is not assignable|property .* does not exist on type|cannot find module .* type declarations|implicitly has an .* type/i.test(text)) {
    return debugResult(
      'TypeScript’s type checker is unhappy',
      'The code works differently from the types you or the project declared. This is a guide, not a runtime crash — fix the types instead of silencing them.',
      ['A value can be `undefined`/`null` but the type says it cannot.', 'A prop, argument, or return value has the wrong shape.', 'A package lacks type declarations, or an import is wrong.'],
      ['Open the file and line from the first TS error and hover the value in your editor to see its inferred type.', 'Make the narrowest fix: handle the missing case, correct the property name, or update the type declaration where it is defined.', 'Run the typecheck command (`npx tsc --noEmit` or the project’s typecheck script) to check you did not add new errors.'],
      'Fix the first error first; later TypeScript errors are often consequences of the first one. Avoid `any` or `@ts-ignore` unless the project already uses them deliberately.',
    );
  }

  if (/assertionerror|assertion failed|expected .* (to|received)|expected:.*received:|tests?:.*failed|failed.*tests?|✕|×|fail\s+.*\.(test|spec)\.|^not ok \d+/im.test(text)) {
    return debugResult(
      'A test is failing because the actual result differs from the expected result',
      'This is useful feedback: the test describes what should happen, and your code is currently producing something else. Read the expected vs actual values first.',
      ['The assertion is showing the real difference — check order, type, spacing, or a missing field.', 'Your change behaves correctly but an older test encoded the old behaviour, or vice versa.', 'The test needs setup (fixture, mock, env var) that is missing.'],
      ['Find the first failing test name and read its “expected” and “received” values side by side.', 'Open that test file and follow its arrange → act → assert steps. Temporarily log the actual value before the assertion.', 'Run only that test file while debugging, then run the whole suite again. Do not change the assertion unless the old expectation is genuinely wrong.'],
      'Ask: is my code wrong, or is my test setup wrong? The error message usually tells you which side is unexpected.',
    );
  }

  if (/cors|access-control-allow-origin|blocked by cors policy/i.test(text)) {
    return debugResult(
      'The browser blocked a request because of CORS',
      'Your frontend (one address/port) asked a backend on a different address/port for data, and the backend did not say that origin is allowed.',
      ['The frontend is calling the backend directly instead of through the dev proxy or configured base URL.', 'The backend’s allowed-origins list does not include your local frontend address.', 'The backend crashed or returned an error, so it never sent CORS headers.'],
      ['Check the Network tab in browser dev tools: did the request reach the server, and what status came back?', 'Look for a dev proxy in the frontend config or an API base URL variable in `.env` — use the project’s intended pattern.', 'If the backend has an allowed-origins setting, add your local frontend URL (and never `*` with credentials in production).'],
      'A CORS message often hides a simpler failure on the server. Check the server terminal for an error at the same timestamp.',
    );
  }

  if (/environment variable|env var|missing .*api.?key|api key.*(missing|not set|undefined)|database_url.*(not|undefined)|supabase_url.*(not|undefined)|cannot read.*\.env|undefined.*process\.env/i.test(text)) {
    return debugResult(
      'A required environment variable is missing',
      'The app expected a setting (like an API key or database URL) that is not present in your local environment.',
      ['There is no `.env` file yet, or it is in the wrong folder.', 'The variable name in `.env` does not match the one the code reads.', 'The dev server was started before you added the variable.'],
      ['Look for `.env.example` in the project and copy it to `.env`, then fill in local values.', 'Check spelling exactly — variable names are case-sensitive. Restart the dev server after editing `.env`.', 'Never commit `.env`. If a real secret was committed, tell the maintainer so it can be rotated.'],
      'For a first contribution you usually do not need real third-party keys — test doubles or a local database often work. Ask the maintainer what is minimal.',
    );
  }

  if (/err_pnpm_outdated_lockfile|npm ci can only install|lockfile.*out of date|package-lock.*out of sync|yarn.lock.*out of date/i.test(text)) {
    return debugResult(
      'The lockfile and manifest disagree',
      'The project’s exact dependency versions do not match `package.json`, so the package manager refused to install.',
      ['You (or a tool) changed dependencies without updating the lockfile.', 'You are using a different package manager than the project uses.', 'The lockfile is from a newer commit than the manifest, or vice versa.'],
      ['Check which lockfile exists (`pnpm-lock.yaml`, `yarn.lock`, `package-lock.json`) and use only that package manager.', 'If you did not mean to change dependencies, restore the manifest and lockfile: `git checkout -- package.json` and the lockfile, then install again.', 'If you are on the correct branch and the repo itself is out of sync, mention it on the issue before regenerating the lockfile.'],
      'Do not hand-edit the lockfile or delete it to make the error go away — that creates a much harder problem for reviewers.',
    );
  }

  if (/out of memory|heap out of memory|enomem|killed.*memory/i.test(text)) {
    return debugResult(
      'The process ran out of memory',
      'A build, install, or test needed more memory than Node or the system made available.',
      ['Too many other heavy apps or dev servers are running.', 'The project’s default Node heap limit is too low for its build.', 'A watch process or test is stuck in a loop.'],
      ['Close other terminals, dev servers, and heavy apps, then retry.', 'For Node, retry with a larger heap: `NODE_OPTIONS=--max-old-space-size=4096` before your command (PowerShell: `$env:NODE_OPTIONS="--max-old-space-size=4096"` on its own line first).', 'If it happens on a tiny change, undo the change and see if the build passes — your edit may have created an infinite loop.'],
      'Only raise memory after confirming the change itself is not causing runaway recursion or a loop.',
    );
  }

  if (/husky|pre-commit hook|lint-staged|prettier.*failed|eslint.*error/i.test(text)) {
    return debugResult(
      'A pre-commit hook or linter rejected your commit',
      'A project tool checked your files before the commit was created and found style or lint problems.',
      ['Lint or formatting issues in the changed files.', 'A generated or unrelated file was staged.', 'The tool config expects files to be formatted by the project’s formatter.'],
      ['Scroll up in the output to the first rule/error with a file and line number.', `Run the project’s lint command${ctx.lintCmd ? ` (${code(ctx.lintCmd)})` : ''} and fix the errors it lists.`, 'Rerun formatter/lint, stage the fixed files, then commit again. Avoid `--no-verify` — maintainers will see the same errors in CI.'],
      'Fix the first lint error first; many later warnings disappear with it.',
    );
  }

  if (/econnrefused|enotfound|could not resolve host|etimedout|network request failed|getaddrinfo|socket hang up/i.test(text)) {
    return debugResult(
      'Something could not connect to another service',
      'The code or package manager tried to reach an address and either the service was not running or the network could not find it.',
      ['The local backend/database the app needs is not running.', 'A wrong host or port in `.env` or a config file.', 'VPN, proxy, firewall, or a temporary network hiccup blocking the request.'],
      ['What address and port does the error mention? Check the service is running at that address (open it in a browser or check its terminal).', 'Compare the URL with `.env.example` and the setup guide — localhost ports differ between projects.', 'Retry once; if it persists, try without VPN or check your network/proxy settings.'],
      'For local development, “connection refused” almost always means “that other server is not running yet”.',
    );
  }

  if (/rate limit|api rate limit|secondary rate limit|http 429|too many requests/i.test(text)) {
    return debugResult(
      'A service is rate-limiting your requests',
      'Too many requests were sent in a short time, so the service temporarily paused your access.',
      ['GitHub’s unauthenticated API limit (60 requests/hour) was reached.', 'A loop or test is retrying requests rapidly.', 'A local model/API provider has a quota limit.'],
      ['Wait for the reset time shown in the message or headers, then retry.', 'For GitHub, authenticate requests or add a `GITHUB_TOKEN` to `.env` to raise the limit.', 'In tests, mock the network call instead of hitting the real service repeatedly.'],
      'For FirstPatch specifically: wait for the reset or explore the demo repo, and add a GitHub token if you are analysing several repositories.',
    );
  }

  if (/build failed|failed to compile|compilation failed|compiled with \d+ errors?|webpack.*error|vite.*error/i.test(text)) {
    return debugResult(
      'The build failed, usually because one file has an error',
      'Bundlers report many errors at once, but there is normally one first cause (an import, syntax, or type error) hiding behind the noise.',
      ['A syntax error or missing import in a file you edited.', 'A component or asset path that does not exist.', 'A missing dependency or an environment variable the build expects.'],
      ['Find the first error block in the output — the ones after it are often cascading.', 'Open the file and line it names and check the import, syntax, and closing brackets around it.', 'Undo your last edit to see whether the build passes; if it does, re-apply the change in smaller steps.'],
      'Fix one error, rerun the build, and repeat. Do not try to fix all reported errors at once.',
    );
  }

  if (/non-zero exit code|exit code [1-9]|exited with code [1-9]|process completed with exit code/i.test(text) && !/assertion|failed/i.test(text)) {
    return debugResult(
      'A command finished with an error exit code',
      'The tool ran to completion but reported failure. The exit-code line is the summary; the actual reason is earlier in the output.',
      ['Scroll up above the exit code: the first red line or “Error” is the real cause.', 'A test, lint, or build step failed.', 'A config or environment variable is missing.'],
      ['Copy everything from the first line that starts with `Error`, `error`, or `FAIL` — not just the last line.', 'Paste that first error here and I can narrow it down.', 'Rerun the exact failing command locally so you can see the full output.'],
      'The last line tells you *that* it failed; the first error line tells you *why*.',
    );
  }

  if (/error|failed|failing|exception|traceback|crash|doesn'?t work|not working|broken|stuck/i.test(text)) {
    return debugResult(
      'I need a little more of the error text to be precise',
      'I can see something is failing, but the message itself is the clue that points to the cause.',
      ['The real error is a few lines above the last line of output.', 'The failure may come from a different command than the one you think ran.'],
      ['Copy the first 10–15 lines that mention an error, including the file names and line numbers.', 'Include the exact command you ran and what you expected to happen.', 'Paste it all here — you can remove personal paths or secrets first.'],
      'A useful format is: “I ran <command>, expected <X>, got <error>” — that alone often makes the cause obvious.',
    );
  }

  return {
    matched: false,
    title: 'Let’s narrow down the error together',
    what: 'I can help you decode it, but I need the actual message. The exact wording usually names the file, line, or missing piece.',
    causes: ['The terminal output contains the clue a few lines above where it stopped.', 'The failing command and your expected result tell me which path to check.'],
    checks: ['Paste the first 10–15 lines of the error here (remove personal paths if you like).', 'Tell me the command you ran and what you expected instead.', 'If it is a test failure, include the test name and the “expected vs received” lines.'],
    hint: 'Copy from the first line that looks like an error, not just the final line. Many error messages are more helpful at the top.',
  };
}

export function formatDebugReply(result, ctx) {
  const lines = [
    `**${result.title}**`,
    '',
    result.what,
    '',
    '**Most likely causes**',
    ...result.causes.map((cause) => `- ${cause}`),
    '',
    '**Try this first**',
    ...result.checks.map((check, index) => `${index + 1}. ${check}`),
    '',
    `**Hint:** ${result.hint}`,
  ];
  if (result.matched) {
    lines.push('', `If none of that fits, paste the next few lines of the error and tell me what you already tried.`);
  }
  return { reply: lines.join('\n'), intent: 'debug', suggestions: ['I tried that and still get the error', 'Explain what this error message means', 'What should I do next?'] };
}

/* ------------------------------------------------------------------ */
/* Intent replies                                                      */
/* ------------------------------------------------------------------ */

function nextStepReply(ctx) {
  const { stage, task, setup, repo, username, branch, cloneUrl, installCmd, testCmd, runCmd, commitMsg } = ctx;
  const code = (value) => `\`${value}\``;
  const file0 = task?.guidance?.relevantFiles?.[0]?.path || 'README.md';

  if (stage === 'understand') {
    return [
      `You’re on **Understand the repo** — the goal is to say what ${repo.name} does in one sentence.`,
      '',
      `1. Read the plain-English summary and the folder map on this page.`,
      `2. Skim \`${repo.name}\`’s README or the ${analysisKeyFile(ctx, 'docs')} file key on GitHub (the “Open on GitHub” button is in the top bar).`,
      `3. When the project makes sense, tick the three boxes here and move to **Pick your task**.`,
      '',
      'Want a shortcut? Ask me: “Explain this repo like I’m completely new.”',
    ].join('\n');
  }

  if (stage === 'task') {
    if (!task) {
      return 'Open the **Pick your task** stage and choose the task that feels most approachable. The top one is ranked for newcomers, but you are allowed to pick another.';
    }
    if (task.source === 'starter') {
      return [
        'You’re on **Pick your task**. Right now this is a starter idea, not an existing issue — so float it with the maintainers first.',
        '',
        `1. Open the repo’s issue page and check nobody already proposed the same thing.`,
        `2. Start a new issue (or comment on an existing one) with your proposal. The **Claim comment** box on this page has a draft you can edit.`,
        '3. If a maintainer gives a thumbs-up, choose this task and move to **Set up your workshop**. No reply yet? Pick a real open issue or come back later — silence is not a no, but don’t write a big change before someone answers.',
      ].join('\n');
    }
    return [
      `You’re on **Pick your task**: **${task.title}**${task.issueNumber ? ` (#${task.issueNumber})` : ''}.`,
      '',
      '1. Open the issue on GitHub and read the **whole thread**, including comments — someone may have shared a plan or asked a question.',
      '2. If nobody is already on it, leave a short comment saying you’d like to work on it. The **Claim comment** box has a friendly draft you can copy.',
      '3. Read “What this issue is really asking” on this page, then choose the task and head to **Set up your workshop**.',
      '',
      'Not sure it is still available? Ask: “Could you confirm this is still open for a newcomer?” rather than starting silently.',
    ].join('\n');
  }

  if (stage === 'setup') {
    const lines = ['You’re on **Set up your workshop**. Do these in order and stop as soon as one command errors:'];
    let step = 1;
    lines.push(`${step++}. **Fork** the repo on GitHub (button on this page).`, `${step++}. **Clone your fork and enter it:**`, '', '```bash', `git clone ${cloneUrl}`, `cd ${repo.name}`, '```', '');
    if (setup.needsInstall === false) {
      lines.push(`${step++}. **No install needed** — this is a docs-first project. Open README.md or the nearest guide and you are ready.`);
    } else {
      const installLines = setup.install?.length
        ? setup.install.map((s) => s.command ? s.command : `# ${s.note || 'see README'}`).join('\n')
        : installCmd;
      lines.push(`${step++}. **Install dependencies** (if this is Python, activate the venv first — the exact commands are on the page):`, '', '```bash', installLines, '```', '');
      if (runCmd) lines.push(`${step++}. **Start the app** to check it runs: ${code(runCmd)}.`);
    }
    lines.push(`${step++}. **Run the tests before changing anything:** ${testCmd ? code(testCmd) : 'no test command was detected, so check CONTRIBUTING or the README for how maintainers verify changes.'}`);
    lines.push('', `I’ve put your GitHub username into the commands, so the clone line is ready to copy. When the checks run, move to **Make the change**.`);
    return lines.join('\n');
  }

  if (stage === 'build') {
    if (!task) return 'Pick a task first, then come back here and I’ll point you to the right files.';
    return [
      `You’re on **Make the change**: **${task.title}**.`,
      '',
      `1. Re-read the issue and the “What it’s really asking” card.`,
      `2. Open the relevant files — start with ${code(file0)}. Read the surrounding code before editing.`,
      '3. Reveal **Hint 1** on the page and try it. Only ask for the next hint after you have tried the first one for a few minutes.',
      '4. Make the smallest change that could possibly satisfy the issue. One concern per change.',
      '',
      `When the change is saved, run ${testCmd ? code(testCmd) : 'the checks described in CONTRIBUTING'} and move to **Test & debug**. I won’t hand you the full code, but I’ll help you get unstuck.`,
    ].join('\n');
  }

  if (stage === 'test') {
    return [
      'You’re on **Test & debug**. The goal is evidence that your change works and nothing else broke.',
      '',
      `1. Run ${testCmd ? code(testCmd) : 'whatever test or lint command CONTRIBUTING lists (if there is none, say so in the PR)'} from the repository root.`,
      '2. If it fails, paste the **first 10–15 lines** of the error into the debug box here (or into our chat). I’ll help you read it — I won’t just hand over a fix.',
      '3. Do the manual check for your task area listed on this page.',
      '4. Run `git diff --stat` and `git diff --check` to catch stray files and whitespace mistakes.',
      '',
      'When the checks pass and the diff only contains what you meant to change, move to **Commit & push**.',
    ].join('\n');
  }

  if (stage === 'ship') {
    return [
      'You’re on **Commit & push**. First make sure you are on your own branch, not `main`.',
      '',
      '```bash',
      `git checkout -b ${branch}`,
      'git status',
      'git add <the files you changed>',
      `git commit -m "${commitMsg.replace(/"/g, '\\"')}"`,
      `git push -u origin ${branch}`,
      '```',
      '',
      '`git checkout -b` is only needed once — if you already created the branch, skip it. Check `git status` before committing so no `.env`, logs, or unrelated files sneak in.',
      '',
      'When the push succeeds, move to **Review & submit**.',
    ].join('\n');
  }

  // review
  return [
    'You’re on the last stage: **Review & submit**. The pull request is the part reviewers actually see, so make it easy to say yes.',
    '',
    '1. Check the **PR title** and **description** on this page. Replace the bracketed placeholders with what you actually changed and how you tested it.',
    '2. Fill in the self-review checkboxes, then click **Run pre-flight review** and fix anything marked “Needs work”.',
    '3. Copy the description, click **Open pull request on GitHub**, paste it in, and submit.',
    '',
    task?.issueNumber ? `Make sure the description includes \`Closes #${task.issueNumber}\` so GitHub links and closes the issue automatically.` : 'Since this started as a starter idea, link the issue or discussion where a maintainer approved it, if one exists.',
    '',
    'After submitting, watch the checks and reply to review comments — a PR with feedback is progress, not failure.',
  ].join('\n');
}

function analysisKeyFile(ctx, category) {
  return ctx.analysis?.keyFiles?.find((file) => file.category === category)?.path || 'README.md';
}

const FILE_STEM_STOPWORDS = new Set(['index', 'main', 'app', 'lib', 'src', 'test', 'tests', 'docs']);

const FILE_ACTION_ADVICE = {
  edit: 'This is most likely where your change goes. Read the whole file (or the section named in the issue) before editing, then keep your diff small.',
  read: 'Read it first for context. You probably will not edit it — it shows how the project expects things to be done.',
  reference: 'Keep it handy. Open it when you need a command, a rule, or a check to run.',
};

function fileMentionTerms(path) {
  const lower = String(path || '').toLowerCase();
  const segments = lower.split('/').filter(Boolean);
  const base = segments[segments.length - 1] || lower;
  const terms = new Set([lower, base]);
  const stem = base.replace(/\.[a-z0-9]+$/, '');
  if (stem.length >= 4 && !FILE_STEM_STOPWORDS.has(stem)) terms.add(stem);
  return [...terms].filter(Boolean);
}

function textMentionsTerm(lowerText, term) {
  if (!term) return false;
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9_./-])${escaped}([^a-z0-9_./-]|$)`).test(lowerText);
}

function findMentionedFile(text, ctx) {
  if (!ctx?.analysis) return null;
  const lower = String(text || '').toLowerCase();
  const relevant = (ctx.task?.guidance?.relevantFiles || []).map((file) => ({ ...file, source: 'relevant' }));
  const relevantPaths = new Set(relevant.map((file) => file.path));
  const keyFiles = (ctx.analysis.keyFiles || [])
    .filter((file) => !relevantPaths.has(file.path))
    .map((file) => ({ ...file, source: 'key' }));
  let best = null;
  let bestScore = 0;
  for (const file of [...relevant, ...keyFiles]) {
    for (const term of fileMentionTerms(file.path)) {
      if (!textMentionsTerm(lower, term)) continue;
      // Prefer the most specific match, and task-relevant files over generic key files.
      const score = term.length + (file.source === 'relevant' ? 5 : 0);
      if (score > bestScore) {
        best = file;
        bestScore = score;
      }
    }
  }
  return best;
}

function explainFileReply(file) {
  const action = ['edit', 'read', 'reference'].includes(file.action) ? file.action : (file.source === 'relevant' ? 'read' : 'reference');
  const role = file.role || (file.source === 'relevant' ? file.tag : '');
  const why = file.why || file.reason || '';
  const lines = [`**\`${file.path}\`**${role ? ` — ${role}` : ''}`, ''];
  if (why) lines.push(`**Why it matters${file.source === 'relevant' ? ' for this task' : ''}:** ${why}`, '');
  if (file.lookFor) lines.push(`**What to look for when you open it:** ${file.lookFor}`, '');
  if (file.source === 'relevant' && file.reason && file.reason !== file.why) lines.push(`**Why it is a key file in this repo:** ${file.reason}`, '');
  if (file.actionLabel) lines.push(`**Your move:** ${file.actionLabel}.`, '');
  lines.push(`**How to use it:** ${FILE_ACTION_ADVICE[action]}`);
  lines.push('', 'Tip: the **Preview** button next to this file opens it right here with a Find box — or use **Open on GitHub** for the full view.');
  return lines.join('\n');
}

function howToReply(text, ctx) {
  const lower = text.toLowerCase();
  const { setup, repo, task, username, branch, cloneUrl, installCmd, testCmd, runCmd, lintCmd, commitMsg, compareUrl } = ctx;
  const code = (value) => `\`${value}\``;
  const baseBranch = repo.defaultBranch || 'main';

  // Setup / install / test / run.
  if (/\b(how|what|which|where|walk me through|show me|explain)\b/.test(lower) && /\b(install|setup|set up|run (the )?(app|project|it|tests?|test suite)|start (the )?(app|project|server|dev server)|test my change|run tests?|dependencies)\b/.test(lower)) {
    if (/\b(run|start)\b.*\b(test|tests|test suite)\b/.test(lower) || /\btest my change\b/.test(lower)) {
      return [
        '**Running the tests**',
        '',
        testCmd
          ? `From the repository root, run:\n\n\`\`\`bash\n${testCmd}\n\`\`\`\n\n${setup.test.note || ''}`
          : 'No automated test command was detected for this repository. Check `CONTRIBUTING.md` or the README for how maintainers verify changes — and if there really is none, say so in your PR.',
        '',
        'Run the tests once before you change anything, so you know the starting point. If a test fails, paste the first lines of the error here.',
      ].join('\n');
    }
    if (setup.needsInstall === false) {
      return 'This is a docs-first project, so there is nothing to install. Fork, clone, edit the Markdown, and preview it on GitHub. The Setup page has every command ready to copy.';
    }
    const setupLines = (setup.install || []).map((step) => step.command ? step.command : `# ${step.note}`).join('\n');
    return [
      `**Setting up ${repo.name}**`,
      '',
      'Fork it first, then from the project root:',
      '',
      '```bash',
      `git clone ${cloneUrl}`,
      `cd ${repo.name}`,
      setupLines,
      '```',
      runCmd ? `\nStart it with ${code(runCmd)}.` : '',
      testCmd ? `\nCheck the tests with ${code(testCmd)}.` : '\nNo test command was detected — check CONTRIBUTING for how maintainers verify changes.',
      '',
      'Platform-specific steps (like activating a Python virtual environment on Windows vs macOS) are listed in **Set up your workshop**. If a command fails, paste the error here.',
    ].filter(Boolean).join('\n');
  }

  // Fixing or undoing an existing commit (before the general commit how-to).
  if (/\b(amend|reword|undo|change|edit|fix|typo|wrong|update)\b[^.!?]{0,30}\b(commit|commit message|last commit)\b|\bcommit message\b[^.!?]{0,30}\b(wrong|typo|fix|change|edit)\b/.test(lower)) {
    return [
      '**Fixing the last commit message**',
      '',
      'If the commit is only on your computer (not pushed yet):',
      '',
      '```bash',
      `git commit --amend -m "${commitMsg.replace(/"/g, '\\"')}"`,
      '```',
      '',
      '`--amend` replaces the most recent commit instead of making a new one — your file changes stay exactly as they are.',
      '',
      `Already pushed to your fork? Update it with \`git push --force-with-lease origin ${branch}\`. Only do that on your own branch, and never on \`${baseBranch}\`.`,
    ].join('\n');
  }

  // Updating a branch from upstream.
  if (/\b(update|sync|refresh|rebase|merge)\b[^.!?]{0,30}\b(branch|fork|upstream|main|master)\b/.test(lower) && !/\b(conflict|error|failed)\b/.test(lower)) {
    return [
      '**Bringing your branch up to date with the original project**',
      '',
      '```bash',
      'git fetch upstream',
      `git checkout ${baseBranch}`,
      `git merge upstream/${baseBranch}`,
      `git push origin ${baseBranch}`,
      `git checkout ${branch}`,
      `git rebase ${baseBranch}`,
      '```',
      '',
      `This copies the latest \`${baseBranch}\` from the original repo (\`upstream\`) into your fork, then replays your work on top. If Git stops with a conflict, run \`git status\` and ask me to help you read it.`,
    ].join('\n');
  }

  // Previewing Markdown / documentation changes.
  if (/\b(preview|render|view|see|check|look at)\b[^.!?]{0,30}\b(markdown|md|docs?|documentation|page|changes?)\b/.test(lower)) {
    return [
      '**Previewing your documentation change**',
      '',
      '1. **On GitHub (easiest):** open the file on your fork’s branch and click **Preview** (or scroll to the rendered view). GitHub renders Markdown exactly as the site will receive it.',
      '2. **Check formatting:** run the project’s Markdown lint command before committing' + (lintCmd ? `: \`${lintCmd}\`` : ', if the project has one.'),
      '3. **Check links and code fences:** click any links you touched and make sure every opening ``` has a closing ```.',
      '',
      'If the project has a local docs dev-server command, it is listed on the **Set up your workshop** page.',
    ].join('\n');
  }

  // Git workflow how-tos. Leave pure "what is …" questions to the glossary.
  const isDefinitionQuestion = /\b(what (is|are|does)|what'?s|meaning of|difference between|define)\b/.test(lower) && !/\bhow\b/.test(lower);
  if (!isDefinitionQuestion && /\b(fork|clone|upstream|origin|remote|branch|commit|push|pull request|pr)\b/.test(lower) && /\b(how|where|which|walk me through|show me|command|steps?|create|make|open|submit|start|do i|should my|should i)\b/.test(lower)) {
    if (/\bfork\b/.test(lower) && !/\bclone\b/.test(lower)) {
      return [
        '**Forking** makes your own copy of the repository on GitHub.',
        '',
        `1. Open the fork page: ${repo.url}/fork (the **Fork** button on Setup does the same).`,
        '2. Keep the same repository name and click **Create fork**. It now lives at `github.com/<you>/' + repo.name + '`.',
        `3. Clone your fork: \`git clone ${cloneUrl}\`, then \`cd ${repo.name}\`.`,
        `4. Add the original as \`upstream\`: \`git remote add upstream ${repo.url}.git\`.`,
        '',
        'You push to `origin` (your fork) and pull updates from `upstream` (the original).',
      ].join('\n');
    }
    if (/\bclone\b/.test(lower) || /\bremote\b/.test(lower) || /\bupstream\b/.test(lower)) {
      return [
        '**Connecting your local copy to GitHub**',
        '',
        '```bash',
        `git clone ${cloneUrl}`,
        `cd ${repo.name}`,
        `git remote add upstream ${repo.url}.git`,
        'git remote -v',
        '```',
        '',
        '`origin` = your fork (where you push). `upstream` = the original project (where you pull updates from). You only add `upstream` once.',
        '',
        'If `git remote add upstream` says it already exists, you are already set up.',
      ].join('\n');
    }
    if (/\bbranch\b/.test(lower)) {
      return [
        '**Creating your branch**',
        '',
        '```bash',
        `git checkout ${baseBranch}`,
        `git checkout -b ${branch}`,
        '```',
        '',
        `This creates a workspace called \`${branch}\` just for this task. Keep \`${baseBranch}\` untouched so your pull request contains only your change.`,
        '',
        'To check where you are at any time: `git branch --show-current`.',
      ].join('\n');
    }
    if (/\bcommit\b/.test(lower)) {
      return [
        '**Making your commit**',
        '',
        '```bash',
        'git status',
        'git add <files you changed>',
        `git commit -m "${commitMsg.replace(/"/g, '\\"')}"`,
        '```',
        '',
        `The commit message follows the project-friendly style \`type: summary\`. Suggested message: **${commitMsg}**.`,
        '',
        'Before committing, run `git diff --staged` to check exactly what will be saved.',
      ].join('\n');
    }
    if (/\bpush\b/.test(lower)) {
      return [
        '**Pushing your branch to your fork**',
        '',
        '```bash',
        `git push -u origin ${branch}`,
        '```',
        '',
        'The `-u` remembers the link between your local branch and the fork, so later you can just run `git push`. Pushing to your fork never changes the original project — a maintainer only sees your work once you open a pull request.',
      ].join('\n');
    }
    if (/\b(pull request|pr)\b/.test(lower)) {
      return [
        '**Opening the pull request**',
        '',
        '1. Use the **Review & submit** page here: polish the title and description, run the pre-flight review, then copy the description.',
        `2. You can also open GitHub’s compare page directly: ${compareUrl}`,
        '3. Paste the description, confirm the base repo is the **original** project and the compare branch is **your fork’s branch**, then click **Create pull request**.',
        '',
        task?.issueNumber ? `The description should include \`Closes #${task.issueNumber}\` so the issue is linked.` : 'Link any issue or discussion where a maintainer approved the idea.',
      ].join('\n');
    }
  }

  return null;
}

function explainIssueReply(task) {
  const g = task.guidance;
  const files = g.relevantFiles.slice(0, 3).map((f) => `- \`${f.path}\` — ${f.why}`).join('\n');
  return [
    `**What “${task.title}”${task.issueNumber ? ` (#${task.issueNumber})` : ''} is really asking**`,
    '',
    g.meaning,
    '',
    `**Your deliverable:** ${g.deliverable}.`,
    '',
    '**Done looks like**',
    ...g.expectedResults.slice(0, 4).map((item) => `- ${item}`),
    '',
    '**Start with these files**',
    files,
    '',
    'Read the issue once more, then ask me for **Hint 1** when you are ready to open the first file.',
  ].join('\n');
}

function reviewReply(ctx, userText) {
  const lower = userText.toLowerCase();
  if (/\bwhat.*(maintainer|reviewer).*(look|want|expect)|what do (maintainers|reviewers) look for|how.*review/.test(lower)) {
    return [
      '**What maintainers usually look for**',
      '',
      '1. **Is it linked?** The PR references the issue (`Closes #123`) so everyone has context.',
      '2. **Is it focused?** Only files needed for the issue changed — no drive-by formatting or refactors.',
      '3. **Does it work?** Tests pass (or the PR clearly explains what could not be tested), and new behaviour has a check.',
      '4. **Does it match?** Naming, style, and structure follow the surrounding code.',
      '5. **Is it described?** The PR says what changed, why, and how you verified it.',
      '',
      'Maintainers are usually volunteers. A clear, small PR with a polite description is the fastest way to a merge.',
    ].join('\n');
  }
  if (/\btitle\b/.test(lower)) {
    return [
      '**A PR title reviewers will understand at a glance**',
      '',
      ctx.task?.prTitle ? `Suggested title for this task: **${ctx.task.prTitle}**` : 'Use a short, specific title in the imperative mood, like `docs: fix broken link in installation guide`.',
      '',
      '- Keep it under ~72 characters and describe the **change**, not your struggle (“fix typo”, not “tried stuff”).',
      '- Many projects use a prefix such as `docs:`, `fix:`, or `feat:` — check recent merged PRs.',
      '- Leave `Closes #123` out of the title; put it in the description so GitHub links the issue automatically.',
      '',
      'You can copy and tweak the suggested title on the **Review & submit** page.',
    ].join('\n');
  }
  if (/\b(link|links|linking|closes|close|fixes|fix|resolves|resolve|reference)\b/.test(lower) && /\bissue\b|\b#\d+/.test(lower)) {
    return [
      '**Linking the issue in your PR**',
      '',
      ctx.task?.issueNumber
        ? `Add a line like \`Closes #${ctx.task.issueNumber}\` to the PR description. When the PR is merged, GitHub closes the issue automatically.`
        : 'This task started as a starter idea, so add a line linking the issue or discussion where a maintainer approved it — for example `Related to #123`.',
      '',
      '- Put it in the **description**, not the title.',
      '- Use `Closes #123` / `Fixes #123` when the PR fully resolves the issue, or `Related to #123` when it only contributes to it.',
      '- Mention the issue once; repeating it in every paragraph just adds noise.',
      '',
      'The generated PR description on the **Review & submit** page already includes this line for you.',
    ].join('\n');
  }
  return [
    '**Before you submit: your 60-second self-review**',
    '',
    '- Read your own `git diff` line by line. Would a stranger understand why each line changed?',
    '- Check `git status`: no `.env`, logs, build output, or unrelated files staged.',
    '- If the project has tests or lint, run them now and copy the result into the PR description.',
    '- Make sure the PR description says **what** changed, **why**, and **how you tested it**.',
    `- For this task, mention ${ctx.task?.issueNumber ? `\`Closes #${ctx.task.issueNumber}\`` : 'the issue or discussion where the idea was approved'}.`,
    '',
    'Run **Run pre-flight review** on the Review & submit page — it checks your title, description, test evidence, and wording and tells you exactly what to fix before clicking submit.',
  ].join('\n');
}

function conceptReply(terms, ctx) {
  const chosen = terms.slice(0, 2);
  const parts = chosen.map((term) => {
    let contextLine = '';
    if (term.key === 'pull request' || term.key === 'code review') contextLine = 'In FirstPatch, the last stage helps you polish and review your PR before you submit it.';
    else if (term.key === 'fork' || term.key === 'clone') contextLine = `For this repo you will fork ${ctx.repo.fullName} and clone your fork. The Setup page has your exact commands.`;
    else if (['commit', 'push', 'branch', 'origin', 'upstream', 'remote'].includes(term.key)) contextLine = `For your task, you will work on the branch \`${ctx.branch}\` and push it to \`origin\` (your fork).`;
    else if (term.key === 'issue' || term.key === 'good first issue') contextLine = ctx.task ? `Your current task is: “${ctx.task.title}”.` : 'Your task is chosen from the repo’s open issues.';
    else if (term.key === 'ci') contextLine = ctx.analysis?.community?.hasWorkflows ? 'This repository uses GitHub Actions, so its checks will run automatically on your PR.' : 'No GitHub Actions workflows were detected here, so tests may be run manually by reviewers.';
    else if (term.key === 'markdown' || term.key === 'readme' || term.key === 'contributing') contextLine = 'This matters for this repo — check the Key files card for the exact file to read.';
    else if (term.key === 'test' || term.key === 'regression') contextLine = ctx.testCmd ? `This project’s test command is \`${ctx.testCmd}\`.` : 'This project has no obvious test command, so check CONTRIBUTING for how changes are verified.';
    else if (term.key === 'dco') contextLine = ctx.analysis?.community?.requiresDco ? 'Heads up: this repo’s CONTRIBUTING file mentions DCO/sign-off, so use `git commit -s`.' : 'This repo does not appear to require DCO sign-off.';
    return [
      `**${term.term}**`,
      '',
      term.simple,
      '',
      `*Example:* ${term.example}`,
      contextLine ? `\n*In your project:* ${contextLine}` : '',
      `\n*Tip:* ${term.tip}`,
    ].filter(Boolean).join('\n');
  });
  const reply = parts.join('\n\n---\n\n');
  const followUp = chosen.length === 1 && chosen[0].key === 'pull request'
    ? 'Want me to walk you through opening your PR when you get there?'
    : 'Want a hint for your current task, or should I explain another term?';
  return `${reply}\n\n${followUp}`;
}

function claimReply(task, repo) {
  if (!task) return 'Pick a task first and I’ll help you write a friendly comment to claim it.';
  return [
    '**A friendly way to claim the task**',
    '',
    task.source === 'starter'
      ? 'This is a starter idea, so ask whether it would be welcome before doing the work:'
      : 'Comment on the issue before you start — it avoids two people doing the same work:',
    '',
    '```text',
    task.claimComment,
    '```',
    '',
    task.source === 'starter'
      ? 'Open the repo’s Issues tab and click **New issue** to propose it. If a maintainer says yes, go ahead.'
      : `Comment on ${task.url || 'the issue'}. If someone is already assigned or has recently said they are working on it, politely ask whether they would like help instead.`,
    '',
    'You do not need to sound like an expert. Short, specific, and polite works best. Maintainers may take a few days to reply — that is normal.',
  ].join('\n');
}

function greetReply(ctx) {
  const { repo, task, stage } = ctx;
  return [
    `Hey! I’m **Patch**, your guide for ${repo.fullName || 'this repo'}. I explain the confusing parts, give hints without spoiling the solution, and help you debug errors, git commands, and your PR.`,
    '',
    task
      ? `You’re on **${STAGE_LABELS[stage]}** with the task “${task.title}”. Ask me for a hint, an explanation, or paste an error whenever you’re stuck.`
      : 'Start by exploring the repo summary, then pick a task that feels approachable. Ask me anything along the way.',
  ].join('\n');
}

function fallbackReply(ctx) {
  return [
    `I’m not sure I caught exactly what you meant, so here’s the most useful next step for **${STAGE_LABELS[ctx.stage]}**:`,
    '',
    nextStepReply(ctx).split('\n').slice(0, 5).join('\n'),
    '',
    'You can also ask me to: explain the issue in plain English, explain a term (like “pull request” or “upstream”), give you a hint without code, or decode an error message.',
  ].join('\n');
}

function refusalReply(ctx) {
  const areaHint = AREA_BRANCH_HINTS[ctx.task?.guidance?.area] || AREA_BRANCH_HINTS.general;
  const first = ctx.task?.guidance?.hints?.[0]?.text || areaHint;
  return [
    'I won’t write the full solution for you — typing someone else’s code teaches your fingers, not your brain, and reviewers can usually tell. But I’ll get you unstuck properly.',
    '',
    `**Where to start:** ${first}`,
    '',
    `Once you’ve tried that, ask me for **Hint 2**, or paste the specific line or error you’re stuck on and we’ll work through it together.`,
  ].join('\n');
}

function wantsSolution(text) {
  // "Give me a hint, not the code" / "don't give me the answer" are hint
  // requests, not solution requests. Never refuse those.
  if (/\b(not|no|without|never|don'?t|do not)\b[^.!?]{0,30}\b(code|solution|answer|patch|diff|implementation|fix)\b/i.test(text)
    || /\b(hint|nudge)\b[^.!?]{0,20}\b(instead|please)\b/i.test(text)) {
    return false;
  }
  const patterns = [
    /\b(write|give|send|paste|generate|provide|show|create)\b[^.!?]{0,40}\b(full|whole|complete|working|final|entire)?\s*(code|solution|answer|patch|diff|implementation)\b/i,
    /\b(i|we)\s+(need|want|would like)\s+(the\s+)?(full|whole|complete|working|final|entire)?\s*(code|solution|answer|patch|diff|implementation)\b/i,
    /\b(solve|do|finish|complete)\s+(this|it|the\s+(issue|task|problem|bug))\s+for me\b/i,
    /\bjust\s+(tell|give)\s+me\s+the\s+(answer|code|solution)\b/i,
    /\b(write|implement|code)\s+(the|this)\s+(fix|feature|function|test|change|solution)\s+for me\b/i,
    /\bcan you (just )?(fix|solve|complete) (it|this|the issue)\b/i,
    /\bdo my (work|task|contribution)\b/i,
  ];
  if (/\b(example|commit message|command|message|pr description|review)\b/i.test(text) && !/\b(full|whole|complete|solution)\b/i.test(text)) return false;
  return patterns.some((pattern) => pattern.test(text));
}

/**
 * Deterministic mentor used when no LLM is configured (and as a fallback when
 * an LLM call fails). It always knows the repo, chosen task, and current stage.
 */
export function builtInMentor({ message, analysis, taskId, stage, githubUser, history = [], hintLevel = 0, forceDebug = false }) {
  const ctx = resolveContext(analysis, taskId, stage, githubUser);
  const text = String(message || '').trim();
  const lower = text.toLowerCase();
  const isDefinitionQuestion = /\b(what (is|are|does)|what'?s|meaning of|difference between|define)\b/.test(lower) && !/\bhow\b/.test(lower);

  if (!text) {
    return { reply: 'Ask me anything about the repo, your task, or the step you’re on.', intent: 'empty', suggestions: quickPromptsForStage(ctx.stage) };
  }

  // 1. "Just give me the code" → refuse, offer a hint.
  if (wantsSolution(text)) {
    return { reply: refusalReply(ctx), intent: 'refusal', suggestions: ['Give me hint 1 instead', 'What should I do next?', 'Explain the issue in plain English'] };
  }

  // 2. Debugging (explicit debug box, an error pattern, or follow-up about a recent error).
  const recentErrorText = (history || [])
    .filter((m) => m.role === 'user' && /error|exception|traceback|failed|failing|eacces|enoent|module not found|assertion|rejected|conflict|denied/i.test(m.content || ''))
    .slice(-2)
    .map((m) => m.content)
    .join('\n');
  const errorText = forceDebug ? text : (/error|exception|traceback|fatal:|failed|failing|crash|not working|broken|rejected|conflict|denied|eacces|enoent|eaddrinuse|cors|command not found|not recognized/i.test(text)
    ? (recentErrorText && /same|still|this|that|it says|mean|explain|again/i.test(text) && text.length < 160 ? `${recentErrorText}\n${text}` : text)
    : '');
  const debug = errorText ? diagnoseError(errorText, ctx) : null;
  if (forceDebug || (debug && debug.matched)) {
    return formatDebugReply(debug || diagnoseError(text, ctx), ctx);
  }
  if (debug && /\b(debug|help me|stuck|got an error|have an error|seeing an error|what does.*mean|explain.*(error|message)|why.*(fail|error|broke))\b/i.test(lower)) {
    return formatDebugReply(debug, ctx);
  }

  // 3. Greeting.
  if (/^(hi|hello|hey|yo|hiya|good (morning|afternoon|evening)|namaste)\b[\s!,.?]*$/i.test(lower) || /^(hi|hello|hey)[,!.\s]+(patch|there|friend)\b/i.test(lower)) {
    return { reply: greetReply(ctx), intent: 'greeting', suggestions: quickPromptsForStage(ctx.stage) };
  }

  // 4. "What's this repo?" / "Explain like I'm new".
  if (/\b(explain|what is|what does|tell me about|summari[sz]e|overview|eli5|like i'?m (new|five|5|a beginner))\b/.test(lower) && /\b(repo|repository|project|it|this|codebase)\b/.test(lower) && !/\b(issue|task)\b/.test(lower)) {
    return {
      reply: [
        `**${ctx.repo.name} in plain English**`,
        '',
        ctx.analysis.summary.whatItIs,
        '',
        ctx.analysis.summary.oneLiner,
        '',
        `**How it’s organised:** ${ctx.analysis.summary.howItsOrganised}`,
        '',
        `**Why it’s a good place to start:** ${ctx.analysis.beginnerFit.reasons.slice(0, 2).join(' ')}`,
        '',
        'When you’re ready, tick the boxes on this page and move to **Pick your task**.',
      ].join('\n'),
      intent: 'explain-repo',
      suggestions: ['Which file should I read first?', 'Explain the folders to me', 'What task should I pick?'],
    };
  }

  // 4b. A specific file's purpose ("Why does README.md matter for this task?").
  // Checked before task selection so "matter for this task" is not mistaken for "why this task".
  const mentionedFile = findMentionedFile(text, ctx);
  if (mentionedFile && (
    /\b(why|explain|importance|important|matters?|purpose|role|look for|search for|find in)\b/.test(lower)
    || /\bfile\b/.test(lower)
    || /\b(open|read|edit|start with|begin with|should i (open|read|edit))\b/.test(lower)
    || /\bwhat('s| is| does)\b[^?]{0,80}\b(do|for|used for)\b/.test(lower)
  )) {
    return {
      reply: explainFileReply(mentionedFile),
      intent: 'file',
      suggestions: ['What files should I open first?', 'Give me a hint, not the code', 'What does “done” look like?'],
    };
  }

  // 5. Task selection.
  if (/\b(why.*(this|that) task|why.*picked|which task|what task|task should i|choose.*task|pick.*task)\b/.test(lower) || (/\bother tasks?\b/.test(lower))) {
    const top = (ctx.analysis.tasks || []).slice(0, 4).map((t, i) => `${i + 1}. **${t.title}**${t.issueNumber ? ` (#${t.issueNumber})` : ' — starter idea'} · ${t.areaLabel} · ${t.timeEstimate}`).join('\n');
    return {
      reply: [
        `**Why this task was picked:** ${ctx.task?.whyPicked || 'It is the most approachable open task in this repo.'}`,
        '',
        '**The shortlist**',
        top,
        '',
        'You do not have to take the top one. Pick the task whose *problem* you understand best — motivation matters more than difficulty. If none feel right, pick the one you’d feel comfortable asking a question about.',
      ].join('\n'),
      intent: 'task-choice',
      suggestions: ['What is this issue really asking?', 'Explain what “good first issue” means', 'Give me a hint to get started'],
    };
  }

  // 6. Review / submit intent. Leave "how do I open/submit a PR" to the how-to section.
  const asksHowToOpenPr = /\b(how|where|which|walk me through|show me)\b/.test(lower) && /\b(open|submit|create)\b[^.!?]{0,20}\b(pr|pull request)\b/.test(lower) && !/\b(title|description|review|ready|checklist)\b/.test(lower);
  if (!asksHowToOpenPr && /\b(ready to submit|before (i )?(submit|open|push|send)|review|pre-?flight|self-?review|pr (title|description|checklist)|pull request (title|description|checklist)|link(ing)?\b[^.!?]{0,20}\bissue|closes #|submit.*pr|open.*pr)\b/.test(lower)) {
    return { reply: reviewReply(ctx, text), intent: 'review', suggestions: ['What should my PR title be?', 'How do I link the issue in my PR?', 'What should I do next?'] };
  }

  // 7. How-to (setup / git commands).
  const howTo = howToReply(text, ctx);
  if (howTo) {
    return { reply: howTo, intent: 'how-to', suggestions: quickPromptsForStage(ctx.stage) };
  }

  // 8. Next step. Explicit "hint"/"stuck" requests fall through to the hint section.
  if (!/\b(hint|nudge|stuck|no idea)\b/.test(lower) && /\b(next|what now|what should i do|where am i|guide me|what do i do( next)?|walk me through (this|the) (step|stage))\b/.test(lower)) {
    return { reply: nextStepReply(ctx), intent: 'next-step', suggestions: quickPromptsForStage(ctx.stage) };
  }

  // 9. Hints.
  if (/\b(hint|nudge|stuck|no idea|don'?t know (how|where|what)|how do i (start|begin)|where do i (start|begin)|help me (start|get started))\b/.test(lower)) {
    if (!ctx.task) {
      return { reply: 'Pick a task first — then I can give you a hint tailored to the exact issue and files.', intent: 'hint', suggestions: ['Which task should I pick?', 'What should I do next?', 'Explain a term like “pull request”'] };
    }
    const hints = ctx.task.guidance.hints || [];
    const level = Math.max(0, Math.min(Number(hintLevel) || 0, hints.length - 1));
    const hint = hints[level];
    return {
      reply: [
        `**Hint ${level + 1} of ${hints.length} · ${hint.label}**`,
        '',
        hint.text,
        '',
        level < hints.length - 1
          ? 'Try that for a few minutes first. If you’re still stuck, ask for the **next hint** — I’ll go one step further, but still won’t hand you the code.'
          : 'That’s the last nudge I’ll give without seeing your attempt. If you’re still stuck, tell me what you tried and what happened, and we’ll work through it together.',
      ].join('\n'),
      intent: 'hint',
      hintLevel: level + 1,
      suggestions: level < hints.length - 1 ? ['Give me the next hint', 'What files should I open first?', 'What does “done” look like?'] : ['I’m stuck — here’s what I tried', 'What does “done” look like?', 'How do I test my change?'],
    };
  }

  // 10. Files.
  if (/\b(which|what|where|relevant|open)\b.*\bfiles?\b|\bwhere (does|do|is|should)\b/.test(lower)) {
    if (!ctx.task) return { reply: 'Pick a task first and I’ll narrow the repo down to the few files that matter.', intent: 'files', suggestions: quickPromptsForStage('task') };
    const files = ctx.task.guidance.relevantFiles.map((f, i) => {
      const label = f.actionLabel ? ` (${f.actionLabel})` : '';
      const look = f.lookFor ? ` **Look for:** ${f.lookFor}` : '';
      return `${i + 1}. \`${f.path}\`${label} — ${f.why}${look}`;
    }).join('\n');
    return {
      reply: [`**Files to open first** (in this order)`, '', files, '', 'Start with the top file: use the **Preview** button next to it to read it right here, then read the surrounding code before editing. Looking for a file that is not listed? Tell me what you are trying to find and what you expect it to contain.'].join('\n'),
      intent: 'files',
      suggestions: ['Give me a hint, not the code', 'What does “done” look like?', 'What is an issue?'],
    };
  }

  // 11. Expected result / "done".
  if (/\b(done|expected|expect|result|acceptance|finish(ed)?|complete|requirement|deliverable|what.*want)\b/.test(lower)) {
    if (!ctx.task) return { reply: 'Pick a task first, then I can describe exactly what a finished change looks like.', intent: 'expected', suggestions: quickPromptsForStage('task') };
    return {
      reply: [
        `**What “done” looks like for “${ctx.task.title}”**`,
        '',
        ctx.task.guidance.meaning,
        '',
        ctx.task.guidance.expectedResults.map((item) => `- ${item}`).join('\n'),
        '',
        `**Check before moving on:** ${ctx.task.guidance.testPlan.slice(0, 2).join(' ')}`,
      ].join('\n'),
      intent: 'expected',
      suggestions: ['Give me a hint, not the code', 'How do I test my change?', 'What files should I open first?'],
    };
  }

  // 12. Testing intent.
  if (/\b(test|tests|testing|verify|check my work|how do i know)\b/.test(lower) && !isDefinitionQuestion) {
    if (!ctx.task) {
      return { reply: howToReply('how do I run tests', ctx) || 'Check the Setup page for the test command.', intent: 'test', suggestions: quickPromptsForStage(ctx.stage) };
    }
    const plan = ctx.task.guidance.testPlan.map((step, i) => `${i + 1}. ${step}`).join('\n');
    return {
      reply: [
        `**How to verify your change**${ctx.testCmd ? ` — test command: \`${ctx.testCmd}\`` : ''}`,
        '',
        plan,
        '',
        'If a check fails, paste the first 10–15 lines of the error here. We’ll read it together before changing anything.',
      ].join('\n'),
      intent: 'test',
      suggestions: ['I got an error — help me debug', 'What is a failing test telling me?', 'What should I do next?'],
    };
  }

  // 13. Claiming the task / talking to the maintainer (explicit action wording).
  if (!isDefinitionQuestion && /\b(claim|comment|reply|introduce|talk to|ask (them|the maintainer)|let (them|the maintainer) know)\b/.test(lower)) {
    return { reply: claimReply(ctx.task, ctx.repo), intent: 'claim', suggestions: ['What should I do next?', 'Why was this task picked for me?', 'How do I fork the repo?'] };
  }

  // 14. Task / issue explanation. Comes before the glossary so "the issue" means
  // the selected task, not the dictionary definition of "issue".
  if (/\b(this|the current|my|selected) (issue|task)\b|\bwhat am i (supposed|meant) to do\b|\bwhat.*(issue|task).*(asking|want|about)\b|\bexplain (the |this )?(issue|task)\b|\bwhat does (it|this) want\b/.test(lower)) {
    if (!ctx.task) return { reply: 'Pick a task on the **Pick your task** stage and I’ll explain exactly what the issue is asking.', intent: 'explain-issue', suggestions: quickPromptsForStage('task') };
    return {
      reply: explainIssueReply(ctx.task),
      intent: 'explain-issue',
      suggestions: ['Give me hint 1', 'What files should I open first?', 'What does “done” look like?'],
    };
  }

  // 15. Concept lookup ("what is a pull request?", "origin vs upstream").
  const terms = findGlossaryTerms(text);
  if (terms.length && (isDefinitionQuestion || /\b(explain|meaning|difference|vs\.?|versus|what'?s|tell me about)\b/.test(lower) || terms.some((t) => t.key === lower.trim().replace(/[?.!]/g, '')))) {
    return {
      reply: conceptReply(terms, ctx),
      intent: 'concept',
      terms: terms.slice(0, 2).map((t) => t.key),
      suggestions: ['Give me a hint for my task', 'What should I do next?', 'Explain the issue in plain English'],
    };
  }

  // 16. Other maintainer / comment questions.
  if (/\b(maintainer|comment|reply|introduce|ask (them|the maintainer)|talk to)\b/.test(lower)) {
    return { reply: claimReply(ctx.task, ctx.repo), intent: 'claim', suggestions: ['What should I do next?', 'Why was this task picked for me?', 'How do I fork the repo?'] };
  }

  // 17. A concept mentioned without "what is" phrasing (e.g. "explain rebase").
  if (terms.length) {
    return {
      reply: conceptReply(terms, ctx),
      intent: 'concept',
      terms: terms.slice(0, 2).map((t) => t.key),
      suggestions: ['Give me a hint for my task', 'What should I do next?', 'Explain the issue in plain English'],
    };
  }

  // 18. Fallback.
  return { reply: fallbackReply(ctx), intent: 'fallback', suggestions: quickPromptsForStage(ctx.stage) };
}
