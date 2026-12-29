import {
  ArrowUpRight, Check, ChevronRight, CircleDot, Clock, ExternalLink, Github, MessageCircle, Sparkles, Star, Target, Users,
} from 'lucide-react';
import { Callout, ChecklistCard, CopyButton, LabelPill, MiniAvatar } from '../ui.jsx';
import { CHECKLISTS } from '../../lib/journey.js';
import { formatNumber, relativeTime } from '../../lib/format.js';

function ClaimBox({ task }) {
  const isStarter = task.source === 'starter';
  return (
    <div className="claim-box">
      <div className="claim-head">
        <span className="chip-icon chip-icon--coral"><MessageCircle size={17} /></span>
        <div>
          <h4>{isStarter ? 'Float the idea with the maintainers first' : 'Say hello before you start building'}</h4>
          <p>
            {isStarter
              ? 'This is a starter idea, not an existing issue yet. Open a short proposal issue so a maintainer can say yes (or point you somewhere better) before you invest time.'
              : 'Leave a short comment on the issue so nobody else starts the same work. You don’t need permission to begin reading — but saying hello early is good open-source manners.'}
          </p>
        </div>
      </div>
      <div className="claim-text">
        <p>{task.claimComment}</p>
        <CopyButton text={task.claimComment} label="Copy comment" className="copy-btn--light" />
      </div>
      <div className="claim-actions">
        <a href={task.url} target="_blank" rel="noreferrer" className="btn btn-ghost btn-sm">
          {isStarter ? 'Open a proposal issue' : 'Open the issue on GitHub'} <ArrowUpRight size={15} />
        </a>
        <span className="claim-note">Maintainers are volunteers — a reply can take a few days. That’s normal.</span>
      </div>
    </div>
  );
}

function TaskMeta({ task }) {
  return (
    <div className="task-meta">
      <span className={`difficulty difficulty--${task.difficulty.toLowerCase()}`}>{task.difficulty}</span>
      <span><Clock size={14} /> {task.timeEstimate}</span>
      <span><Target size={14} /> {task.areaLabel}</span>
      {task.source === 'issue' ? (
        <>
          <span><MessageCircle size={14} /> {task.comments} comment{task.comments === 1 ? '' : 's'}</span>
          {task.updatedAt && <span className="task-meta-muted">updated {relativeTime(task.updatedAt)}</span>}
        </>
      ) : (
        <span className="task-meta-muted">suggested by FirstPatch</span>
      )}
    </div>
  );
}

function TaskLabels({ task }) {
  return (
    <div className="task-labels">
      {task.source === 'starter' && <span className="starter-pill"><Sparkles size={12} /> Starter idea</span>}
      {task.issueNumber && <span className="issue-number">Issue #{task.issueNumber}</span>}
      {task.labels
        .filter((label) => !/^starter idea$/i.test(label.name))
        .slice(0, 3)
        .map((label) => <LabelPill key={label.name} label={label} />)}
    </div>
  );
}

export default function TaskStage({ analysis, selectedTaskId, onSelectTask, progress, onToggle }) {
  const { tasks, repo, issuesMeta, totalTaskCandidates } = analysis;
  const recommended = tasks[0];
  const selected = tasks.find((task) => task.id === selectedTaskId) || recommended;
  const others = tasks.filter((task) => task.id !== recommended?.id);

  if (!recommended) {
    return <Callout tone="warn">No tasks could be generated for this repository. Browse its open issues on GitHub instead.</Callout>;
  }

  const showClaimBelow = selected.id !== recommended.id;

  return (
    <div className="stage-body">
      {!issuesMeta.newcomerLabeled && (
        <Callout tone="warn" title={issuesMeta.scope === 'recent open issues' ? 'No newcomer labels open right now' : 'No open issues were found'}>
          {issuesMeta.scope === 'recent open issues'
            ? `FirstPatch could not find open issues labeled “good first issue” or “help wanted”. It ranked ${totalTaskCandidates} recent open issue${totalTaskCandidates === 1 ? '' : 's'} by scope and added starter ideas you can propose instead. Read carefully and ask before investing time.`
            : 'This repository has no open issues FirstPatch could use. The starter ideas below are small, genuinely useful contributions you can propose to the maintainers.'}
        </Callout>
      )}

      <section className={`card task-hero ${selected.id === recommended.id ? 'is-selected' : ''}`}>
        <div className="task-ribbon"><Sparkles size={14} /> Recommended for your first contribution</div>
        <TaskLabels task={recommended} />
        <h2 className="task-title">
          <a href={recommended.url} target="_blank" rel="noreferrer">{recommended.title} <ArrowUpRight size={19} /></a>
        </h2>
        <TaskMeta task={recommended} />
        <p className="task-excerpt">{recommended.excerpt}</p>

        {recommended.author && (
          <div className="task-author">
            <MiniAvatar src={recommended.authorAvatar} name={recommended.author} size={22} />
            <span>Opened by <b>@{recommended.author}</b>{recommended.createdAt ? ` · ${relativeTime(recommended.createdAt)}` : ''}</span>
          </div>
        )}

        <div className="why-box">
          <Sparkles size={17} />
          <div>
            <strong>Why FirstPatch picked this one</strong>
            <p>{recommended.whyPicked}</p>
          </div>
        </div>

        <div className="deliverable-line">
          <span className="deliverable-label">Your deliverable</span>
          <p>{recommended.guidance.deliverable}.</p>
        </div>

        <div className="task-actions">
          <button
            type="button"
            className={`btn ${selected.id === recommended.id ? 'btn-selected' : 'btn-primary'}`}
            onClick={() => onSelectTask(recommended.id)}
          >
            {selected.id === recommended.id ? <><Check size={17} /> This is your task</> : <>Choose this task <ChevronRight size={17} /></>}
          </button>
          <a href={recommended.url} target="_blank" rel="noreferrer" className="btn btn-ghost">
            {recommended.source === 'starter' ? 'Preview proposal issue' : 'Read the full issue'} <ArrowUpRight size={16} />
          </a>
        </div>

        {selected.id === recommended.id && <ClaimBox task={recommended} />}
      </section>

      {others.length > 0 && (
        <section className="other-tasks">
          <div className="section-inline-head">
            <div>
              <span className="card-kicker">Other options</span>
              <h3>Not feeling the top pick? Choose another.</h3>
            </div>
            <span className="muted small">Pick the problem you understand best — not just the easiest one.</span>
          </div>
          <div className="task-list">
            {others.map((task) => {
              const isSelected = selected.id === task.id;
              return (
                <article className={`task-option ${isSelected ? 'is-selected' : ''}`} key={task.id}>
                  <button
                    type="button"
                    className="task-option-main"
                    onClick={() => onSelectTask(task.id)}
                    aria-pressed={isSelected}
                  >
                    <span className={`radio-dot ${isSelected ? 'is-on' : ''}`}>{isSelected && <Check size={12} strokeWidth={3} />}</span>
                    <span className="task-option-body">
                      <TaskLabels task={task} />
                      <strong className="task-option-title">{task.title}</strong>
                      <TaskMeta task={task} />
                      <span className="task-option-excerpt">{task.excerpt}</span>
                      <span className="task-option-why"><Sparkles size={13} /> {task.whyPicked}</span>
                    </span>
                  </button>
                  <div className="task-option-side">
                    <button
                      type="button"
                      className={`btn btn-sm ${isSelected ? 'btn-selected' : 'btn-outline'}`}
                      onClick={() => onSelectTask(task.id)}
                    >
                      {isSelected ? <><Check size={15} /> Selected</> : 'Choose'}
                    </button>
                    <a href={task.url} target="_blank" rel="noreferrer" className="text-link small-link">
                      {task.source === 'starter' ? 'Preview proposal' : 'View issue'} <ExternalLink size={13} />
                    </a>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {showClaimBelow && <ClaimBox task={selected} />}

      <div className="browse-more">
        <Github size={17} />
        <span>None of these feel right? You are allowed to pick a different open issue.</span>
        <a href={`${repo.url}/issues`} target="_blank" rel="noreferrer" className="text-link">Browse all open issues <ArrowUpRight size={14} /></a>
      </div>

      <ChecklistCard
        items={[
          CHECKLISTS.task[0],
          CHECKLISTS.task[1],
          {
            ...CHECKLISTS.task[2],
            label: selected.source === 'starter'
              ? 'I proposed the starter idea to the maintainers (or checked nobody already did)'
              : 'I commented on the issue to say I’m working on it',
          },
        ]}
        progress={progress}
        onToggle={onToggle}
      />
    </div>
  );
}
