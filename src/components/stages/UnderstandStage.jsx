import { useState } from 'react';
import {
  ArrowUpRight, BookOpen, Check, ChevronDown, ChevronUp, CircleDot, Code2, Compass, Copy, Eye, FileCode2, FileText,
  FlaskConical, Folder, FolderTree, GitFork, HeartHandshake, Layers, Package, PlayCircle, Scale,
  ScrollText, Search, Settings2, ShieldCheck, Star, Workflow,
} from 'lucide-react';
import { Callout, ChecklistCard, MiniAvatar, ScoreRing } from '../ui.jsx';
import CodePeek from '../CodePeek.jsx';
import { CHECKLISTS } from '../../lib/journey.js';
import { formatNumber, githubBlobUrl } from '../../lib/format.js';

const FILE_ICONS = {
  docs: FileText,
  community: HeartHandshake,
  manifest: Package,
  entry: PlayCircle,
  test: FlaskConical,
  ci: Workflow,
  config: Settings2,
  code: FileCode2,
};

export default function UnderstandStage({ analysis, progress, onToggle, onAsk }) {
  const { repo, summary, projectType, stack, beginnerFit, architecture, keyFiles, community, setup, isDemo } = analysis;
  const [showAllDirs, setShowAllDirs] = useState(false);
  const [showAllFiles, setShowAllFiles] = useState(false);
  const [peekFile, setPeekFile] = useState(null);
  const [openedFiles, setOpenedFiles] = useState(() => new Set());
  const [copiedPath, setCopiedPath] = useState('');

  function openFile(file) {
    setPeekFile(file);
    setOpenedFiles((current) => {
      if (current.has(file.path)) return current;
      const next = new Set(current);
      next.add(file.path);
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

  const dirs = showAllDirs ? architecture.directories : architecture.directories.slice(0, 5);
  const files = showAllFiles ? keyFiles : keyFiles.slice(0, 5);
  const stackGroups = [
    { kind: 'language', label: 'Languages' },
    { kind: 'framework', label: 'Frameworks' },
    { kind: 'tool', label: 'Tools & checks' },
  ].map((group) => ({ ...group, items: stack.filter((item) => item.kind === group.kind) })).filter((group) => group.items.length);

  return (
    <div className="stage-body">
      <section className="card repo-overview">
        <div className="repo-id-row">
          <MiniAvatar src={repo.avatar} name={repo.name} size={48} />
          <div className="repo-id-main">
            <div className="repo-id-line">
              <a href={repo.url} target="_blank" rel="noreferrer" className="repo-fullname">{repo.fullName} <ArrowUpRight size={16} /></a>
              <span className="tag tag--soft">Public</span>
              {isDemo && <span className="tag tag--coral">Demo snapshot</span>}
              {repo.archived && <span className="tag tag--warn">Archived</span>}
            </div>
            <span className="repo-type-label">{projectType.label}</span>
          </div>
          <div className="repo-fit">
            <ScoreRing score={beginnerFit.score} size={68} stroke={6} label="/100" />
            <div>
              <small>Beginner fit</small>
              <strong>{beginnerFit.label}</strong>
            </div>
          </div>
        </div>

        <h2 className="repo-what">{summary.whatItIs}</h2>
        <p className="repo-oneliner">{summary.oneLiner}</p>

        {summary.features?.length > 0 && (
          <ul className="feature-bullets">
            {summary.features.slice(0, 4).map((feature) => (
              <li key={feature}><Check size={15} /> {feature}</li>
            ))}
          </ul>
        )}

        <div className="repo-stats">
          <span><Star size={15} /> <b>{formatNumber(repo.stars)}</b> stars</span>
          <span><GitFork size={15} /> <b>{formatNumber(repo.forks)}</b> forks</span>
          <span><CircleDot size={15} /> <b>{formatNumber(repo.openIssues)}</b> open issues</span>
          <span><Code2 size={15} /> <b>{repo.language || 'Docs'}</b></span>
          <span><Scale size={15} /> <b>{repo.license || 'No license listed'}</b></span>
        </div>

        <div className="fit-strip">
          <span className="fit-strip-label"><ShieldCheck size={15} /> Why this score</span>
          <ul>
            {beginnerFit.reasons.slice(0, 4).map((reason) => <li key={reason}>{reason}</li>)}
          </ul>
        </div>
      </section>

      <div className="two-col">
        <section className="card insight-card">
          <div className="card-title-row">
            <span className="chip-icon chip-icon--lime"><Compass size={18} /></span>
            <h3>The 30-second mental model</h3>
          </div>
          <p className="insight-text">{summary.howItsOrganised}</p>
          <div className="insight-tip">
            <BookOpen size={15} />
            <span>You do not need to understand the whole codebase. Your task guide will narrow it to a handful of files.</span>
          </div>
          <button type="button" className="text-link" onClick={() => onAsk('Explain this repo like I’m completely new')}>
            Ask Patch to explain it even more simply
          </button>
        </section>

        <section className="card stack-card">
          <div className="card-title-row">
            <span className="chip-icon chip-icon--sky"><Layers size={18} /></span>
            <h3>What it’s built with</h3>
          </div>
          {stackGroups.length > 0 ? (
            <div className="stack-groups">
              {stackGroups.map((group) => (
                <div className="stack-group" key={group.kind}>
                  <span className="stack-label">{group.label}</span>
                  <div className="stack-pills">
                    {group.items.map((item) => <span className={`stack-pill stack-pill--${group.kind}`} key={item.name}>{item.name}</span>)}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="muted">Mostly Markdown and Git — perfect for learning the contribution workflow without a heavy setup.</p>
          )}
          <div className="stack-foot">
            <span><FolderTree size={14} /> {formatNumber(analysis.stats.files)} files indexed</span>
            <span><FlaskConical size={14} /> {setup.platform}</span>
          </div>
        </section>
      </div>

      <section className="card folder-card">
        <div className="card-head">
          <div>
            <span className="card-kicker">Folder map</span>
            <h3>How the project is organised</h3>
            <p>You don’t need to memorise this. Just remember where the main code, docs, and tests live.</p>
          </div>
          <span className="chip-icon chip-icon--lime"><FolderTree size={19} /></span>
        </div>
        {architecture.directories.length > 0 ? (
          <>
            <div className="folder-list">
              {dirs.map((dir) => (
                <div className="folder-row" key={dir.path}>
                  <span className="folder-icon"><Folder size={18} /></span>
                  <div className="folder-main">
                    <div className="folder-title">
                      <code>{dir.path}/</code>
                      <span className="role-tag">{dir.role}</span>
                      <span className="folder-count">{formatNumber(dir.files)} file{dir.files === 1 ? '' : 's'}</span>
                    </div>
                    <p>{dir.description}</p>
                    {dir.examples?.length > 0 && (
                      <div className="folder-examples">
                        {dir.examples.map((example) => <code key={example}>{example}</code>)}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
            {architecture.directories.length > 5 && (
              <button type="button" className="btn btn-ghost btn-sm show-more" onClick={() => setShowAllDirs((value) => !value)}>
                {showAllDirs ? <>Show fewer folders <ChevronUp size={15} /></> : <>Show {architecture.directories.length - 5} more folders <ChevronDown size={15} /></>}
              </button>
            )}
          </>
        ) : (
          <Callout tone="info">This project keeps most files in the root folder. Start with README.md and the manifest.</Callout>
        )}
      </section>

      <section className="card keyfiles-card">
        <div className="card-head">
          <div>
            <span className="card-kicker">Key files</span>
            <h3>Meet the files that make this project work</h3>
            <p>Think of this as the project’s important rooms. You won’t edit most of them — each file is here because it explains how the project is built, tested, or run. Preview a couple to get your bearings.</p>
          </div>
          <span className="chip-icon chip-icon--amber"><FileCode2 size={19} /></span>
        </div>
        <div className="keyfile-list">
          {files.map((file) => {
            const Icon = FILE_ICONS[file.category] || FileCode2;
            const opened = openedFiles.has(file.path);
            return (
              <div className={`keyfile-row ${opened ? 'is-opened' : ''}`} key={file.path}>
                <span className={`file-icon file-icon--${file.category}`}><Icon size={17} /></span>
                <div className="keyfile-main">
                  <div className="keyfile-title">
                    <code title={file.path}>{file.path}</code>
                    <span className="file-badge">{file.badge}</span>
                    {file.role && <span className="keyfile-role">{file.role}</span>}
                  </div>
                  <p className="keyfile-why"><b>Why it matters:</b> {file.reason}</p>
                  {file.lookFor && (
                    <p className="keyfile-look">
                      <Search size={13} aria-hidden="true" />
                      <span><b>Look for:</b> {file.lookFor}</span>
                    </p>
                  )}
                  <div className="keyfile-actions">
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
                      title={`Open ${file.path} on GitHub`}
                    >
                      <ArrowUpRight size={14} /> Open on GitHub
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {keyFiles.length > 5 && (
          <button type="button" className="btn btn-ghost btn-sm show-more" onClick={() => setShowAllFiles((value) => !value)}>
            {showAllFiles ? <>Show fewer files <ChevronUp size={15} /></> : <>Show {keyFiles.length - 5} more files <ChevronDown size={15} /></>}
          </button>
        )}
        <Callout tone="info" className="keyfiles-note">
          <strong>You do not need to read all of these today.</strong> Preview one or two to see how the project fits together. When you pick a task, its <b>code map</b> narrows things down to the exact files to open first.
        </Callout>
      </section>

      {community.hasContributing ? (
        <section className="card community-card">
          <div className="card-title-row">
            <span className="chip-icon chip-icon--coral"><ScrollText size={18} /></span>
            <h3>The maintainers’ house rules</h3>
          </div>
          <p>
            This repo has a contributing guide at <code>{community.contributingPath}</code>. Skim it before you start —
            following it closely is the easiest way to make review fast and friendly.
          </p>
          {community.contributingExcerpt && <blockquote className="guide-quote">{community.contributingExcerpt}</blockquote>}
          <div className="community-tags">
            {community.requiresDco && <span className="tag tag--warn">DCO sign-off required</span>}
            {community.hasPrTemplate && <span className="tag tag--soft">PR template</span>}
            {community.hasWorkflows && <span className="tag tag--soft">GitHub Actions checks</span>}
            {community.hasCodeOfConduct && <span className="tag tag--soft">Code of Conduct</span>}
            <a href={githubBlobUrl(repo.url, repo.defaultBranch, community.contributingPath)} target="_blank" rel="noreferrer" className="text-link">
              Read the full guide <ArrowUpRight size={14} />
            </a>
          </div>
        </section>
      ) : (
        <Callout tone="info" title="No CONTRIBUTING guide found">
          That is common in smaller projects. Follow the README, keep your change small, and ask any process questions directly on the issue before you start.
        </Callout>
      )}

      <ChecklistCard items={CHECKLISTS.understand} progress={progress} onToggle={onToggle} />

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
