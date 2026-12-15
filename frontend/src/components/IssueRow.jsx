import { useState } from 'react';
import { copyTextNative, hapticTap } from '../utils/native.js';

const STATUS_LABELS = {
  pass: 'Pass',
  warning: 'Warning',
  fail: 'Fail',
  sample: 'Sample data',
};

const CATEGORY_LABELS = {
  performance: 'Performance',
  seo: 'SEO',
  security: 'Security',
  frontend: 'Frontend',
  accessibility: 'Accessibility',
  traffic: 'Traffic',
};

/**
 * Expandable issue card/row displaying issue status (always with text label),
 * plain-language explanation, impact/effort tags, and an accessible "How to fix" expander
 * (or bottom-sheet trigger on mobile when onOpenSheet is supplied).
 */
export default function IssueRow({ issue, defaultExpanded = false, onOpenSheet }) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [copied, setCopied] = useState(false);
  const statusKey = STATUS_LABELS[issue.status] ? issue.status : 'warning';
  const panelId = `fix-panel-${issue.id}`;

  function handleAction() {
    hapticTap('light');
    if (
      onOpenSheet &&
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(max-width: 767px)').matches
    ) {
      onOpenSheet(issue);
      return;
    }
    setExpanded((prev) => !prev);
  }

  async function handleCopyFix() {
    hapticTap('light');
    await copyTextNative(`${issue.title}\n\nHow to fix:\n${issue.howToFix}`);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <article className="card card-interactive issue-card">
      <div className="issue-header">
        <div style={{ flex: 1 }}>
          <div className="issue-meta-row">
            <span className={`status-badge status-${statusKey}`}>
              <span className="status-dot" aria-hidden="true" />
              {STATUS_LABELS[statusKey]}
            </span>
            <span className="pill-tag">{CATEGORY_LABELS[issue.category] || issue.category}</span>
            <span className="pill-tag">Impact: {issue.impact}</span>
            <span className="pill-tag">Effort: {issue.effort}</span>
          </div>
          <h3 style={{ margin: '4px 0 6px', fontSize: '1.05rem', fontWeight: 700 }}>{issue.title}</h3>
          <p style={{ margin: 0, color: 'var(--text-slate)', fontSize: '0.94rem' }}>{issue.explanation}</p>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={handleAction}
          style={{ flexShrink: 0 }}
        >
          <span>{expanded ? 'Hide fix' : 'How to fix'}</span>
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
            style={{
              transform: expanded ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.18s ease',
            }}
          >
            <path d="M6 9L12 15L18 9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      {expanded && (
        <div id={panelId} className="issue-fix-box">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <div style={{ fontWeight: 700, color: 'var(--accent)' }}>How to fix</div>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: 36, padding: '6px 12px', fontSize: '0.82rem' }}
              onClick={handleCopyFix}
            >
              {copied ? 'Copied' : 'Copy fix'}
            </button>
          </div>
          <div>{issue.howToFix}</div>
        </div>
      )}
    </article>
  );
}
