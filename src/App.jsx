import { useCallback, useEffect, useRef, useState } from 'react';
import Landing from './components/Landing.jsx';
import LoadingScreen from './components/LoadingScreen.jsx';
import Workspace from './components/Workspace.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import { analyzeRepo, askMentor, runReview, ApiError } from './lib/api.js';
import { loadSession, saveSession, clearSession, loadSettings, saveSettings } from './lib/storage.js';
import { STAGES } from './lib/journey.js';
import { initialDraft, draftKey, sanitizeUsername } from './lib/draft.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function makeId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function normalizeSession(raw) {
  if (!raw || !raw.analysis || raw.analysis.version !== 1) return null;
  const analysis = raw.analysis;
  const tasks = Array.isArray(analysis.tasks) ? analysis.tasks : [];
  const selectedTaskId = tasks.some((task) => task.id === raw.selectedTaskId) ? raw.selectedTaskId : (tasks[0]?.id || null);
  const task = tasks.find((item) => item.id === selectedTaskId) || tasks[0] || null;
  const stage = STAGES.some((item) => item.id === raw.stage) ? raw.stage : 'understand';
  return {
    version: 1,
    analysis,
    stage,
    selectedTaskId,
    progress: raw.progress && typeof raw.progress === 'object' ? raw.progress : {},
    githubUser: sanitizeUsername(raw.githubUser || ''),
    chat: Array.isArray(raw.chat) ? raw.chat.filter((message) => message && (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string') : [],
    hintsRevealed: Number.isFinite(Number(raw.hintsRevealed)) ? Math.max(0, Math.min(3, Number(raw.hintsRevealed))) : 0,
    draft: raw.draft && typeof raw.draft === 'object' ? {
      ...initialDraft(analysis, task),
      ...raw.draft,
      selfReview: { ...initialDraft(analysis, task).selfReview, ...(raw.draft.selfReview || {}) },
    } : initialDraft(analysis, task),
    review: raw.review && typeof raw.review === 'object' ? raw.review : null,
    reviewKey: typeof raw.reviewKey === 'string' ? raw.reviewKey : null,
    reviewError: '',
  };
}

function looksLikeRepoInput(value) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (/^git@github\.com:[\w.-]+\/[\w.-]+?(\.git)?$/i.test(text)) return text;
  if (/^(?:https?:\/\/)?(?:www\.)?github\.com\/[\w.-]+\/[\w.-]+\/?$/i.test(text)) return text;
  if (/^[\w.-]+\/[\w.-]+$/.test(text)) return text;
  return '';
}

function repoNameFromInput(value, demo) {
  if (demo) return 'mdn/content';
  const text = String(value || '').trim();
  const match = text.match(/github\.com[/:]([\w.-]+)\/([\w.-]+?)(?:\.git)?(?:\/)?$/i) || text.match(/^([\w.-]+)\/([\w.-]+)$/);
  return match ? `${match[1]}/${match[2]}` : 'your repository';
}

function friendlyError(error) {
  if (error instanceof ApiError) return { message: error.message, hint: error.hint, code: error.code };
  return { message: 'Something unexpected went wrong while reading that repository.', hint: 'Please try again in a moment.', code: 'UNKNOWN' };
}

export default function App() {
  const [session, setSession] = useState(() => normalizeSession(loadSession()));
  const [phase, setPhase] = useState(() => (session ? 'workspace' : 'landing'));
  const [loading, setLoading] = useState(null);
  const [landingError, setLandingError] = useState(null);
  const [settings, setSettings] = useState(() => loadSettings());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [chatBusy, setChatBusy] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [envLlm, setEnvLlm] = useState(null);
  const chatBusyRef = useRef(false);
  const reviewBusyRef = useRef(false);

  // Know whether the server has an LLM configured through .env so the badge is honest.
  useEffect(() => {
    let cancelled = false;
    fetch('/api/health')
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!cancelled && data?.llm) setEnvLlm(data.llm);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  // Persist the journey so a refresh or accidental tab close never loses work.
  useEffect(() => {
    if (!session) return undefined;
    const timer = window.setTimeout(() => saveSession(session), 180);
    return () => window.clearTimeout(timer);
  }, [session]);

  const updateSession = useCallback((updater) => {
    setSession((prev) => {
      if (!prev) return prev;
      return typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
    });
  }, []);

  const handleAnalyze = useCallback(async (rawUrl, { demo = false } = {}) => {
    setLandingError(null);

    if (!demo) {
      const trimmed = String(rawUrl || '').trim();
      if (!trimmed) {
        setLandingError({ message: 'Paste a GitHub repository link first.', hint: 'It should look like https://github.com/owner/repo — or try the demo below.', code: 'INVALID_URL' });
        return;
      }
      if (!looksLikeRepoInput(trimmed)) {
        setLandingError({ message: 'That doesn’t look like a GitHub repository link.', hint: 'Paste a full link like https://github.com/owner/repo — or just owner/repo.', code: 'INVALID_URL' });
        return;
      }
    }

    const repoName = repoNameFromInput(rawUrl, demo);
    setLoading({ repoName, demo });
    setPhase('loading');
    window.scrollTo({ top: 0 });

    try {
      const [analysis] = await Promise.all([
        analyzeRepo({ repoUrl: String(rawUrl || '').trim(), demo }),
        sleep(demo ? 1100 : 1350),
      ]);
      setSession((prev) => {
        const tasks = Array.isArray(analysis.tasks) ? analysis.tasks : [];
        const task = tasks[0] || null;
        return {
          version: 1,
          analysis,
          stage: 'understand',
          selectedTaskId: task?.id || null,
          progress: {},
          githubUser: sanitizeUsername(prev?.githubUser || ''),
          chat: [],
          hintsRevealed: 0,
          draft: initialDraft(analysis, task),
          review: null,
          reviewKey: null,
          reviewError: '',
        };
      });
      setLoading(null);
      setPhase('workspace');
    } catch (error) {
      setLandingError(friendlyError(error));
      setLoading(null);
      setPhase('landing');
    }
  }, []);

  const handleToggleCheck = useCallback((checkId) => {
    updateSession((prev) => ({
      ...prev,
      progress: { ...prev.progress, [checkId]: !prev.progress[checkId] },
    }));
  }, [updateSession]);

  const handleNavigate = useCallback((stageId) => {
    if (!STAGES.some((stage) => stage.id === stageId)) return;
    updateSession({ stage: stageId });
  }, [updateSession]);

  const handleSelectTask = useCallback((taskId) => {
    updateSession((prev) => {
      if (prev.selectedTaskId === taskId) return prev;
      const task = (prev.analysis.tasks || []).find((item) => item.id === taskId);
      if (!task) return prev;
      return {
        ...prev,
        selectedTaskId: taskId,
        hintsRevealed: 0,
        draft: initialDraft(prev.analysis, task),
        review: null,
        reviewKey: null,
        reviewError: '',
        chat: [],
      };
    });
  }, [updateSession]);

  const handleGithubUserChange = useCallback((value) => {
    updateSession({ githubUser: sanitizeUsername(value) });
  }, [updateSession]);

  const handleRevealHint = useCallback(() => {
    updateSession((prev) => {
      const task = (prev.analysis.tasks || []).find((item) => item.id === prev.selectedTaskId) || prev.analysis.tasks?.[0];
      const total = task?.guidance?.hints?.length || 3;
      return { ...prev, hintsRevealed: Math.min(total, (prev.hintsRevealed || 0) + 1) };
    });
  }, [updateSession]);

  const handleAsk = useCallback(async (rawMessage, options = {}) => {
    if (!session || chatBusyRef.current) return null;
    const message = String(rawMessage || '').trim();
    if (!message) return null;

    const current = session;
    const tasks = current.analysis.tasks || [];
    const task = tasks.find((item) => item.id === current.selectedTaskId) || tasks[0] || null;
    const totalHints = task?.guidance?.hints?.length || 3;
    const history = current.chat.slice(-12).map((item) => ({ role: item.role, content: item.content }));
    const apiSettings = settings.baseUrl && settings.model
      ? { baseUrl: settings.baseUrl, model: settings.model, apiKey: settings.apiKey || '' }
      : {};

    chatBusyRef.current = true;
    setChatBusy(true);
    updateSession((prev) => ({
      ...prev,
      chat: [...prev.chat, { id: makeId(), role: 'user', content: message, debug: Boolean(options.forceDebug) }],
    }));

    try {
      const result = await askMentor({
        message,
        analysis: current.analysis,
        taskId: task?.id || null,
        stage: current.stage,
        githubUser: sanitizeUsername(current.githubUser || ''),
        history,
        hintLevel: current.hintsRevealed || 0,
        forceDebug: Boolean(options.forceDebug),
        settings: apiSettings,
      });

      let fallbackNote = '';
      if (result.aiError) fallbackNote = `AI boost couldn’t be reached: ${String(result.aiError).slice(0, 220).replace(/\.+$/, '')}. The built-in coach answered instead.`;
      else if (result.guarded) fallbackNote = 'That AI reply looked too much like a full answer, so the built-in coach stepped in.';
      else if (result.mode === 'ai' && result.guarded === false) fallbackNote = '';

      const assistant = {
        id: makeId(),
        role: 'assistant',
        content: result.reply,
        mode: result.mode,
        modeLabel: result.modeLabel,
        intent: result.intent,
        suggestions: Array.isArray(result.suggestions) ? result.suggestions : [],
        fallbackNote,
      };

      updateSession((prev) => {
        if (prev.selectedTaskId !== current.selectedTaskId) return prev;
        const nextHints = result.intent === 'hint' && result.hintLevel
          ? Math.max(prev.hintsRevealed || 0, Math.min(totalHints, result.hintLevel))
          : prev.hintsRevealed;
        return {
          ...prev,
          chat: [...prev.chat, assistant],
          hintsRevealed: nextHints,
        };
      });
      return result;
    } catch (error) {
      const messageText = error instanceof ApiError
        ? error.message
        : 'I could not reach the mentor just now.';
      const hint = error instanceof ApiError && error.hint ? ` ${error.hint}` : ' Check that the FirstPatch server is still running, then try again.';
      updateSession((prev) => ({
        ...prev,
        chat: [
          ...prev.chat,
          {
            id: makeId(),
            role: 'assistant',
            content: `**Patch stepped away for a second.** ${messageText}${hint}`,
            intent: 'error',
            error: true,
            suggestions: [],
          },
        ],
      }));
      if (options.forceDebug) throw error;
      return null;
    } finally {
      chatBusyRef.current = false;
      setChatBusy(false);
    }
  }, [session, settings, updateSession]);

  const handleDebug = useCallback((text) => handleAsk(text, { forceDebug: true }), [handleAsk]);

  const handleClearChat = useCallback(() => {
    updateSession({ chat: [] });
  }, [updateSession]);

  const handleDraftChange = useCallback((nextDraft) => {
    updateSession({ draft: nextDraft, reviewError: '' });
  }, [updateSession]);

  const handleRegenerateDraft = useCallback(() => {
    updateSession((prev) => {
      const task = (prev.analysis.tasks || []).find((item) => item.id === prev.selectedTaskId) || prev.analysis.tasks?.[0];
      const ok = typeof window === 'undefined' || window.confirm('Reset the PR title, description, and self-review to the task template? Your current text will be replaced.');
      if (!ok) return prev;
      return { ...prev, draft: initialDraft(prev.analysis, task), review: null, reviewKey: null, reviewError: '' };
    });
  }, [updateSession]);

  const handleRunReview = useCallback(async () => {
    if (!session || reviewBusyRef.current) return;
    const current = session;
    reviewBusyRef.current = true;
    setReviewBusy(true);
    updateSession({ reviewError: '' });
    try {
      const result = await runReview({
        analysis: current.analysis,
        taskId: current.selectedTaskId,
        draft: current.draft,
      });
      const key = draftKey(current.draft);
      updateSession((prev) => {
        if (prev.selectedTaskId !== current.selectedTaskId) return prev;
        return { ...prev, review: result, reviewKey: key, reviewError: '' };
      });
    } catch (error) {
      const message = error instanceof ApiError ? `${error.message}${error.hint ? ` ${error.hint}` : ''}` : 'The pre-flight review could not run. Check that the server is running and try again.';
      updateSession({ reviewError: message });
    } finally {
      reviewBusyRef.current = false;
      setReviewBusy(false);
    }
  }, [session, updateSession]);

  const handleOpenPR = useCallback(() => {
    updateSession((prev) => ({ ...prev, progress: { ...prev.progress, 'review-submitted': true } }));
  }, [updateSession]);

  const handleGoHome = useCallback(() => {
    setPhase('landing');
    window.scrollTo({ top: 0 });
  }, []);

  const handleResume = useCallback(() => {
    if (session) {
      setPhase('workspace');
      window.scrollTo({ top: 0 });
    }
  }, [session]);

  const handleSaveSettings = useCallback((next) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const handleClearSettings = useCallback(() => {
    const empty = { baseUrl: '', model: '', apiKey: '' };
    setSettings(empty);
    saveSettings(empty);
  }, []);

  function handleDemo() {
    handleAnalyze('', { demo: true });
  }

  if (phase === 'loading' && loading) {
    return <LoadingScreen repoName={loading.repoName} demo={loading.demo} />;
  }

  if (phase === 'workspace' && session) {
    const tasks = session.analysis.tasks || [];
    const task = tasks.find((item) => item.id === session.selectedTaskId) || tasks[0] || null;
    return (
      <>
        <Workspace
          session={session}
          task={task}
          settings={settings}
          envLlm={envLlm}
          chatBusy={chatBusy}
          reviewBusy={reviewBusy}
          onGoHome={handleGoHome}
          onNavigate={handleNavigate}
          onToggleCheck={handleToggleCheck}
          onSelectTask={handleSelectTask}
          onGithubUserChange={handleGithubUserChange}
          onRevealHint={handleRevealHint}
          onAsk={handleAsk}
          onDebug={handleDebug}
          onClearChat={handleClearChat}
          onDraftChange={handleDraftChange}
          onRegenerateDraft={handleRegenerateDraft}
          onRunReview={handleRunReview}
          onOpenPR={handleOpenPR}
          onOpenSettings={() => setSettingsOpen(true)}
        />
        <SettingsModal
          open={settingsOpen}
          settings={settings}
          onClose={() => setSettingsOpen(false)}
          onSave={handleSaveSettings}
          onClear={handleClearSettings}
        />
      </>
    );
  }

  return (
    <>
      <Landing
        onSubmit={(url) => handleAnalyze(url)}
        onDemo={handleDemo}
        loading={false}
        error={landingError}
        resume={session ? { repo: session.analysis.repo, stage: session.stage, progress: session.progress } : null}
        onResume={handleResume}
      />
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onSave={handleSaveSettings}
        onClear={handleClearSettings}
      />
    </>
  );
}
