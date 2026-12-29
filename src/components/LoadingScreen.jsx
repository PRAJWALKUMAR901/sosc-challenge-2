import { useEffect, useState } from 'react';
import { Check, LoaderCircle } from 'lucide-react';
import { Logo } from './ui.jsx';

const STEPS = [
  { label: 'Knocking on GitHub’s door', detail: 'Fetching repo details, languages and README…' },
  { label: 'Reading the project’s story', detail: 'Turning the README and manifests into plain English…' },
  { label: 'Mapping the folders', detail: 'Finding where code, docs, tests and CI live…' },
  { label: 'Scouting good first issues', detail: 'Scoring open issues for scope, clarity and competition…' },
  { label: 'Planning your route', detail: 'Writing hints, commands and a review checklist just for you…' },
];

export default function LoadingScreen({ repoName, demo = false }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setActive((value) => Math.min(STEPS.length - 1, value + 1));
    }, 1150);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="loading-screen" role="status" aria-live="polite">
      <div className="loading-card">
        <div className="loading-brand"><Logo /></div>
        <div className="loading-orbit" aria-hidden="true">
          <span className="orbit-ring orbit-ring--one" />
          <span className="orbit-ring orbit-ring--two" />
          <span className="orbit-core"><LoaderCircle size={30} /></span>
          <span className="orbit-dot orbit-dot--one" />
          <span className="orbit-dot orbit-dot--two" />
        </div>
        <p className="loading-kicker">{demo ? 'Opening the demo snapshot' : 'Reading a real repository'}</p>
        <h1>{repoName || 'Your next repo'}</h1>
        <p className="loading-sub">FirstPatch is reading it like a patient senior engineer would. This usually takes a few seconds.</p>
        <ol className="loading-steps">
          {STEPS.map((step, index) => {
            const state = index < active ? 'done' : index === active ? 'active' : 'todo';
            return (
              <li key={step.label} className={`loading-step is-${state}`}>
                <span className="loading-step-dot">
                  {state === 'done' ? <Check size={13} strokeWidth={3} /> : state === 'active' ? <LoaderCircle size={14} /> : index + 1}
                </span>
                <div>
                  <strong>{step.label}</strong>
                  {state === 'active' && <small>{step.detail}</small>}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
