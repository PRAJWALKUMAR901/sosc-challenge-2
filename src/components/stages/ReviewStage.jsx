import { useState } from 'react';
import {
  ArrowRight, ArrowUpRight, Check, CircleAlert, CircleCheck, CircleX, ClipboardCheck, ExternalLink,
  FileDiff, FileText, GitPullRequest, Heart, HelpCircle, ListChecks, MessageSquareText, PartyPopper,
  RefreshCw, Rocket, ShieldCheck, Sparkles, TriangleAlert, UserRound,
} from 'lucide-react';
import { Callout, ChecklistCard, CopyButton, ScoreRing } from '../ui.jsx';
import { CHECKLISTS } from '../../lib/journey.js';
import { composePrText, draftHasPlaceholders, sanitizeUsername } from '../../lib/draft.js';
import { compareUrl } from '../../lib/format.js';

export const SELF_REVIEW_ITEMS = [
  { id: 'readDiff', label: 'I read my own diff line by line', hint: 'Run git diff and check every changed line belongs to this task.' },
  { id: 'testsPassed', label: 'I ran the tests / checks and they pass (or I explained any failure)', hint: 'Use the Test & debug stage — paste the command and result into “How I tested it”.' },
  { id: 'noStrayFiles', label: 'No stray, generated, or secret files are staged', hint: 'Check git status. Never commit .env, node_modules, build output, or editor settings.' },
  { id: 'issueLinked', label: 'My PR links the issue it closes', hint: 'Add “Closes #123” in the description so GitHub links and auto-closes the issue.' },
];

const NEXT_STEPS = [
  { title: 'Automated checks run', body: 'GitHub Actions (or the project’s CI) installs the project and runs its tests. Yellow dots mean “running” — give it a few minutes.' },
  { title: 'A maintainer reviews', body: 'They may ask questions or request a tweak. That is normal and friendly — it means your PR is being looked at, not rejected.' },
  { title: 'You respond and push again', body: 'Reply to each comment, make the small changes locally, commit, and push to the same branch. The PR updates automatically.' },
  { title: 'It gets merged', body: 'Once approved, your change becomes part of the project — and your GitHub profile gets a new contribution square. Congratulations!' },
];

const STATUS_META = {
  pass: { icon: CircleCheck, label: 'Passed' },
  warn: { icon: TriangleAlert, label: 'Suggestion' },
  fail: { icon: CircleX, label: 'Needs fixing' },
};

export default function ReviewStage({
  analysis, task, draft, onDraftChange, review, reviewStale, reviewBusy, reviewError, onRunReview,
  onRegenerateDraft, onAsk, busy, onOpenPR, progress, onToggle, githubUser, onGithubUserChange, onGoToSetup,
}) {
  const { repo, community } = analysis;
  const [showTemplate, setShowTemplate] = useState(false);
  const username = sanitizeUsername(githubUser);
  const submitted = Boolean(progress['review-submitted']);
  const hasPlaceholders = draftHasPlaceholders(draft.description);
  const prLink = username ? compareUrl(analysis, task, username) : '';
  const allChecksPass = review && review.counts?.fail === 0;

  function update(patch) {
    onDraftChange({ ...draft, ...patch });
  }

  function updateSelf(key, value) {
    onDraftChange({ ...draft, selfReview: { ...draft.selfReview, [key]: value } });
  }

  const titleWords = String(draft.title || '').trim().length;
  const descWords = String(draft.description || '').trim().split(/\s+/).filter(Boolean).length;

  return (
    <div className="stage-body">
      {submitted && (
        <section className="card celebrate-card">
          <div className="celebrate-burst" aria-hidden="true"><i /><i /><i /><i /><i /><i /><i /><i /></div>
          <span className="celebrate-icon"><PartyPopper size={30} /></span>
          <span className="card-kicker">Pull request submitted</span>
          <h2>You did it — your first patch is out in the world.</h2>
          <p>
            {review && review.score >= 85
              ? 'Your pre-flight review was in great shape. Now the maintainers will take a look, and the conversation continues on GitHub.'
              : 'Now the maintainers will take a look. If they ask for a tweak, that is normal — answer politely, push to the same branch, and the PR updates by itself.'}
          </p>
          <div className="celebrate-actions">
            <a href={`${repo.url}/pulls`} target="_blank" rel="noreferrer" className="btn btn-primary">
              <GitPullRequest size={17} /> View pull requests on GitHub <ArrowUpRight size={15} />
            </a>
            <button type="button" className="btn btn-ghost" onClick={() => onAsk('What happens after I open my pull request?')} disabled={busy}>
              <MessageSquareText size={16} /> What happens next?
            </button>
          </div>
        </section>
      )}

      <section className="card review-intro">
        <div className="review-intro-copy">
          <span className="chip-icon chip-icon--lime"><ShieldCheck size={20} /></span>
          <div>
            <span className="card-kicker">The 10-minute pre-flight</span>
            <h3>Write your PR the way maintainers wish every first-timer would</h3>
            <p>
              A pull request is a short proposal: <strong>what</strong> you changed, <strong>why</strong> it helps, and{' '}
              <strong>how you checked it</strong>. Replace the bracketed placeholders in your own words, then run the pre-flight review.
            </p>
          </div>
        </div>
        <ol className="review-mini-steps">
          <li><span>1</span>Polish title &amp; description</li>
          <li><span>2</span>Add test evidence &amp; changed files</li>
          <li><span>3</span>Tick your self-review</li>
          <li><span>4</span>Run pre-flight, then open GitHub</li>
        </ol>
      </section>

      <div className="review-grid">
        <section className="card pr-editor">
          <div className="card-head card-head--compact">
            <div>
              <span className="card-kicker">Draft · Step 1 &amp; 2</span>
              <h3>Build your pull request</h3>
            </div>
            <span className="chip-icon chip-icon--sky"><FileText size={19} /></span>
          </div>

          <label className="field">
            <span className="field-label-row">
              <span className="field-label">PR title</span>
              <span className={`char-count ${titleWords > 90 ? 'is-over' : titleWords < 12 ? 'is-warn' : ''}`}>{titleWords} characters · aim for 20–72</span>
            </span>
            <input
              type="text"
              value={draft.title}
              onChange={(event) => update({ title: event.target.value })}
              placeholder="e.g. docs: clarify installation steps for Windows"
              maxLength={200}
              spellCheck="false"
            />
            <small>Aim for a short, specific summary. Keep the project’s prefix convention (like <code>docs:</code> or <code>fix:</code>) if it uses one.</small>
          </label>

          <label className="field">
            <span className="field-label-row">
              <span className="field-label">PR description</span>
              <span className={`char-count ${hasPlaceholders ? 'is-warn' : ''}`}>{descWords} words</span>
            </span>
            <textarea
              className="pr-textarea"
              rows={16}
              value={draft.description}
              onChange={(event) => update({ description: event.target.value })}
              spellCheck="true"
              maxLength={12000}
            />
            {hasPlaceholders ? (
              <small className="field-hint field-hint--warn"><CircleAlert size={14} /> The template still has <code>[bracketed placeholders]</code>. Replace each one with your own words — an honest, plain description beats a fancy one.</small>
            ) : (
              <small className="field-hint field-hint--good"><CircleCheck size={14} /> No leftover placeholders. Make sure the description explains both <em>what</em> changed and <em>why</em>.</small>
            )}
          </label>

          <div className="pr-editor-toolbar">
            <CopyButton text={composePrText(draft)} label="Copy title + description" className="copy-btn--light" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={onRegenerateDraft}>
              <RefreshCw size={14} /> Reset to task template
            </button>
            {community.hasPrTemplate && (
              <button type="button" className="text-link small-link" onClick={() => setShowTemplate((value) => !value)}>
                {showTemplate ? 'Hide' : 'Show'} the repo’s PR template
              </button>
            )}
          </div>

          {showTemplate && community.hasPrTemplate && (
            <div className="template-box">
              <div className="template-box-head">
                <span><code>{community.prTemplatePath}</code></span>
                <CopyButton text={community.prTemplate} label="Copy template" compact className="copy-btn--light" />
              </div>
              <pre>{community.prTemplate}</pre>
              <p>If the project has a PR template, maintainers expect those headings. Merge anything useful into your description above.</p>
            </div>
          )}

          <label className="field">
            <span className="field-label">How I tested it</span>
            <textarea
              rows={3}
              value={draft.testNotes}
              onChange={(event) => update({ testNotes: event.target.value })}
              placeholder="e.g. Ran npm run test — all 42 checks pass. Previewed the Markdown on GitHub; the new link opens the right page."
              maxLength={2000}
            />
            <small>Name the command or manual check and what happened. This goes into the “How I tested it” section of your PR.</small>
          </label>

          <label className="field">
            <span className="field-label">Changed files <em>(optional, but helps the scope check)</em></span>
            <textarea
              rows={3}
              className="mono-input"
              value={draft.filesChanged}
              onChange={(event) => update({ filesChanged: event.target.value })}
              placeholder={'Paste the output of  git diff --stat\n\ne.g.  README.md | 4 ++--\n 1 file changed, 2 insertions(+), 2 deletions(-)'}
              maxLength={4000}
              spellCheck="false"
            />
            <small>Run <code>git diff --stat</code> in your project folder and paste the result. FirstPatch checks for secrets, generated files and lockfile surprises.</small>
          </label>
        </section>

        <aside className="review-side">
          <section className="card selfreview-card">
            <div className="card-head card-head--compact">
              <div>
                <span className="card-kicker">Step 3 · Self-review</span>
                <h3>Read it like a maintainer</h3>
              </div>
              <span className="chip-icon chip-icon--lime"><ClipboardCheck size={19} /></span>
            </div>
            <p className="selfreview-lede">Tick each box honestly — the pre-flight review checks these too.</p>
            <div className="selfreview-list">
              {SELF_REVIEW_ITEMS.map((item) => {
                const checked = Boolean(draft.selfReview?.[item.id]);
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="checkbox"
                    aria-checked={checked}
                    className={`selfreview-item ${checked ? 'is-checked' : ''}`}
                    onClick={() => updateSelf(item.id, !checked)}
                  >
                    <span className="check-box">{checked && <Check size={14} strokeWidth={3} />}</span>
                    <span>
                      <strong>{item.label}</strong>
                      <small>{item.hint}</small>
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="card preflight-card">
            <div className="preflight-head">
              <span className="chip-icon chip-icon--coral"><Rocket size={19} /></span>
              <div>
                <span className="card-kicker">Step 4 · Pre-flight</span>
                <h3>Run the pre-flight review</h3>
              </div>
            </div>
            <p>
              FirstPatch checks your title, description, issue link, test evidence, scope and self-review — the same things a
              maintainer notices in the first 30 seconds.
            </p>
            <button type="button" className="btn btn-primary btn-block" onClick={onRunReview} disabled={reviewBusy}>
              {reviewBusy ? <><RefreshCw size={17} className="spin" /> Checking your draft…</> : <><ShieldCheck size={17} /> {review ? 'Run pre-flight review again' : 'Run pre-flight review'}</>}
            </button>
            {reviewError && <Callout tone="warn" className="preflight-error">{reviewError}</Callout>}
            {reviewStale && review && (
              <Callout tone="info" className="preflight-stale">
                You changed the draft since this review. Run it again to refresh your score and fixes.
              </Callout>
            )}
          </section>
        </aside>
      </div>

      {review && (
        <section className={`card review-result ${reviewStale ? 'is-stale' : ''}`}>
          <div className="review-result-top">
            <ScoreRing score={review.score} size={112} stroke={9} label="/ 100" />
            <div className="review-result-summary">
              <span className="card-kicker">Pre-flight result</span>
              <h3>{review.verdict}</h3>
              <p>{review.summary}</p>
              <div className="review-counts">
                <span className="count-pill count-pill--pass"><CircleCheck size={14} /> {review.counts.pass} passed</span>
                {review.counts.warn > 0 && <span className="count-pill count-pill--warn"><TriangleAlert size={14} /> {review.counts.warn} suggestion{review.counts.warn === 1 ? '' : 's'}</span>}
                {review.counts.fail > 0 && <span className="count-pill count-pill--fail"><CircleX size={14} /> {review.counts.fail} to fix</span>}
              </div>
              {reviewStale && <span className="stale-tag">Based on an earlier version of your draft</span>}
            </div>
          </div>

          <div className="review-checks">
            {review.checks.map((check) => {
              const meta = STATUS_META[check.status] || STATUS_META.warn;
              const Icon = meta.icon;
              return (
                <div className={`review-check review-check--${check.status}`} key={check.id}>
                  <span className="review-check-icon"><Icon size={19} /></span>
                  <div className="review-check-main">
                    <div className="review-check-title">
                      <strong>{check.label}</strong>
                      <span className="review-check-status">{meta.label}</span>
                    </div>
                    <p>{check.detail}</p>
                    {check.fix && (
                      <div className="review-check-fix">
                        <span>How to fix</span>
                        <p>{check.fix}</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {(review.counts.fail > 0 || review.counts.warn > 0) && (
            <div className="review-result-foot">
              <p><Sparkles size={15} /> Not sure how to fix one of these? Patch can explain it — it can see your current draft.</p>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => onAsk(`Review my PR description and explain how to fix these checks: ${review.checks.filter((c) => c.status !== 'pass').map((c) => c.label).join('; ')}`)}
                disabled={busy}
              >
                <HelpCircle size={15} /> Ask Patch how to fix it
              </button>
            </div>
          )}
        </section>
      )}

      <section className="card submit-card">
        <div className="submit-copy">
          <span className="card-kicker">Final step</span>
          <h3>{submitted ? 'Your pull request is open — here’s what happens next' : 'Ready? Open the pull request on GitHub.'}</h3>
          <p>
            {submitted
              ? 'You can close this tab and keep an eye on GitHub notifications. The pull request page is where the conversation happens.'
              : 'This opens GitHub’s pull request form in a new tab, comparing your branch in your fork against the project’s main branch. Paste the title and description above, then click Create pull request.'}
          </p>

          {!username && (
            <div className="submit-username">
              <label htmlFor="review-username"><UserRound size={15} /> Your GitHub username</label>
              <div className="submit-username-row">
                <span className="input-prefix">github.com/</span>
                <input
                  id="review-username"
                  type="text"
                  value={githubUser}
                  onChange={(event) => onGithubUserChange(sanitizeUsername(event.target.value))}
                  placeholder="your-username"
                  spellCheck="false"
                  autoCapitalize="off"
                  autoComplete="off"
                  maxLength={39}
                />
                <button type="button" className="btn btn-ghost btn-sm" onClick={onGoToSetup}>Update setup commands</button>
              </div>
              <small>We need your username to build the exact “compare &amp; open pull request” link for your fork.</small>
            </div>
          )}

          <div className="submit-actions">
            <a
              href={prLink || undefined}
              target="_blank"
              rel="noreferrer"
              className={`btn btn-primary btn-lg ${!prLink ? 'is-disabled' : ''}`}
              onClick={(event) => {
                if (!prLink) { event.preventDefault(); return; }
                onOpenPR();
              }}
            >
              <GitPullRequest size={19} /> {submitted ? 'Open the pull request form again' : 'Open pull request form on GitHub'} <ArrowUpRight size={16} />
            </a>
            <CopyButton text={composePrText(draft)} label="Copy title + description" className="copy-btn--light copy-btn--lg" />
          </div>
          {prLink && <code className="submit-url">{prLink}</code>}
          {!review && !submitted && (
            <p className="submit-nudge"><CircleAlert size={14} /> Tip: run the pre-flight review first — it takes a second and catches the easy misses.</p>
          )}
        </div>

        <div className="submit-next">
          <span className="submit-next-title">After you click “Create pull request”</span>
          <ol>
            {NEXT_STEPS.map((step, index) => (
              <li key={step.title}>
                <span>{index + 1}</span>
                <div><strong>{step.title}</strong><p>{step.body}</p></div>
              </li>
            ))}
          </ol>
          {community.hasWorkflows && (
            <div className="submit-ci-note">
              <FileDiff size={15} /> This project runs CI. If a check fails, copy the first error lines, come back to the Test stage, and let Patch help you read it.
            </div>
          )}
        </div>
      </section>

      <div className="review-encouragement">
        <Heart size={16} />
        <p>
          However this PR turns out: you just practised reading a real codebase, using Git, and communicating a change. That is the hard part of open source — and you did it.
        </p>
      </div>

      <ChecklistCard
        items={[
          CHECKLISTS.review[0],
          CHECKLISTS.review[1],
          CHECKLISTS.review[2],
          { ...CHECKLISTS.review[3], label: 'I opened the pull request on GitHub (or copied everything, ready to submit)' },
        ]}
        progress={progress}
        onToggle={onToggle}
      />
    </div>
  );
}
