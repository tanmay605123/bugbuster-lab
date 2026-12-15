import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { checkNetworkOnline, hapticTap } from '../utils/native.js';

/**
 * Sticky offline banner displayed below the header when network connectivity is lost.
 */
export default function OfflineBanner() {
  const { isOnline } = useAuth();
  const [checking, setChecking] = useState(false);

  if (isOnline) return null;

  async function handleRetry() {
    setChecking(true);
    hapticTap('light');
    try {
      await checkNetworkOnline();
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="offline-banner" role="status" aria-live="polite">
      <div className="container offline-banner__inner">
        <span className="offline-banner__text">
          <strong>Offline mode:</strong> Live scans are paused, but cached reports in History remain available.
        </span>
        <button
          type="button"
          className="btn btn-secondary offline-banner__btn"
          onClick={handleRetry}
          disabled={checking}
        >
          {checking ? 'Checking…' : 'Retry'}
        </button>
      </div>
    </div>
  );
}
