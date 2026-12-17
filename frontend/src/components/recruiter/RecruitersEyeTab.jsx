import { useMemo, useState } from 'react';
import { computeRecruiterViewClient } from '../../utils/recruiterScoring.js';
import { SENIORITY_LEVELS, TARGET_ROLES } from '../../utils/targetRoles.js';
import ScoreRing from '../ui/ScoreRing.jsx';
import SubScoreBar from '../ui/SubScoreBar.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import HotspotMock from './HotspotMock.jsx';
import RecruiterScanPlayer from './RecruiterScanPlayer.jsx';
import StrengthConcernCard from './StrengthConcernCard.jsx';
import QuickWinCard from './QuickWinCard.jsx';
import EvidenceTable from './EvidenceTable.jsx';
import { exportGitHubReportPdf } from '../../utils/githubExport.js';

const SUBSCORE_DESCRIPTIONS = {
  profileClarity: 'Avatar, display name, concise bio, links & Profile README completeness.',
  projectQuality: 'Top repository descriptions, README quality scores & live demo links.',
  skillEvidence: 'Language/topic overlap with your target role plus automated tests & CI.',
  consistency: 'Commit activity in the last 90 days, streak, and active maintenance.',
  collaboration: 'Licenses, CONTRIBUTING guides, org memberships & community engagement.',
  polish: 'Zero exposed secrets, consistent kebab-case naming & clean .gitignore hygiene.',
};

export default function RecruitersEyeTab({
  report,
  onRoleUpdate,
  onRescan,
  onOpenFixes,
  onOpenSecurity,
}) {
  const initialRoles = report.targetRoles?.length ? report.targetRoles : [report.targetRole || 'Full-stack'];
  const [selectedRole, setSelectedRole] = useState(initialRoles[0] || 'Full-stack');
  const [selectedSeniority, setSelectedSeniority] = useState(report.seniority || 'Junior');
  const [showInfoPopover, setShowInfoPopover] = useState(false);
  const [activeHotspot, setActiveHotspot] = useState(null);
  const [firstImpressionOnly, setFirstImpressionOnly] = useState(false);
  const [compareRole, setCompareRole] = useState('');
  const [showShareModal, setShowShareModal] = useState(false);
  const [manualChecklist, setManualChecklist] = useState(null);

  const isPublicOtherAccount = !report.isOwner && !report.isSample && report.scanLevel !== 'deep';

  const recruiter = useMemo(
    () => computeRecruiterViewClient(report, [selectedRole, initialRoles[1]].filter(Boolean), selectedSeniority),
    [report, selectedRole, selectedSeniority]
  );

  const compareView = useMemo(() => {
    if (!compareRole) return null;
    return computeRecruiterViewClient(report, [compareRole], selectedSeniority);
  }, [compareRole, report, selectedSeniority]);

  const handleRoleChange = (nextRole) => {
    setSelectedRole(nextRole);
    onRoleUpdate?.([nextRole], selectedSeniority);
  };

  const handleSeniorityChange = (nextSen) => {
    setSelectedSeniority(nextSen);
    onRoleUpdate?.([selectedRole], nextSen);
  };

  const handleSelectHotspot = (id) => {
    setActiveHotspot(id);
    const el = document.getElementById(`recruiter-card-${id}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  };

  const handleQuickWinAction = (win) => {
    if (win.canFixViaPr) {
      onOpenFixes?.(win.fixAction);
    } else {
      setManualChecklist(win);
    }
  };

  const visibleQuickWins = firstImpressionOnly
    ? recruiter.quickWins.filter((w) => [1, 2, 3, 4].includes(w.hotspotId))
    : recruiter.quickWins;

  const totalQuickWinPts = visibleQuickWins.reduce((sum, w) => sum + (w.pointsGain || 0), 0);

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {/* S1.1 Page Header */}
      <section className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 14 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h2 style={{ margin: 0, fontSize: '1.35rem' }}>Recruiter&apos;s Eye View</h2>
              <button
                type="button"
                className="btn-ghost"
                aria-expanded={showInfoPopover}
                aria-label="How Hireability is estimated"
                onClick={() => setShowInfoPopover((p) => !p)}
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: 9999,
                  border: '1px solid var(--border)',
                  cursor: 'pointer',
                  fontWeight: 700,
                }}
              >
                ⓘ
              </button>
            </div>
            <p style={{ margin: '4px 0 0', color: 'var(--text-slate)', fontSize: '0.92rem' }}>
              How your profile looks in the first 30 seconds.
            </p>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <select
              aria-label="Target role"
              className="input-field"
              style={{ minHeight: 44, width: 'auto' }}
              value={selectedRole}
              onChange={(e) => handleRoleChange(e.target.value)}
            >
              {TARGET_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
            <select
              aria-label="Experience seniority"
              className="input-field"
              style={{ minHeight: 44, width: 'auto' }}
              value={selectedSeniority}
              onChange={(e) => handleSeniorityChange(e.target.value)}
            >
              {SENIORITY_LEVELS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-secondary" style={{ minHeight: 44 }} onClick={() => onRescan?.()}>
              Re-scan
            </button>
          </div>
        </div>

        {showInfoPopover && (
          <div
            role="note"
            style={{
              marginTop: 12,
              padding: 12,
              borderRadius: 12,
              background: 'var(--bg-subtle)',
              fontSize: '0.86rem',
              color: 'var(--text-slate)',
            }}
          >
            An estimate based on public GitHub signals, not a hiring decision. Scores are computed deterministically from
            verified GitHub metrics (see <code>/docs/scoring.md</code>).
          </div>
        )}

        {isPublicOtherAccount && (
          <div
            role="status"
            style={{
              marginTop: 12,
              padding: '10px 14px',
              borderRadius: 12,
              background: 'var(--status-warning-bg)',
              color: 'var(--status-warning)',
              fontWeight: 600,
              fontSize: '0.88rem',
            }}
          >
            You&apos;re viewing a public scan. Sign in as this GitHub user to apply automated fixes.
          </div>
        )}
      </section>

      {/* Low-signal empty edge state (3.S1.8) */}
      {recruiter.isLowSignal ? (
        <>
          <EmptyState
            title="Getting started — not enough public activity yet"
            description="Publish 2–3 public repositories with short descriptions and READMEs so a recruiter can evaluate your code signals."
          />
          <section className="card" style={{ padding: 20 }}>
            <h3 style={{ margin: '0 0 12px' }}>First 5 Quick Wins to Get Started</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
              {recruiter.quickWins.map((win) => (
                <QuickWinCard key={win.id} win={win} canFix={!isPublicOtherAccount} onAction={handleQuickWinAction} />
              ))}
            </div>
          </section>
        </>
      ) : (
        <>
          {/* S1.2 Hero row: Left First Impression mock + Right Hireability card */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 18 }}>
            <section className="card" style={{ padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h3 style={{ margin: 0, fontSize: '1.08rem' }}>First Impression</h3>
                <span className="pill-tag">Tap hotspots 1–5</span>
              </div>
              <HotspotMock
                profile={report.profile}
                repos={report.repos}
                profileReadmeExists={Boolean(report.profileReadmeAnalysis?.exists)}
                heatmapCells={report.heatmap?.cells || []}
                activeHotspot={activeHotspot}
                onSelectHotspot={handleSelectHotspot}
              />
            </section>

            <section className="card" style={{ padding: 20, display: 'grid', gap: 16, alignContent: 'start' }}>
              <ScoreRing
                score={recruiter.hireability}
                size={140}
                label={`Hireability for ${selectedRole}, ${selectedSeniority}`}
                subtitle={`Hireability for ${selectedRole}, ${selectedSeniority}`}
                levelLabel={recruiter.level}
              />

              <div style={{ display: 'grid', gap: 10 }}>
                <SubScoreBar label="Profile clarity" value={recruiter.subScores.profileClarity} description={SUBSCORE_DESCRIPTIONS.profileClarity} />
                <SubScoreBar label="Project quality" value={recruiter.subScores.projectQuality} description={SUBSCORE_DESCRIPTIONS.projectQuality} />
                <SubScoreBar label="Skill evidence" value={recruiter.subScores.skillEvidence} description={SUBSCORE_DESCRIPTIONS.skillEvidence} />
                <SubScoreBar label="Consistency" value={recruiter.subScores.consistency} description={SUBSCORE_DESCRIPTIONS.consistency} />
                <SubScoreBar label="Collaboration" value={recruiter.subScores.collaboration} description={SUBSCORE_DESCRIPTIONS.collaboration} />
                <SubScoreBar label="Polish" value={recruiter.subScores.polish} description={SUBSCORE_DESCRIPTIONS.polish} />
              </div>

              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-slate)', textAlign: 'center' }}>
                An estimate based on public GitHub signals, not a hiring decision.
              </p>
            </section>
          </div>

          {/* S1.3 30-second recruiter scan player */}
          <RecruiterScanPlayer scanSteps={recruiter.scanSteps} onHotspotFocus={setActiveHotspot} />

          {/* S1.4 Verdict + Strengths & Concerns */}
          <section
            className="card"
            style={{
              padding: 20,
              borderLeft: '4px solid var(--accent)',
              background: 'var(--accent-soft)',
            }}
          >
            <h3 style={{ margin: '0 0 8px', fontSize: '1.08rem', color: 'var(--accent)' }}>30-Second Verdict</h3>
            <p style={{ margin: 0, fontSize: '0.98rem', lineHeight: 1.55 }}>{recruiter.verdict}</p>
          </section>

          <section>
            <h3 style={{ margin: '0 0 12px', fontSize: '1.12rem' }}>What a Hiring Manager Would Notice</h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 16 }}>
              <div style={{ display: 'grid', gap: 12 }}>
                {recruiter.strengths.map((s) => (
                  <StrengthConcernCard
                    key={s.id}
                    item={s}
                    type="strength"
                    highlighted={activeHotspot === s.hotspotId}
                  />
                ))}
              </div>
              <div style={{ display: 'grid', gap: 12 }}>
                {recruiter.concerns.map((c) => (
                  <StrengthConcernCard
                    key={c.id}
                    item={c}
                    type="concern"
                    canFix={!isPublicOtherAccount}
                    highlighted={activeHotspot === c.hotspotId}
                    onFix={(item) => {
                      if (item.fixAction === 'security_rescue') onOpenSecurity?.();
                      else onOpenFixes?.(item.fixAction);
                    }}
                  />
                ))}
              </div>
            </div>
          </section>

          {/* S1.5 Quick wins */}
          <section className="card" style={{ padding: 20 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: '0 0 2px', fontSize: '1.12rem' }}>Top Quick Wins</h3>
                <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--status-pass)', fontWeight: 600 }}>
                  Fixing these could raise your score by about +{totalQuickWinPts}
                </p>
              </div>
              {!isPublicOtherAccount && (
                <button
                  type="button"
                  className={firstImpressionOnly ? 'btn btn-primary' : 'btn btn-secondary'}
                  style={{ minHeight: 44 }}
                  onClick={() => setFirstImpressionOnly((p) => !p)}
                >
                  {firstImpressionOnly ? 'Showing First-Impression Fixes ✓' : 'Fix the first impression'}
                </button>
              )}
            </div>

            <div style={{ display: 'flex', gap: 12, overflowX: 'auto', paddingBottom: 4 }}>
              {visibleQuickWins.map((win) => (
                <QuickWinCard
                  key={win.id}
                  win={win}
                  canFix={!isPublicOtherAccount}
                  highlighted={activeHotspot === win.hotspotId}
                  onAction={handleQuickWinAction}
                />
              ))}
            </div>
          </section>

          {manualChecklist && (
            <div className="card" role="dialog" aria-label="Manual fix checklist" style={{ padding: 18, borderColor: 'var(--accent)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <h4 style={{ margin: 0 }}>{manualChecklist.title}</h4>
                <button type="button" className="btn btn-secondary" style={{ minHeight: 44 }} onClick={() => setManualChecklist(null)}>
                  Close
                </button>
              </div>
              <ol style={{ margin: '10px 0 12px', paddingLeft: 20, fontSize: '0.9rem' }}>
                <li>Open your GitHub Profile settings or Customize Your Pins menu.</li>
                <li>Apply clear role keywords for {selectedRole} and select up to 6 flagship repositories.</li>
                <li>Return here and click Re-scan to update your Hireability score immediately.</li>
              </ol>
              <a
                href={`https://github.com/${encodeURIComponent(report.username)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary"
                style={{ minHeight: 44 }}
              >
                Open github.com/{report.username} ↗
              </a>
            </div>
          )}

          {/* S1.6 Evidence Table */}
          <EvidenceTable evidence={recruiter.evidence} />

          {/* S1.7 Footer actions */}
          <section className="card" style={{ padding: 18 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                <label htmlFor="compare-role-select" style={{ fontWeight: 600, fontSize: '0.9rem' }}>
                  Compare with another role:
                </label>
                <select
                  id="compare-role-select"
                  className="input-field"
                  style={{ minHeight: 44, width: 'auto' }}
                  value={compareRole}
                  onChange={(e) => setCompareRole(e.target.value)}
                >
                  <option value="">Choose role…</option>
                  {TARGET_ROLES.filter((r) => r !== selectedRole).map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ minHeight: 44 }}
                  onClick={() => exportGitHubReportPdf({ ...report, recruiterView: recruiter })}
                >
                  Download this view as PDF
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ minHeight: 44 }}
                  onClick={() => setShowShareModal(true)}
                >
                  Share my score card
                </button>
              </div>
            </div>

            {compareView && (
              <div
                style={{
                  marginTop: 14,
                  paddingTop: 14,
                  borderTop: '1px solid var(--border)',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                  gap: 12,
                }}
              >
                <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-slate)' }}>{selectedRole} ({selectedSeniority})</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--accent)' }}>
                    {recruiter.hireability}/100 · {recruiter.level}
                  </div>
                </div>
                <div style={{ padding: 12, borderRadius: 12, background: 'var(--bg-subtle)' }}>
                  <div style={{ fontSize: '0.82rem', color: 'var(--text-slate)' }}>{compareRole} ({selectedSeniority})</div>
                  <div style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--status-pass)' }}>
                    {compareView.hireability}/100 · {compareView.level}
                  </div>
                </div>
              </div>
            )}
          </section>

          {showShareModal && (
            <div className="card" role="dialog" aria-label="Share score card preview" style={{ padding: 20 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <h4 style={{ margin: 0 }}>1200×630 Score Card Preview</h4>
                <button type="button" className="btn btn-secondary" style={{ minHeight: 44 }} onClick={() => setShowShareModal(false)}>
                  Close
                </button>
              </div>
              <div
                style={{
                  padding: 20,
                  borderRadius: 14,
                  background: 'linear-gradient(135deg, #1E1B4B, #312E81)',
                  color: '#FFFFFF',
                  display: 'grid',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: '0.82rem', opacity: 0.8 }}>BUGBUSTER LAB · GITHUB DOCTOR</div>
                <div style={{ fontSize: '1.4rem', fontWeight: 800 }}>
                  @{report.username} · {recruiter.hireability}/100 ({recruiter.level})
                </div>
                <div style={{ fontSize: '0.9rem', opacity: 0.9 }}>
                  Top strengths: {recruiter.strengths.map((s) => s.title).join(' · ')}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
