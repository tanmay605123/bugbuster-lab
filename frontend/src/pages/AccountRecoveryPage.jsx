import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';
import { apiRequest } from '../utils/api.js';

export default function AccountRecoveryPage({ mode = 'forgot' }) {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const urlToken = params.get('token') || '';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [devLink, setDevLink] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (mode === 'verify' && urlToken) {
      setLoading(true);
      apiRequest('/api/auth/verify-email', {
        method: 'POST',
        body: { token: urlToken },
      })
        .then(() => setStatus('Your email address has been verified!'))
        .catch((err) => setError(err.message || 'Verification failed.'))
        .finally(() => setLoading(false));
    }
  }, [mode, urlToken]);

  const handleForgot = async (e) => {
    e.preventDefault();
    setError('');
    setStatus('');
    setLoading(true);
    try {
      const res = await apiRequest('/api/auth/forgot-password', {
        method: 'POST',
        body: { email },
      });
      setStatus(res.message);
      if (res.devResetPath) setDevLink(res.devResetPath);
    } catch (err) {
      setError(err.message || 'Could not process request.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');
    setStatus('');
    setLoading(true);
    try {
      await apiRequest('/api/auth/reset-password', {
        method: 'POST',
        body: { token: urlToken, password },
      });
      setStatus('Password updated cleanly! You can now log in with your new password.');
    } catch (err) {
      setError(err.message || 'Could not reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container section" style={{ maxWidth: 500 }}>
      <PageHead
        title="Account Recovery — BugBuster Lab"
        description="Verify email or reset your BugBuster Lab password."
        path={location.pathname}
        noindex
      />
      <div className="card" style={{ padding: 28 }}>
        <h1 style={{ margin: '0 0 8px', fontSize: '1.5rem' }}>
          {mode === 'verify'
            ? 'Email Verification'
            : mode === 'reset'
              ? 'Set a New Password'
              : 'Reset Your Password'}
        </h1>

        {status && (
          <p role="status" style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--status-pass-bg)', color: 'var(--status-pass)', fontWeight: 600 }}>
            {status}
          </p>
        )}
        {devLink && (
          <p style={{ fontSize: '0.86rem' }}>
            Local/Dev Reset Link:{' '}
            <Link to={devLink} style={{ color: 'var(--accent)', fontWeight: 700, textDecoration: 'underline' }}>
              Open Reset Form
            </Link>
          </p>
        )}
        {error && <p role="alert" className="field-error-text" style={{ marginBottom: 12 }}>{error}</p>}

        {mode === 'forgot' && (
          <form onSubmit={handleForgot}>
            <label htmlFor="rec-email" className="field-label">Account Email</label>
            <input
              id="rec-email"
              type="email"
              className="input-field"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              required
              style={{ marginBottom: 14 }}
            />
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
              {loading ? 'Sending…' : 'Send Reset Link'}
            </button>
          </form>
        )}

        {mode === 'reset' && (
          <form onSubmit={handleReset}>
            <label htmlFor="rec-pass" className="field-label">New Password (min 8 characters)</label>
            <input
              id="rec-pass"
              type="password"
              className="input-field"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 8 characters"
              required
              style={{ marginBottom: 14 }}
            />
            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={loading}>
              {loading ? 'Updating…' : 'Update Password'}
            </button>
          </form>
        )}

        <div style={{ marginTop: 18, textAlign: 'center' }}>
          <Link to="/login" style={{ color: 'var(--accent)', fontWeight: 600 }}>
            Back to Sign in
          </Link>
        </div>
      </div>
    </div>
  );
}
