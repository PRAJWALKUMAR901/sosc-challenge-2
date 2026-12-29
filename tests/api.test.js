import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../server/index.js';
import { llmLimits } from '../server/llm.js';

let server;
let baseUrl;

async function post(path, body, { raw = false } = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: raw ? body : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  return { status: response.status, data, response };
}

before(async () => {
  const app = createApp();
  server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (!server) return;
  server.close();
  await once(server, 'close');
});

test('GET /api/health reports service state', async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const data = await response.json();
  assert.equal(data.ok, true);
  assert.equal(data.service, 'firstpatch');
  assert.equal(typeof data.githubToken, 'boolean');
  assert.equal(typeof data.demoReady, 'boolean');
  assert.ok(['coach', 'ai'].includes(data.llm.mode));
  assert.ok(typeof data.llm.label === 'string' && data.llm.label.length > 0);
});

test('POST /api/analyze returns the complete demo analysis without GitHub', async () => {
  const { status, data } = await post('/api/analyze', { demo: true });
  assert.equal(status, 200);
  assert.equal(data.isDemo, true);
  assert.equal(data.version, 1);
  assert.equal(data.repo.fullName, 'mdn/content');
  assert.ok(Array.isArray(data.tasks) && data.tasks.length >= 5);
  assert.equal(data.tasks[0].recommended, true);
  assert.ok(data.setup.test.command);
  assert.ok(data.git.suggestedBranch);
});

test('POST /api/analyze validates the repo URL before calling GitHub', async () => {
  const missing = await post('/api/analyze', {});
  assert.equal(missing.status, 400);
  assert.equal(missing.data.error.code, 'INVALID_URL');

  const wrongHost = await post('/api/analyze', { repoUrl: 'https://gitlab.com/mdn/content' });
  assert.equal(wrongHost.status, 400);
  assert.equal(wrongHost.data.error.code, 'UNSUPPORTED_HOST');
  assert.ok(wrongHost.data.error.hint.length > 0);

  const incomplete = await post('/api/analyze', { repoUrl: 'https://github.com/mdn' });
  assert.equal(incomplete.status, 400);
  assert.equal(incomplete.data.error.code, 'INVALID_URL');
});

test('API rejects malformed JSON and unknown routes with structured errors', async () => {
  const badJson = await post('/api/analyze', '{"demo": true', { raw: true });
  assert.equal(badJson.status, 400);
  assert.equal(badJson.data.error.code, 'BAD_JSON');

  const notFound = await fetch(`${baseUrl}/api/nope`);
  assert.equal(notFound.status, 404);
  const body = await notFound.json();
  assert.equal(body.error.code, 'NOT_FOUND');
});

test('POST /api/mentor validates input and refuses full-solution requests', async () => {
  const noAnalysis = await post('/api/mentor', { message: 'hi' });
  assert.equal(noAnalysis.status, 400);
  assert.equal(noAnalysis.data.error.code, 'NO_ANALYSIS');

  const demo = (await post('/api/analyze', { demo: true })).data;

  const empty = await post('/api/mentor', { message: '   ', analysis: demo, taskId: demo.tasks[0].id, stage: 'build' });
  assert.equal(empty.status, 400);
  assert.equal(empty.data.error.code, 'EMPTY_MESSAGE');

  const refusal = await post('/api/mentor', {
    message: 'Just write the whole solution for me',
    analysis: demo,
    taskId: demo.tasks[0].id,
    stage: 'build',
    githubUser: 'octocat',
  });
  assert.equal(refusal.status, 200);
  assert.equal(refusal.data.intent, 'refusal');
  assert.equal(refusal.data.mode, 'coach');
  assert.match(refusal.data.reply, /won’t write the full solution/i);
  assert.ok(Array.isArray(refusal.data.suggestions));
});

test('POST /api/mentor returns hints, concepts, and error decodes through the built-in coach', async () => {
  const demo = (await post('/api/analyze', { demo: true })).data;
  const taskId = demo.tasks[0].id;

  const hint = await post('/api/mentor', { message: 'Give me a hint', analysis: demo, taskId, stage: 'build', hintLevel: 0 });
  assert.equal(hint.status, 200);
  assert.equal(hint.data.intent, 'hint');
  assert.equal(hint.data.hintLevel, 1);
  assert.equal(hint.data.mode, 'coach');
  assert.match(hint.data.reply, /Hint 1 of 3/);

  const concept = await post('/api/mentor', { message: 'What does upstream mean?', analysis: demo, taskId, stage: 'setup' });
  assert.equal(concept.status, 200);
  assert.equal(concept.data.intent, 'concept');
  assert.ok(concept.data.terms.includes('upstream'));

  const debug = await post('/api/mentor', {
    message: 'npm ERR! code ENOENT\nnpm ERR! enoent Could not read package.json',
    analysis: demo,
    taskId,
    stage: 'test',
    forceDebug: true,
  });
  assert.equal(debug.status, 200);
  assert.equal(debug.data.intent, 'debug');
  assert.match(debug.data.reply, /Most likely causes/);
});

test('POST /api/mentor rejects insecure custom AI endpoints', async () => {
  const demo = (await post('/api/analyze', { demo: true })).data;
  const insecure = await post('/api/mentor', {
    message: 'hi',
    analysis: demo,
    taskId: demo.tasks[0].id,
    stage: 'understand',
    settings: { baseUrl: 'http://example.com/v1', model: 'test-model' },
  });
  assert.equal(insecure.status, 400);
  assert.equal(insecure.data.error.code, 'BAD_SETTINGS');
});

test('llmLimits gives localhost endpoints a longer timeout and token budget', () => {
  const saved = { timeout: process.env.LLM_TIMEOUT_MS, tokens: process.env.LLM_MAX_TOKENS };
  delete process.env.LLM_TIMEOUT_MS;
  delete process.env.LLM_MAX_TOKENS;
  try {
    assert.deepEqual(llmLimits({ baseUrl: 'http://localhost:11434/v1' }), { timeoutMs: 240000, maxTokens: 1536 });
    assert.deepEqual(llmLimits({ baseUrl: 'http://127.0.0.1:8080/v1' }), { timeoutMs: 240000, maxTokens: 1536 });
    assert.deepEqual(llmLimits({ baseUrl: 'https://api.openai.com/v1' }), { timeoutMs: 30000, maxTokens: 520 });

    process.env.LLM_TIMEOUT_MS = '45000';
    process.env.LLM_MAX_TOKENS = '900';
    assert.deepEqual(llmLimits({ baseUrl: 'https://api.openai.com/v1' }), { timeoutMs: 45000, maxTokens: 900 });
  } finally {
    if (saved.timeout === undefined) delete process.env.LLM_TIMEOUT_MS; else process.env.LLM_TIMEOUT_MS = saved.timeout;
    if (saved.tokens === undefined) delete process.env.LLM_MAX_TOKENS; else process.env.LLM_MAX_TOKENS = saved.tokens;
  }
});

test('POST /api/mentor/test validates settings and reports a missing configuration', async () => {
  const insecure = await post('/api/mentor/test', { settings: { baseUrl: 'http://example.com/v1', model: 'test-model' } });
  assert.equal(insecure.status, 400);
  assert.equal(insecure.data.error.code, 'BAD_SETTINGS');

  const saved = { key: process.env.LLM_API_KEY, openai: process.env.OPENAI_API_KEY };
  delete process.env.LLM_API_KEY;
  delete process.env.OPENAI_API_KEY;
  try {
    const none = await post('/api/mentor/test', {});
    assert.equal(none.status, 200);
    assert.equal(none.data.ok, false);
    assert.equal(none.data.code, 'NOT_CONFIGURED');
  } finally {
    if (saved.key !== undefined) process.env.LLM_API_KEY = saved.key;
    if (saved.openai !== undefined) process.env.OPENAI_API_KEY = saved.openai;
  }
});

test('POST /api/mentor/test pings the model and lists available models when one is missing', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const value = String(url);
    const body = init?.body ? JSON.parse(init.body) : null;
    if (value === 'http://localhost:11434/v1/chat/completions') {
      calls.push({ url: value, body });
      if (body.model === 'qwen3:4b') {
        return new Response(JSON.stringify({ choices: [{ message: { content: 'ready' } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
      return new Response(JSON.stringify({ error: { message: `model '${body.model}' not found` } }), { status: 404, headers: { 'Content-Type': 'application/json' } });
    }
    if (value === 'http://localhost:11434/v1/models') {
      calls.push({ url: value, body });
      return new Response(JSON.stringify({ data: [{ id: 'qwen3:4b' }, { id: 'llama3.2' }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
    return originalFetch(url, init);
  };
  try {
    const ok = await post('/api/mentor/test', { settings: { baseUrl: 'http://localhost:11434/v1', model: 'qwen3:4b' } });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.ok, true);
    assert.equal(ok.data.model, 'qwen3:4b');
    assert.ok(ok.data.elapsedMs >= 0);
    assert.equal(calls[0].body.max_tokens, 64);

    const missing = await post('/api/mentor/test', { settings: { baseUrl: 'http://localhost:11434/v1', model: 'llama3.2' } });
    assert.equal(missing.status, 200);
    assert.equal(missing.data.ok, false);
    assert.match(missing.data.error, /llama3\.2/);
    assert.deepEqual(missing.data.models, ['qwen3:4b', 'llama3.2']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('POST /api/review scores drafts and validates requests', async () => {
  const demo = (await post('/api/analyze', { demo: true })).data;
  const task = demo.tasks[0];

  const noAnalysis = await post('/api/review', { draft: {} });
  assert.equal(noAnalysis.status, 400);
  assert.equal(noAnalysis.data.error.code, 'NO_ANALYSIS');

  const noDraft = await post('/api/review', { analysis: demo, taskId: task.id });
  assert.equal(noDraft.status, 400);
  assert.equal(noDraft.data.error.code, 'NO_DRAFT');

  const empty = await post('/api/review', { analysis: demo, taskId: task.id, draft: {} });
  assert.equal(empty.status, 200);
  assert.equal(empty.data.verdict, 'Needs a little work');
  assert.ok(empty.data.score < 40);
  assert.equal(empty.data.checks.length, 10);

  const good = await post('/api/review', {
    analysis: demo,
    taskId: task.id,
    draft: {
      title: 'docs: add datepicker pseudo-element reference pages',
      description: [
        '## Summary',
        'Added reference pages for the `-webkit-datetime-edit-*` pseudo-elements and related datepicker pseudo-elements.',
        '',
        '## Why',
        `Closes #${task.issueNumber}`,
        '',
        'These pseudo-elements were undocumented, which made it hard for developers to style native date and time inputs.',
        '',
        '## How I tested it',
        'Ran `npm run lint:md` and previewed the pages on GitHub.',
      ].join('\n'),
      testNotes: 'Ran npm run lint:md — passed with no errors. Previewed the rendered Markdown on GitHub.',
      filesChanged: 'files/en-us/web/css/reference/selectors/_doublecolon_-webkit-inner-spin-button/index.md | 42 ++++++++++++++++++++++\n1 file changed, 42 insertions(+)',
      selfReview: { readDiff: true, testsPassed: true, noStrayFiles: true, issueLinked: true },
    },
  });
  assert.equal(good.status, 200);
  assert.equal(good.data.score, 100);
  assert.equal(good.data.verdict, 'Ready to submit');
  assert.deepEqual(good.data.counts, { pass: 10, warn: 0, fail: 0 });
});

test('the web app shell or API fallback is served at /', async () => {
  const response = await fetch(`${baseUrl}/`);
  assert.equal(response.status, 200);
  const text = await response.text();
  assert.match(text, /FirstPatch/);
});

test('POST /api/source previews files read-only, validates input, and maps GitHub errors', async () => {
  const missing = await post('/api/source', {});
  assert.equal(missing.status, 400);
  assert.equal(missing.data.error.code, 'BAD_PATH');

  const traversal = await post('/api/source', { repo: 'mdn/content', path: '../secrets.txt' });
  assert.equal(traversal.status, 400);
  assert.equal(traversal.data.error.code, 'BAD_PATH');

  const badRef = await post('/api/source', { repo: 'mdn/content', ref: 'bad ref', path: 'README.md' });
  assert.equal(badRef.status, 400);
  assert.equal(badRef.data.error.code, 'BAD_REF');

  const badRepo = await post('/api/source', { repo: 'https://gitlab.com/mdn/content', path: 'README.md' });
  assert.equal(badRepo.status, 400);
  assert.equal(badRepo.data.error.code, 'UNSUPPORTED_HOST');

  const originalFetch = globalThis.fetch;
  const rawCalls = [];
  globalThis.fetch = async (url, init) => {
    const value = String(url);
    if (value.startsWith('https://raw.githubusercontent.com/')) {
      rawCalls.push({ url: value, init });
      if (value.endsWith('/missing.js')) return new Response('not found', { status: 404 });
      return new Response('export const answer = 42;\n', { status: 200 });
    }
    return originalFetch(url, init);
  };
  try {
    const ok = await post('/api/source', { repo: 'mdn/content', ref: 'main', path: 'src/answer.js' });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.content, 'export const answer = 42;\n');
    assert.equal(ok.data.language, 'JavaScript');
    assert.equal(ok.data.binary, false);
    assert.equal(ok.data.cached, undefined);
    assert.equal(rawCalls[0].url, 'https://raw.githubusercontent.com/mdn/content/main/src/answer.js');
    assert.equal(rawCalls[0].init.method, undefined, 'source preview must be a GET');

    const again = await post('/api/source', { repo: 'mdn/content', ref: 'main', path: 'src/answer.js' });
    assert.equal(again.status, 200);
    assert.equal(again.data.cached, true);
    assert.equal(rawCalls.length, 1, 'second preview is served from the in-memory cache');

    const missingFile = await post('/api/source', { repo: 'mdn/content', ref: 'main', path: 'src/missing.js' });
    assert.equal(missingFile.status, 404);
    assert.equal(missingFile.data.error.code, 'FILE_NOT_FOUND');
    assert.ok(missingFile.data.error.hint.length > 0);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
