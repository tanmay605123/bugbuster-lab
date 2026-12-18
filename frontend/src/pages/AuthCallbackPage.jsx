import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';
import { useAuth } from '../context/AuthContext.jsx';

/**
 * Unified OAuth Callback page handling:
 * 1) Direct GitHub OAuth PKCE sessions returning `#token=<jwt>`
 * 2) Supabase Google / GitHub OAuth PKCE exchanges
 */
export default function AuthCallbackPage() {
  const { completeGoogleSession, completeDirectTokenSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [error, setError] = useState('');

  const params = new URLSearchParams(location.search);
  const provider = params.get('provider') === 'github' ? 'GitHub' : 'Google';
  const rawNext = params.get('next');
  const nextPath = rawNext && rawNext.startsWith('/') ? rawNext : '/my-sites';

  useEffect(() => {
    let cancelled = false;
    const hash = window.location.hash || '';
    const tokenMatch = hash.match(/(?:^|[#&])token=([^&]+)/);

    if (tokenMatch?.[1]) {
      const tok = decodeURIComponent(tokenMatch[1]);
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
      completeDirectTokenSession(tok)
        .then(() => {
          if (!cancelled) navigate(nextPath, { replace: true });
        })
        .catch((err) => {
          if (!cancelled) setError(err?.message || 'GitHub Sign-In could not be completed.');
        });
      return () => {
        cancelled = true;
      };
    }

    completeGoogleSession()
      .then(() => {
        if (!cancelled) navigate(nextPath, { replace: true });
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.message || `${provider} Sign-In could not be completed.`);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [completeGoogleSession, completeDirectTokenSession, navigate, nextPath, provider]);

  return (
    <div className="container section" style={{ maxWidth: 520, textAlign: 'center' }}>
      <PageHead
        title={`Completing ${provider} Sign-In — BugBuster Lab`}
        description={`Completing ${provider} OAuth session.`}
        path="/auth/callback"
        noindex
      />
      <div className="card" style={{ padding: 28 }}>
        {error ? (
          <>
            <span className="status-badge status-fail" style={{ marginBottom: 12 }}>
              <span className="status-dot" aria-hidden="true" />
              {provider} Sign-In failed
            </span>
            <h1 style={{ margin: '0 0 8px', fontSize: '1.35rem' }}>Could not sign in with {provider}</h1>
            <p style={{ margin: '0 0 20px', color: 'var(--text-slate)' }}>{error}</p>
            <Link to="/login" className="btn btn-primary">
              Back to Log in
            </Link>
          </>
        ) : (
          <>
            <span className="status-badge status-sample" style={{ marginBottom: 12 }}>
              <span className="status-dot" aria-hidden="true" />
              Completing {provider} Sign-In
            </span>
            <h1 style={{ margin: '0 0 8px', fontSize: '1.35rem' }}>Signing you in…</h1>
            <p style={{ margin: 0, color: 'var(--text-slate)' }}>
              Verifying your {provider} account and loading your dashboard.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
