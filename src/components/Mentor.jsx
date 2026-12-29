import { useEffect, useRef, useState } from 'react';
import { ArrowUp, Bot, RotateCcw, Sparkles, Trash2, X, Zap } from 'lucide-react';
import { RichText } from './ui.jsx';
import { STAGE_PROMPTS } from '../lib/journey.js';

const PLACEHOLDERS = {
  understand: 'Ask what this repo does, or what a folder is for…',
  task: 'Ask why a task was picked, or what the issue means…',
  setup: 'Ask about a command, fork vs clone, or paste a setup error…',
  build: 'Ask for a hint, a file, or what “done” looks like…',
  test: 'Paste an error, or ask how to test your change…',
  ship: 'Ask about branches, commits, or pushing your work…',
  review: 'Ask what maintainers look for, or to review your PR…',
};

export default function Mentor({
  analysis,
  task,
  stage,
  chat,
  busy,
  onAsk,
  onClear,
  modeLabel,
  aiActive,
  onOpenSettings,
  mobileOpen = false,
  onCloseMobile,
}) {
  const [input, setInput] = useState('');
  const [waitSeconds, setWaitSeconds] = useState(0);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  const lastAssistant = [...chat].reverse().find((message) => message.role === 'assistant' && message.suggestions?.length);
  const suggestions = lastAssistant?.suggestions?.length ? lastAssistant.suggestions : (STAGE_PROMPTS[stage] || STAGE_PROMPTS.understand);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [chat, busy, mobileOpen, waitSeconds]);

  // Local AI models can take a minute or two per reply; show elapsed time so
  // the typing dots never look frozen.
  useEffect(() => {
    if (!busy) {
      setWaitSeconds(0);
      return undefined;
    }
    const startedAt = Date.now();
    setWaitSeconds(0);
    const timer = window.setInterval(() => {
      setWaitSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [busy]);

  async function submit(text) {
    const value = String(text ?? input).trim();
    if (!value || busy) return;
    setInput('');
    await onAsk(value);
  }

  function onKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  }

  return (
    <aside className={`mentor-pane ${mobileOpen ? 'is-open' : ''}`} aria-label="Patch mentor chat">
      <div className="mentor-head">
        <div className="mentor-id">
          <span className="patch-avatar"><Sparkles size={20} /></span>
          <div>
            <strong>Patch <span className="mentor-beta">mentor</span></strong>
            <span className="mentor-sub">Knows this repo, task &amp; stage</span>
          </div>
        </div>
        <div className="mentor-head-actions">
          <button
            type="button"
            className={`mode-pill ${aiActive ? 'mode-pill--ai' : ''}`}
            onClick={onOpenSettings}
            title={aiActive ? `AI boost is on (${modeLabel}). Click to change.` : 'Using the built-in coach. Click to add an optional AI boost.'}
          >
            {aiActive ? <Zap size={12} /> : <Bot size={12} />}
            <span>{aiActive ? 'AI boost' : 'Built-in coach'}</span>
          </button>
          {chat.length > 0 && (
            <button type="button" className="icon-btn icon-btn--sm" onClick={onClear} title="Clear conversation" aria-label="Clear conversation">
              <Trash2 size={15} />
            </button>
          )}
          <button type="button" className="icon-btn icon-btn--sm mentor-close" onClick={onCloseMobile} aria-label="Close mentor">
            <X size={18} />
          </button>
        </div>
      </div>

      <div className="mentor-scroll" ref={scrollRef}>
        <div className="mentor-context-strip">
          <span><Sparkles size={12} /> {analysis.repo.name}</span>
          {task && <span className="mentor-context-task">Task: {task.title.length > 42 ? `${task.title.slice(0, 42)}…` : task.title}</span>}
        </div>

        <div className="chat-msg chat-msg--assistant">
          <span className="chat-avatar"><Sparkles size={14} /></span>
          <div className="chat-bubble">
            <RichText>{`Hey, I’m **Patch**. I’ll help you understand this repo and finish your first contribution — without handing you the answer.\n\nAsk me for a **hint**, **explain a term** like *upstream*, or **paste an error**. What are you wondering about?`}</RichText>
          </div>
        </div>

        {chat.map((message) => {
          if (message.role === 'user') {
            return (
              <div className="chat-msg chat-msg--user" key={message.id}>
                <div className="chat-bubble chat-bubble--user">{message.content}</div>
              </div>
            );
          }
          return (
            <div className={`chat-msg chat-msg--assistant ${message.error ? 'is-error' : ''}`} key={message.id}>
              <span className="chat-avatar"><Sparkles size={14} /></span>
              <div className="chat-bubble">
                <RichText>{message.content}</RichText>
                {message.mode === 'ai' && message.modeLabel && (
                  <span className="chat-mode-tag"><Zap size={11} /> {message.modeLabel}</span>
                )}
                {message.fallbackNote && (
                  <button
                    type="button"
                    className="chat-fallback-tag"
                    onClick={onOpenSettings}
                    title="Open mentor settings to test the connection"
                  >
                    <Bot size={11} /> {message.fallbackNote}
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {busy && (
          <div className="chat-msg chat-msg--assistant">
            <span className="chat-avatar"><Sparkles size={14} /></span>
            <div className="chat-bubble chat-bubble--typing">
              <span className="chat-typing" aria-label="Patch is thinking"><i /><i /><i /></span>
              {waitSeconds >= 6 && (
                <span className="chat-wait-note">
                  {waitSeconds}s — still thinking. {aiActive
                    ? 'Local models can take a minute or two per reply, and the first one also loads the model.'
                    : 'Hang tight, this is taking longer than usual.'}
                </span>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="mentor-compose">
        <div className="suggestions" aria-label="Suggested questions">
          {suggestions.slice(0, 4).map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              className="suggestion-chip"
              onClick={() => submit(suggestion)}
              disabled={busy}
            >
              {suggestion}
            </button>
          ))}
        </div>
        <div className="composer">
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={PLACEHOLDERS[stage] || PLACEHOLDERS.understand}
            aria-label="Message Patch"
            maxLength={6000}
            disabled={busy}
          />
          <button
            type="button"
            className="composer-send"
            onClick={() => submit()}
            disabled={busy || !input.trim()}
            aria-label="Send message"
          >
            {busy ? <RotateCcw size={17} className="spin" /> : <ArrowUp size={18} strokeWidth={2.6} />}
          </button>
        </div>
        <p className="composer-hint">Patch gives hints and explanations, never full solutions. <kbd>Enter</kbd> to send · <kbd>Shift</kbd>+<kbd>Enter</kbd> for a new line.</p>
      </div>
    </aside>
  );
}
