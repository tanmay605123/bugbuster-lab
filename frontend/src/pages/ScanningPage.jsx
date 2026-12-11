import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import ScanProgress from '../components/ScanProgress.jsx';
import { apiRequest } from '../utils/api.js';
import { validateDomainInput } from '../utils/domain.js';

/**
 * Page 2: Scanning Screen shown after submitting a web address.
 * Ticks through 5 steps sequentially while calling POST /api/scan,
 * then navigates automatically to the Results Dashboard.
 */
export default function ScanningPage() {
  const { domain: rawDomain } = useParams();
  const decodedDomain = decodeURIComponent(rawDomain || '');
  const navigate = useNavigate();

  const [currentStep, setCurrentStep] = useState(0);
  const [progress, setProgress] = useState(12);
  const [error, setError] = useState('');

  useEffect(() => {
    const check = validateDomainInput(decodedDomain);
    if (!check.valid) {
      setError(check.error);
      return undefined;
    }

    let cancelled = false;
    const stepTargets = [
      { step: 0, progress: 20, delay: 0 },
      { step: 1, progress: 42, delay: 550 },
      { step: 2, progress: 64, delay: 1100 },
      { step: 3, progress: 84, delay: 1650 },
      { step: 4, progress: 96, delay: 2200 },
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

    const minWaitPromise = new Promise((resolve) => setTimeout(resolve, 2750));

    Promise.all([scanPromise, minWaitPromise])
      .then(([report]) => {
        if (cancelled) return;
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
          setError(err.message || 'Could not complete website scan.');
        }
      });

    return () => {
      cancelled = true;
      timers.forEach((t) => clearTimeout(t));
    };
  }, [decodedDomain, navigate]);

  if (error) {
    return (
      <div className="container section" style={{ maxWidth: 560, textAlign: 'center' }}>
        <div className="card" style={{ padding: 28 }}>
          <span className="status-badge status-fail" style={{ marginBottom: 12 }}>
            <span className="status-dot" aria-hidden="true" />
            Invalid address
          </span>
          <h1 style={{ margin: '0 0 8px', fontSize: '1.4rem' }}>We could not scan that address</h1>
          <p style={{ margin: '0 0 20px', color: 'var(--text-slate)' }}>{error}</p>
          <Link to="/" className="btn btn-primary">
            Back to scanner
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <ScanProgress domain={decodedDomain} currentStep={currentStep} progress={progress} />
    </div>
  );
}
