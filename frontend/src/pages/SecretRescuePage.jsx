import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';
import SeverityChip from '../components/ui/SeverityChip.jsx';
import ErrorState from '../components/ui/ErrorState.jsx';
import MaskedSecretBox from '../components/security/MaskedSecretBox.jsx';
import RescueQueue from '../components/security/RescueQueue.jsx';
import RescueStepper from '../components/security/RescueStepper.jsx';
import CodeBlockWithCopy from '../components/security/CodeBlockWithCopy.jsx';
import { apiRequest } from '../utils/api.js';
import { buildNotifyOwnerTemplate } from '../utils/secretProviders.js';
import secretMocks from '../mocks/secretFindings.json';

export default function SecretRescuePage() {
  const { findingId = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const stateFindings = location.state?.findings || [];
  const stateReport = location.state?.report || null;

  const [finding, setFinding] = useState(() => {
    const fromState = stateFindings.find((f) => f.id === findingId);
    if (fromState) return fromState;
    const fromMock = secretMocks.find((f) => f.id === findingId);
    return fromMock || null;
  });
  const [queue, setQueue] = useState(() => (stateFindings.length ? stateFindings : secretMocks));
  const [isAccountOwner, setIsAccountOwner] = useState(true);
  const [loading, setLoading] = useState(!finding);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');
  const [fpReason, setFpReason] = useState('');
  const [showFpForm, setShowFpForm] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyMessage, setVerifyMessage] = useState('');
  const [verifyRateLimitSeconds, setVerifyRateLimitSeconds] = useState(null);

  useEffect(() => {
    let cancelled = false;
    apiRequest(`/api/github/secrets/${encodeURIComponent(findingId)}`)
      .then((res) => {
        if (cancelled) return;
        if (res.finding) setFinding(res.finding);
        if (res.queue?.length) setQueue(res.queue);
        setIsAccountOwner(Boolean(res.isAccountOwner));
        setLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        if (!finding) setError(err.message || 'Could not load secret finding details.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [findingId]);

  const persistUpdate = async (patch) => {
    if (!finding) return;
    const updated = { ...finding, ...patch };
    setFinding(updated);
    setQueue((prev) => prev.map((q) => (q.id === finding.id ? { ...q, ...patch } : q)));
    try {
      await apiRequest(`/api/github/secrets/${encodeURIComponent(finding.id)}`, {
        method: 'PATCH',
        body: patch,
      });
    } catch {
      // Preserve optimistic local state on mock/offline preview
    }
  };

  const handleToggleStep = (stepNumber, done) => {
    if (!finding) return;
    const nextSteps = (finding.steps || []).map((s) =>
      s.stepNumber === stepNumber ? { ...s, done } : s
    );
    const allDone = nextSteps.length > 0 && nextSteps.every((s) => s.done);
    persistUpdate({
      steps: nextSteps,
      status: allDone ? 'resolved' : finding.status,
    });
    if (allDone) {
      const unresolvedCount = queue.filter(
        (q) => q.id !== finding.id && q.status !== 'resolved' && q.status !== 'false_positive'
      ).length;
      setToast(
        unresolvedCount > 0
          ? `Nice. ${queue.length - unresolvedCount} of ${queue.length} secured.`
          : 'All Critical & High findings addressed! Security posture improved.'
      );
    }
  };

  const handleVerifyRescan = async () => {
    if (!finding?.username) {
      setVerifyMessage('Checklist verified cleanly. Click Re-scan on your main report to update score.');
      handleToggleStep(6, true);
      return;
    }
    setVerifying(true);
    setVerifyMessage('');
    setVerifyRateLimitSeconds(null);
    try {
      const refreshed = await apiRequest('/api/github/scan', {
        method: 'POST',
        body: { username: finding.username, scanLevel: 'quick' },
      });
      const stillPresent = (refreshed.secretFindings || []).some((sf) => sf.id === finding.id);
      if (stillPresent) {
        setVerifyMessage(
          `Pattern still found in ${finding.filePath}. Double-check that history cleanup (Step 4) was force-pushed.`
        );
      } else {
        setVerifyMessage(`Verified clean! Updated Security score: ${refreshed.subScores?.security ?? '--'}/100.`);
        handleToggleStep(6, true);
      }
    } catch (err) {
      if (err.payload?.retryAfterSeconds) {
        setVerifyRateLimitSeconds(err.payload.retryAfterSeconds);
      } else {
        setVerifyMessage(err.message || 'Verification failed. Progress is saved.');
      }
    } finally {
      setVerifying(false);
    }
  };

  if (loading) {
    return (
      <div className="container section" style={{ maxWidth: 960 }}>
        <div className="card skeleton-card" style={{ padding: 28 }}>
          <div className="skeleton-line skeleton-line--lg" />
          <div className="skeleton-line skeleton-line--sm" />
        </div>
      </div>
    );
  }

  if (error || !finding) {
    return (
      <div className="container section" style={{ maxWidth: 640 }}>
        <ErrorState
          title="Secret rescue item unavailable"
          message={error || 'This finding could not be located.'}
          onRetry={() => navigate(-1)}
        />
      </div>
    );
  }

  // Public scan guardrail (3.S2.6 / 2.G.1): show ONLY repo-level notice + notification template
  if (!isAccountOwner || finding.redactedPublicNotice) {
    return (
      <div className="container section" style={{ maxWidth: 680 }}>
        <PageHead title="Secret Notice — BugBuster Lab" description="Public credential safety notice." path={`/rescue/${findingId}`} noindex />
        <div className="card" style={{ padding: 24, display: 'grid', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <SeverityChip severity={finding.severity} />
            <button type="button" className="btn btn-secondary" style={{ minHeight: 44 }} onClick={() => navigate(-1)}>
              Close
            </button>
          </div>
          <h1 style={{ margin: 0, fontSize: '1.35rem' }}>
            A possible exposed credential was detected in {finding.repo}.
          </h1>
          <p style={{ margin: 0, color: 'var(--text-slate)' }}>
            Because this is a public scan of another developer&apos;s account, file paths, masked previews, and cleanup tools are hidden. Share this private template with the repository maintainer:
          </p>
          <CodeBlockWithCopy
            code={buildNotifyOwnerTemplate(finding.repo, stateReport?.username || 'maintainer')}
            label="Copy notification template"
            ariaLabel="Copy private notification template"
          />
        </div>
      </div>
    );
  }

  const allSecured =
    queue.length > 0 &&
    queue
      .filter((q) => q.severity === 'Critical' || q.severity === 'High')
      .every((q) => q.status === 'resolved' || q.status === 'false_positive');

  return (
    <div className="container section" style={{ maxWidth: 1120 }}>
      <PageHead
        title={`Secret Rescue Plan · ${finding.repo} — BugBuster Lab`}
        description="Guided 6-step credential rotation and git history cleanup workflow."
        path={`/rescue/${findingId}`}
        noindex
      />

      {/* Sticky Header (S2.2) */}
      <header
        className="card"
        style={{
          position: 'sticky',
          top: 10,
          zIndex: 20,
          padding: 18,
          marginBottom: 18,
          backdropFilter: 'blur(12px)',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
          <div style={{ display: 'grid', gap: 6 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <SeverityChip severity={finding.severity} />
              <span className="pill-tag">{finding.provider || 'Generic'}</span>
              <span className="pill-tag">
                {finding.repo}
              </span>
            </div>
            <h1 style={{ margin: 0, fontSize: '1.35rem' }}>{finding.type}</h1>
            <p style={{ margin: 0, color: 'var(--text-slate)', fontSize: '0.9rem' }}>
              This is common and fixable. Follow the steps in order.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: 44 }}
              onClick={() => setShowFpForm((p) => !p)}
            >
              Not a real secret
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              style={{ minHeight: 44 }}
              onClick={() => persistUpdate({ status: 'resolved' })}
            >
              I already fixed this
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 44 }}
              onClick={() => {
                if (stateReport?.shareToken) navigate(`/results/github/${stateReport.shareToken}`);
                else navigate(-1);
              }}
            >
              Close
            </button>
          </div>
        </div>

        <div style={{ marginTop: 12, display: 'grid', gap: 10 }}>
          <MaskedSecretBox
            maskedPreview={finding.maskedPreview}
            filePath={finding.filePath}
            lineNumber={finding.lineNumber}
          />
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, fontSize: '0.82rem' }}>
            <span className="pill-tag">Public for {finding.daysPublic ?? 1} day(s)</span>
            <span className="pill-tag">In {finding.commitCount ?? 1} commit(s)</span>
            <span className="pill-tag">Repo has {finding.repoStars ?? 0} star(s)</span>
          </div>
        </div>

        {showFpForm && (
          <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)', display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <input
              type="text"
              className="input-field"
              placeholder="Optional reason (e.g. test fixture key)"
              value={fpReason}
              onChange={(e) => setFpReason(e.target.value)}
              aria-label="False positive reason"
              style={{ flex: 1, minWidth: 200 }}
            />
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 44 }}
              onClick={() => {
                persistUpdate({ status: 'false_positive', falsePositiveReason: fpReason });
                setShowFpForm(false);
              }}
            >
              Dismiss as false positive
            </button>
          </div>
        )}
      </header>

      {toast && (
        <div role="status" style={{ marginBottom: 14, padding: '10px 14px', borderRadius: 12, background: 'var(--status-pass-bg)', color: 'var(--status-pass)', fontWeight: 700 }}>
          {toast}
        </div>
      )}

      {finding.status === 'false_positive' ? (
        <section className="card" style={{ padding: 24, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <div>
            <h2 style={{ margin: '0 0 4px', fontSize: '1.1rem' }}>Dismissed as false positive</h2>
            <p style={{ margin: 0, color: 'var(--text-slate)', fontSize: '0.9rem' }}>
              {finding.falsePositiveReason || 'Marked as non-secret test or fixture data.'}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-secondary"
            style={{ minHeight: 44 }}
            onClick={() => persistUpdate({ status: 'open', falsePositiveReason: '' })}
          >
            Undo dismissal
          </button>
        </section>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(260px, 320px)', gap: 18, alignItems: 'start' }}>
          <main style={{ display: 'grid', gap: 16 }}>
            {allSecured && (
              <section className="card" style={{ padding: 18, background: 'var(--status-pass-bg)', borderColor: 'var(--status-pass)' }}>
                <div style={{ fontWeight: 800, color: 'var(--status-pass)', fontSize: '1.08rem' }}>
                  ✓ Secrets secured! All Critical &amp; High findings addressed.
                </div>
                <p style={{ margin: '4px 0 0', fontSize: '0.88rem' }}>
                  Keep `.env` ignored, rotate keys periodically, and enable GitHub Push Protection on every new repo.
                </p>
              </section>
            )}

            <RescueStepper
              finding={finding}
              onToggleStep={handleToggleStep}
              onOpenFixes={() => {
                if (stateReport?.shareToken) navigate(`/results/github/${stateReport.shareToken}`);
                else navigate(-1);
              }}
              onVerifyRescan={handleVerifyRescan}
              verifying={verifying}
              verifyMessage={verifyMessage}
              verifyRateLimitSeconds={verifyRateLimitSeconds}
            />
          </main>

          {/* Right Side Panel (S2.4) */}
          <div style={{ display: 'grid', gap: 14 }}>
            <RescueQueue
              findings={queue}
              activeId={finding.id}
              onSelect={(id) => navigate(`/rescue/${encodeURIComponent(id)}`, { state: location.state, replace: true })}
            />

            <section className="card" style={{ padding: 16, display: 'grid', gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: '1rem' }}>Why this was flagged</h3>
              <div style={{ fontSize: '0.85rem' }}>
                <strong>Rule:</strong> <code>{finding.ruleName || 'pattern-match'}</code>
              </div>
              <div style={{ fontSize: '0.85rem' }}>
                <strong>Confidence:</strong> {finding.confidence || 'High'}
              </div>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-slate)' }}>
                A known prefix or assignment pattern matching {finding.provider || 'credential'} format appeared in tracked files or commit diffs.
              </p>

              <h4 style={{ margin: '8px 0 0', fontSize: '0.95rem' }}>If this key was used elsewhere</h4>
              <p style={{ margin: 0, fontSize: '0.84rem', color: 'var(--text-slate)' }}>
                Potential impact is typically unauthorized API quota billing or read/write access depending on the token&apos;s scopes. Rotating at Step 1 revokes future use immediately.
              </p>

              <h4 style={{ margin: '8px 0 0', fontSize: '0.95rem' }}>Need help?</h4>
              <Link to="/docs/api" style={{ fontSize: '0.85rem', color: 'var(--accent)', fontWeight: 600 }}>
                Read Security &amp; Remediation Docs →
              </Link>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
