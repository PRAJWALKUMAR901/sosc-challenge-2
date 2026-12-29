# FirstPatch

**Your first open-source contribution, minus the guesswork.**

![FirstPatch landing page](docs/screenshots/landing.png)

FirstPatch turns any public GitHub repository into a calm, step-by-step path from “I want to contribute” to a reviewed pull request. Paste a repo link to get a plain-English explanation, ranked beginner-friendly tasks, file-by-file code navigation, staged hints (never full solutions), error decoding, the full fork → PR workflow, and a pre-submission PR review.

It works without API keys: a deterministic built-in coach handles hints, concepts, error decoding and workflow guidance. An optional OpenAI-compatible model adds freer conversation under the same hints-only guardrails.

## Quick start

Requires **Node.js 20.19+** (tested on Node 24).

```bash
npm install
npm run dev
```

- Web app: <http://localhost:5173>
- API server: <http://localhost:8787>

For a production-style run:

```bash
npm run build
npm start
```

Then open <http://localhost:8787> — Express serves the built UI from `dist/` and the API under `/api`.

> On Windows PowerShell, if `npm` is blocked by execution policy, use `npm.cmd`.

## What you can do

- **Analyze any public GitHub repo** — reads the README, manifests, folder tree, contributing guide, PR template, CI workflows and open issues. No login or key needed.
- **Understand the project** — plain-English summary, mental model, stack in human terms, folder map, key files with roles and “look for” hints, house rules, and a beginner-friendliness score.
- **Get a task code map** — every task lists the files that matter in order, labelled **Likely to edit**, **Read first** or **Reference**, with a plain-English reason and search tips built from the issue’s keywords.
- **Preview files in-app** — read a file without leaving FirstPatch: line numbers, **Find** with match count and highlighting, Copy file, Open on GitHub, and “Ask Patch about this file”.
- **Pick a task that fits** — open issues scored for newcomer-friendliness, clarity, scope and competition, each with a brief, pitfalls, test plan and friendly claim comment. Starter ideas appear when no suitable issue exists.
- **Set up, test and ship** — tailored fork/clone/upstream/branch, install, run, test and lint commands; a staged hint ladder; an error decoder; commit/push guidance; and a complete PR draft workflow.
- **Review before submitting** — a pre-flight review scores your draft out of 100 and checks placeholders, issue linking, test evidence, scope, secrets and self-review.
- **Resume anytime** — analysis, stage, checklists, hints, chat, draft and review are saved in your browser’s `localStorage`; nothing is stored on the server.
- **Try the demo** — a bundled `mdn/content` snapshot labelled **Demo snapshot** works offline and without using GitHub’s rate limit.

## Screenshots

### Understand the repo

![Understand stage showing key files with roles, why they matter and what to look for](docs/screenshots/understand.png)

Every key file explains its role, why it matters, and what to look for — click **Preview file** to read it in place.

### Pick a task that fits

![Task stage showing a recommended beginner-friendly issue](docs/screenshots/task.png)

Real open issues are ranked and explained in plain English, with the deliverable and a ready-to-send claim comment.

### Follow a code map

![Build stage showing the task code map with file actions and look-for hints](docs/screenshots/code-map.png)

The code map tells you what to edit, what to read first, and what is only a reference — plus what to search for inside each file.

### Preview files in-app

![In-app file preview with Find highlighting matches in README.md](docs/screenshots/code-preview.png)

Read a file right inside FirstPatch, jump between matches with **Find**, copy it, or open the full version on GitHub.

### Ask Patch — hints, not answers

![Patch refusing a request to write the full solution and pointing to the first step](docs/screenshots/mentor.png)

Patch refuses full-solution requests, gives hints one level at a time, explains concepts and knows which file you are asking about.

### Review before you submit

![Pre-flight review showing a score of 100 and all ten checks passed](docs/screenshots/review.png)

Enter your GitHub username to get the exact compare link for your fork, then open the PR form with everything ready to paste.

## Hints, not answers

- Requests like “just write the whole solution” get a refusal plus the next nudge — and if an AI model is configured, it is never called for those requests.
- AI replies containing a large code block are replaced by the built-in coach’s hint.
- Explicit hint requests (“give me a hint, not the code”) are never mistaken for solution requests.
- Nothing is ever posted to GitHub: analysis and previews are `GET` requests, and issues, branches, compare pages and pull requests are opened as normal links in your browser.

## Optional configuration

Copy `.env.example` to `.env` to raise GitHub’s rate limit or enable the AI boost.

| Variable | Purpose | Default |
| --- | --- | --- |
| `PORT` | API / production web server port | `8787` |
| `GITHUB_TOKEN` | Classic token with no scopes raises GitHub’s limit from 60 to 5,000 requests/hour | not set |
| `LLM_API_KEY` | API key for an OpenAI-compatible `/chat/completions` endpoint (or `OPENAI_API_KEY`) | not set |
| `LLM_BASE_URL` | Base URL of the OpenAI-compatible endpoint | `https://api.openai.com/v1` |
| `LLM_MODEL` | Model name | `gpt-4o-mini` |
| `LLM_TIMEOUT_MS` | How long to wait for one AI reply | `30000` hosted, `240000` localhost |
| `LLM_MAX_TOKENS` | Reply token budget; thinking models like `qwen3` need room to reason before answering | `520` hosted, `1536` localhost |

You can also configure the AI boost **in the app** (gear icon → *Give Patch an AI boost*) with presets for OpenAI, OpenRouter, Ollama and custom endpoints. Use **Test connection** there to ping the model before relying on it; if the model name is wrong, FirstPatch lists the models that endpoint actually offers. In-app settings override `.env` for that browser; the API key stays in the browser and is never stored by the server. Custom endpoints must use HTTPS, except `localhost`/`127.0.0.1`/`::1` for local models.

Local endpoints automatically get the longer timeout and token budget because their first reply can be slow — a thinking model such as `qwen3:4b` on a laptop CPU can take a minute or two per answer, and the chat shows elapsed time while it waits. If the model is unreachable or times out, FirstPatch falls back to the built-in coach with a clear reason in the chat; click that note to open settings and test the connection.

## How it works

```
src/                      React 19 + Vite 7 frontend
  components/             Landing, Workspace, Mentor, CodePeek, SettingsModal, stages/ (7 stages)
  lib/                    API client, journey checklists, draft helpers, storage
  styles/                 design system split by surface
server/                   Express 5 API (ESM)
  index.js                routes, validation, static serving, error handler
  github.js               GitHub REST/raw fetching with typed errors
  analyzer.js             repo analysis, task ranking, code-map hints, commands
  glossary.js             plain-English concepts
  mentor.js               built-in coach, intent routing, hint ladder, refusal guardrail
  llm.js                  optional AI boost, fallback and reply guardrail
  review.js               pre-flight PR review (weighted checks, score, verdict)
  fixtures/               offline mdn/content snapshot for the demo
scripts/make-demo.js      regenerates the demo snapshot
tests/                    node:test suites (51 tests)
docs/screenshots/         screenshots used in this README
```

### API contract

| Route | Method | Body | Returns |
| --- | --- | --- | --- |
| `/api/health` | GET | — | `{ ok, service, githubToken, llm, demoReady }` |
| `/api/analyze` | POST | `{ repoUrl?, demo?, refresh? }` | Analysis object (`version: 1`) with `repo`, `summary`, `stack`, `beginnerFit`, `architecture`, `keyFiles` (`role`, `lookFor`), `setup`, `git`, `community`, `tasks[]` (each `guidance.relevantFiles[]` has `action`, `actionLabel`, `category`, `why`, `lookFor`) and `glossary[]` |
| `/api/source` | POST | `{ repo, ref?, path }` | Read-only preview from `raw.githubusercontent.com`: `{ repo, ref, path, content, binary, truncated, totalLines, shownLines, bytes, language, htmlUrl, rawUrl, cached? }`. Capped at 320 lines / 48k characters; cached 5 minutes. Errors: `BAD_PATH`/`BAD_REF` (400), `FILE_NOT_FOUND` (404), `FILE_FETCH_FAILED` (502) |
| `/api/mentor` | POST | `{ message, analysis, taskId, stage, githubUser, history, hintLevel, forceDebug?, settings? }` | `{ reply, mode, modeLabel, intent, hintLevel?, suggestions[], terms?, aiError?, guarded? }` |
| `/api/mentor/test` | POST | `{ settings? }` | Pings the model for the settings dialog: `{ ok, model?, source?, elapsedMs, error?, models? }`; `models[]` lists what the endpoint offers when the model name is missing |
| `/api/review` | POST | `{ analysis, taskId, draft: { title, description, testNotes, filesChanged, selfReview } }` | `{ score, verdict, summary, checks[], counts, reviewedAt }` |

Stages are `understand`, `task`, `setup`, `build`, `test`, `ship`, `review`. Errors use `{ error: { code, message, hint } }` with a 4xx/5xx status. Session data is stored under `firstpatch.session.v1`; AI settings under `firstpatch.settings.v1`.

## Tests

```bash
npm test
```

Uses Node’s built-in test runner (51 tests, no network):

- `tests/github.test.js` — repo URL parsing, error codes, and file-preview fetching (path/ref validation, limits, binary detection, 404/500 mapping).
- `tests/analyzer.test.js` — demo analysis, task ranking, hint ladder, key-file and task-file explanations, guaranteed edit targets, README-first starter maps, real-path casing, deterministic output.
- `tests/mentor.test.js` — refusals, hint clamping, repo/issue/glossary/file explanations, workflow help, PR review help, error decoding.
- `tests/review.test.js` — scoring, verdicts, placeholders, issue linking, titles, test evidence, scope/secret detection, self-review checks.
- `tests/api.test.js` — HTTP routes, validation, settings security, AI connection test and local-model limits, review, `/api/source` preview and caching, malformed JSON, 404.

## Demo snapshot

The demo uses a snapshot of `mdn/content` stored in `server/fixtures/demo-bundle.json`. Regenerate it from live GitHub data with `npm run snapshot`. The analyzer runs on the bundle the same way it runs on live repos, so the demo exercises the real analysis pipeline offline.

## Limitations

- Public GitHub repositories only; GitLab, Bitbucket and private repos are rejected with a clear message.
- Without `GITHUB_TOKEN`, GitHub allows 60 requests/hour per IP. Analysis makes a bounded number of requests and caches results for 10 minutes; rate limits or missing optional files degrade gracefully.
- The pre-flight review examines your PR draft, not your local diff — FirstPatch never receives your code.
- Built-in error decoding is pattern-based and covers common setup, test, git and network failures; unknown errors still get a structured “what to check next” reply.
- Task ranking relies on public issue labels and heuristics. Starter ideas are fallback suggestions, not real issues — confirm with maintainers before starting.
- File previews are read-only and capped at the first 320 lines / 48k characters; “Open on GitHub” links to the full file. Re-analyze a saved repo to pick up the newest code-map hints.
- AI boost is optional. Local thinking models such as `qwen3:4b` work but can take 1–2 minutes per reply on a laptop CPU (and need enough token budget to finish reasoning); smaller non-thinking models are faster, and the built-in coach answers instantly.
- The UI is optimised for modern browsers and respects reduced-motion settings.
