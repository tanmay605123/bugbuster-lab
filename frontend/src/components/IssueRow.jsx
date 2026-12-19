import { useState } from 'react';
import { copyTextNative, hapticTap } from '../utils/native.js';
import { useScanExperience } from '../context/ScanExperienceContext.jsx';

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

const STACK_OPTIONS = ['Generic', 'React/Vite', 'Next.js', 'Express', 'Nginx', 'Vercel', 'Netlify', 'WordPress'];

function buildAiPrompt(issue) {
  return `Fix this website audit issue:\n\nIssue: ${issue.title}\nCategory: ${issue.category}\nStatus: ${issue.status} (Impact: ${issue.impact}, Effort: ${issue.effort})\n${issue.wcag ? `WCAG: ${issue.wcag}\n` : ''}Details: ${issue.explanation}\nRecommended Fix: ${issue.howToFix}\n\nProvide clean, production-ready code changes to resolve this without breaking existing functionality.`;
}

/**
 * Expandable issue card/row displaying issue status, WCAG 2.2 tag, estimated score gain,
 * stack-specific code snippets, "Copy as AI prompt", and "How to fix" expander.
 */
export default function IssueRow({ issue, defaultExpanded = false, onOpenSheet }) {
  const { experienceMode } = useScanExperience();
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [selectedStack, setSelectedStack] = useState('Generic');
  const [copiedKey, setCopiedKey] = useState('');
  const [showCodeInBeginner, setShowCodeInBeginner] = useState(false);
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

  async function handleCopy(key, text) {
    hapticTap('light');
    await copyTextNative(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(''), 1800);
  }

  const stackCode =
    selectedStack !== 'Generic' && issue.stackSnippets?.[selectedStack]
      ? issue.stackSnippets[selectedStack]
      : null;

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
            {issue.estimatedPoints > 0 && issue.status !== 'pass' && (
              <span className="status-badge status-pass">+{issue.estimatedPoints} pts</span>
            )}
            {issue.wcag && <span className="pill-tag">{issue.wcag}</span>}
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
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <div style={{ fontWeight: 700, color: 'var(--accent)' }}>How to fix</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.8rem' }}
                onClick={() => handleCopy('fix', stackCode || `${issue.title}\n\nHow to fix:\n${issue.howToFix}`)}
              >
                {copiedKey === 'fix' ? 'Copied!' : 'Copy fix'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 34, padding: '4px 10px', fontSize: '0.8rem' }}
                onClick={() => handleCopy('ai', buildAiPrompt(issue))}
              >
                {copiedKey === 'ai' ? 'AI Prompt Copied!' : 'Copy as AI prompt'}
              </button>
            </div>
          </div>

          <div style={{ marginBottom: issue.stackSnippets ? 10 : 0 }}>
            {experienceMode === 'beginner' ? (
              <p style={{ margin: 0, lineHeight: 1.55 }}>{issue.howToFix}</p>
            ) : (
              <div>
                <p style={{ margin: '0 0 6px', lineHeight: 1.55 }}>{issue.howToFix}</p>
                {issue.details && (
                  <pre className="code-block" style={{ marginTop: 6, fontSize: '0.78rem' }}>
                    {typeof issue.details === 'string' ? issue.details : JSON.stringify(issue.details, null, 2)}
                  </pre>
                )}
              </div>
            )}
          </div>

          {issue.stackSnippets && (
            <div>
              {experienceMode === 'beginner' && !showCodeInBeginner ? (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: 32, padding: '4px 10px', fontSize: '0.8rem' }}
                  onClick={() => setShowCodeInBeginner(true)}
                >
                  Show developer code snippet
                </button>
              ) : (
                <>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                    {STACK_OPTIONS.map((st) => (
                      <button
                        key={st}
                        type="button"
                        className={`btn ${selectedStack === st ? 'btn-primary' : 'btn-secondary'}`}
                        style={{ minHeight: 30, padding: '3px 10px', fontSize: '0.78rem' }}
                        onClick={() => setSelectedStack(st)}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                  {stackCode && <pre className="code-block">{stackCode}</pre>}
                </>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}
