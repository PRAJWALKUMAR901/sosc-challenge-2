import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle, Bot, Check, CheckCircle2, Eye, EyeOff, KeyRound, RefreshCw, Server, Sparkles, X, Zap,
} from 'lucide-react';
import { ApiError, testMentorConnection } from '../lib/api.js';

const PRESETS = [
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini', needsKey: true },
  { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', model: 'openai/gpt-4o-mini', needsKey: true },
  { id: 'ollama', label: 'Ollama (local)', baseUrl: 'http://localhost:11434/v1', model: 'llama3.2', needsKey: false },
  { id: 'custom', label: 'Custom', baseUrl: '', model: '', needsKey: false },
];

function isLocalUrl(value) {
  try {
    const url = new URL(value);
    return ['localhost', '127.0.0.1', '0.0.0.0', '[::1]'].includes(url.hostname);
  } catch {
    return false;
  }
}

export default function SettingsModal({ open, settings, onClose, onSave, onClear }) {
  const [baseUrl, setBaseUrl] = useState(settings.baseUrl || '');
  const [model, setModel] = useState(settings.model || '');
  const [apiKey, setApiKey] = useState(settings.apiKey || '');
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState(null);
  const testSeq = useRef(0);
  const feedbackRef = useRef(null);

  // Keep the connection-test result visible on short screens where the modal body scrolls.
  useEffect(() => {
    if ((error || testResult || testing) && feedbackRef.current) {
      feedbackRef.current.scrollIntoView({ block: 'nearest' });
    }
  }, [error, testResult, testing]);

  // Load saved settings only when the dialog opens, so a background re-render
  // never wipes what the learner is typing or resets a running connection test.
  useEffect(() => {
    if (!open) return;
    testSeq.current += 1;
    setBaseUrl(settings.baseUrl || '');
    setModel(settings.model || '');
    setApiKey(settings.apiKey || '');
    setError('');
    setShowKey(false);
    setTesting(false);
    setTestResult(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const activePreset = PRESETS.find((preset) => preset.baseUrl && preset.baseUrl === baseUrl)?.id || (baseUrl ? 'custom' : '');

  function touch() {
    testSeq.current += 1;
    setError('');
    setTestResult(null);
    setTesting(false);
  }

  function applyPreset(preset) {
    touch();
    if (preset.id === 'custom') {
      setBaseUrl('');
      setModel('');
      return;
    }
    setBaseUrl(preset.baseUrl);
    setModel(preset.model);
  }

  function buildSettings({ allowEmpty = false } = {}) {
    const cleanBase = baseUrl.trim().replace(/\/+$/, '');
    const cleanModel = model.trim();
    const cleanKey = apiKey.trim();
    if (!cleanBase && !cleanModel && !cleanKey) {
      if (allowEmpty) return { empty: true };
      setError('Add a base URL and a model name to test the AI boost.');
      return null;
    }
    if (!cleanBase || !cleanModel) {
      setError('Add both a base URL and a model name to turn on AI boost.');
      return null;
    }
    let parsed;
    try {
      parsed = new URL(cleanBase);
    } catch {
      setError('That base URL is not valid. It should look like https://api.openai.com/v1');
      return null;
    }
    if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLocalUrl(cleanBase))) {
      setError('Use an HTTPS URL. Plain HTTP is only allowed for a model running on your own machine (localhost).');
      return null;
    }
    if (/api\.openai\.com/i.test(parsed.hostname) && !cleanKey) {
      setError('OpenAI needs an API key. Add one below, or choose a different provider.');
      return null;
    }
    return { baseUrl: cleanBase, model: cleanModel, apiKey: cleanKey };
  }

  function save() {
    setError('');
    setTestResult(null);
    const next = buildSettings({ allowEmpty: true });
    if (!next) return;
    if (next.empty) {
      onClear();
      onClose();
      return;
    }
    onSave(next);
    onClose();
  }

  async function runTest() {
    if (testing) return;
    setError('');
    setTestResult(null);
    const next = buildSettings();
    if (!next) return;
    const seq = ++testSeq.current;
    setTesting(true);
    try {
      const result = await testMentorConnection(next);
      if (testSeq.current !== seq) return;
      if (result.ok) {
        const seconds = Math.max(0.1, Number(result.elapsedMs || 0) / 1000).toFixed(1);
        setTestResult({ ok: true, message: `Connected — ${result.model} replied in ${seconds}s.`, models: [] });
      } else {
        setTestResult({
          ok: false,
          message: result.error || 'The model could not be reached.',
          models: Array.isArray(result.models) ? result.models : [],
        });
      }
    } catch (err) {
      if (testSeq.current !== seq) return;
      const message = err instanceof ApiError
        ? `${err.message}${err.hint ? ` ${err.hint}` : ''}`
        : 'Could not run the connection test. Check that the FirstPatch server is running.';
      setTestResult({ ok: false, message, models: [] });
    } finally {
      if (testSeq.current === seq) setTesting(false);
    }
  }

  function clear() {
    touch();
    setBaseUrl('');
    setModel('');
    setApiKey('');
    onClear();
    onClose();
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="settings-title">
        <div className="modal-head">
          <div>
            <span className="section-kicker">Optional upgrade</span>
            <h2 id="settings-title">Give Patch an AI boost</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close settings"><X size={19} /></button>
        </div>

        <div className="modal-body">
          <div className="settings-note">
            <span className="settings-note-icon"><Bot size={20} /></span>
            <p><strong>The built-in coach already works — no key needed.</strong> It knows your repo, task, and stage, and handles hints, concepts, error decoding and step guidance locally. Add an OpenAI-compatible model if you want freer-form conversations.</p>
          </div>

          <div className="preset-grid" role="group" aria-label="Provider presets">
            {PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                className={`preset-btn ${activePreset === preset.id ? 'is-active' : ''}`}
                onClick={() => applyPreset(preset)}
              >
                {preset.label}
                {activePreset === preset.id && <Check size={14} />}
              </button>
            ))}
          </div>

          <label className="field">
            <span className="field-label"><Server size={15} /> Base URL</span>
            <input
              type="url"
              value={baseUrl}
              onChange={(event) => { setBaseUrl(event.target.value); touch(); }}
              placeholder="https://api.openai.com/v1"
              spellCheck="false"
            />
            <small>Any OpenAI-compatible <code>/chat/completions</code> endpoint. HTTPS only, except localhost.</small>
          </label>

          <label className="field">
            <span className="field-label"><Sparkles size={15} /> Model</span>
            <input
              type="text"
              value={model}
              onChange={(event) => { setModel(event.target.value); touch(); }}
              placeholder="gpt-4o-mini"
              spellCheck="false"
            />
            <small>Use the exact name your provider expects. For Ollama, run <code>ollama list</code> (for example <code>qwen3:4b</code>).</small>
          </label>

          <label className="field">
            <span className="field-label"><KeyRound size={15} /> API key {activePreset === 'ollama' && <em>(not needed for local Ollama)</em>}</span>
            <div className="key-input">
              <input
                type={showKey ? 'text' : 'password'}
                value={apiKey}
                onChange={(event) => { setApiKey(event.target.value); touch(); }}
                placeholder="sk-…"
                spellCheck="false"
                autoComplete="off"
              />
              <button type="button" className="icon-btn icon-btn--sm" onClick={() => setShowKey((value) => !value)} aria-label={showKey ? 'Hide API key' : 'Show API key'}>
                {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
            <small>Stored only in this browser and forwarded with mentor requests. FirstPatch never saves it on the server. The built-in coach still handles “give me the code” refusals.</small>
          </label>

          <div ref={feedbackRef}>
            {error && <p className="field-error" role="alert">{error}</p>}

            {testing && !testResult && (
              <p className="test-pending" role="status">
                <RefreshCw size={14} className="spin" /> Contacting the model… local models can take a minute to wake up the first time.
              </p>
            )}

            {testResult && (
              <div className={`test-result ${testResult.ok ? 'is-ok' : 'is-bad'}`} role="status">
                <span className="test-result-icon">{testResult.ok ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}</span>
                <div className="test-result-body">
                  <p>{testResult.message}</p>
                  {testResult.models.length > 0 && (
                    <div className="test-result-models">
                      <span>Available models — click one to use it:</span>
                      <div className="test-model-list">
                        {testResult.models.slice(0, 8).map((name) => (
                          <button key={name} type="button" className="test-model-chip" onClick={() => { setModel(name); touch(); }}>
                            {name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="modal-foot">
          <button type="button" className="btn btn-ghost" onClick={clear}>Use built-in coach only</button>
          <div className="modal-foot-right">
            <button type="button" className="btn btn-outline" onClick={runTest} disabled={testing}>
              {testing ? <RefreshCw size={15} className="spin" /> : <Zap size={15} />}
              {testing ? 'Testing…' : 'Test connection'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={save} disabled={testing}>Save AI boost</button>
          </div>
        </div>
      </div>
    </div>
  );
}
