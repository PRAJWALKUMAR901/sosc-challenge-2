import express from 'express';
import cors from 'cors';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppError, fetchRepoBundle, fetchSourceFile, parseRepoUrl } from './github.js';
import { analyzeRepository } from './analyzer.js';
import { mentorRespond, llmModeLabel, testLlmConnection } from './llm.js';
import { reviewDraft } from './review.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const DEMO_FIXTURE = path.join(__dirname, 'fixtures', 'demo-bundle.json');
const CACHE_TTL_MS = 10 * 60 * 1000;
const STAGES = new Set(['understand', 'task', 'setup', 'build', 'test', 'ship', 'review']);

// Load .env when present (Node 20.12+). Missing file is fine.
try {
  if (fs.existsSync(path.join(ROOT, '.env'))) process.loadEnvFile(path.join(ROOT, '.env'));
} catch (error) {
  console.warn('[firstpatch] Could not read .env:', error.message);
}

const cache = new Map();
const sourceCache = new Map();
const SOURCE_CACHE_TTL_MS = 5 * 60 * 1000;
let demoAnalysis = null;

function getCached(key) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.time > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.value;
}

function setCached(key, value) {
  if (cache.size > 50) {
    const oldest = [...cache.entries()].sort((a, b) => a[1].time - b[1].time)[0];
    if (oldest) cache.delete(oldest[0]);
  }
  cache.set(key, { time: Date.now(), value });
}

function getCachedSource(key) {
  const hit = sourceCache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.time > SOURCE_CACHE_TTL_MS) {
    sourceCache.delete(key);
    return null;
  }
  return hit.value;
}

function setCachedSource(key, value) {
  if (sourceCache.size > 40) {
    const oldest = [...sourceCache.entries()].sort((a, b) => a[1].time - b[1].time)[0];
    if (oldest) sourceCache.delete(oldest[0]);
  }
  sourceCache.set(key, { time: Date.now(), value });
}

export function getDemoAnalysis() {
  if (demoAnalysis) return demoAnalysis;
  if (!fs.existsSync(DEMO_FIXTURE)) {
    throw new AppError('The demo snapshot has not been created yet.', {
      code: 'DEMO_MISSING',
      status: 503,
      hint: 'Run `npm run snapshot` once while online, or paste any public GitHub repo URL instead.',
    });
  }
  const bundle = JSON.parse(fs.readFileSync(DEMO_FIXTURE, 'utf8'));
  demoAnalysis = { ...analyzeRepository(bundle), isDemo: true };
  return demoAnalysis;
}

function isValidAnalysis(analysis) {
  return Boolean(
    analysis
    && typeof analysis === 'object'
    && analysis.version === 1
    && analysis.repo
    && typeof analysis.repo.fullName === 'string'
    && typeof analysis.repo.name === 'string'
    && analysis.summary
    && analysis.setup
    && Array.isArray(analysis.tasks)
    && Array.isArray(analysis.stack),
  );
}

function sanitizeSettings(settings) {
  if (!settings || typeof settings !== 'object') return {};
  const out = {};
  if (typeof settings.baseUrl === 'string' && settings.baseUrl.trim()) {
    const value = settings.baseUrl.trim().slice(0, 300);
    let parsed;
    try {
      parsed = new URL(value);
    } catch {
      throw new AppError('The custom AI base URL is not a valid URL.', { code: 'BAD_SETTINGS', status: 400, hint: 'It should look like https://api.openai.com/v1 or http://localhost:11434/v1' });
    }
    const localHost = ['localhost', '127.0.0.1', '0.0.0.0', '[::1]', '::1'].includes(parsed.hostname);
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && localHost)) {
      throw new AppError('Custom AI endpoints must use HTTPS (plain HTTP is only allowed for localhost).', { code: 'BAD_SETTINGS', status: 400 });
    }
    out.baseUrl = value;
  }
  if (typeof settings.model === 'string' && settings.model.trim()) out.model = settings.model.trim().slice(0, 120);
  if (typeof settings.apiKey === 'string' && settings.apiKey.trim()) out.apiKey = settings.apiKey.trim().slice(0, 400);
  return out;
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: true }));
  app.use(express.json({ limit: '2mb' }));

  app.use('/api', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'firstpatch',
      githubToken: Boolean(process.env.GITHUB_TOKEN),
      llm: llmModeLabel({}),
      demoReady: fs.existsSync(DEMO_FIXTURE),
    });
  });

  app.post('/api/analyze', async (req, res, next) => {
    try {
      const { repoUrl, demo, refresh } = req.body || {};

      if (demo === true) {
        return res.json(getDemoAnalysis());
      }

      if (typeof repoUrl !== 'string' || repoUrl.length > 500) {
        throw new AppError('Paste a GitHub repository link to get started.', { code: 'INVALID_URL', status: 400, hint: 'It should look like https://github.com/owner/repo' });
      }

      const parsed = parseRepoUrl(repoUrl);
      const key = parsed.fullName.toLowerCase();
      if (!refresh) {
        const cached = getCached(key);
        if (cached) return res.json({ ...cached, cached: true });
      }

      const bundle = await fetchRepoBundle(repoUrl);
      const analysis = analyzeRepository(bundle);
      setCached(key, analysis);
      return res.json(analysis);
    } catch (error) {
      return next(error);
    }
  });

  // Read-only file preview used by the "Preview" buttons in the code map.
  app.post('/api/source', async (req, res, next) => {
    try {
      const { repo, ref, path } = req.body || {};
      if (typeof repo !== 'string' || !repo.trim() || typeof path !== 'string' || !path.trim()) {
        throw new AppError('Choose a file to preview.', {
          code: 'BAD_PATH',
          status: 400,
          hint: 'Use the Preview button next to a file in the list.',
        });
      }
      if (ref != null && typeof ref !== 'string') {
        throw new AppError('That branch name is not valid.', { code: 'BAD_REF', status: 400 });
      }
      const parsed = parseRepoUrl(repo);
      if (path.length > 400 || (ref && ref.length > 200)) {
        throw new AppError('Choose a file to preview.', { code: 'BAD_PATH', status: 400 });
      }
      const key = `${parsed.fullName}|${ref || ''}|${path}`;
      const cached = getCachedSource(key);
      if (cached) return res.json({ ...cached, cached: true });

      const file = await fetchSourceFile({ repo: parsed.fullName, ref: ref || undefined, path });
      setCachedSource(key, file);
      return res.json(file);
    } catch (error) {
      return next(error);
    }
  });

  // Lets the settings dialog verify AI settings before the learner relies on them.
  app.post('/api/mentor/test', async (req, res, next) => {
    try {
      const settings = sanitizeSettings(req.body?.settings ?? req.body);
      return res.json(await testLlmConnection(settings));
    } catch (error) {
      return next(error);
    }
  });

  app.post('/api/mentor', async (req, res, next) => {
    try {
      const { message, analysis, taskId, stage, githubUser, history, hintLevel, forceDebug, settings } = req.body || {};
      if (!isValidAnalysis(analysis)) {
        throw new AppError('First analyze a repository before asking the mentor.', { code: 'NO_ANALYSIS', status: 400, hint: 'Go back to the start and paste a GitHub repo URL.' });
      }
      if (typeof message !== 'string' || !message.trim()) {
        throw new AppError('Type a question for Patch first.', { code: 'EMPTY_MESSAGE', status: 400 });
      }
      if (message.length > 6000) {
        throw new AppError('That message is too long for the mentor. Paste just the first 10–15 lines of an error.', { code: 'MESSAGE_TOO_LONG', status: 400 });
      }

      const safeHistory = (Array.isArray(history) ? history : [])
        .filter((item) => item && typeof item.content === 'string')
        .slice(-12)
        .map((item) => ({ role: item.role === 'assistant' ? 'assistant' : 'user', content: item.content.slice(0, 2500) }));

      const cleanUser = typeof githubUser === 'string' ? githubUser.trim().replace(/[^A-Za-z0-9-]/g, '').slice(0, 39) : '';
      const result = await mentorRespond({
        message: message.trim(),
        analysis,
        taskId: typeof taskId === 'string' ? taskId : null,
        stage: STAGES.has(stage) ? stage : 'understand',
        githubUser: cleanUser,
        history: safeHistory,
        hintLevel: Number.isFinite(Number(hintLevel)) ? Math.max(0, Math.min(3, Number(hintLevel))) : 0,
        forceDebug: Boolean(forceDebug),
        settings: sanitizeSettings(settings),
      });
      return res.json(result);
    } catch (error) {
      return next(error);
    }
  });

  app.post('/api/review', (req, res, next) => {
    try {
      const { analysis, taskId, draft } = req.body || {};
      if (!isValidAnalysis(analysis)) {
        throw new AppError('First analyze a repository before running a review.', { code: 'NO_ANALYSIS', status: 400 });
      }
      if (!draft || typeof draft !== 'object') {
        throw new AppError('Fill in the pull request draft before running the review.', { code: 'NO_DRAFT', status: 400 });
      }
      const safeDraft = {
        title: typeof draft.title === 'string' ? draft.title.slice(0, 200) : '',
        description: typeof draft.description === 'string' ? draft.description.slice(0, 12000) : '',
        testNotes: typeof draft.testNotes === 'string' ? draft.testNotes.slice(0, 2000) : '',
        filesChanged: typeof draft.filesChanged === 'string' ? draft.filesChanged.slice(0, 4000) : '',
        selfReview: {
          readDiff: Boolean(draft.selfReview?.readDiff),
          testsPassed: Boolean(draft.selfReview?.testsPassed),
          noStrayFiles: Boolean(draft.selfReview?.noStrayFiles),
          issueLinked: Boolean(draft.selfReview?.issueLinked),
        },
      };
      return res.json(reviewDraft({ analysis, taskId, draft: safeDraft }));
    } catch (error) {
      return next(error);
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'That API route does not exist.', hint: '' } });
  });

  if (fs.existsSync(DIST)) {
    app.use(express.static(DIST, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res.sendFile(path.join(DIST, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.type('text/plain').send('FirstPatch API is running. Start the Vite dev server with `npm run dev` or build the UI with `npm run build` then restart.');
    });
  }

  // Central error handler.
  app.use((error, _req, res, _next) => {
    if (error instanceof AppError) {
      return res.status(error.status).json({ error: { code: error.code, message: error.message, hint: error.hint || '' } });
    }
    if (error?.type === 'entity.too.large') {
      return res.status(413).json({ error: { code: 'TOO_LARGE', message: 'That request is too large.', hint: 'Try a smaller error excerpt.' } });
    }
    if (error instanceof SyntaxError && 'body' in error) {
      return res.status(400).json({ error: { code: 'BAD_JSON', message: 'The request body was not valid JSON.', hint: '' } });
    }
    if (error?.name === 'TimeoutError' || error?.name === 'AbortError') {
      return res.status(504).json({ error: { code: 'TIMEOUT', message: 'GitHub took too long to respond.', hint: 'Check your connection and try again in a moment.' } });
    }
    console.error('[firstpatch] Unhandled error:', error);
    return res.status(500).json({ error: { code: 'INTERNAL', message: 'Something went wrong on our side.', hint: 'Please try again. If it keeps happening, restart the server and check the terminal logs.' } });
  });

  return app;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT) || 8787;
  const app = createApp();
  app.listen(port, () => {
    console.log(`\n  FirstPatch API ready on http://localhost:${port}`);
    console.log(`  GitHub token: ${process.env.GITHUB_TOKEN ? 'configured' : 'not set (60 requests/hour)'}`);
    console.log(`  Mentor: ${process.env.LLM_API_KEY || process.env.OPENAI_API_KEY ? 'AI boost from .env available' : 'built-in coach (works offline)'}\n`);
  });
}

export default createApp;
