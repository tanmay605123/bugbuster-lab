import { useState } from 'react';
import { Link } from 'react-router-dom';
import SeverityChip from '../ui/SeverityChip.jsx';
import { buildNotifyOwnerTemplate } from '../../utils/secretProviders.js';
import CodeBlockWithCopy from './CodeBlockWithCopy.jsx';

export default function SecurityTab({
  report,
  CheckCardComponent,
  onGoToTab,
}) {
  const [notifyRepo, setNotifyRepo] = useState(null);
  const findings = report?.secretFindings || [];
  const openCriticalOrHigh = findings.filter(
    (f) => f.status !== 'resolved' && f.status !== 'false_positive' && (f.severity === 'Critical' || f.severity === 'High')
  );
  const securityChecks = (report?.checks || []).filter((c) => c.category === 'security');
  const isOwnerOrSample = Boolean(report?.isAccountOwner || report?.isOwner || report?.isSample);

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {/* Critical Alert Banner */}
      {openCriticalOrHigh.length > 0 && (
        <section
          className="card"
          role="alert"
          style={{
            padding: 18,
            borderColor: 'rgba(185, 28, 28, 0.35)',
            background: 'var(--status-fail-bg)',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <div>
            <div style={{ fontWeight: 800, color: 'var(--status-fail)', fontSize: '1.02rem' }}>
              We found {openCriticalOrHigh.length} possible exposed credential(s). Fix these first.
            </div>
            <div style={{ fontSize: '0.88rem', color: 'var(--text-primary)', marginTop: 2 }}>
              {isOwnerOrSample
                ? 'Follow the calm 6-step Secret Rescue Plan to rotate keys and clean git history safely.'
                : 'Public scan mode: notify the repository owner privately using the safe message template below.'}
            </div>
          </div>

          {isOwnerOrSample ? (
            <Link
              to={`/rescue/${encodeURIComponent(openCriticalOrHigh[0].id)}`}
              state={{ report, findings }}
              className="btn btn-primary"
              style={{ minHeight: 44 }}
            >
              Start rescue
            </Link>
          ) : (
            <button
              type="button"
              className="btn btn-primary"
              style={{ minHeight: 44 }}
              onClick={() => setNotifyRepo(openCriticalOrHigh[0].repo)}
            >
              Notify owner privately
            </button>
          )}
        </section>
      )}

      {/* Secret Findings Table */}
      <section className="card" style={{ padding: 20, overflowX: 'auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          <div>
            <h2 style={{ margin: 0, fontSize: '1.15rem' }}>Secret Leak Findings ({findings.length})</h2>
            <p style={{ margin: '2px 0 0', fontSize: '0.85rem', color: 'var(--text-slate)' }}>
              Full secret values are never stored, logged, or displayed anywhere in BugBuster Lab.
            </p>
          </div>
        </div>

        {findings.length === 0 ? (
          <div style={{ padding: 14, borderRadius: 12, background: 'var(--status-pass-bg)', color: 'var(--status-pass)', fontWeight: 600 }}>
            ✓ Zero exposed credential patterns detected in scanned trees and recent commits.
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--border)', textAlign: 'left' }}>
                <th style={{ padding: '10px 8px' }}>Severity</th>
                <th style={{ padding: '10px 8px' }}>Finding</th>
                <th style={{ padding: '10px 8px' }}>Repository</th>
                <th style={{ padding: '10px 8px' }}>File</th>
                <th style={{ padding: '10px 8px' }}>Days Public</th>
                <th style={{ padding: '10px 8px' }}>Status</th>
                <th style={{ padding: '10px 8px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {findings.map((f) => (
                <tr key={f.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '10px 8px' }}>
                    <SeverityChip severity={f.severity} />
                  </td>
                  <td style={{ padding: '10px 8px', fontWeight: 600 }}>
                    {f.redactedPublicNotice ? 'Possible exposed credential' : f.type}
                  </td>
                  <td style={{ padding: '10px 8px' }}>{f.repo}</td>
                  <td style={{ padding: '10px 8px', fontFamily: 'monospace', fontSize: '0.82rem' }}>
                    {f.redactedPublicNotice ? 'Redacted (public scan)' : f.filePath}
                  </td>
                  <td style={{ padding: '10px 8px' }}>
                    {f.redactedPublicNotice ? '—' : `${f.daysPublic ?? 1}d`}
                  </td>
                  <td style={{ padding: '10px 8px' }}>
                    <span className="pill-tag">{f.status === 'false_positive' ? 'Dismissed' : f.status || 'open'}</span>
                  </td>
                  <td style={{ padding: '10px 8px' }}>
                    {isOwnerOrSample && !f.redactedPublicNotice ? (
                      <Link
                        to={`/rescue/${encodeURIComponent(f.id)}`}
                        state={{ report, findings }}
                        className="btn btn-secondary"
                        style={{ minHeight: 44, padding: '6px 12px', fontSize: '0.82rem' }}
                      >
                        Start rescue
                      </Link>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        style={{ minHeight: 44, padding: '6px 12px', fontSize: '0.82rem' }}
                        onClick={() => setNotifyRepo(f.repo)}
                      >
                        Notify owner
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {notifyRepo && (
          <div style={{ marginTop: 14, padding: 14, borderRadius: 12, background: 'var(--bg-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <strong>Private outreach message for @{report.username} ({notifyRepo})</strong>
              <button type="button" className="btn btn-secondary" style={{ minHeight: 44 }} onClick={() => setNotifyRepo(null)}>
                Close
              </button>
            </div>
            <CodeBlockWithCopy
              code={buildNotifyOwnerTemplate(notifyRepo, report.username)}
              label="Copy private notification template"
              ariaLabel="Copy private owner notification template"
            />
          </div>
        )}
      </section>

      {/* Passive Security Posture Checks */}
      <div className="issues-list">
        {securityChecks.map((check) => (
          <CheckCardComponent
            key={`${check.id}-${check.repo || 'sec'}`}
            check={check}
            username={report.username}
            onGoToTab={onGoToTab}
          />
        ))}
      </div>
    </div>
  );
}
