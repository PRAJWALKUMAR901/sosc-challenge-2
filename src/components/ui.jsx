import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Check, Copy, ListChecks, Terminal, Info, TriangleAlert, CircleCheck, CircleAlert } from 'lucide-react';

export function Logo({ onDark = false, compact = false, onClick, tagline = false }) {
  const inner = (
    <>
      <span className={`logo-mark ${onDark ? 'logo-mark--dark' : ''}`} aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          <path d="M10 8.5v11.5c0 3.2 2.3 5.2 5.4 5.2H21" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M10 14.5c0 3 2.4 4.2 5.8 4.2H21" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" opacity=".55" />
          <circle cx="10" cy="8" r="2.8" fill="currentColor" />
          <circle cx="22" cy="18.5" r="2.8" fill="currentColor" />
          <circle cx="22" cy="25.2" r="2.8" className="logo-dot" />
        </svg>
      </span>
      {!compact && (
        <span className="logo-word">
          FirstPatch{tagline && <small>open source, opened up</small>}
        </span>
      )}
    </>
  );
  if (onClick) {
    return (
      <button type="button" className={`logo ${onDark ? 'logo--dark' : ''}`} onClick={onClick} aria-label="FirstPatch home">
        {inner}
      </button>
    );
  }
  return <span className={`logo ${onDark ? 'logo--dark' : ''}`}>{inner}</span>;
}

export function CopyButton({ text, label = 'Copy', className = '', compact = false, onCopied }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    const value = String(text ?? '');
    let ok = false;
    try {
      await navigator.clipboard.writeText(value);
      ok = true;
    } catch {
      try {
        const area = document.createElement('textarea');
        area.value = value;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        ok = document.execCommand('copy');
        document.body.removeChild(area);
      } catch {
        ok = false;
      }
    }
    if (ok) {
      setCopied(true);
      onCopied?.();
      window.setTimeout(() => setCopied(false), 1700);
    }
  }

  return (
    <button
      type="button"
      className={`copy-btn ${copied ? 'is-copied' : ''} ${compact ? 'copy-btn--compact' : ''} ${className}`}
      onClick={copy}
      aria-label={copied ? 'Copied to clipboard' : label}
    >
      {copied ? <Check size={14} strokeWidth={2.6} /> : <Copy size={14} />}
      <span>{copied ? 'Copied!' : label}</span>
    </button>
  );
}

export function CommandBlock({ command, label, note, actions, children, className = '' }) {
  if (!command && !children) return null;
  return (
    <div className={`cmd ${className}`}>
      <div className="cmd-top">
        <span className="cmd-dots" aria-hidden="true"><i /><i /><i /></span>
        {label && <span className="cmd-label">{label}</span>}
        <span className="cmd-top-right">
          {actions}
          {command && <CopyButton text={command} compact className="copy-btn--onDark" />}
        </span>
      </div>
      {command && (
        <pre className="cmd-code"><code>{command}</code></pre>
      )}
      {children}
      {note && <p className="cmd-note">{note}</p>}
    </div>
  );
}

export function RichText({ children, className = '' }) {
  return (
    <div className={`md ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noreferrer noopener" />,
        }}
      >
        {String(children || '')}
      </ReactMarkdown>
    </div>
  );
}

export function Callout({ tone = 'info', title, children, icon, className = '', action }) {
  const Icon = icon || (tone === 'warn' ? TriangleAlert : tone === 'good' ? CircleCheck : tone === 'bad' ? CircleAlert : Info);
  return (
    <div className={`callout callout--${tone} ${className}`}>
      <span className="callout-icon"><Icon size={18} /></span>
      <div className="callout-body">
        {title && <strong>{title}</strong>}
        <div>{children}</div>
      </div>
      {action && <div className="callout-action">{action}</div>}
    </div>
  );
}

export function ChecklistCard({ items, progress = {}, onToggle, note = 'Just for you — nothing here is submitted anywhere.' }) {
  const done = items.filter((item) => progress[item.id]).length;
  return (
    <section className="card checklist-card" aria-label="Step checklist">
      <div className="checklist-head">
        <span className="chip-icon chip-icon--lime"><ListChecks size={18} /></span>
        <div>
          <h3>Your mini checklist</h3>
          <p>Do it at your own pace. Tick things off as you go.</p>
        </div>
        <span className={`count-badge ${done === items.length ? 'is-done' : ''}`}>{done}/{items.length} done</span>
      </div>
      <div className="checklist-items">
        {items.map((item) => {
          const checked = Boolean(progress[item.id]);
          return (
            <button
              key={item.id}
              type="button"
              role="checkbox"
              aria-checked={checked}
              className={`check-row ${checked ? 'is-checked' : ''}`}
              onClick={() => onToggle(item.id)}
            >
              <span className="check-box">{checked && <Check size={14} strokeWidth={3} />}</span>
              <span className="check-label">{item.label}</span>
            </button>
          );
        })}
      </div>
      <p className="checklist-note">{note}</p>
    </section>
  );
}

export function LabelPill({ label, className = '' }) {
  const color = label.color ? `#${label.color.replace(/^#/, '')}` : '#5b6b63';
  return (
    <span className={`label-pill ${className}`} style={{ '--pill-color': color }}>
      <i style={{ background: color }} />{label.name}
    </span>
  );
}

export function MiniAvatar({ src, name, size = 28, className = '' }) {
  const [broken, setBroken] = useState(false);
  const letter = String(name || '?').trim().charAt(0).toUpperCase() || '?';
  if (!src || broken) {
    return (
      <span className={`mini-avatar mini-avatar--fallback ${className}`} style={{ width: size, height: size, fontSize: size * 0.44 }}>
        {letter}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt=""
      className={`mini-avatar ${className}`}
      style={{ width: size, height: size }}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setBroken(true)}
    />
  );
}

export function TerminalChip({ children }) {
  return <span className="terminal-chip"><Terminal size={13} />{children}</span>;
}

export function ScoreRing({ score, size = 96, stroke = 8, tone = 'auto', label }) {
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score || 0));
  const offset = circumference - (clamped / 100) * circumference;
  const color = tone === 'auto' ? (clamped >= 85 ? 'var(--green)' : clamped >= 65 ? 'var(--amber-strong)' : 'var(--coral)') : tone;
  return (
    <div className="score-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(19,34,28,.1)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
          style={{ transition: 'stroke-dashoffset .7s cubic-bezier(.2,.8,.2,1)' }}
        />
      </svg>
      <div className="score-ring-inner">
        <strong>{clamped}</strong>
        {label && <span>{label}</span>}
      </div>
    </div>
  );
}
