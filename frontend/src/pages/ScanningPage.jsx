import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ScanProgress from '../components/ScanProgress.jsx';
import PageHead from '../components/PageHead.jsx';
import { apiRequest } from '../utils/api.js';
import { validateDomainInput } from '../utils/domain.js';
import { useAuth } from '../context/AuthContext.jsx';
import { hapticError, hapticSuccess, hapticTap } from '../utils/native.js';
import { saveScanToHistory } from '../utils/secureStorage.js';

/**
 * Page 2: Scanning Screen shown after submitting a web address.
 * Ticks through 5 steps sequentially while calling POST /api/scan,
 * updates remaining daily check quota, and navigates automatically to Results.
 */
export default function ScanningPage() {
  const { domain: rawDomain } = useParams();
  const decodedDomain = decodeURIComponent(rawDomain || '');
  const navigate = useNavigate();
  const { setQuota, isOnline } = useAuth();

  const [currentStep, setCurrentStep] = useState(0);
  const [progress, setProgress] = useState(12);
  const [error, setError] = useState('');
  const [quotaBlocked, setQuotaBlocked] = useState(false);

  useEffect(() => {
    if (!isOnline) {
      setError('You are currently offline. Live scanning requires an internet connection. Open History to view cached reports.');
      return undefined;
    }

    const check = validateDomainInput(decodedDomain);
    if (!check.valid) {
      setError(check.error);
      return undefined;
    }

    hapticTap('medium');
    let cancelled = false;
    const stepTargets = [
      { step: 0, progress: 20, delay: 0 },
      { step: 1, progress: 42, delay: 300 },
      { step: 2, progress: 64, delay: 650 },
      { step: 3, progress: 84, delay: 1000 },
      { step: 4, progress: 94, delay: 1350 },
    ];

    const timers = stepTargets.map((item) =>
      setTimeout(() => {
        if (!cancelled) {
          setCurrentStep(item.step);
          setProgress(item.progress);
        }
      }, item.delay)
    );

    const scanPromise = apiRequest('/api/scan', {
      method: 'POST',
      body: { domain: check.domain },
    });

    const minWaitPromise = new Promise((resolve) => setTimeout(resolve, 1500));

    Promise.all([scanPromise, minWaitPromise])
      .then(([report]) => {
        if (cancelled) return;
        if (report.quota) {
          setQuota(report.quota);
        }
        saveScanToHistory(report);
        hapticSuccess();
        setCurrentStep(5);
        setProgress(100);
        try {
          sessionStorage.setItem(`bugbuster_report_${report.shareToken}`, JSON.stringify(report));
        } catch {
          // Ignore storage error
        }
        setTimeout(() => {
          if (!cancelled) {
            navigate(`/results/${report.shareToken}`, { state: { report }, replace: true });
          }
        }, 250);
      })
      .catch((err) => {
        if (!cancelled) {
          if (err.quota) {
            setQuota(err.quota);
          }
          if (err.status === 429 || err.code === 'QUOTA_EXCEEDED') {
            setQuotaBlocked(true);
          }
          hapticError();
          setError(err.message || 'Could not complete website scan.');
        }
      });

    return () => {
      cancelled = true;
      timers.forEach((t) => clearTimeout(t));
    };
  }, [decodedDomain, navigate, setQuota, isOnline]);

  if (error) {
    return (
      <div className="container section" style={{ maxWidth: 560, textAlign: 'center' }}>
        <div className="card" style={{ padding: 28 }}>
          <span className="status-badge status-fail" style={{ marginBottom: 12 }}>
            <span className="status-dot" aria-hidden="true" />
            {quotaBlocked ? 'Daily limit reached' : 'Scan unavailable'}
          </span>
          <h1 style={{ margin: '0 0 8px', fontSize: '1.4rem' }}>
            {quotaBlocked ? '3 of 3 daily checks used' : 'We could not scan that address'}
          </h1>
          <p style={{ margin: '0 0 20px', color: 'var(--text-slate)' }}>{error}</p>
          <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 10 }}>
            {quotaBlocked && (
              <Link to="/pricing" className="btn btn-primary">
                View Pro plan
              </Link>
            )}
            <Link to="/" className={`btn ${quotaBlocked ? 'btn-secondary' : 'btn-primary'}`}>
              Back to scanner
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <PageHead
        title={`Scanning ${decodedDomain} — BugBuster Lab`}
        description={`Running real-time checks on ${decodedDomain}.`}
        path={`/scan/${encodeURIComponent(decodedDomain)}`}
        noindex
      />
      <ScanProgress domain={decodedDomain} currentStep={currentStep} progress={progress} />
    </div>
  );
}
