import { useEffect, useState } from 'react';
import {
  ArrowLeft, ArrowRight, ArrowUp, Bot, Check, CircleAlert, House, MessageCircle, Settings, Sparkles, Zap,
} from 'lucide-react';
import { Logo, MiniAvatar } from './ui.jsx';
import Mentor from './Mentor.jsx';
import { STAGES, CHECKLISTS, stageIndex, stageProgress, overallProgress } from '../lib/journey.js';
import { draftKey } from '../lib/draft.js';
import UnderstandStage from './stages/UnderstandStage.jsx';
import TaskStage from './stages/TaskStage.jsx';
import SetupStage from './stages/SetupStage.jsx';
import BuildStage from './stages/BuildStage.jsx';
import TestStage from './stages/TestStage.jsx';
import ShipStage from './stages/ShipStage.jsx';
import ReviewStage from './stages/ReviewStage.jsx';

export default function Workspace({
  session, task, settings, envLlm, chatBusy, reviewBusy,
  onGoHome, onNavigate, onToggleCheck, onSelectTask, onGithubUserChange, onRevealHint,
  onAsk, onDebug, onClearChat, onDraftChange, onRegenerateDraft, onRunReview, onOpenPR,
  onOpenSettings,
}) {
  const { analysis, stage: stageId, progress = {}, chat = [], hintsRevealed = 0, draft, review, reviewKey, reviewError } = session;
  const { repo } = analysis;
  const [mentorOpen, setMentorOpen] = useState(false);
  const currentIndex = stageIndex(stageId);
  const stage = STAGES[currentIndex];
  const stageState = stageProgress(stageId, progress);
  const overall = overallProgress(progress);
  const settingsAi = Boolean(settings?.baseUrl && settings?.model);
  const envAi = !settingsAi && envLlm?.mode === 'ai';
  const aiActive = settingsAi || envAi;
  const modeLabel = settingsAi ? settings.model : envAi ? envLlm.label : 'Built-in coach';

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setMentorOpen(false);
  }, [stageId]);

  useEffect(() => {
    if (!mentorOpen) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') setMentorOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mentorOpen]);

  function ask(message) {
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1080px)').matches) setMentorOpen(true);
    return onAsk(message);
  }

  const common = {
    analysis,
    task,
    progress,
    onToggle: onToggleCheck,
    onAsk: ask,
  };

  const stageContent = (() => {
    switch (stageId) {
      case 'task':
        return (
          <TaskStage
            analysis={analysis}
            selectedTaskId={session.selectedTaskId}
            onSelectTask={onSelectTask}
            progress={progress}
            onToggle={onToggleCheck}
          />
        );
      case 'setup':
        return (
          <SetupStage
            {...common}
            githubUser={session.githubUser || ''}
            onGithubUserChange={onGithubUserChange}
          />
        );
      case 'build':
        return (
          <BuildStage
            {...common}
            hintsRevealed={hintsRevealed}
            onRevealHint={onRevealHint}
            busy={chatBusy}
          />
        );
      case 'test':
        return <TestStage {...common} onDebug={onDebug} busy={chatBusy} />;
      case 'ship':
        return <ShipStage {...common} githubUser={session.githubUser || ''} busy={chatBusy} />;
      case 'review':
        return (
          <ReviewStage
            analysis={analysis}
            task={task}
            draft={draft}
            onDraftChange={onDraftChange}
            review={review}
            reviewStale={Boolean(review && reviewKey && reviewKey !== draftKey(draft))}
            reviewBusy={reviewBusy}
            reviewError={reviewError}
            onRunReview={onRunReview}
            onRegenerateDraft={onRegenerateDraft}
            onAsk={ask}
            busy={chatBusy}
            onOpenPR={onOpenPR}
            progress={progress}
            onToggle={onToggleCheck}
            githubUser={session.githubUser || ''}
            onGithubUserChange={onGithubUserChange}
            onGoToSetup={() => onNavigate('setup')}
          />
        );
      case 'understand':
      default:
        return <UnderstandStage {...common} />;
    }
  })();

  const prevStage = STAGES[currentIndex - 1];
  const nextStage = STAGES[currentIndex + 1];

  return (
    <div className="workspace">
      <header className="ws-header">
        <div className="ws-topbar">
          <div className="ws-topbar-left">
            <Logo onClick={onGoHome} />
            <span className="ws-topbar-divider" aria-hidden="true" />
            <div className="ws-repo">
              <MiniAvatar src={repo.avatar} name={repo.name} size={30} />
              <div className="ws-repo-text">
                <strong>{repo.owner}/<span>{repo.name}</span></strong>
                <small>{analysis.projectType.label}</small>
              </div>
              {analysis.isDemo && <span className="tag tag--coral">Demo snapshot</span>}
            </div>
          </div>

          <div className="ws-topbar-right">
            <div className="ws-progress" title={`${overall.done} of ${overall.total} checklist items ticked`}>
              <div className="ws-progress-copy">
                <span>Journey progress</span>
                <strong>{overall.done}/{overall.total}</strong>
              </div>
              <div className="ws-progress-bar"><i style={{ width: `${overall.pct}%` }} /></div>
            </div>
            <button type="button" className={`topbar-btn ${aiActive ? 'is-ai' : ''}`} onClick={onOpenSettings} title="Mentor settings">
              {aiActive ? <Zap size={15} /> : <Bot size={15} />}
              <span className="topbar-btn-label">{aiActive ? 'AI boost on' : 'Built-in coach'}</span>
            </button>
            <button type="button" className="topbar-btn topbar-btn--icon" onClick={onOpenSettings} aria-label="Open settings" title="Settings">
              <Settings size={17} />
            </button>
            <button type="button" className="topbar-btn topbar-btn--home" onClick={onGoHome} title="Back to home (progress is saved)">
              <House size={16} /> <span className="topbar-btn-label">Home</span>
            </button>
            <button type="button" className="btn btn-primary btn-sm ws-mentor-toggle" onClick={() => setMentorOpen(true)}>
              <Sparkles size={15} /> Ask Patch
            </button>
          </div>
        </div>

        <nav className="ws-steps" aria-label="Contribution journey">
          <div className="ws-steps-inner">
            {STAGES.map((item, index) => {
              const state = stageProgress(item.id, progress);
              const isActive = item.id === stageId;
              const isDone = state.complete;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`ws-step ${isActive ? 'is-active' : ''} ${isDone ? 'is-done' : ''} ${index < currentIndex ? 'is-past' : ''}`}
                  onClick={() => onNavigate(item.id)}
                  aria-current={isActive ? 'step' : undefined}
                  title={`${item.title}${isDone ? ' · checklist complete' : ''}`}
                >
                  <span className="ws-step-num">{isDone ? <Check size={13} strokeWidth={3} /> : item.n}</span>
                  <span className="ws-step-label">{item.label}</span>
                  {isActive && <span className="ws-step-here">now</span>}
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      <div className="ws-layout">
        <main className="ws-main" id="main-content">
          <div className="stage-head">
            <div className="stage-head-copy">
              <span className="stage-eyebrow">
                Stage {stage.n} of {STAGES.length} <i /> {stage.time}
              </span>
              <h1>{stage.title}</h1>
              <p>{stage.lede}</p>
            </div>
            <div className={`stage-progress-pill ${stageState.complete ? 'is-complete' : ''}`}>
              {stageState.complete ? <Check size={14} strokeWidth={3} /> : <CircleAlert size={14} />}
              {stageState.complete ? 'Stage complete' : `${stageState.done} of ${stageState.total} ticked`}
            </div>
          </div>

          {stageId !== 'task' && task && (
            <div className="stage-task-strip">
              <span className="stage-task-strip-label">Your task</span>
              <strong>{task.title}</strong>
              <button type="button" className="text-link small-link" onClick={() => onNavigate('task')}>Change task</button>
            </div>
          )}

          {stageContent}

          <nav className="stage-nav" aria-label="Stage navigation">
            {prevStage ? (
              <button type="button" className="btn btn-ghost stage-nav-prev" onClick={() => onNavigate(prevStage.id)}>
                <ArrowLeft size={17} />
                <span><small>Back to</small>{prevStage.label}</span>
              </button>
            ) : <span />}
            {nextStage ? (
              <button type="button" className="btn btn-primary stage-nav-next" onClick={() => onNavigate(nextStage.id)}>
                <span><small>Next stage</small>{nextStage.label}</span>
                <ArrowRight size={18} />
              </button>
            ) : (
              <button type="button" className="btn btn-outline stage-nav-next" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
                <span><small>You’re on the last stage</small>Back to top</span>
                <ArrowUp size={18} />
              </button>
            )}
          </nav>

          <footer className="ws-footer">
            <span>FirstPatch · built for first-timers</span>
            <span>Nothing on this page is submitted automatically. You stay in control of every command and click.</span>
          </footer>
        </main>

        <div className={`mentor-col ${mentorOpen ? 'is-open' : ''}`}>
          <div className="mentor-backdrop" onClick={() => setMentorOpen(false)} aria-hidden="true" />
          <Mentor
            analysis={analysis}
            task={task}
            stage={stageId}
            chat={chat}
            busy={chatBusy}
            onAsk={onAsk}
            onClear={onClearChat}
            modeLabel={modeLabel}
            aiActive={aiActive}
            onOpenSettings={onOpenSettings}
            mobileOpen={mentorOpen}
            onCloseMobile={() => setMentorOpen(false)}
          />
        </div>
      </div>

      {!mentorOpen && (
        <button type="button" className="mentor-fab" onClick={() => setMentorOpen(true)} aria-label="Open Patch mentor">
          <span className="patch-avatar patch-avatar--fab"><Sparkles size={20} /></span>
          <span className="mentor-fab-text"><strong>Ask Patch</strong><small>hints · concepts · errors</small></span>
          <MessageCircle size={18} />
        </button>
      )}
    </div>
  );
}
