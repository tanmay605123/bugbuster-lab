import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';
import { useAuth } from '../context/AuthContext.jsx';

/**
 * OAuth Callback page that completes Supabase Google Sign-In PKCE exchange,
 * syncs the user's Google profile to public.profiles, and redirects to My sites.
 */
export default function AuthCallbackPage() {
  const { completeGoogleSession } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    completeGoogleSession()
      .then(() => {
        if (!cancelled) {
          navigate('/my-sites', { replace: true });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err?.message || 'Google Sign-In could not be completed.');
        }
      });

    return () => {
      cancelled = true;
    };
  }, [completeGoogleSession, navigate]);

  return (
    <div className="container section" style={{ maxWidth: 520, textAlign: 'center' }}>
      <PageHead
        title="Completing Google Sign-In — BugBuster Lab"
        description="Completing Google OAuth session."
        path="/auth/callback"
        noindex
      />
      <div className="card" style={{ padding: 28 }}>
        {error ? (
          <>
            <span className="status-badge status-fail" style={{ marginBottom: 12 }}>
              <span className="status-dot" aria-hidden="true" />
              Google Sign-In failed
            </span>
            <h1 style={{ margin: '0 0 8px', fontSize: '1.35rem' }}>Could not sign in with Google</h1>
            <p style={{ margin: '0 0 20px', color: 'var(--text-slate)' }}>{error}</p>
            <Link to="/login" className="btn btn-primary">
              Back to Log in
            </Link>
          </>
        ) : (
          <>
            <span className="status-badge status-sample" style={{ marginBottom: 12 }}>
              <span className="status-dot" aria-hidden="true" />
              Completing Google Sign-In
            </span>
            <h1 style={{ margin: '0 0 8px', fontSize: '1.35rem' }}>Signing you in…</h1>
            <p style={{ margin: 0, color: 'var(--text-slate)' }}>
              Verifying your Google account and loading your saved sites.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
