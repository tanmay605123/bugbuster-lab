import { useState } from 'react';
import { Link } from 'react-router-dom';
import ScoreGauge from './ScoreGauge.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const GITHUB_APP_REGISTER_URL =
  'https://github.com/settings/applications/new?name=BugBuster+Lab&url=https%3A%2F%2Fbugbuster-lab.vercel.app&callback_url=https%3A%2F%2Fbugbuster-lab.vercel.app%2Fapi%2Fauth%2Fgithub%2Fcallback';

/**
 * Reusable split-layout Authentication form for both Log in and Sign up.
 * Keeps all field labels visible at all times, validates each field inline,
 * provides Show/Hide toggles on password inputs, and wires Google & GitHub Sign-In.
 */
export default function AuthForm({ mode = 'login', onSubmit }) {
  const isSignup = mode === 'signup';
  const { signInWithGoogle, signInWithGitHub } = useAuth();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [showPass, setShowPass] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [googleNotice, setGoogleNotice] = useState('');
  const [githubSetupNeeded, setGithubSetupNeeded] = useState(false);
  const [forgotNotice, setForgotNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [githubLoading, setGithubLoading] = useState(false);

  const validate = () => {
    const next = {};
    if (isSignup && name.trim().length < 2) {
      next.name = 'Please enter your full name (at least 2 characters).';
    }
    if (!EMAIL_RE.test(email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (password.length < (isSignup ? 8 : 1)) {
      next.password = isSignup
        ? 'Password must be at least 8 characters.'
        : 'Please enter your password.';
    }
    if (isSignup && confirmPassword !== password) {
      next.confirmPassword = 'Passwords do not match.';
    }
    if (isSignup && !acceptedTerms) {
      next.terms = 'Please accept the Terms of Service and Privacy Policy to continue.';
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setGoogleNotice('');
    if (!validate()) return;

    setSubmitting(true);
    try {
      await onSubmit({
        name: name.trim(),
        email: email.trim(),
        password,
        remember,
      });
    } catch (err) {
      if (err.field) {
        setErrors((prev) => ({ ...prev, [err.field]: err.message }));
      } else {
        setFormError(err.message || 'Authentication failed. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleClick = async () => {
    setFormError('');
    setGoogleNotice('');
    setGoogleLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setGoogleNotice(err.message || 'Could not start Google Sign-In.');
      setGoogleLoading(false);
    }
  };

  return (
    <div className="auth-split">
      {/* Left dark navy panel (collapses cleanly on mobile) */}
      <aside className="auth-left" aria-label="BugBuster Lab highlights">
        <div
          className="auth-left-blob"
          style={{ width: 260, height: 260, background: '#4F46E5', top: -60, right: -40 }}
          aria-hidden="true"
        />
        <div
          className="auth-left-blob"
          style={{ width: 220, height: 220, background: '#14B8A6', bottom: -50, left: -40 }}
          aria-hidden="true"
        />

        <div style={{ position: 'relative', zIndex: 1 }}>
          <Link to="/" className="brand-logo" style={{ color: '#FFFFFF' }}>
            <span className="brand-mark" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 3L19 7V12C19 16.5 16 20 12 21C8 20 5 16.5 5 12V7L12 3Z"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <path d="M9 12.2L11 14.2L15.2 10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </span>
            <span>BugBuster Lab</span>
          </Link>
        </div>

        <div style={{ position: 'relative', zIndex: 1, margin: '36px 0' }}>
          <div style={{ display: 'inline-block', animation: 'heroFloat 5s ease-in-out infinite', marginBottom: 24 }}>
            <ScoreGauge score={92} size={136} darkBg label="Live audit score" />
          </div>
          <p style={{ margin: '0 0 12px', fontSize: '2.15rem', fontWeight: 700, lineHeight: 1.2, letterSpacing: '-0.02em' }}>
            {isSignup ? 'Start busting bugs for free.' : 'Welcome back, bug buster.'}
          </p>
          <p style={{ margin: 0, color: '#CBD5E1', fontSize: '1rem', maxWidth: 380 }}>
            Save websites, track score trends over time, and export plain-language fix reports whenever you ship updates.
          </p>
        </div>

        <div style={{ position: 'relative', zIndex: 1, fontSize: '0.85rem', color: '#94A3B8' }}>
          Real-time HTTP, TLS, DNS &amp; DOM checks · Free 3 checks/day included
        </div>
      </aside>

      {/* Right form column */}
      <section className="auth-right">
        <div className="card auth-card">
          <div style={{ marginBottom: 20 }}>
            <h1 style={{ margin: '0 0 6px', fontSize: '1.5rem', fontWeight: 700 }}>
              {isSignup ? 'Start busting bugs for free.' : 'Welcome back, bug buster.'}
            </h1>
            <p style={{ margin: 0, color: 'var(--text-slate)', fontSize: '0.93rem' }}>
              {isSignup
                ? 'Create your BugBuster Lab account in seconds.'
                : 'Log in to view your saved sites and scan history.'}
            </p>
          </div>

          {formError && (
            <div
              role="alert"
              style={{
                marginBottom: 16,
                padding: '10px 14px',
                borderRadius: 12,
                background: 'var(--status-fail-bg)',
                color: 'var(--status-fail)',
                fontWeight: 600,
                fontSize: '0.9rem',
              }}
            >
              {formError}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate>
            {isSignup && (
              <div style={{ marginBottom: 16 }}>
                <label htmlFor="auth-name" className="field-label">
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  placeholder="Alex Rivera"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className={`input-field ${errors.name ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'auth-name-error' : undefined}
                />
                {errors.name && (
                  <p id="auth-name-error" className="field-error-text">
                    {errors.name}
                  </p>
                )}
              </div>
            )}

            <div style={{ marginBottom: 16 }}>
              <label htmlFor="auth-email" className="field-label">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={`input-field ${errors.email ? 'input-error' : ''}`}
                aria-invalid={Boolean(errors.email)}
                aria-describedby={errors.email ? 'auth-email-error' : undefined}
              />
              {errors.email && (
                <p id="auth-email-error" className="field-error-text">
                  {errors.email}
                </p>
              )}
            </div>

            <div style={{ marginBottom: 16 }}>
              <label htmlFor="auth-password" className="field-label">
                Password
              </label>
              <div className="password-wrap">
                <input
                  id="auth-password"
                  type={showPass ? 'text' : 'password'}
                  autoComplete={isSignup ? 'new-password' : 'current-password'}
                  placeholder={isSignup ? 'At least 8 characters' : 'Enter your password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className={`input-field ${errors.password ? 'input-error' : ''}`}
                  aria-invalid={Boolean(errors.password)}
                  aria-describedby={errors.password ? 'auth-password-error' : undefined}
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowPass((p) => !p)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                >
                  {showPass ? 'Hide' : 'Show'}
                </button>
              </div>
              {errors.password && (
                <p id="auth-password-error" className="field-error-text">
                  {errors.password}
                </p>
              )}
            </div>

            {isSignup && (
              <div style={{ marginBottom: 16 }}>
                <label htmlFor="auth-confirm" className="field-label">
                  Confirm password
                </label>
                <div className="password-wrap">
                  <input
                    id="auth-confirm"
                    type={showConfirm ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className={`input-field ${errors.confirmPassword ? 'input-error' : ''}`}
                    aria-invalid={Boolean(errors.confirmPassword)}
                    aria-describedby={errors.confirmPassword ? 'auth-confirm-error' : undefined}
                  />
                  <button
                    type="button"
                    className="password-toggle-btn"
                    onClick={() => setShowConfirm((p) => !p)}
                    aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                  >
                    {showConfirm ? 'Hide' : 'Show'}
                  </button>
                </div>
                {errors.confirmPassword && (
                  <p id="auth-confirm-error" className="field-error-text">
                    {errors.confirmPassword}
                  </p>
                )}
              </div>
            )}

            {!isSignup ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  marginBottom: 18,
                  fontSize: '0.88rem',
                }}
              >
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(e) => setRemember(e.target.checked)}
                    style={{ width: 16, height: 16, accentColor: 'var(--accent)' }}
                  />
                  <span>Remember me</span>
                </label>

                <Link
                  to="/forgot-password"
                  style={{
                    color: 'var(--accent)',
                    fontWeight: 600,
                  }}
                >
                  Forgot password?
                </Link>
              </div>
            ) : (
              <div style={{ marginBottom: 18 }}>
                <label
                  htmlFor="auth-terms"
                  style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: '0.88rem', cursor: 'pointer' }}
                >
                  <input
                    id="auth-terms"
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => setAcceptedTerms(e.target.checked)}
                    style={{ width: 16, height: 16, marginTop: 3, accentColor: 'var(--accent)' }}
                    aria-invalid={Boolean(errors.terms)}
                    aria-describedby={errors.terms ? 'auth-terms-error' : undefined}
                  />
                  <span>I agree to the BugBuster Lab Terms of Service and Privacy Policy.</span>
                </label>
                {errors.terms && (
                  <p id="auth-terms-error" className="field-error-text">
                    {errors.terms}
                  </p>
                )}
              </div>
            )}

            {forgotNotice && (
              <p
                role="status"
                style={{
                  margin: '0 0 14px',
                  padding: '10px 12px',
                  borderRadius: 10,
                  background: 'var(--accent-soft)',
                  fontSize: '0.85rem',
                }}
              >
                {forgotNotice}
              </p>
            )}

            <button type="submit" className="btn btn-primary" style={{ width: '100%' }} disabled={submitting}>
              {submitting
                ? isSignup
                  ? 'Creating account…'
                  : 'Logging in…'
                : isSignup
                  ? 'Create account'
                  : 'Log in'}
            </button>
          </form>

          <div className="divider-or">or</div>

          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: '100%' }}
            onClick={handleGoogleClick}
            disabled={googleLoading}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
              />
            </svg>
            <span>{googleLoading ? 'Redirecting to Google…' : 'Continue with Google'}</span>
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: '100%', marginTop: 10 }}
            disabled={githubLoading}
            onClick={async () => {
              setGoogleNotice('');
              setGithubSetupNeeded(false);
              setGithubLoading(true);
              try {
                await signInWithGitHub({ next: '/my-sites' });
              } catch (err) {
                setGoogleNotice(err.message || 'Could not start GitHub authentication.');
                if (err.code === 'GITHUB_NOT_CONFIGURED') {
                  setGithubSetupNeeded(true);
                }
                setGithubLoading(false);
              }
            }}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
            </svg>
            <span>
              {githubLoading
                ? 'Redirecting to GitHub…'
                : isSignup
                  ? 'Sign up with GitHub'
                  : 'Continue with GitHub'}
            </span>
          </button>

          {googleNotice && (
            <div
              role="alert"
              aria-live="polite"
              style={{
                marginTop: 12,
                padding: '12px 14px',
                borderRadius: 10,
                background: 'var(--status-sample-bg)',
                color: 'var(--status-sample)',
                fontSize: '0.85rem',
                fontWeight: 500,
                display: 'grid',
                gap: 8,
              }}
            >
              <div>{googleNotice}</div>
              {githubSetupNeeded && (
                <a
                  href={GITHUB_APP_REGISTER_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                  style={{ minHeight: 40, fontSize: '0.82rem', justifyContent: 'center' }}
                >
                  Create Pre-Filled GitHub OAuth App ↗
                </a>
              )}
            </div>
          )}

          <p style={{ margin: '20px 0 0', textAlign: 'center', fontSize: '0.92rem', color: 'var(--text-slate)' }}>
            {isSignup ? (
              <>
                Already have an account?{' '}
                <Link to="/login" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                  Log in
                </Link>
              </>
            ) : (
              <>
                New to BugBuster Lab?{' '}
                <Link to="/signup" style={{ color: 'var(--accent)', fontWeight: 600 }}>
                  Create an account
                </Link>
              </>
            )}
          </p>
        </div>
      </section>
    </div>
  );
}
