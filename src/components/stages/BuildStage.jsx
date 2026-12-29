import { useState } from 'react';
import {
  ArrowUpRight, BookOpen, Check, ChevronDown, CircleCheck, CircleHelp, Clock, Copy, ExternalLink, Eye,
  FileCode2, Flag, KeyRound, Lightbulb, ListChecks, Lock, MessageCircle, Search, ShieldAlert, Sparkles, Target, Unlock,
} from 'lucide-react';
import { Callout, ChecklistCard, CopyButton, LabelPill, RichText } from '../ui.jsx';
import CodePeek from '../CodePeek.jsx';
import { CHECKLISTS } from '../../lib/journey.js';
import { fileBase, githubBlobUrl, shortPath } from '../../lib/format.js';

function HintCard({ index, hint, unlocked, onReveal, isNext, total }) {
  return (
    <div className={`hint-card ${unlocked ? 'is-unlocked' : 'is-locked'} ${isNext ? 'is-next' : ''}`}>
      <div className="hint-card-head">
        <span className="hint-num">{unlocked ? <Unlock size={15} /> : <Lock size={15} />}</span>
        <div>
          <span className="hint-kicker">Hint {index + 1} of {total}</span>
          <strong>{unlocked ? hint.label : `Level ${index + 1}`}</strong>
        </div>
        {unlocked && <span className="hint-open-tag">Unlocked</span>}
      </div>
      {unlocked ? (
        <RichText className="hint-text">{hint.text}</RichText>
      ) : (
        <div className="hint-locked-body">
          <div className="hint-blur" aria-hidden="true"><i /><i /><i /></div>
          {isNext ? (
            <button type="button" className="btn btn-outline btn-sm hint-reveal-btn" onClick={onReveal}>
              <Lightbulb size={15} /> Reveal hint {index + 1}
            </button>
          ) : (
            <span className="hint-locked-note">Unlock hint {index} first</span>
          )}
        </div>
      )}
    </div>
  );
}

export default function BuildStage({
  analysis, task, progress, onToggle, hintsRevealed = 0, onRevealHint, onAsk, busy,
}) {
  const { repo } = analysis;
  const guide = task.guidance;
  const hints = guide.hints || [];
  const concepts = guide.concepts?.length ? guide.concepts : (analysis.glossary || []).slice(0, 8).map((item) => ({
    key: item.key, term: item.term, simple: item.simple, example: item.example, tip: item.tip,
  }));
  const [openConcepts, setOpenConcepts] = useState(() => new Set(concepts[0] ? [concepts[0].key] : []));
  const [showFullIssue, setShowFullIssue] = useState(false);
  const [copiedPath, setCopiedPath] = useState('');
  const [peekFile, setPeekFile] = useState(null);
  const [openedFiles, setOpenedFiles] = useState(() => new Set());

  function openFile(file) {
    setPeekFile(file);
    setOpenedFiles((current) => {
      if (current.has(file.path)) return current;
      const next = new Set(current);
      next.add(file.path);
      return next;
    });
  }

  // Older saved sessions predate file actions/look-for hints; fall back quietly.
  const actionOf = (file) => (['edit', 'read', 'reference'].includes(file.action) ? file.action : null);
  const actionLabelOf = (file) => file.actionLabel
    || (file.action === 'edit' ? 'Likely to edit' : file.action === 'reference' ? 'Reference' : file.action === 'read' ? 'Read first' : '');
  const hasActions = guide.relevantFiles.some((file) => actionOf(file));

  function toggleConcept(key) {
    setOpenConcepts((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function copyPath(path) {
    try {
      await navigator.clipboard.writeText(path);
      setCopiedPath(path);
      window.setTimeout(() => setCopiedPath(''), 1500);
    } catch {
      // Clipboard can be blocked; ignore silently.
    }
  }

  const body = String(task.fullBody || '').trim();
  const bodyPreview = body.length > 2200 ? `${body.slice(0, 2200).trimEnd()}…` : body;

  return (
    <div className="stage-body">
      <section className="card brief-card">
        <div className="brief-labels">
          {task.source === 'starter' && <span className="starter-pill"><Sparkles size={12} /> Starter idea</span>}
          {task.issueNumber && <span className="issue-number">Issue #{task.issueNumber}</span>}
          {task.labels.filter((label) => !/^starter idea$/i.test(label.name)).slice(0, 3).map((label) => (
            <LabelPill key={label.name} label={label} />
          ))}
        </div>
        <h2 className="brief-title">{task.title}</h2>
        <div className="brief-meta">
          <span><Target size={14} /> {guide.areaLabel}</span>
          <span><Clock size={14} /> {task.timeEstimate}</span>
          <span><Flag size={14} /> {task.difficulty}</span>
          {task.source === 'issue' && (
            <a href={task.url} target="_blank" rel="noreferrer" className="text-link">
              Open issue #{task.issueNumber} <ArrowUpRight size={14} />
            </a>
          )}
        </div>

        <div className="brief-meaning">
          <span className="brief-meaning-icon"><BookOpen size={19} /></span>
          <div>
            <span className="brief-kicker">What this means in plain English</span>
            <p>{guide.meaning}</p>
            {guide.whatTheIssueSays && <p className="brief-quote">{guide.whatTheIssueSays}</p>}
          </div>
        </div>

        <div className="brief-grid">
          <div className="brief-tile brief-tile--deliverable">
            <span className="brief-tile-label"><Target size={15} /> Your deliverable</span>
            <p>{guide.deliverable}.</p>
          </div>
          <div className="brief-tile brief-tile--why">
            <span className="brief-tile-label"><Sparkles size={15} /> Why it’s good for a first-timer</span>
            <p>{guide.whyGoodFirst}</p>
          </div>
        </div>

        {bodyPreview && (
          <div className="issue-body-block">
            <button type="button" className="disclosure-btn" onClick={() => setShowFullIssue((value) => !value)} aria-expanded={showFullIssue}>
              <span><MessageCircle size={15} /> {showFullIssue ? 'Hide the original issue text' : 'Read the original issue text'}</span>
              <ChevronDown size={16} className={showFullIssue ? 'rotated' : ''} />
            </button>
            {showFullIssue && (
              <div className="issue-body-content">
                <RichText>{bodyPreview}</RichText>
                {body.length > 2200 && (
                  <a href={task.url} target="_blank" rel="noreferrer" className="text-link">
                    Continue reading on GitHub <ArrowUpRight size={14} />
                  </a>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <div className="two-col two-col--wide-left">
        <section className="card files-card">
          <div className="card-head card-head--compact">
            <div>
              <span className="card-kicker">Where to look</span>
              <h3>Your code map for this task</h3>
              <p>Open these in order, starting at number 1. Each card tells you why the file matters and what to look for — and you can read it right here without leaving the guide.</p>
            </div>
            <span className="chip-icon chip-icon--sky"><FileCode2 size={19} /></span>
          </div>
          {hasActions && (
            <div className="files-legend" aria-label="How to read the file labels">
              <span><i className="legend-dot legend-dot--edit" /><b>Likely to edit</b> your change probably goes here</span>
              <span><i className="legend-dot legend-dot--read" /><b>Read first</b> context to understand before editing</span>
              <span><i className="legend-dot legend-dot--reference" /><b>Reference</b> commands, rules, or checks</span>
            </div>
          )}
          <ol className="relevant-files">
            {guide.relevantFiles.map((file, index) => {
              const action = actionOf(file);
              const opened = openedFiles.has(file.path);
              return (
                <li className={`relevant-file ${opened ? 'is-opened' : ''}`} key={file.path}>
                  <span className="relevant-num" title={opened ? 'You opened this file' : `Step ${index + 1}`}>
                    {opened ? <Check size={14} strokeWidth={3} /> : index + 1}
                  </span>
                  <div className="relevant-main">
                    <div className="relevant-top">
                      <code title={file.path}>
                        <span className="relevant-title-short">{shortPath(file.path, 72)}</span>
                        <span className="relevant-title-base">{fileBase(file.path)}</span>
                      </code>
                      <span className="file-badge">{file.tag}</span>
                      {action && <span className={`action-pill action-pill--${action}`}>{actionLabelOf(file)}</span>}
                    </div>
                    <span className="relevant-full">{file.path}</span>
                    <p className="relevant-why">{file.why}</p>
                    {file.lookFor && (
                      <p className="relevant-look">
                        <Search size={13} aria-hidden="true" />
                        <span><b>Look for:</b> {file.lookFor}</span>
                      </p>
                    )}
                    <div className="relevant-actions">
                      <button type="button" className="btn btn-outline btn-sm preview-btn" onClick={() => openFile(file)}>
                        <Eye size={14} /> {opened ? 'Preview again' : 'Preview file'}
                      </button>
                      <button type="button" className="mini-action" onClick={() => copyPath(file.path)}>
                        {copiedPath === file.path ? <Check size={13} /> : <Copy size={13} />}
                        {copiedPath === file.path ? 'Copied path' : 'Copy path'}
                      </button>
                      <a
                        href={githubBlobUrl(repo.url, repo.defaultBranch, file.path)}
                        target="_blank"
                        rel="noreferrer"
                        className="mini-action"
                      >
                        <ExternalLink size={13} /> Open on GitHub
                      </a>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
          <Callout tone="info" className="files-note">
            <strong>Reading tip:</strong> click <b>Preview file</b> to read a file inside FirstPatch, then type a word from the issue into its <b>Find</b> box to jump straight to it. Looking somewhere else? On GitHub, press <kbd>/</kbd> on the repo page to search the whole project.
          </Callout>
        </section>

        <section className="card done-card">
          <div className="card-head card-head--compact">
            <div>
              <span className="card-kicker">Definition of done</span>
              <h3>What a finished change looks like</h3>
            </div>
            <span className="chip-icon chip-icon--lime"><CircleCheck size={19} /></span>
          </div>
          <ul className="done-list">
            {guide.expectedResults.map((item) => (
              <li key={item}><span className="done-check"><Check size={13} strokeWidth={3} /></span><span>{item}</span></li>
            ))}
          </ul>
          <div className="done-foot">
            <button type="button" className="text-link" onClick={() => onAsk('What does “done” look like?')} disabled={busy}>
              Ask Patch to check your understanding <ArrowUpRight size={14} />
            </button>
          </div>
        </section>
      </div>

      <section className="card hints-card">
        <div className="card-head">
          <div>
            <span className="card-kicker">Hints, not answers</span>
            <h3>Three nudges, unlocked one at a time</h3>
            <p>Each hint goes a little further than the last. Try the previous one before unlocking the next — that struggle is where the learning happens.</p>
          </div>
          <span className="hints-counter"><Lightbulb size={16} /> {Math.min(hintsRevealed, hints.length)}/{hints.length} unlocked</span>
        </div>
        <div className="hints-list">
          {hints.map((hint, index) => (
            <HintCard
              key={hint.label + index}
              index={index}
              hint={hint}
              total={hints.length}
              unlocked={index < hintsRevealed}
              isNext={index === hintsRevealed}
              onReveal={onRevealHint}
            />
          ))}
        </div>
        <div className="hints-foot">
          <p>
            <strong>Want a conversation instead?</strong> Patch can nudge based on what you’ve already tried — and will never paste the full solution.
          </p>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => onAsk(hintsRevealed === 0 ? 'Give me hint 1' : 'Give me the next hint')}
            disabled={busy || hintsRevealed >= hints.length}
          >
            <Sparkles size={15} /> {hintsRevealed >= hints.length ? 'All hints unlocked' : `Ask Patch for hint ${Math.min(hintsRevealed + 1, hints.length)}`}
          </button>
        </div>
      </section>

      <div className="two-col">
        <section className="card concepts-card">
          <div className="card-head card-head--compact">
            <div>
              <span className="card-kicker">Words you’ll meet</span>
              <h3>Concepts behind this task</h3>
            </div>
            <span className="chip-icon chip-icon--amber"><KeyRound size={19} /></span>
          </div>
          <div className="accordion">
            {concepts.map((concept) => {
              const open = openConcepts.has(concept.key);
              return (
                <div className={`accordion-item ${open ? 'is-open' : ''}`} key={concept.key}>
                  <button type="button" className="accordion-trigger" onClick={() => toggleConcept(concept.key)} aria-expanded={open}>
                    <span>{concept.term}</span>
                    <ChevronDown size={16} className={open ? 'rotated' : ''} />
                  </button>
                  {open && (
                    <div className="accordion-body">
                      <p>{concept.simple}</p>
                      {concept.example && <div className="concept-example"><code>{concept.example}</code></div>}
                      {concept.tip && <p className="concept-tip"><Lightbulb size={14} /> {concept.tip}</p>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <div className="stack-col">
          <section className="card pitfalls-card">
            <div className="card-head card-head--compact">
              <div>
                <span className="card-kicker">Avoid these</span>
                <h3>Common first-timer pitfalls</h3>
              </div>
              <span className="chip-icon chip-icon--coral"><ShieldAlert size={19} /></span>
            </div>
            <ul className="pitfall-list">
              {guide.pitfalls.map((pitfall) => <li key={pitfall}>{pitfall}</li>)}
            </ul>
          </section>

          <section className="card question-card">
            <div className="card-head card-head--compact">
              <div>
                <span className="card-kicker">Not sure about something?</span>
                <h3>Ask the maintainer</h3>
              </div>
              <span className="chip-icon chip-icon--sky"><CircleHelp size={19} /></span>
            </div>
            <p>Asking one specific question on the issue is always welcome — it shows you read carefully.</p>
            <div className="question-quote">
              <p>{guide.questionForMaintainer}</p>
              <CopyButton text={guide.questionForMaintainer} label="Copy question" compact className="copy-btn--light" />
            </div>
          </section>
        </div>
      </div>

      <section className="card testplan-preview">
        <div className="card-title-row">
          <span className="chip-icon chip-icon--lime"><ListChecks size={18} /></span>
          <h3>Your test plan (you’ll do this on the next stage)</h3>
        </div>
        <ol className="testplan-list">
          {guide.testPlan.map((step, index) => (
            <li key={step}><span>{index + 1}</span><p>{step}</p></li>
          ))}
        </ol>
      </section>

      <ChecklistCard
        items={CHECKLISTS.build.map((item) => (
          item.id === 'build-hint' && hintsRevealed === 0
            ? { ...item, label: 'I’m trying to solve it myself before unlocking a hint' }
            : item
        ))}
        progress={progress}
        onToggle={onToggle}
      />

      {peekFile && (
        <CodePeek
          file={peekFile}
          repo={repo}
          onClose={() => setPeekFile(null)}
          onAsk={onAsk}
        />
      )}
    </div>
  );
}
