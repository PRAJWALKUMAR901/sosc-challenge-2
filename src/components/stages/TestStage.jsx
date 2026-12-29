import { useState } from 'react';
import {
  ArrowUpRight, Bug, CheckCircle2, ClipboardPaste, FlaskConical, ListChecks, PlayCircle, RotateCcw,
  Search, ShieldCheck, Sparkles, Terminal, WandSparkles,
} from 'lucide-react';
import { Callout, ChecklistCard, CommandBlock, RichText } from '../ui.jsx';
import { CHECKLISTS } from '../../lib/journey.js';
import { ApiError } from '../../lib/api.js';

const QUICK_ERRORS = [
  { label: 'command not found', sample: 'bash: npm: command not found' },
  { label: 'Module not found', sample: "Error: Cannot find module 'express'\nRequire stack:\n- /app/index.js" },
  { label: 'Permission denied', sample: 'npm ERR! code EACCES\nnpm ERR! syscall open\nnpm ERR! path /usr/local/lib/node_modules' },
  { label: 'Tests failed', sample: 'FAIL tests/app.test.js\n  Expected: "Hello"\n  Received: "Hello world"' },
  { label: 'Merge conflict', sample: 'CONFLICT (content): Merge conflict in README.md\nAutomatic merge failed; fix conflicts and then commit the result.' },
  { label: 'Push rejected', sample: '! [rejected] docs/fix-typo -> docs/fix-typo (non-fast-forward)\nerror: failed to push some refs' },
  { label: 'Not a git repository', sample: 'fatal: not a git repository (or any of the parent directories): .git' },
];

export default function TestStage({ analysis, task, progress, onToggle, onDebug, busy }) {
  const { setup, repo } = analysis;
  const guide = task.guidance;
  const [errorText, setErrorText] = useState('');
  const [diagnosis, setDiagnosis] = useState(null);
  const [localError, setLocalError] = useState('');

  async function runDebug(value) {
    const text = String(value ?? errorText).trim();
    if (!text || busy) return;
    setLocalError('');
    try {
      const result = await onDebug(text);
      setDiagnosis({ input: text, ...result });
      setErrorText('');
    } catch (error) {
      setLocalError(error instanceof ApiError ? `${error.message}${error.hint ? ` ${error.hint}` : ''}` : 'Patch could not read that error. Please try again.');
    }
  }

  return (
    <div className="stage-body">
      <div className="two-col">
        <section className="card run-tests-card">
          <div className="card-head card-head--compact">
            <div>
              <span className="card-kicker">Step 1 · Run the checks</span>
              <h3>Test your change</h3>
              <p>Run the same checks a maintainer (and CI) will run. Do it before you commit.</p>
            </div>
            <span className="chip-icon chip-icon--lime"><FlaskConical size={19} /></span>
          </div>
          {setup.test ? (
            <CommandBlock command={setup.test.command} label={setup.test.label} note={setup.test.note} />
          ) : (
            <Callout tone="info" title="No automated test command">
              This project does not expose a test script, so verification is manual. Follow the test plan on the right — it is written for your exact task.
            </Callout>
          )}
          {setup.lint && (
            <>
              <div className="substep-head"><ShieldCheck size={16} /> <strong>Then run the style check</strong></div>
              <CommandBlock command={setup.lint.command} label="Lint / formatting" note={setup.lint.note} />
            </>
          )}
          <div className="test-tip">
            <Search size={15} />
            <span>
              Read a failing test <em>before</em> changing code. It usually names the exact file, what it expected, and what it received.
            </span>
          </div>
        </section>

        <section className="card testplan-card">
          <div className="card-head card-head--compact">
            <div>
              <span className="card-kicker">Your test plan</span>
              <h3>What to verify for this task</h3>
            </div>
            <span className="chip-icon chip-icon--sky"><ListChecks size={19} /></span>
          </div>
          <ol className="testplan-list">
            {guide.testPlan.map((step, index) => (
              <li key={step}><span>{index + 1}</span><p>{step}</p></li>
            ))}
          </ol>
        </section>
      </div>

      <section className="card debug-card">
        <div className="card-head">
          <div>
            <span className="card-kicker">Step 2 · Stuck on a red message?</span>
            <h3>Paste the error. Patch helps you decode it.</h3>
            <p>
              Copy the first 10–15 lines of the error — the command you ran and the lines with <code>Error</code>, <code>error</code> or <code>ERR!</code> are the most useful.
              You’ll get the plain-English meaning, likely causes, and things to check — not a copy-paste fix.
            </p>
          </div>
          <span className="chip-icon chip-icon--coral"><Bug size={19} /></span>
        </div>

        <div className="quick-errors">
          <span className="quick-errors-label">Try an example:</span>
          {QUICK_ERRORS.map((item) => (
            <button
              key={item.label}
              type="button"
              className="suggestion-chip"
              onClick={() => { setErrorText(item.sample); setLocalError(''); }}
              disabled={busy}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="debug-input">
          <textarea
            rows={6}
            value={errorText}
            onChange={(event) => { setErrorText(event.target.value); setLocalError(''); }}
            placeholder={'Paste your terminal output here…\n\nExample:\nnpm ERR! code ENOENT\nnpm ERR! enoent Could not read package.json'}
            aria-label="Paste an error message"
            spellCheck="false"
            maxLength={6000}
          />
          <div className="debug-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => { setErrorText(''); setLocalError(''); setDiagnosis(null); }}
              disabled={busy || (!errorText && !diagnosis)}
            >
              <RotateCcw size={15} /> Clear
            </button>
            <button type="button" className="btn btn-primary" onClick={() => runDebug()} disabled={busy || !errorText.trim()}>
              {busy ? <><RotateCcw size={17} className="spin" /> Reading the error…</> : <><WandSparkles size={17} /> Decode this error</>}
            </button>
          </div>
        </div>

        {localError && <Callout tone="warn" className="debug-error">{localError}</Callout>}

        {diagnosis && (
          <div className="diagnosis">
            <div className="diagnosis-head">
              <span className="patch-avatar patch-avatar--sm"><Sparkles size={15} /></span>
              <div>
                <strong>Patch’s reading of your error</strong>
                <span>{diagnosis.mode === 'ai' ? `AI boost · ${diagnosis.modeLabel}` : 'Built-in coach'} · also saved in the mentor chat</span>
              </div>
            </div>
            <details className="diagnosis-input">
              <summary>Show what you pasted</summary>
              <pre>{diagnosis.input}</pre>
            </details>
            <RichText className="diagnosis-reply">{diagnosis.reply}</RichText>
            <p className="diagnosis-foot">
              Still stuck after trying those checks? Reply in the mentor chat with what happened — Patch will go a step further.
            </p>
          </div>
        )}
      </section>

      <section className="card diff-card">
        <div className="card-head card-head--compact">
          <div>
            <span className="card-kicker">Step 3 · Read your own diff</span>
            <h3>Check exactly what changed before committing</h3>
            <p>This is the single best habit in open source. You’ll catch stray edits, debug code and formatting noise before anyone else sees them.</p>
          </div>
          <span className="chip-icon chip-icon--lime"><CheckCircle2 size={19} /></span>
        </div>
        <CommandBlock
          command={'git status\ngit diff\ngit diff --check'}
          label="See what changed and catch whitespace errors"
          note="git status shows untracked and modified files. git diff shows every changed line. git diff --check flags trailing whitespace and conflict markers."
        />
        <div className="diff-tips">
          <span><Terminal size={14} /> Press <kbd>q</kbd> to exit the diff viewer.</span>
          <span><ClipboardPaste size={14} /> Changed more than you meant to? <code>git restore &lt;file&gt;</code> undoes unstaged edits.</span>
          <a href={`${repo.url}/issues`} target="_blank" rel="noreferrer" className="text-link">
            Re-read the issue <ArrowUpRight size={14} />
          </a>
        </div>
      </section>

      <ChecklistCard items={CHECKLISTS.test} progress={progress} onToggle={onToggle} />
    </div>
  );
}
