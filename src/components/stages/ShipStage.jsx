import { useState } from 'react';
import {
  ArrowUpRight, CheckCircle2, ChevronDown, CircleAlert, GitBranch, GitCommitHorizontal, GitPullRequest,
  Rocket, Send, ShieldCheck, Sparkles, Upload,
} from 'lucide-react';
import { Callout, ChecklistCard, CommandBlock, CopyButton } from '../ui.jsx';
import { CHECKLISTS } from '../../lib/journey.js';
import { sanitizeUsername } from '../../lib/draft.js';
import { shellDoubleQuote } from '../../lib/format.js';

const TIPS = [
  {
    q: 'I committed, but I need to change the message',
    a: 'Run `git commit --amend -m "your better message"` (only for the most recent commit and before others have pulled it), then push again. If you already pushed, `git push --force-with-lease` updates your branch safely.',
  },
  {
    q: 'I staged a file by mistake',
    a: 'Run `git restore --staged <file>` to unstage it. Your edits stay in the file — they just won’t be part of this commit.',
  },
  {
    q: 'I want to undo my last commit but keep the changes',
    a: 'Run `git reset --soft HEAD~1`. The commit is undone and your changes are back in the staging area, ready to recommit.',
  },
  {
    q: 'My push was rejected (non-fast-forward)',
    a: 'Someone changed your branch on GitHub (maybe you edited it in the browser). Run `git pull --rebase origin <branch>`, resolve any conflicts, then push again.',
  },
  {
    q: 'I made my edits on main instead of a branch',
    a: 'No problem. Run `git checkout -b <branch-name>` now — Git carries your uncommitted changes onto the new branch. Then commit normally. If you already committed to main, run `git branch <branch-name>` and `git reset --hard upstream/main` while on main.',
  },
  {
    q: 'What does “origin” vs “upstream” mean again?',
    a: '`origin` is your fork on GitHub — you push here. `upstream` is the original project — you pull from here to stay up to date. Run `git remote -v` any time to see both URLs.',
  },
];

export default function ShipStage({ analysis, task, githubUser, progress, onToggle, onAsk, busy }) {
  const { repo, community, git } = analysis;
  const username = sanitizeUsername(githubUser) || '<your-username>';
  const branch = task.branchName || git.suggestedBranch;
  const dco = Boolean(community.requiresDco);
  const commitCommand = `git commit ${dco ? '-s ' : ''}-m "${shellDoubleQuote(task.commitMessage)}"`;
  const addCommand = 'git add -A\ngit status';
  const pushCommand = `git push -u origin ${branch}`;
  const checkBranch = 'git branch --show-current';
  const [openTip, setOpenTip] = useState(null);

  const relevantPaths = task.guidance.relevantFiles.slice(0, 3).map((file) => file.path);

  return (
    <div className="stage-body">
      <section className="card ship-hero">
        <div className="ship-hero-icon"><GitCommitHorizontal size={26} /></div>
        <div>
          <span className="card-kicker">Checkpoint</span>
          <h3>Save your work in four clean steps</h3>
          <p>
            A <strong>commit</strong> is a labelled snapshot of your changes; <strong>pushing</strong> uploads that snapshot to your fork on GitHub.
            Do this on your branch (not on <code>main</code>), with only the files that belong to this task.
          </p>
        </div>
      </section>

      {dco && (
        <Callout tone="warn" title="This project uses a Developer Certificate of Origin (DCO)">
          Every commit needs a <code>Signed-off-by</code> line. No extra setup is needed — the commit command below already includes <code>-s</code>, which adds it automatically.
        </Callout>
      )}

      <section className="card ship-step">
        <div className="ship-step-head">
          <span className="ship-step-num">1</span>
          <div>
            <h3>Check which branch you’re on</h3>
            <p>It should print <code>{branch}</code>. If it prints <code>{repo.defaultBranch || 'main'}</code>, create the branch now with <code>git checkout -b {branch}</code> (your edits will follow you).</p>
          </div>
        </div>
        <CommandBlock command={checkBranch} label="Show current branch" />
      </section>

      <section className="card ship-step">
        <div className="ship-step-head">
          <span className="ship-step-num">2</span>
          <div>
            <h3>Stage and review your changes</h3>
            <p><strong>Staging</strong> tells Git which changes to include in the next commit. Review the list carefully before committing.</p>
          </div>
        </div>
        <CommandBlock
          command={addCommand}
          label="Stage changes, then inspect them"
          note="git add -A stages every change in the repo folder. The git status output should list only files related to your task — if you see extra files, unstage them with git restore --staged <file>."
        />
        {relevantPaths.length > 0 && (
          <div className="ship-files">
            <span>Expected to be touched for this task:</span>
            {relevantPaths.map((path) => <code key={path}>{path}</code>)}
            <em>…plus any new files the issue asks you to create.</em>
          </div>
        )}
      </section>

      <section className="card ship-step">
        <div className="ship-step-head">
          <span className="ship-step-num">3</span>
          <div>
            <h3>Commit with a clear message</h3>
            <p>
              A good commit message says <em>what</em> changed and <em>why</em> in one line. This one is tailored to your task —
              feel free to edit it so it sounds like you.
            </p>
          </div>
        </div>
        <CommandBlock
          command={commitCommand}
          label="Commit your staged changes"
          note={dco ? 'The -s flag adds your Signed-off-by line automatically. Make sure git knows your name and email (git config --global user.name / user.email).' : 'If Git asks who you are, set your identity once: git config --global user.name "Your Name" and git config --global user.email "you@example.com".'}
        />
        <div className="commit-preview">
          <span className="commit-preview-label">Suggested message</span>
          <p>{task.commitMessage}</p>
          <CopyButton text={task.commitMessage} label="Copy message" compact className="copy-btn--light" />
        </div>
      </section>

      <section className="card ship-step">
        <div className="ship-step-head">
          <span className="ship-step-num">4</span>
          <div>
            <h3>Push your branch to your fork</h3>
            <p>This uploads your branch to GitHub so you can open a pull request from it.</p>
          </div>
        </div>
        <CommandBlock
          command={pushCommand}
          label="Push branch to origin (your fork)"
          note={`The -u remembers the link, so next time you can just run git push. After pushing, GitHub shows a “Compare & pull request” banner on your fork — or use the button on the next stage.`}
        />
        <div className="ship-success-line">
          <CheckCircle2 size={16} /> When the push finishes, your work is safely on{' '}
          <code>github.com/{username}/{repo.name}</code>.
        </div>
      </section>

      <div className="two-col">
        <section className="card tips-card">
          <div className="card-head card-head--compact">
            <div>
              <span className="card-kicker">Git first-aid</span>
              <h3>Common “oops” moments, solved</h3>
            </div>
            <span className="chip-icon chip-icon--amber"><ShieldCheck size={19} /></span>
          </div>
          <div className="accordion">
            {TIPS.map((tip) => {
              const open = openTip === tip.q;
              return (
                <div className={`accordion-item ${open ? 'is-open' : ''}`} key={tip.q}>
                  <button type="button" className="accordion-trigger" onClick={() => setOpenTip(open ? null : tip.q)} aria-expanded={open}>
                    <span>{tip.q}</span>
                    <ChevronDown size={16} className={open ? 'rotated' : ''} />
                  </button>
                  {open && <div className="accordion-body"><p>{tip.a}</p></div>}
                </div>
              );
            })}
          </div>
        </section>

        <div className="stack-col">
          <section className="card remote-card">
            <div className="card-title-row">
              <span className="chip-icon chip-icon--lime"><GitBranch size={18} /></span>
              <h3>Your branch so far</h3>
            </div>
            <dl className="remote-list">
              <div><dt>Branch</dt><dd><code>{branch}</code></dd></div>
              <div><dt>Your fork (origin)</dt><dd><code>github.com/{username}/{repo.name}</code></dd></div>
              <div><dt>Original (upstream)</dt><dd><code>github.com/{repo.owner}/{repo.name}</code></dd></div>
              <div><dt>Base branch</dt><dd><code>{repo.defaultBranch || 'main'}</code></dd></div>
            </dl>
            {username === '<your-username>' && (
              <Callout tone="info" className="remote-note">
                Add your GitHub username on the <strong>Set up</strong> stage and these commands update automatically.
              </Callout>
            )}
          </section>

          <section className="card ask-card">
            <div className="card-title-row">
              <span className="chip-icon chip-icon--sky"><Sparkles size={18} /></span>
              <h3>Git being confusing?</h3>
            </div>
            <p>
              “What does origin vs upstream mean?” “How do I undo a commit?” “What should my commit message say?” —
              Patch explains the concept without taking over.
            </p>
            <div className="ask-card-actions">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onAsk('What is origin vs upstream?')} disabled={busy}>
                <GitPullRequest size={15} /> origin vs upstream
              </button>
              <button type="button" className="btn btn-outline btn-sm" onClick={() => onAsk('What should my commit message say?')} disabled={busy}>
                <GitCommitHorizontal size={15} /> Commit message help
              </button>
            </div>
          </section>
        </div>
      </div>

      {community.hasWorkflows && (
        <Callout tone="info" title="Heads up: automated checks are coming">
          This repo uses GitHub Actions. After you open the pull request, checks will run automatically. A red ❌ is normal on a first push —
          click <strong>Details</strong> on the failed check, copy the first error lines, and bring them back to the Test stage or ask Patch.
        </Callout>
      )}

      <ChecklistCard items={CHECKLISTS.ship} progress={progress} onToggle={onToggle} />
    </div>
  );
}
