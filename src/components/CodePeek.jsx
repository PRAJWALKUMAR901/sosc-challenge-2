import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowUpRight, ChevronDown, ChevronUp, CircleAlert, Eye, FileCode2, Lightbulb, RotateCcw, Search, Sparkles, X,
} from 'lucide-react';
import { fetchSource } from '../lib/api.js';
import { githubBlobUrl } from '../lib/format.js';
import { CopyButton } from './ui.jsx';

const ACTION_CLASS = { edit: 'edit', read: 'read', reference: 'reference' };

function renderHighlighted(text, query) {
  const q = query.trim();
  if (!q) return text || ' ';
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  let index = lower.indexOf(needle);
  if (index === -1) return text || ' ';
  const parts = [];
  let from = 0;
  let key = 0;
  while (index !== -1 && parts.length < 80) {
    if (index > from) parts.push(text.slice(from, index));
    parts.push(<mark key={key}>{text.slice(index, index + q.length)}</mark>);
    key += 1;
    from = index + q.length;
    index = lower.indexOf(needle, from);
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}

export default function CodePeek({ file, repo, onClose, onAsk }) {
  const [status, setStatus] = useState('loading');
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState('');
  const [matchIndex, setMatchIndex] = useState(0);
  const dialogRef = useRef(null);
  const scrollerRef = useRef(null);
  const lineRefs = useRef([]);
  const findRef = useRef(null);

  const path = file?.path || '';
  const fallbackUrl = repo ? githubBlobUrl(repo.url, repo.defaultBranch, path) : '#';

  // Close on Escape.
  useEffect(() => {
    const onKey = (event) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Focus the dialog on open, lock background scroll, and hand focus back on close.
  useEffect(() => {
    const previous = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
      if (previous && previous.isConnected && typeof previous.focus === 'function') previous.focus();
    };
  }, []);

  // Fetch the read-only file preview whenever the file or retry attempt changes.
  useEffect(() => {
    if (!file || !repo) return undefined;
    const controller = new AbortController();
    setStatus('loading');
    setData(null);
    setError(null);
    setQuery('');
    setMatchIndex(0);
    lineRefs.current = [];
    fetchSource({ repo: repo.fullName, ref: repo.defaultBranch || 'main', path: file.path }, controller.signal)
      .then((result) => {
        setData(result);
        setStatus('ready');
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setError({ message: err?.message || 'Could not load this file.', hint: err?.hint || '' });
        setStatus('error');
      });
    return () => controller.abort();
  }, [file, repo, attempt]);

  const lines = useMemo(() => {
    if (!data?.content) return [];
    return data.content.split('\n');
  }, [data]);

  const cleanQuery = query.trim();
  const matches = useMemo(() => {
    if (!cleanQuery || !lines.length) return [];
    const needle = cleanQuery.toLowerCase();
    const found = [];
    for (let i = 0; i < lines.length; i += 1) {
      if (lines[i].toLowerCase().includes(needle)) found.push(i);
    }
    return found;
  }, [cleanQuery, lines]);

  const activeLine = matches.length ? matches[Math.min(matchIndex, matches.length - 1)] : -1;

  // Smoothly scroll the active match into the middle of the code viewport.
  useEffect(() => {
    if (activeLine < 0) return;
    const scroller = scrollerRef.current;
    const el = lineRefs.current[activeLine];
    if (!scroller || !el) return;
    const target = el.offsetTop - scroller.clientHeight / 2 + el.offsetHeight / 2;
    scroller.scrollTo({ top: Math.max(0, target), behavior: 'smooth' });
  }, [activeLine]);

  if (!file) return null;

  const action = ACTION_CLASS[file.action] || null;
  // Task files use tag/why; repo-wide key files use badge/reason. Support both.
  const tagLabel = file.tag || file.badge || '';
  const why = file.why || file.reason || '';
  const totalMatches = matches.length;
  const position = totalMatches ? Math.min(matchIndex, totalMatches - 1) + 1 : 0;

  function stepMatch(direction) {
    if (!totalMatches) return;
    setMatchIndex((current) => (current + direction + totalMatches) % totalMatches);
  }

  function onFindKeyDown(event) {
    if (event.key === 'Enter') {
      event.preventDefault();
      stepMatch(event.shiftKey ? -1 : 1);
    }
  }

  function askPatch() {
    if (!onAsk) return;
    onClose();
    onAsk(`Why does ${file.path} matter for this task?`);
  }

  // Portal to <body>: stage panels are animated (transformed), which would
  // otherwise trap this fixed overlay inside the stage instead of over the app.
  return createPortal(
    <div
      className="modal-backdrop peek-backdrop"
      role="presentation"
      onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <div
        className="modal peek-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="peek-title"
        tabIndex={-1}
        ref={dialogRef}
      >
        <div className="modal-head peek-head">
          <div className="peek-head-main">
            <span className="section-kicker">
              File preview{data ? ` · ${data.language}` : ''}
            </span>
            <h2 id="peek-title" className="peek-filename">
              <FileCode2 size={20} /> {file.path.split('/').pop() || file.path}
            </h2>
            <p className="peek-path" title={file.path}>{file.path}</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close file preview"><X size={19} /></button>
        </div>

        {/* The explanation scrolls with the file, and the toolbar sticks to the
            top of the scrollport — so the footer and Find box always stay usable
            even on short phone screens. */}
        <div className="peek-scroll" ref={scrollerRef}>
          <div className="peek-explain">
            {(action || tagLabel || file.role) && (
              <div className="peek-tags">
                {file.actionLabel && <span className={`action-pill action-pill--${action || 'read'}`}>{file.actionLabel}</span>}
                {tagLabel && <span className="file-badge">{tagLabel}</span>}
                {file.role && <span className="peek-role">{file.role}</span>}
              </div>
            )}
            <div className="peek-explain-grid">
              {why && (
                <div className="peek-explain-item">
                  <span className="peek-explain-label">Why this file matters</span>
                  <p>{why}</p>
                </div>
              )}
              {file.lookFor && (
                <div className="peek-explain-item peek-explain-item--look">
                  <span className="peek-explain-label"><Search size={13} /> What to look for</span>
                  <p>{file.lookFor}</p>
                </div>
              )}
            </div>
          </div>

          <div className="peek-toolbar">
            <label className="peek-find">
              <Search size={15} />
              <input
                ref={findRef}
                type="search"
                value={query}
                onChange={(event) => { setQuery(event.target.value); setMatchIndex(0); }}
                onKeyDown={onFindKeyDown}
                placeholder="Find a word in this file (e.g. from the issue)"
                aria-label="Find in this file"
                spellCheck="false"
                disabled={status !== 'ready' || !lines.length}
              />
              {cleanQuery && status === 'ready' && (
                <span className={`peek-find-count ${totalMatches ? '' : 'is-empty'}`}>
                  {totalMatches ? `${position} of ${totalMatches}` : 'No matches'}
                </span>
              )}
            </label>
            <div className="peek-find-nav">
              <button type="button" className="icon-btn icon-btn--sm" onClick={() => stepMatch(-1)} disabled={!totalMatches} aria-label="Previous match">
                <ChevronUp size={16} />
              </button>
              <button type="button" className="icon-btn icon-btn--sm" onClick={() => stepMatch(1)} disabled={!totalMatches} aria-label="Next match">
                <ChevronDown size={16} />
              </button>
            </div>
            <div className="peek-toolbar-right">
              {status === 'ready' && data?.content && <CopyButton text={data.content} label="Copy file" compact className="copy-btn--light" />}
              <a href={data?.htmlUrl || fallbackUrl} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm peek-open">
                <ArrowUpRight size={14} /> Open on GitHub
              </a>
            </div>
          </div>

          {status === 'loading' && (
            <div className="peek-loading" role="status">
              <div className="peek-skeleton" aria-hidden="true">
                <i style={{ width: '38%' }} /><i style={{ width: '72%' }} /><i style={{ width: '56%' }} /><i style={{ width: '84%' }} /><i style={{ width: '48%' }} />
              </div>
              <p><Eye size={15} /> Fetching the file from GitHub…</p>
            </div>
          )}

          {status === 'error' && (
            <div className="peek-state">
              <span className="peek-state-icon"><CircleAlert size={22} /></span>
              <h3>Could not preview this file right now</h3>
              <p>{error?.message || 'The preview could not be loaded.'}</p>
              {error?.hint && <p className="peek-state-hint">{error.hint}</p>}
              <div className="peek-state-actions">
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setAttempt((value) => value + 1)}>
                  <RotateCcw size={14} /> Try again
                </button>
                <a href={fallbackUrl} target="_blank" rel="noreferrer" className="btn btn-primary btn-sm">
                  <ArrowUpRight size={14} /> Open on GitHub
                </a>
              </div>
            </div>
          )}

          {status === 'ready' && data && (
            <>
              {data.binary && (
                <div className="peek-state">
                  <span className="peek-state-icon"><CircleAlert size={22} /></span>
                  <h3>This looks like a binary file</h3>
                  <p>It is not plain text, so there is nothing useful to preview here. Open it on GitHub to see how the project uses it.</p>
                </div>
              )}
              {!data.binary && !lines.length && (
                <div className="peek-state">
                  <span className="peek-state-icon"><FileCode2 size={22} /></span>
                  <h3>This file is empty</h3>
                  <p>There is nothing in it yet. If the issue asks you to create content here, that may be exactly why.</p>
                </div>
              )}
              {!data.binary && lines.length > 0 && (
                <>
                  {data.truncated && (
                    <p className="peek-notice">
                      Showing the first {data.shownLines} of about {data.totalLines} lines to keep things fast.
                      {' '}<a href={data.htmlUrl} target="_blank" rel="noreferrer">Open the full file on GitHub <ArrowUpRight size={12} /></a>
                    </p>
                  )}
                  <div className={`code-view ${cleanQuery ? 'has-query' : ''}`} role="region" aria-label={`Contents of ${file.path}`}>
                    {lines.map((line, index) => {
                      const isMatch = matches.includes(index);
                      const isCurrent = index === activeLine;
                      return (
                        <div
                          key={index}
                          ref={(el) => { lineRefs.current[index] = el; }}
                          className={`code-line ${isMatch ? 'is-match' : ''} ${isCurrent ? 'is-current' : ''}`}
                        >
                          <span className="code-ln" aria-hidden="true">{index + 1}</span>
                          <span className="code-text">{cleanQuery ? renderHighlighted(line, cleanQuery) : (line || ' ')}</span>
                        </div>
                      );
                    })}
                  </div>
                </>
              )}
            </>
          )}
        </div>

        <div className="modal-foot peek-foot">
          {onAsk ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={askPatch}>
              <Sparkles size={14} /> Ask Patch about this file
            </button>
          ) : (
            <span className="peek-foot-tip"><Lightbulb size={14} /> Read the lines around anything you change — that is the context reviewers check.</span>
          )}
          <div className="modal-foot-right">
            <button type="button" className="btn btn-primary btn-sm" onClick={onClose}>Back to the guide</button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
