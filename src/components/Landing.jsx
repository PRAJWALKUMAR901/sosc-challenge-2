import { useState } from 'react';
import {
  ArrowRight, ArrowUpRight, BookOpen, Check, CircleAlert, Compass, FolderTree, Github, GitPullRequest,
  Lightbulb, ListChecks, Map, MessageCircle, Search, ShieldCheck, Sparkles, Target, Terminal, Heart,
} from 'lucide-react';
import { Logo } from './ui.jsx';
import { STAGES, overallProgress } from '../lib/journey.js';

const EXAMPLES = [
  { repo: 'mdn/content', note: 'Web docs · gentle first issues' },
  { repo: 'firstcontributions/first-contributions', note: 'Zero setup · pure Git practice' },
  { repo: 'freeCodeCamp/freeCodeCamp', note: 'TypeScript · big friendly community' },
];

export function RepoForm({ onSubmit, onDemo, loading = false, error = null, dark = false, autoFocus = false }) {
  const [url, setUrl] = useState('');

  function submit(event) {
    event.preventDefault();
    onSubmit(url);
  }

  return (
    <div className={`repo-form-wrap ${dark ? 'repo-form-wrap--dark' : ''}`}>
      <form className="repo-form" onSubmit={submit} noValidate>
        <span className="repo-form-icon" aria-hidden="true"><Github size={22} /></span>
        <input
          type="text"
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="Paste a GitHub repo link — e.g. github.com/mdn/content"
          aria-label="GitHub repository URL"
          spellCheck="false"
          autoCapitalize="off"
          autoCorrect="off"
          autoFocus={autoFocus}
          disabled={loading}
        />
        <button type="submit" className="btn btn-primary repo-form-btn" disabled={loading}>
          {loading ? 'Reading repo…' : 'Map my journey'}
          {!loading && <ArrowRight size={18} />}
        </button>
      </form>

      {error && (
        <div className="form-error" role="alert">
          <span className="form-error-icon"><CircleAlert size={19} /></span>
          <div className="form-error-body">
            <strong>{error.message}</strong>
            {error.hint && <p>{error.hint}</p>}
            <div className="form-error-actions">
              {error.code !== 'INVALID_URL' && (
                <button type="button" className="btn btn-mini btn-mini--coral" onClick={onDemo} disabled={loading}>
                  <Sparkles size={14} /> Explore the mdn/content demo
                </button>
              )}
              <button type="button" className="btn btn-mini btn-mini--ghost" onClick={() => onSubmit(url)} disabled={loading}>
                Try again
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="repo-form-meta">
        <span className="repo-form-try">Try one:</span>
        <div className="repo-chips">
          {EXAMPLES.map((item) => (
            <button
              key={item.repo}
              type="button"
              className="repo-chip"
              onClick={() => { setUrl(item.repo); onSubmit(item.repo); }}
              disabled={loading}
              title={item.note}
            >
              <Github size={13} /> {item.repo}
            </button>
          ))}
        </div>
        <button type="button" className="text-link repo-demo-link" onClick={onDemo} disabled={loading}>
          or explore the demo <ArrowRight size={14} />
        </button>
      </div>
    </div>
  );
}

function HeroVisual() {
  return (
    <div className="hero-visual" aria-hidden="true">
      <div className="hv-blob hv-blob--one" />
      <div className="hv-blob hv-blob--two" />
      <div className="hv-dots" />

      <div className="hv-card hv-journey">
        <div className="hv-journey-top">
          <div>
            <span className="hv-eyebrow">YOUR JOURNEY</span>
            <strong>mdn/content</strong>
          </div>
          <span className="hv-fit"><Sparkles size={13} /> Good with a guide</span>
        </div>
        <div className="hv-progress"><i /></div>
        <ul className="hv-steps">
          <li className="done"><span><Check size={12} /></span>Understand the repo</li>
          <li className="done"><span><Check size={12} /></span>Pick your task</li>
          <li className="active"><span>3</span>Set up your workshop<small>you are here</small></li>
          <li><span>4</span>Make the change</li>
          <li><span>5</span>Review &amp; submit</li>
        </ul>
        <div className="hv-task">
          <div className="hv-task-labels"><em>help wanted</em><em>good first issue</em></div>
          <strong>Add docs for -webkit-inner-spin-button</strong>
          <p>3 relevant files · 20–40 min · 1 tiny branch</p>
        </div>
      </div>

      <div className="hv-float hv-hint">
        <div className="hv-float-head"><Lightbulb size={14} /> Hint 1 · Nudge</div>
        <p>Open the CSS selector page and find the nearest pseudo-element example. Read it once before editing.</p>
        <span className="hv-hint-next">Next hint locked · try this first</span>
      </div>

      <div className="hv-float hv-chat">
        <span className="patch-avatar-sm"><Sparkles size={16} /></span>
        <div>
          <strong>Patch <small>mentor</small></strong>
          <p>I won’t hand you the code — but I’ll get you unstuck. What did you try?</p>
        </div>
      </div>

      <div className="hv-badge hv-badge--pr"><span><GitPullRequest size={15} /></span> PR ready <b>94</b></div>
      <div className="hv-badge hv-badge--concept"><span><BookOpen size={15} /></span> “upstream” explained</div>

      <svg className="hv-arrow" viewBox="0 0 120 90" fill="none">
        <path d="M6 10c38 2 68 18 78 52" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeDasharray="1 7" />
        <path d="M72 54l12 11 9-15" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

const WALLS = [
  {
    icon: Search,
    title: '“What is this repo even doing?”',
    body: 'You open a famous project and face 400 folders. FirstPatch reads the README, manifests and tree, then explains the project in plain English and maps the folders that actually matter.',
  },
  {
    icon: Target,
    title: '“Which issue can I actually do?”',
    body: '“Good first issue” labels help — but they do not tell you what the task means. FirstPatch ranks approachable issues, explains what each one is really asking, and points to the relevant files.',
  },
  {
    icon: Lightbulb,
    title: '“I’m stuck, but I don’t want the answer spoiled.”',
    body: 'Paste an error, ask what a fork is, or request a nudge. Patch gives hints in three levels, explains concepts with tiny examples, and helps you read error messages instead of pasting a solution.',
  },
];

const BENTO_ITEMS = [
  {
    icon: Target,
    kicker: 'Task scout',
    title: 'A shortlist of issues that won’t swallow your weekend.',
    body: 'Open issues with newcomer labels are scored for scope, clarity and competition. Each one comes with a plain-English brief, expected result, pitfalls and a claim comment you can actually send.',
  },
  {
    icon: ShieldCheck,
    kicker: 'Pre-flight review',
    title: 'Catch the “oops” before a maintainer does.',
    body: 'Before you submit, FirstPatch checks your title, description, issue link, test evidence, scope and self-review — then tells you exactly what to fix.',
  },
];

export default function Landing({ onSubmit, onDemo, loading, error, resume, onResume }) {
  const resumeInfo = resume ? (() => {
    const overall = overallProgress(resume.progress || {});
    const stage = STAGES.find((item) => item.id === resume.stage) || STAGES[0];
    return { overall, stage };
  })() : null;

  return (
    <div className="landing">
      <header className="landing-nav">
        <div className="container landing-nav-inner">
          <Logo tagline />
          <nav className="landing-links" aria-label="Main navigation">
            <a href="#how">How it works</a>
            <a href="#why">Why hints</a>
            <a href="#inside">What you get</a>
          </nav>
          {resumeInfo ? (
            <button type="button" className="btn btn-primary btn-sm nav-demo-btn" onClick={onResume}>
              <Compass size={16} /> Continue {resume.repo.name}<span className="nav-demo-stage"> · stage {resumeInfo.stage.n}</span>
            </button>
          ) : (
            <a className="btn btn-ghost btn-sm nav-demo-btn" href="#start">
              <Github size={16} /> Try it with a repo
            </a>
          )}
        </div>
      </header>

      <main>
        <section className="hero">
          <div className="container hero-grid">
            <div className="hero-copy">
              <span className="eyebrow-badge"><Sparkles size={14} /> Open source, without the cold start</span>
              <h1>
                Your first open source contribution, <em>minus the guesswork.</em>
              </h1>
              <p className="hero-lede">
                Paste a GitHub repo. FirstPatch explains what it does in plain English, finds a task
                that fits a beginner, and walks you from <strong>fork</strong> to <strong>pull request</strong> —
                giving hints instead of answers.
              </p>
              {resumeInfo && (
                <button type="button" className="resume-card" onClick={onResume}>
                  <span className="resume-card-icon"><Compass size={20} /></span>
                  <span className="resume-card-text">
                    <strong>Continue where you left off</strong>
                    <small>
                      {resume.repo.fullName} · Stage {resumeInfo.stage.n} of {STAGES.length}: {resumeInfo.stage.label} · {resumeInfo.overall.done} of {resumeInfo.overall.total} steps ticked
                    </small>
                  </span>
                  <span className="resume-card-go">Resume <ArrowRight size={16} /></span>
                </button>
              )}
              <RepoForm onSubmit={onSubmit} onDemo={onDemo} loading={loading} error={error} autoFocus={!resumeInfo} />
              <ul className="hero-trust">
                <li><Check size={15} /> Free, no sign-up</li>
                <li><Check size={15} /> Any public GitHub repo</li>
                <li><Check size={15} /> Never writes the solution for you</li>
              </ul>
            </div>
            <HeroVisual />
          </div>
        </section>

        <div className="ribbon" aria-hidden="true">
          <div className="ribbon-track">
            {[0, 1].map((copy) => (
              <div className="ribbon-group" key={copy}>
                {['Understand the repo', 'Fork & clone', 'Pick a good first issue', 'Get hints, not code', 'Decode errors', 'Run the tests', 'Commit & push', 'Review before submitting', 'Open the pull request'].map((item) => (
                  <span key={item}><Sparkles size={13} />{item}</span>
                ))}
              </div>
            ))}
          </div>
        </div>

        <section className="section" id="why">
          <div className="container">
            <div className="section-head section-head--center">
              <span className="section-kicker">The cold-start problem</span>
              <h2>Open source isn’t unfriendly.<br /><em>It’s just not built for day one.</em></h2>
              <p>Maintainers write for people who already know the codebase. FirstPatch is the missing onboarding layer between “I want to contribute” and your first merged pull request.</p>
            </div>
            <div className="walls-grid">
              {WALLS.map((wall, index) => {
                const Icon = wall.icon;
                return (
                  <article className="wall-card" key={wall.title}>
                    <div className="wall-top">
                      <span className="wall-icon"><Icon size={22} /></span>
                      <span className="wall-num">0{index + 1}</span>
                    </div>
                    <h3>{wall.title}</h3>
                    <p>{wall.body}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section className="section section--tight" id="inside">
          <div className="container">
            <div className="section-head">
              <span className="section-kicker">What you get</span>
              <h2>One calm workspace for the <em>messy middle</em> of contributing.</h2>
            </div>

            <div className="bento">
              <article className="bento-card bento-card--wide bento-card--translator">
                <div className="bento-copy">
                  <span className="bento-icon bento-icon--lime"><BookOpen size={20} /></span>
                  <span className="bento-kicker">Repo translator</span>
                  <h3>From “what am I looking at?” to a mental map in 30 seconds.</h3>
                  <p>What the project is, the stack in plain terms, how the folders fit together, the files worth opening first, and how ready it really is for a first-timer.</p>
                </div>
                <div className="bento-mock map-mock" aria-hidden="true">
                  <div className="mock-head">
                    <span className="mock-repo-dot" />
                    <div><strong>mdn/content</strong><small>community documentation project</small></div>
                    <span className="mock-fit">Good with a guide</span>
                  </div>
                  <p className="mock-one-liner">A shared handbook for web technologies — improved one small pull request at a time.</p>
                  <div className="mock-folders">
                    <div><FolderTree size={15} /><span><b>files/</b> documentation content</span><em>16,411</em></div>
                    <div><FolderTree size={15} /><span><b>scripts/</b> helper scripts</span><em>27</em></div>
                    <div><FolderTree size={15} /><span><b>.github/</b> automation &amp; CI</span><em>37</em></div>
                  </div>
                </div>
              </article>

              <article className="bento-card bento-card--task">
                <span className="bento-icon bento-icon--coral"><Target size={20} /></span>
                <span className="bento-kicker">Task scout</span>
                <h3>A shortlist of issues that won’t swallow your weekend.</h3>
                <p>{BENTO_ITEMS[0].body}</p>
                <div className="bento-mock task-mock" aria-hidden="true">
                  <div className="mock-task-labels"><em>help wanted</em><em>content: css</em></div>
                  <strong>Add docs for -webkit-inner-spin-button</strong>
                  <div className="mock-task-meta"><span>Documentation</span><span>20–40 min</span><span>4 files</span></div>
                  <div className="mock-why"><Sparkles size={13} /> Documentation-focused, clearly described, and still unclaimed.</div>
                </div>
              </article>

              <article className="bento-card bento-card--mentor">
                <span className="bento-icon bento-icon--sky"><MessageCircle size={20} /></span>
                <span className="bento-kicker">Hint-first mentor</span>
                <h3>Stuck? Patch nudges — it never spoils.</h3>
                <p>Ask for a hint, a concept, or help reading an error. You get three levels of nudges, plain-English definitions, and a coach that politely refuses to write the solution.</p>
                <div className="bento-mock chat-mock" aria-hidden="true">
                  <div className="mock-bubble mock-bubble--user">Can you just write the fix for me?</div>
                  <div className="mock-bubble mock-bubble--patch">
                    <span className="patch-avatar-sm"><Sparkles size={14} /></span>
                    <div>Not the whole thing — that’s the good part. <b>Hint 2:</b> make the smallest change that fully answers the issue, then preview the Markdown.</div>
                  </div>
                </div>
              </article>

              <article className="bento-card bento-card--wide bento-card--review">
                <div className="bento-copy">
                  <span className="bento-icon bento-icon--amber"><ShieldCheck size={20} /></span>
                  <span className="bento-kicker">Pre-flight review</span>
                  <h3>Catch the “oops” before a maintainer does.</h3>
                  <p>{BENTO_ITEMS[1].body}</p>
                </div>
                <div className="bento-mock review-mock" aria-hidden="true">
                  <div className="mock-review-score">
                    <div className="mock-ring"><strong>94</strong><span>Ready to submit</span></div>
                    <div className="mock-checks">
                      <span><Check size={13} /> Linked to issue #6778</span>
                      <span><Check size={13} /> Test evidence included</span>
                      <span><Check size={13} /> Focused scope · 2 files</span>
                      <span><Check size={13} /> Description explains why</span>
                    </div>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        <section className="section section--sage" id="how">
          <div className="container">
            <div className="section-head section-head--center">
              <span className="section-kicker">How it works</span>
              <h2>From link to pull request in <em>four chapters.</em></h2>
            </div>
            <div className="how-grid">
              {[
                { icon: Github, n: '01', title: 'Drop a repo link', body: 'Paste any public GitHub URL. FirstPatch reads the README, manifests, languages, folder tree, contributing guide and open issues — no setup needed on your side.' },
                { icon: Compass, n: '02', title: 'Meet your repo', body: 'Get a plain-English overview, a folder map, the commands this project actually uses, and a newcomer-friendliness check. Then pick from explained, ranked tasks.' },
                { icon: Terminal, n: '03', title: 'Do the work with Patch', body: 'Copy tailored fork, clone, install and test commands. Open the files that matter, unlock hints one at a time, and paste errors for a calm second pair of eyes.' },
                { icon: ShieldCheck, n: '04', title: 'Review, then submit', body: 'Build your PR title and description, tick your self-review, run the pre-flight check, and open GitHub with everything ready to paste.' },
              ].map((step) => {
                const Icon = step.icon;
                return (
                  <article className="how-card" key={step.n}>
                    <div className="how-card-top">
                      <span className="how-icon"><Icon size={21} /></span>
                      <span className="how-num">{step.n}</span>
                    </div>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                  </article>
                );
              })}
            </div>
            <div className="how-foot">
              <span><Heart size={15} /> Built for first-timers</span>
              <span><Check size={15} /> No auto-generated PRs</span>
              <span><Check size={15} /> No GitHub login required</span>
              <span><Check size={15} /> Works as a docs-only project? Even easier</span>
            </div>
          </div>
        </section>

        <section className="cta" id="start">
          <div className="container cta-inner">
            <div className="cta-copy">
              <span className="eyebrow-badge eyebrow-badge--dark"><Sparkles size={14} /> Your first patch is waiting</span>
              <h2>Your first pull request is <em>one link away.</em></h2>
              <p>No account. No credit card. No “just copy this diff”. Bring a repo you’ve been curious about — or borrow one of ours.</p>
            </div>
            <div className="cta-form">
              <RepoForm onSubmit={onSubmit} onDemo={onDemo} loading={loading} error={error} dark />
            </div>
          </div>
          <div className="cta-decor" aria-hidden="true">
            <Map size={260} strokeWidth={0.6} />
            <ListChecks size={180} strokeWidth={0.7} />
          </div>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="container footer-inner">
          <Logo />
          <p>Built for first-timers. No accounts, no telemetry, no auto-generated pull requests.</p>
          <div className="footer-links">
            <a href="#how">How it works</a>
            <a href="#why">Why hints</a>
            <a href="#start">Start a repo</a>
            <a href="https://docs.github.com/en/get-started/start-your-journey" target="_blank" rel="noreferrer">GitHub basics <ArrowUpRight size={12} /></a>
          </div>
        </div>
      </footer>
    </div>
  );
}
