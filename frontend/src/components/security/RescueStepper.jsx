import { useState } from 'react';
import {
  buildGitHistoryCommands,
  ENV_REPLACEMENT_EXAMPLES,
  getProviderGuide,
  GITLEAKS_PRECOMMIT_SNIPPET,
} from '../../utils/secretProviders.js';
import CodeBlockWithCopy from './CodeBlockWithCopy.jsx';
import DiffView from './DiffView.jsx';
import ProgressRail from './ProgressRail.jsx';

export default function RescueStepper({
  finding,
  onToggleStep,
  onOpenFixes,
  onVerifyRescan,
  verifying = false,
  verifyMessage = '',
  verifyRateLimitSeconds = null,
}) {
  const steps = finding?.steps || [];
  const firstPending = steps.find((s) => !s.done)?.stepNumber || 1;
  const [activeStep, setActiveStep] = useState(firstPending);
  const [unrecognizedUsage, setUnrecognizedUsage] = useState('');
  const [codeLang, setCodeLang] = useState('Node');
  const [historyTool, setHistoryTool] = useState('filterRepo');

  const providerGuide = getProviderGuide(finding?.provider);
  const historyCmds = buildGitHistoryCommands(finding?.filePath || '.env');
  const envExample = ENV_REPLACEMENT_EXAMPLES[codeLang] || ENV_REPLACEMENT_EXAMPLES.Node;

  const markAndAdvance = (stepNumber, nextDone) => {
    onToggleStep?.(stepNumber, nextDone);
    if (nextDone && stepNumber < 6) {
      setActiveStep(stepNumber + 1);
    }
  };

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <div className="card" style={{ padding: 18 }}>
        <ProgressRail steps={steps} activeStep={activeStep} onSelectStep={setActiveStep} />
      </div>

      {/* 6 Accordion Steps (1 expanded at a time) */}
      {steps.map((step) => {
        const isOpen = activeStep === step.stepNumber;
        return (
          <section
            key={step.stepNumber}
            className="card"
            style={{
              padding: 18,
              borderColor: isOpen ? 'var(--accent)' : undefined,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <button
                type="button"
                className="btn-ghost"
                aria-expanded={isOpen}
                onClick={() => setActiveStep(isOpen ? 0 : step.stepNumber)}
                style={{
                  border: 0,
                  background: 'transparent',
                  textAlign: 'left',
                  padding: 0,
                  minHeight: 44,
                  flex: 1,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  color: 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: '1.02rem',
                }}
              >
                <span
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 9999,
                    background: step.done ? 'var(--status-pass)' : isOpen ? 'var(--accent)' : 'var(--bg-subtle)',
                    color: step.done || isOpen ? '#FFFFFF' : 'var(--text-primary)',
                    display: 'inline-grid',
                    placeItems: 'center',
                    fontSize: '0.82rem',
                    flexShrink: 0,
                  }}
                >
                  {step.done ? '✓' : step.stepNumber}
                </span>
                <span>{step.title}</span>
              </button>

              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  minHeight: 44,
                  cursor: 'pointer',
                  fontSize: '0.86rem',
                  fontWeight: 600,
                }}
              >
                <input
                  type="checkbox"
                  checked={Boolean(step.done)}
                  onChange={(e) => markAndAdvance(step.stepNumber, e.target.checked)}
                />
                <span>Done</span>
              </label>
            </div>

            {isOpen && (
              <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--border)', display: 'grid', gap: 12 }}>
                {step.stepNumber === 1 && (
                  <>
                    <p style={{ margin: 0, fontSize: '0.92rem' }}>
                      <strong>Why it matters:</strong> Anyone who read this commit may still hold the old secret. Rotate or revoke it at <strong>{providerGuide.name}</strong> before touching any git commits.
                    </p>
                    <div
                      role="note"
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        background: 'var(--status-warning-bg)',
                        color: 'var(--status-warning)',
                        fontSize: '0.86rem',
                        fontWeight: 600,
                      }}
                    >
                      Do this before anything else. Removing the file from git does not make an exposed key safe.
                    </div>
                    <div>
                      <a
                        href={providerGuide.rotateUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-primary"
                        style={{ minHeight: 44 }}
                      >
                        {providerGuide.rotateLabel} ↗
                      </a>
                    </div>
                  </>
                )}

                {step.stepNumber === 2 && (
                  <>
                    <p style={{ margin: 0, fontSize: '0.92rem' }}>
                      <strong>Why it matters:</strong> Confirming no unauthorized API calls occurred protects you from surprise bills or data exposure.
                    </p>
                    <div style={{ padding: 12, borderRadius: 10, background: 'var(--bg-subtle)', fontSize: '0.88rem' }}>
                      {providerGuide.logsTip}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                      <span style={{ fontWeight: 600, fontSize: '0.88rem' }}>Any usage I don&apos;t recognize?</span>
                      <button
                        type="button"
                        className={unrecognizedUsage === 'no' ? 'btn btn-primary' : 'btn btn-secondary'}
                        style={{ minHeight: 44 }}
                        onClick={() => setUnrecognizedUsage('no')}
                      >
                        No, logs look normal
                      </button>
                      <button
                        type="button"
                        className={unrecognizedUsage === 'yes' ? 'btn btn-primary' : 'btn btn-secondary'}
                        style={{ minHeight: 44 }}
                        onClick={() => setUnrecognizedUsage('yes')}
                      >
                        Yes, I see unknown activity
                      </button>
                    </div>
                    {unrecognizedUsage === 'yes' && (
                      <div
                        role="alert"
                        style={{
                          padding: 12,
                          borderRadius: 10,
                          background: 'var(--status-fail-bg)',
                          color: 'var(--status-fail)',
                          fontSize: '0.86rem',
                        }}
                      >
                        Set strict billing caps/alerts immediately, revoke any unknown OAuth tokens or IAM users, and contact {providerGuide.name} billing support right away.
                      </div>
                    )}
                  </>
                )}

                {step.stepNumber === 3 && (
                  <>
                    <p style={{ margin: 0, fontSize: '0.92rem' }}>
                      <strong>Why it matters:</strong> Move secrets out of source code and into runtime environment variables so they never re-enter version control.
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                      {Object.keys(ENV_REPLACEMENT_EXAMPLES).map((lang) => (
                        <button
                          key={lang}
                          type="button"
                          className={codeLang === lang ? 'btn btn-primary' : 'btn btn-secondary'}
                          style={{ minHeight: 44, padding: '6px 12px', fontSize: '0.82rem' }}
                          onClick={() => setCodeLang(lang)}
                        >
                          {lang}
                        </button>
                      ))}
                    </div>
                    <DiffView
                      filePath={`${finding?.filePath || 'config'}${finding?.lineNumber ? `:${finding.lineNumber}` : ''}`}
                      removed={envExample.removed}
                      added={envExample.added}
                    />
                    <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-slate)' }}>{envExample.note}</p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ minHeight: 44 }}
                        onClick={() => onOpenFixes?.('env_example')}
                      >
                        Create .env.example via PR
                      </button>
                    </div>
                  </>
                )}

                {step.stepNumber === 4 && (
                  <>
                    <p style={{ margin: 0, fontSize: '0.92rem' }}>
                      <strong>Why it matters:</strong> Simply deleting a secret in a new commit still leaves it readable in older git commits. Cleaning git history removes it from every branch and tag.
                    </p>
                    <div
                      role="note"
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        background: 'var(--status-warning-bg)',
                        color: 'var(--status-warning)',
                        fontSize: '0.85rem',
                        fontWeight: 600,
                      }}
                    >
                      Warning: This rewrites git history. Make a backup clone first and coordinate with collaborators before running. BugBuster never rewrites history on your behalf.
                    </div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className={historyTool === 'filterRepo' ? 'btn btn-primary' : 'btn btn-secondary'}
                        style={{ minHeight: 44 }}
                        onClick={() => setHistoryTool('filterRepo')}
                      >
                        git filter-repo (Recommended)
                      </button>
                      <button
                        type="button"
                        className={historyTool === 'bfg' ? 'btn btn-primary' : 'btn btn-secondary'}
                        style={{ minHeight: 44 }}
                        onClick={() => setHistoryTool('bfg')}
                      >
                        BFG Repo-Cleaner
                      </button>
                    </div>
                    <CodeBlockWithCopy
                      code={historyCmds[historyTool]}
                      label="Copy history cleanup commands"
                      ariaLabel="Copy git history cleanup commands"
                    />
                  </>
                )}

                {step.stepNumber === 5 && (
                  <>
                    <p style={{ margin: 0, fontSize: '0.92rem' }}>
                      <strong>Why it matters:</strong> Guardrails stop accidental credential commits before they ever reach GitHub.
                    </p>
                    <DiffView
                      filePath=".gitignore"
                      added={`.env\n.env.*\n!.env.example\n*.pem\n*.key\nservice-account*.json`}
                    />
                    <CodeBlockWithCopy
                      code={GITLEAKS_PRECOMMIT_SNIPPET}
                      label="Copy gitleaks pre-commit config"
                      ariaLabel="Copy gitleaks pre-commit configuration"
                    />
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ minHeight: 44 }}
                        onClick={() => onOpenFixes?.('gitignore')}
                      >
                        Open PR for .gitignore &amp; Security rules
                      </button>
                      <a
                        href={`https://github.com/${encodeURIComponent(finding?.username || '')}/${encodeURIComponent(finding?.repo || '')}/settings/security_analysis`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-secondary"
                        style={{ minHeight: 44 }}
                      >
                        Enable GitHub Push Protection ↗
                      </a>
                    </div>
                  </>
                )}

                {step.stepNumber === 6 && (
                  <>
                    <p style={{ margin: 0, fontSize: '0.92rem' }}>
                      <strong>Why it matters:</strong> A fresh scan confirms no exposed secret patterns remain and updates your Security sub-score.
                    </p>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                      <button
                        type="button"
                        className="btn btn-primary"
                        style={{ minHeight: 44 }}
                        disabled={verifying}
                        onClick={() => onVerifyRescan?.()}
                      >
                        {verifying ? 'Re-scanning repository…' : 'Re-scan this repo'}
                      </button>
                    </div>
                    {verifyRateLimitSeconds && (
                      <div style={{ padding: 10, borderRadius: 10, background: 'var(--status-warning-bg)', color: 'var(--status-warning)', fontSize: '0.86rem' }}>
                        GitHub rate limit reached. Your rescue progress is saved — try verifying again in about {Math.max(1, Math.ceil(verifyRateLimitSeconds / 60))} minute(s).
                      </div>
                    )}
                    {verifyMessage && (
                      <div role="status" style={{ padding: 10, borderRadius: 10, background: 'var(--status-pass-bg)', color: 'var(--status-pass)', fontWeight: 600 }}>
                        {verifyMessage}
                      </div>
                    )}
                  </>
                )}

                <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    style={{ minHeight: 44 }}
                    onClick={() => markAndAdvance(step.stepNumber, !step.done)}
                  >
                    {step.done ? 'Unmark step' : 'Mark step done & continue →'}
                  </button>
                </div>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
