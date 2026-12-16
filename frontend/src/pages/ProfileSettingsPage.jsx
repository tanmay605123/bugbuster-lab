import { useState } from 'react';
import { Link } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useI18n } from '../context/I18nContext.jsx';
import { apiRequest } from '../utils/api.js';
import { APP_WEB_VERSION } from '../components/AppUpdateModal.jsx';
import { getPlatformName, hapticTap, isNativeApp, openExternalUrl } from '../utils/native.js';
import {
  clearCachedHistory,
  getCachedHistory,
  getHapticsEnabledSync,
  setHapticsEnabled,
} from '../utils/secureStorage.js';

/**
 * Mobile Profile & App Settings page (also accessible at /settings).
 */
export default function ProfileSettingsPage() {
  const { user, quota, isOnline, logout } = useAuth();
  const { themePref, setThemePreference } = useTheme();
  const { lang, setLang } = useI18n();
  const [hapticsOn, setHapticsOn] = useState(() => getHapticsEnabledSync());
  const [cachedCount, setCachedCount] = useState(() => getCachedHistory().length);
  const [statusMsg, setStatusMsg] = useState('');

  const platform = getPlatformName();
  const native = isNativeApp();

  async function handleThemeSelect(pref) {
    hapticTap('light');
    await setThemePreference(pref);
    setStatusMsg(`Appearance set to ${pref}.`);
  }

  async function handleToggleHaptics() {
    const next = !hapticsOn;
    setHapticsOn(next);
    await setHapticsEnabled(next);
    if (next) hapticTap('medium');
    setStatusMsg(`Haptic feedback ${next ? 'enabled' : 'disabled'}.`);
  }

  async function handleClearCache() {
    hapticTap('medium');
    await clearCachedHistory();
    setCachedCount(0);
    setStatusMsg('Offline report cache cleared.');
  }

  async function handleLogout() {
    hapticTap('medium');
    await logout();
    setStatusMsg('Signed out securely.');
  }

  async function handleDeleteAccount() {
    if (!window.confirm('Permanently delete your account, saved sites, GitHub reports, and audit logs? This cannot be undone.')) {
      return;
    }
    try {
      await apiRequest('/api/auth/account', { method: 'DELETE' });
      await logout();
      setStatusMsg('Your account and all stored data have been permanently deleted.');
    } catch (err) {
      setStatusMsg(err.message || 'Could not delete account.');
    }
  }

  return (
    <>
      <PageHead
        title="Profile & Settings — BugBuster Lab"
        description="Manage your BugBuster Lab account, daily check quota, theme, haptics, and offline storage."
        path="/profile"
        noindex
      />

      <div className="container section mobile-page-pad">
        <div style={{ marginBottom: 20 }}>
          <h1 style={{ fontSize: 'clamp(1.5rem, 3.6vw, 2.1rem)', marginBottom: 4 }}>
            Profile &amp; Settings
          </h1>
          <p className="muted" style={{ fontSize: '0.94rem' }}>
            Account, quota, appearance, and mobile app preferences.
          </p>
        </div>

        {statusMsg && (
          <div className="badge-soft" role="status" aria-live="polite" style={{ marginBottom: 16 }}>
            {statusMsg}
          </div>
        )}

        <div className="settings-stack">
          {/* Account Card */}
          <section className="card settings-card" aria-label="Account">
            {user ? (
              <div className="settings-account">
                <div className="settings-avatar" aria-hidden="true">
                  {(user.name || user.email || 'U').slice(0, 2).toUpperCase()}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <h2 style={{ fontSize: '1.1rem', marginBottom: 2 }}>{user.name || 'BugBuster User'}</h2>
                  <p className="muted" style={{ fontSize: '0.88rem', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {user.email}
                  </p>
                </div>
                <button type="button" className="btn btn-secondary" onClick={handleLogout}>
                  Sign out
                </button>
              </div>
            ) : (
              <div>
                <h2 style={{ fontSize: '1.12rem', marginBottom: 6 }}>Sign in to sync sites &amp; reports</h2>
                <p className="muted" style={{ fontSize: '0.92rem', marginBottom: 14 }}>
                  Save favorite domains, track score history, and sync your daily scan quota across devices.
                </p>
                <div className="dash-actions">
                  <Link to="/login" className="btn btn-primary" onClick={() => hapticTap('light')}>
                    Sign in
                  </Link>
                  <Link to="/signup" className="btn btn-secondary" onClick={() => hapticTap('light')}>
                    Create account
                  </Link>
                </div>
              </div>
            )}
          </section>

          {/* Daily Quota Card */}
          <section className="card settings-card" aria-label="Scan quota">
            <div className="settings-row">
              <div>
                <h2 style={{ fontSize: '1.05rem', marginBottom: 2 }}>Daily Scan Quota</h2>
                <p className="muted" style={{ fontSize: '0.88rem' }}>
                  {quota
                    ? `${quota.remainingToday ?? 3} of ${quota.dailyLimit ?? 3} checks remaining today (${quota.plan || 'free'} plan)`
                    : 'Free plan includes 3 website checks per day'}
                </p>
              </div>
              <Link to="/pricing" className="btn btn-secondary" onClick={() => hapticTap('light')}>
                Plans
              </Link>
            </div>
          </section>

          {user && (
            <section className="card settings-card" aria-label="Data deletion">
              <div className="settings-row">
                <div>
                  <h2 style={{ fontSize: '1.05rem', marginBottom: 2, color: 'var(--status-fail)' }}>Delete Account &amp; Data</h2>
                  <p className="muted" style={{ fontSize: '0.85rem', margin: 0 }}>
                    Permanently erase your user profile, saved sites, GitHub reports, and audit logs.
                  </p>
                </div>
                <button type="button" className="btn btn-secondary" onClick={handleDeleteAccount}>
                  Delete my data
                </button>
              </div>
            </section>
          )}

          {/* Appearance & Native Preferences */}
          <section className="card settings-card" aria-label="App preferences">
            <h2 style={{ fontSize: '1.05rem', marginBottom: 12 }}>Preferences</h2>

            <div className="settings-group">
              <div className="settings-label">
                <span>Appearance</span>
                <small className="muted">Follow system light/dark mode or override</small>
              </div>
              <div className="segmented-control" role="group" aria-label="Theme preference">
                {['system', 'light', 'dark'].map((pref) => (
                  <button
                    key={pref}
                    type="button"
                    className={`segmented-control__btn${themePref === pref ? ' is-active' : ''}`}
                    onClick={() => handleThemeSelect(pref)}
                    aria-pressed={themePref === pref}
                  >
                    {pref.charAt(0).toUpperCase() + pref.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <div className="settings-group" style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
              <div className="settings-label">
                <span>Language (UI)</span>
                <small className="muted">Switch interface between English and Hindi</small>
              </div>
              <div className="segmented-control" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }} role="group" aria-label="Language preference">
                <button
                  type="button"
                  className={`segmented-control__btn${lang === 'en' ? ' is-active' : ''}`}
                  onClick={() => setLang('en')}
                  aria-pressed={lang === 'en'}
                >
                  English
                </button>
                <button
                  type="button"
                  className={`segmented-control__btn${lang === 'hi' ? ' is-active' : ''}`}
                  onClick={() => setLang('hi')}
                  aria-pressed={lang === 'hi'}
                >
                  हिंदी (Hindi)
                </button>
              </div>
            </div>

            <div className="settings-row" style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
              <div>
                <div style={{ fontWeight: 600 }}>Haptic Feedback</div>
                <div className="muted" style={{ fontSize: '0.85rem' }}>
                  Subtle tactile taps on scan start and completion
                </div>
              </div>
              <button
                type="button"
                className={`btn ${hapticsOn ? 'btn-primary' : 'btn-secondary'}`}
                onClick={handleToggleHaptics}
                aria-pressed={hapticsOn}
              >
                {hapticsOn ? 'On' : 'Off'}
              </button>
            </div>

            <div className="settings-group" style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
              <div className="settings-label">
                <span>Language (UI)</span>
                <small className="muted">Switch interface between English and Hindi</small>
              </div>
              <div className="segmented-control" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }} role="group" aria-label="Language preference">
                <button
                  type="button"
                  className={`segmented-control__btn${lang === 'en' ? ' is-active' : ''}`}
                  onClick={() => setLang('en')}
                  aria-pressed={lang === 'en'}
                >
                  English
                </button>
                <button
                  type="button"
                  className={`segmented-control__btn${lang === 'hi' ? ' is-active' : ''}`}
                  onClick={() => setLang('hi')}
                  aria-pressed={lang === 'hi'}
                >
                  हिंदी (Hindi)
                </button>
              </div>
            </div>

            <div className="settings-row" style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--border)' }}>
              <div>
                <div style={{ fontWeight: 600 }}>Offline Cached Reports</div>
                <div className="muted" style={{ fontSize: '0.85rem' }}>
                  {cachedCount} {cachedCount === 1 ? 'report' : 'reports'} stored securely on device
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleClearCache}
                disabled={cachedCount === 0}
              >
                Clear
              </button>
            </div>
          </section>

          {user && (
            <section className="card settings-card" aria-label="Data deletion">
              <div className="settings-row">
                <div>
                  <h2 style={{ fontSize: '1.05rem', marginBottom: 2, color: 'var(--status-fail)' }}>Delete Account &amp; Data</h2>
                  <p className="muted" style={{ fontSize: '0.85rem', margin: 0 }}>
                    Permanently erase your user profile, saved sites, GitHub reports, and audit logs.
                  </p>
                </div>
                <button type="button" className="btn btn-secondary" onClick={handleDeleteAccount}>
                  Delete my data
                </button>
              </div>
            </section>
          )}

          {/* Quick Tools & Links */}
          <section className="card settings-card" aria-label="Tools and legal">
            <h2 style={{ fontSize: '1.05rem', marginBottom: 12 }}>Tools &amp; Resources</h2>
            <div className="settings-links">
              <Link to="/github/connect" className="settings-link-row" onClick={() => hapticTap('light')}>
                <span>GitHub OAuth &amp; Audit Log</span>
                <span aria-hidden="true">›</span>
              </Link>
              <Link to="/docs/api" className="settings-link-row" onClick={() => hapticTap('light')}>
                <span>Developer API, CLI &amp; GitHub Action</span>
                <span aria-hidden="true">›</span>
              </Link>
              <Link to="/privacy" className="settings-link-row" onClick={() => hapticTap('light')}>
                <span>Privacy Policy &amp; Terms</span>
                <span aria-hidden="true">›</span>
              </Link>
              <Link to="/compare" className="settings-link-row" onClick={() => hapticTap('light')}>
                <span>Compare Websites Side-by-Side</span>
                <span aria-hidden="true">›</span>
              </Link>
              <Link to="/history" className="settings-link-row" onClick={() => hapticTap('light')}>
                <span>Offline Scan History</span>
                <span aria-hidden="true">›</span>
              </Link>
              <button
                type="button"
                className="settings-link-row"
                onClick={() => openExternalUrl('https://bugbuster-lab.vercel.app')}
              >
                <span>Open BugBuster Lab Web App</span>
                <span aria-hidden="true">↗</span>
              </button>
            </div>
          </section>

          {user && (
            <section className="card settings-card" aria-label="Data deletion">
              <div className="settings-row">
                <div>
                  <h2 style={{ fontSize: '1.05rem', marginBottom: 2, color: 'var(--status-fail)' }}>Delete Account &amp; Data</h2>
                  <p className="muted" style={{ fontSize: '0.85rem', margin: 0 }}>
                    Permanently erase your user profile, saved sites, GitHub reports, and audit logs.
                  </p>
                </div>
                <button type="button" className="btn btn-secondary" onClick={handleDeleteAccount}>
                  Delete my data
                </button>
              </div>
            </section>
          )}

          <p className="muted" style={{ fontSize: '0.82rem', textAlign: 'center' }}>
            BugBuster Lab v{APP_WEB_VERSION} • {native ? `Native (${platform})` : 'Mobile Web'} • {isOnline ? 'Online' : 'Offline'}
          </p>
        </div>
      </div>
    </>
  );
}
