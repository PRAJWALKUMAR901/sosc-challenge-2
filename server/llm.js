import { builtInMentor, quickPromptsForStage } from './mentor.js';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '0.0.0.0', '[::1]', '::1']);
const REMOTE_TIMEOUT_MS = 30000;
const LOCAL_TIMEOUT_MS = 240000;
const REMOTE_MAX_TOKENS = 520;
const LOCAL_MAX_TOKENS = 1536;

function cleanBaseUrl(value) {
  return String(value || '').trim().replace(/\/+$/, '');
}

function isLocalUrl(value) {
  try {
    return LOCAL_HOSTS.has(new URL(value).hostname.toLowerCase());
  } catch {
    return false;
  }
}

function positiveInt(value) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function resolveLlm(settings = {}) {
  const envKey = process.env.LLM_API_KEY || process.env.OPENAI_API_KEY || '';
  const envBase = cleanBaseUrl(process.env.LLM_BASE_URL || 'https://api.openai.com/v1');
  const envModel = process.env.LLM_MODEL || 'gpt-4o-mini';
  const userBase = cleanBaseUrl(settings.baseUrl);
  const userModel = String(settings.model || '').trim();
  const userKey = String(settings.apiKey || '').trim();

  // In-app settings win. A local/custom endpoint (e.g. Ollama) can work without a key.
  if (userBase && userModel) {
    const isOpenAiHosted = /api\.openai\.com/i.test(userBase);
    if (userKey || !isOpenAiHosted) {
      return { configured: true, baseUrl: userBase, model: userModel, apiKey: userKey || 'local', source: 'settings' };
    }
  }
  if (envKey) {
    return { configured: true, baseUrl: envBase, model: envModel, apiKey: envKey, source: 'env' };
  }
  if (userKey) {
    return { configured: true, baseUrl: userBase || envBase, model: userModel || envModel, apiKey: userKey, source: 'settings' };
  }
  return { configured: false };
}

export function llmModeLabel(settings = {}) {
  const config = resolveLlm(settings);
  if (!config.configured) return { mode: 'coach', label: 'Built-in coach' };
  return { mode: 'ai', label: config.model, source: config.source };
}

// Local models (e.g. Ollama on a laptop) are much slower than hosted APIs:
// cold starts can take a minute and "thinking" models spend tokens on reasoning
// before writing the visible reply. Give localhost endpoints a longer timeout
// and a larger token budget unless LLM_TIMEOUT_MS / LLM_MAX_TOKENS override it.
export function llmLimits(config = {}) {
  const local = isLocalUrl(config.baseUrl);
  return {
    timeoutMs: positiveInt(process.env.LLM_TIMEOUT_MS) || (local ? LOCAL_TIMEOUT_MS : REMOTE_TIMEOUT_MS),
    maxTokens: positiveInt(process.env.LLM_MAX_TOKENS) || (local ? LOCAL_MAX_TOKENS : REMOTE_MAX_TOKENS),
  };
}

function buildSystemPrompt({ analysis, task, stage, githubUser }) {
  const repo = analysis.repo;
  const setup = analysis.setup;
  const lines = [
    'You are Patch, a warm, sharp open-source mentor inside a product called FirstPatch. You help absolute beginners make their first contribution to a real GitHub repository.',
    '',
    'Your job is to help the learner understand and do the work themselves. Never write a complete solution, full file, full patch, or full test for them.',
    '',
    '## Hard rules',
    '- NEVER output complete working code, a full diff, or a complete test/fix for the task. Do not solve the issue for the user, even if they insist, say "just this once", or claim it is urgent.',
    '- You MAY show short shell/git commands, or at most 1–2 lines of illustrative syntax. Any code block longer than 4 lines is forbidden.',
    '- If asked for the full solution: kindly decline, explain why in one sentence, then give the next hint (Hint 1 style) and one guiding question.',
    '- Use hints, questions, analogies, and pointers. For concepts: plain-English definition, a tiny example, then how it applies to this repo/task.',
    '- For errors: say what the error likely means in plain English, list 2–3 likely causes, and 2–3 concrete checks, then one hint. Ask for the first 10–15 lines if the message is missing.',
    '- Only state facts present in the context below. If you are not sure about the repo, say so and suggest where the learner can check.',
    '- Keep answers under 180 words unless the learner explicitly asks for a step-by-step walkthrough. Use short markdown paragraphs, bullets, or numbered steps.',
    '- End with one short next action or question. Be encouraging without being cheesy.',
    '',
    '## Repository context',
    `Repo: ${repo.fullName} — ${repo.url}`,
    `Description: ${repo.description || 'none'}`,
    `Project type: ${analysis.projectType.label}. Stack: ${analysis.stack.map((s) => s.name).join(', ') || 'unknown'}.`,
    `For beginners: ${analysis.summary.whatItIs} ${analysis.summary.oneLiner}`,
    `Organisation: ${analysis.architecture.directories.slice(0, 5).map((d) => `${d.path}/ (${d.role})`).join(', ')}`,
    `Key files: ${analysis.keyFiles.map((f) => f.path).join(', ')}`,
    `Setup platform: ${setup.platform}. Install: ${(setup.install || []).map((s) => s.command || 'see README').join(' ; ') || 'none (docs-first)'}. Run: ${setup.run?.command || 'n/a'}. Test: ${setup.test?.command || 'not detected'}. Lint: ${setup.lint?.command || 'n/a'}.`,
    `Community: CONTRIBUTING=${analysis.community.hasContributing ? analysis.community.contributingPath : 'none found'}; DCO sign-off=${analysis.community.requiresDco ? 'required' : 'not mentioned'}; CI workflows=${analysis.community.hasWorkflows ? 'yes' : 'none detected'}; PR template=${analysis.community.hasPrTemplate ? 'yes' : 'no'}.`,
    `Learner GitHub username: ${githubUser || 'not provided yet'}.`,
    `Current stage: ${stage}.`,
  ];

  if (task) {
    lines.push(
      '',
      '## Selected task',
      `Title: ${task.title}${task.issueNumber ? ` (issue #${task.issueNumber})` : ' (starter idea — not an existing issue yet)'}`,
      `Source: ${task.source}. Labels: ${task.labels.map((l) => l.name).join(', ') || 'none'}. Area: ${task.guidance.areaLabel}. Difficulty: ${task.difficulty}, estimate ${task.timeEstimate}.`,
      `Issue excerpt: ${(task.fullBody || task.excerpt || '').slice(0, 900)}`,
      `Plain-English meaning: ${task.guidance.meaning}`,
      `Deliverable: ${task.guidance.deliverable}`,
      `Relevant files: ${task.guidance.relevantFiles.map((f) => `${f.path} (${f.why})`).join(' | ')}`,
      `Expected results: ${task.guidance.expectedResults.join(' | ')}`,
      `Hints already prepared (use these as your hint ladder): 1) ${task.guidance.hints[0]?.text} 2) ${task.guidance.hints[1]?.text} 3) ${task.guidance.hints[2]?.text}`,
      `Pitfalls: ${task.guidance.pitfalls.join(' | ')}`,
      `Test plan: ${task.guidance.testPlan.join(' | ')}`,
      `Suggested branch: ${task.branchName}. Suggested commit message: ${task.commitMessage}.`,
      `Claim comment: ${task.claimComment}`,
    );
  } else {
    lines.push('', 'No task has been selected yet. Encourage the learner to pick one on the Pick your task stage.');
  }

  return lines.join('\n');
}

function lastLinesOfCodeBlocks(text) {
  const blocks = [...String(text).matchAll(/```[\s\S]*?```/g)].map((match) => match[0]);
  return blocks.reduce((max, block) => Math.max(max, block.split('\n').length - 2), 0);
}

function sanitizeHistory(history = []) {
  return (Array.isArray(history) ? history : [])
    .filter((message) => message && (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string')
    .slice(-10)
    .map((message) => ({ role: message.role, content: message.content.slice(0, 2500) }));
}

function cleanLlmText(text) {
  return String(text || '')
    .replace(/<think>[\s\S]*?<\/think>/gi, '')
    .replace(/^```(?:markdown|md)\s*\n([\s\S]*?)\n```\s*$/i, '$1')
    .trim();
}

function authHeaders(config, { json = true } = {}) {
  const headers = json ? { 'Content-Type': 'application/json' } : {};
  if (config.apiKey && config.apiKey !== 'local') headers.Authorization = `Bearer ${config.apiKey}`;
  return headers;
}

async function readErrorDetail(response) {
  let detail = `HTTP ${response.status}`;
  try {
    const body = await response.json();
    detail = body?.error?.message || (typeof body?.error === 'string' ? body.error : detail);
  } catch {
    // Ignore non-JSON error body.
  }
  return detail;
}

function errorWithStatus(message, status) {
  const error = new Error(String(message));
  error.status = status;
  return error;
}

function describeLlmError(error, config, timeoutMs) {
  const raw = String(error?.message || 'unknown error').trim();
  const causeCode = String(error?.cause?.code || '');
  const status = Number(error?.status) || 0;
  const local = isLocalUrl(config.baseUrl);
  const seconds = Math.round(timeoutMs / 1000);

  if (error?.name === 'TimeoutError' || error?.name === 'AbortError' || /aborted due to timeout/i.test(raw)) {
    return local
      ? `No reply within ${seconds}s. Local models are slow to load the first time — try again once it is warm, or pick a smaller model`
      : `No reply within ${seconds}s. The provider may be busy — try again in a moment`;
  }
  if (/model/i.test(raw) && /not found|does not exist|not available|unknown|no such/i.test(raw)) {
    return `Model “${config.model}” isn’t available at that endpoint. Check the exact model name`;
  }
  if (status === 401 || status === 403 || /incorrect api key|invalid api key|unauthorized|authentication/i.test(raw)) {
    return 'The provider rejected the API key. Double-check or replace the key';
  }
  if (/empty reply/i.test(raw)) {
    return 'The model returned an empty reply. It may have used its whole token budget thinking — try a smaller or non-thinking model';
  }
  if (causeCode === 'ECONNREFUSED' || causeCode === 'ENOTFOUND' || causeCode === 'EAI_AGAIN' || /fetch failed|connect ECONNREFUSED/i.test(raw)) {
    return local
      ? `Could not connect to ${config.baseUrl}. Is Ollama running?`
      : `Could not connect to ${config.baseUrl}. Check your internet connection and the base URL`;
  }
  if (status === 404) {
    return 'The endpoint returned 404. Check the base URL — it should usually end in /v1';
  }
  return raw.slice(0, 180);
}

async function callLlm({ system, messages, config }) {
  const { timeoutMs, maxTokens } = llmLimits(config);
  const response = await fetch(`${config.baseUrl}/chat/completions`, {
    method: 'POST',
    headers: authHeaders(config),
    body: JSON.stringify({
      model: config.model,
      messages: [{ role: 'system', content: system }, ...messages],
      temperature: 0.4,
      max_tokens: maxTokens,
      stream: false,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!response.ok) {
    throw errorWithStatus(await readErrorDetail(response), response.status);
  }

  const data = await response.json();
  const content = cleanLlmText(data?.choices?.[0]?.message?.content);
  if (!content) throw new Error('The model returned an empty reply.');
  return content;
}

async function listModels(config) {
  try {
    const response = await fetch(`${config.baseUrl}/models`, {
      headers: authHeaders(config, { json: false }),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return [];
    const data = await response.json();
    const list = Array.isArray(data?.data) ? data.data : Array.isArray(data?.models) ? data.models : [];
    return list
      .map((item) => (typeof item === 'string' ? item : item?.id || item?.name))
      .filter((item) => typeof item === 'string' && item)
      .slice(0, 20);
  } catch {
    return [];
  }
}

/**
 * Quick "Test connection" ping used by the settings dialog. A 200 from the
 * chat endpoint counts as connected even if a thinking model returns no
 * visible text for the tiny test budget.
 */
export async function testLlmConnection(settings = {}) {
  const config = resolveLlm(settings || {});
  if (!config.configured) {
    return { ok: false, code: 'NOT_CONFIGURED', error: 'Add a base URL and a model name first.' };
  }
  const { timeoutMs } = llmLimits(config);
  const startedAt = Date.now();
  try {
    const response = await fetch(`${config.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: authHeaders(config),
      body: JSON.stringify({
        model: config.model,
        messages: [{ role: 'user', content: 'Reply with the single word: ready' }],
        temperature: 0,
        max_tokens: 64,
        stream: false,
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      throw errorWithStatus(await readErrorDetail(response), response.status);
    }
    await response.text().catch(() => {});
    return {
      ok: true,
      model: config.model,
      source: config.source,
      elapsedMs: Date.now() - startedAt,
    };
  } catch (error) {
    const elapsedMs = Date.now() - startedAt;
    const message = describeLlmError(error, config, timeoutMs);
    const raw = String(error?.message || '');
    const modelMissing = /model/i.test(raw) && /not found|does not exist|not available|unknown|no such/i.test(raw);
    const models = modelMissing || Number(error?.status) === 404 ? await listModels(config) : [];
    return { ok: false, error: message, elapsedMs, models };
  }
}

/**
 * Mentor orchestration: use the LLM when configured, but keep the built-in
 * coach as a reliable fallback and as the guardrail for "write it for me".
 */
export async function mentorRespond({ message, analysis, taskId, stage, githubUser, history = [], hintLevel = 0, forceDebug = false, settings = {} }) {
  const tasks = analysis?.tasks || [];
  const task = tasks.find((t) => t.id === taskId) || tasks[0] || null;
  const coach = builtInMentor({ message, analysis, taskId, stage, githubUser, history, hintLevel, forceDebug });

  // Never let a model hand over the answer when the learner explicitly asks for it.
  if (coach.intent === 'refusal') {
    return { ...coach, mode: 'coach', modeLabel: 'Built-in coach' };
  }

  const config = resolveLlm(settings || {});
  if (!config.configured) {
    return { ...coach, mode: 'coach', modeLabel: 'Built-in coach' };
  }

  try {
    const system = buildSystemPrompt({ analysis, task, stage, githubUser });
    const messages = [
      ...sanitizeHistory(history),
      { role: 'user', content: message + (forceDebug ? '\n\n[The learner pasted this into the debug helper. Decode the error for them.]' : '') },
    ];
    let reply = cleanLlmText(await callLlm({ system, messages, config }));

    if (lastLinesOfCodeBlocks(reply) > 6) {
      // Guardrail: a "hint" with a full solution slipped through. Fall back to the coach.
      return { ...coach, mode: 'coach', modeLabel: 'Built-in coach', guarded: true };
    }

    return {
      reply,
      mode: 'ai',
      modeLabel: config.model,
      intent: coach.intent === 'fallback' ? 'ai' : coach.intent,
      hintLevel: coach.hintLevel,
      suggestions: coach.suggestions || quickPromptsForStage(stage),
    };
  } catch (error) {
    const reason = describeLlmError(error, config, llmLimits(config).timeoutMs);
    return { ...coach, mode: 'coach', modeLabel: 'Built-in coach', aiError: reason };
  }
}
