import { useState } from 'react';
import {
  ArrowUpRight, Check, CircleAlert, GitFork, GitBranch, HardDriveDownload, Info, PackageOpen,
  PlayCircle, PlugZap, Rocket, ShieldCheck, Terminal, UserRound, Wrench,
} from 'lucide-react';
import { Callout, ChecklistCard, CommandBlock } from '../ui.jsx';
import { CHECKLISTS } from '../../lib/journey.js';
import { sanitizeUsername } from '../../lib/draft.js';

function StepCard({ n, icon: Icon, title, subtitle, children, tone = 'lime', done = false }) {
  return (
    <section className={`card setup-step ${done ? 'is-done' : ''}`}>
      <div className="setup-step-head">
        <span className={`step-num step-num--${tone}`}>{done ? <Check size={16} strokeWidth={3} /> : n}</span>
        <span className="setup-step-icon"><Icon size={20} /></span>
        <div>
          <h3>{title}</h3>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
      <div className="setup-step-body">{children}</div>
    </section>
  );
}

export default function SetupStage({ analysis, task, githubUser, onGithubUserChange, progress, onToggle, onAsk }) {
  const { setup, repo, git, community } = analysis;
  const [showExtras, setShowExtras] = useState(false);
  const username = sanitizeUsername(githubUser);
  const userLabel = username || '<your-username>';
  const repoName = repo.name;
  const branch = task.branchName || git.suggestedBranch;
  const needsExtras = Boolean(setup.lint || setup.build || setup.notes?.length);

  const forkUrl = `https://github.com/${username || '<your-username>'}/${repoName}`;
  const cloneCommand = `git clone https://github.com/${userLabel}/${repoName}.git\ncd ${repoName}\ngit remote add upstream ${git.upstreamUrl}`;
  const verifyRemote = 'git remote -v';
  const branchCommand = `git checkout -b ${branch}`;
  const isDocsOnly = !setup.needsInstall && setup.install.length === 0;

  return (
    <div className="stage-body">
      <section className="card setup-intro">
        <div className="setup-intro-main">
          <span className="chip-icon chip-icon--lime"><Wrench size={20} /></span>
          <div>
            <h3>Your workshop for <em>{repo.name}</em></h3>
            <p>
              Follow these five small steps in order. Run every command inside your project folder.
              Nothing here changes the original repository — you are working on your own copy the whole time.
            </p>
          </div>
        </div>
        <div className="setup-prereqs">
          <span className="setup-prereqs-label">You’ll need</span>
          {setup.prerequisites.map((item) => (
            <span className="prereq-pill" key={item.name} title={item.why}>
              <Check size={13} /> {item.name}
            </span>
          ))}
        </div>
      </section>

      <div className="setup-account card">
        <div className="setup-account-copy">
          <span className="chip-icon chip-icon--sky"><UserRound size={18} /></span>
          <div>
            <label htmlFor="github-username"><strong>Your GitHub username</strong></label>
            <p>We’ll drop it into the clone URL, commit examples and PR link below. It stays in your browser.</p>
          </div>
        </div>
        <div className="setup-account-input">
          <span className="input-prefix">github.com/</span>
          <input
            id="github-username"
            type="text"
            value={githubUser}
            onChange={(event) => onGithubUserChange(sanitizeUsername(event.target.value))}
            placeholder="your-username"
            spellCheck="false"
            autoCapitalize="off"
            autoComplete="off"
            maxLength={39}
          />
        </div>
      </div>

      <StepCard
        n={1}
        icon={GitFork}
        tone="coral"
        title="Fork the repository"
        subtitle="Make your own copy on GitHub. This is where your changes will live."
      >
        <p>
          A <strong>fork</strong> is your personal copy of someone else’s project on GitHub. You can push to it freely;
          the original project stays untouched until a maintainer merges your pull request.
        </p>
        <ol className="mini-steps">
          <li>Open the fork page (button below). Keep the suggested name <code>{repoName}</code> and click <strong>Create fork</strong>.</li>
          <li>Leave <strong>Copy the main branch only</strong> checked unless the contributing guide says otherwise.</li>
          <li>Come back here once GitHub shows <code>{username || '<your-username>'}/{repoName}</code> at the top.</li>
        </ol>
        <div className="step-actions">
          <a href={git.forkUrl} target="_blank" rel="noreferrer" className="btn btn-primary">
            <GitFork size={17} /> Fork {repo.fullName} <ArrowUpRight size={15} />
          </a>
          {username && (
            <a href={forkUrl} target="_blank" rel="noreferrer" className="btn btn-ghost">
              Open my fork <ArrowUpRight size={15} />
            </a>
          )}
        </div>
      </StepCard>

      <StepCard
        n={2}
        icon={HardDriveDownload}
        tone="sky"
        title="Clone your fork & connect the original"
        subtitle="Download your fork to your computer, then add the original repo as “upstream”."
      >
        <p>
          <strong>Cloning</strong> copies the repo from GitHub to your computer. Adding <code>upstream</code> lets you pull in
          changes from the original project later. <code>origin</code> is your fork; <code>upstream</code> is the original.
        </p>
        <CommandBlock command={cloneCommand} label="Clone your fork & add upstream" />
        <p className="step-note">
          Run <code>git remote -v</code> to check. You should see <code>origin</code> pointing at your fork and <code>upstream</code> pointing at{' '}
          <code>{repo.owner}/{repo.name}</code>. No git yet? Install it from <a href="https://git-scm.com/downloads" target="_blank" rel="noreferrer" className="text-link">git-scm.com</a> and reopen your terminal.
        </p>
        <details className="code-disclosure">
          <summary>Show verification command</summary>
          <CommandBlock command={verifyRemote} label="Check your remotes" />
        </details>
      </StepCard>

      <StepCard
        n={3}
        icon={GitBranch}
        tone="amber"
        title="Create a branch for your task"
        subtitle="One task, one branch, one pull request."
      >
        <p>
          A <strong>branch</strong> is a separate line of work. Keeping your change on its own branch means your <code>main</code> stays
          clean and your pull request only contains this task. Do this <em>before</em> you edit any files.
        </p>
        <CommandBlock command={branchCommand} label="Create and switch to your branch" />
        <p className="step-note">
          Good branch name: short, lowercase, and related to the task. Yours is pre-filled from{' '}
          {task.issueNumber ? <>issue <code>#{task.issueNumber}</code></> : 'your starter task'}.
        </p>
      </StepCard>

      {isDocsOnly ? (
        <StepCard
          n={4}
          icon={PackageOpen}
          tone="lime"
          title="Install dependencies — none needed!"
          subtitle="This is a docs-first project. Grab a Markdown editor and you’re ready to edit."
        >
          <Callout tone="good">
            There is no app to install or build. You can edit the Markdown files with any text editor — VS Code, Notepad, TextEdit, or even GitHub’s web editor.
          </Callout>
        </StepCard>
      ) : (
        <StepCard
          n={4}
          icon={PackageOpen}
          tone="lime"
          title="Install dependencies"
          subtitle={`This project is set up with ${setup.platform}.`}
        >
          <p>Dependencies are other people’s code that this project relies on. The command below downloads them into the project folder.</p>
          {setup.install.map((step) => (
            <CommandBlock key={step.command} command={step.command} label={step.label} note={step.note} />
          ))}
          {setup.run && (
            <>
              <div className="substep-head"><PlayCircle size={16} /> <strong>Try running it (optional, but useful)</strong></div>
              <CommandBlock command={setup.run.command} label={setup.run.label} note={setup.run.note} />
            </>
          )}
          {!setup.install.length && (
            <Callout tone="info">No install command was detected. Check the project’s README or CONTRIBUTING guide for manual setup steps.</Callout>
          )}
        </StepCard>
      )}

      <StepCard
        n={5}
        icon={ShieldCheck}
        tone="lime"
        title="Run the checks before changing anything"
        subtitle="This gives you a clean starting point. If something already fails, you’ll know it wasn’t your change."
      >
        {setup.test ? (
          <>
            <CommandBlock command={setup.test.command} label={setup.test.label} note={setup.test.note} />
            <p className="step-note">
              <Info size={14} /> First run can take a few minutes while tools start up. If it fails on a fresh clone, copy the first few lines of the error and{' '}
              <button type="button" className="text-link inline-link" onClick={() => onAsk(`I got an error during setup: `)}>ask Patch to decode it</button>.
            </p>
          </>
        ) : (
          <Callout tone="info" title="No automated test command was detected">
            That’s normal for docs projects. You’ll verify your change manually — the <strong>Test &amp; debug</strong> stage lists exactly what to check.
          </Callout>
        )}

        {needsExtras && (
          <div className="setup-extras">
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowExtras((value) => !value)} aria-expanded={showExtras}>
              {showExtras ? 'Hide optional checks' : 'Show optional lint / build commands'}
            </button>
            {showExtras && (
              <div className="setup-extras-body">
                {setup.lint && <CommandBlock command={setup.lint.command} label="Lint / formatting check" note={setup.lint.note} />}
                {setup.build && <CommandBlock command={setup.build.command} label="Production build" note={setup.build.note} />}
                {setup.notes?.map((note) => <Callout tone="info" key={note}>{note}</Callout>)}
              </div>
            )}
          </div>
        )}
      </StepCard>

      {community.hasContributing && (
        <section className="card setup-rules">
          <div className="card-title-row">
            <span className="chip-icon chip-icon--coral"><Terminal size={18} /></span>
            <h3>Before you edit: the project’s house rules</h3>
          </div>
          <p>
            The contributing guide lives at <code>{community.contributingPath}</code>. Skim the parts about setup and pull requests —
            following it closely is the easiest way to get a fast, friendly review.
          </p>
          <div className="community-tags">
            {community.requiresDco && (
              <span className="tag tag--warn"><CircleAlert size={12} /> DCO sign-off required — commit with <code>-s</code></span>
            )}
            {community.hasPrTemplate && (
              <span className="tag tag--soft"><Rocket size={12} /> Pull request template at <code>{community.prTemplatePath}</code></span>
            )}
            {community.hasWorkflows && (
              <span className="tag tag--soft"><PlugZap size={12} /> GitHub Actions will run checks on your PR</span>
            )}
            <a href={`${repo.url}/blob/${repo.defaultBranch}/${community.contributingPath}`} target="_blank" rel="noreferrer" className="text-link">
              Read the contributing guide <ArrowUpRight size={14} />
            </a>
          </div>
        </section>
      )}

      <ChecklistCard items={CHECKLISTS.setup} progress={progress} onToggle={onToggle} />
    </div>
  );
}
