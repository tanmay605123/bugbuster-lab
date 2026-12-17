import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useTheme } from '../context/ThemeContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useI18n } from '../context/I18nContext.jsx';
import { apiRequest } from '../utils/api.js';

/**
 * Top navigation bar with BugBuster Lab branding, primary links,
 * EN/HI switch, notifications center, dark mode toggle, and Sign in / Dashboard actions.
 */
export default function Navbar() {
  const { theme, toggleTheme } = useTheme();
  const { user, quota, logout } = useAuth();
  const { lang, setLang, t } = useI18n();
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const menuBtnRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    apiRequest('/api/notifications')
      .then((d) => {
        setNotifications(d.notifications || []);
        setUnreadCount(d.unreadCount || 0);
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!menuOpen && !notifOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
        setNotifOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen, notifOpen]);

  const remaining = quota?.remainingToday ?? 3;
  const limit = quota?.dailyLimit ?? 3;
  const quotaStatusClass =
    remaining === 0 ? 'status-fail' : remaining === 1 ? 'status-warning' : 'status-pass';

  const handleLogout = () => {
    logout();
    setMenuOpen(false);
    navigate('/');
  };

  const markAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      setUnreadCount(0);
    } catch {
      // Ignore
    }
  };

  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <Link to="/" className="brand-logo" onClick={() => setMenuOpen(false)}>
          <span className="brand-mark" aria-hidden="true">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
              <path
                d="M12 3L19 7V12C19 16.5 16 20 12 21C8 20 5 16.5 5 12V7L12 3Z"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinejoin="round"
              />
              <path
                d="M9 12.2L11 14.2L15.2 10"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span>BugBuster Lab</span>
        </Link>

        <nav className="nav-links-desktop" aria-label="Main">
          <a href="/#tools" className="nav-link">{t('nav_tools')}</a>
          <NavLink to="/compare" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            {t('nav_compare')}
          </NavLink>
          <NavLink to="/leaderboard" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            Leaderboard
          </NavLink>
          <NavLink to="/docs/api" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            {t('nav_api')}
          </NavLink>
          <NavLink to="/pricing" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
            {t('nav_pricing')}
          </NavLink>
          {user && (
            <NavLink to="/my-sites" className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}>
              {t('nav_dashboard')}
            </NavLink>
          )}
        </nav>

        <div className="nav-actions" style={{ position: 'relative' }}>
          <Link
            to="/pricing"
            className={`status-badge ${quotaStatusClass} quota-nav-pill`}
            title={`Free plan: ${remaining} of ${limit} checks remaining today`}
            aria-label={`Free plan: ${remaining} of ${limit} checks left today`}
          >
            <span className="status-dot" aria-hidden="true" />
            <span>
              {remaining}/{limit} left
            </span>
          </Link>

          <button
            type="button"
            className="icon-btn"
            onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
            aria-label={lang === 'en' ? 'Switch UI language to Hindi' : 'Switch UI language to English'}
            title="Switch Language (EN / हिंदी)"
            style={{ fontSize: '0.78rem', fontWeight: 700 }}
          >
            {lang === 'en' ? 'EN' : 'हिं'}
          </button>

          {user && (
            <div style={{ position: 'relative' }}>
              <button
                type="button"
                className="icon-btn"
                onClick={() => setNotifOpen((p) => !p)}
                aria-label="Notifications center"
                aria-expanded={notifOpen}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                {unreadCount > 0 && (
                  <span style={{ position: 'absolute', top: 6, right: 6, width: 8, height: 8, borderRadius: 9999, background: '#EF4444' }} />
                )}
              </button>

              {notifOpen && (
                <div
                  className="card"
                  style={{
                    position: 'absolute',
                    right: 0,
                    top: 52,
                    width: 310,
                    maxHeight: 360,
                    overflowY: 'auto',
                    padding: 14,
                    zIndex: 60,
                    boxShadow: 'var(--shadow-hover)',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <strong style={{ fontSize: '0.92rem' }}>Notifications ({unreadCount})</strong>
                    <button type="button" className="btn-ghost" style={{ border: 0, cursor: 'pointer', fontSize: '0.78rem' }} onClick={markAllRead}>
                      Mark read
                    </button>
                  </div>
                  {notifications.length === 0 ? (
                    <p className="muted" style={{ fontSize: '0.84rem', margin: 0 }}>No notifications yet.</p>
                  ) : (
                    <div style={{ display: 'grid', gap: 8 }}>
                      {notifications.map((n) => (
                        <div key={n.id} style={{ padding: 10, borderRadius: 10, background: n.is_read ? 'var(--bg-subtle)' : 'var(--accent-soft)', fontSize: '0.82rem' }}>
                          <div style={{ fontWeight: 700 }}>{n.title}</div>
                          <div className="muted">{n.message}</div>
                          {n.link && (
                            <Link to={n.link} onClick={() => setNotifOpen(false)} style={{ color: 'var(--accent)', fontWeight: 600 }}>
                              Open →
                            </Link>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {theme === 'dark' ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="4" stroke="currentColor" strokeWidth="2" />
                <path
                  d="M12 2V4M12 20V22M4.93 4.93L6.34 6.34M17.66 17.66L19.07 19.07M2 12H4M20 12H22M4.93 19.07L6.34 17.66M17.66 6.34L19.07 4.93"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M21 12.79A9 9 0 1111.21 3 7 7 0 0021 12.79z"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </button>

          {user ? (
            <div className="nav-links-desktop" style={{ gap: 8 }}>
              <Link to="/my-sites" className="btn btn-secondary">
                {user.name?.split(' ')[0] || 'Account'}
              </Link>
              <button type="button" className="btn btn-ghost" onClick={handleLogout}>
                {t('nav_signout')}
              </button>
            </div>
          ) : (
            <Link to="/login" className="btn btn-primary">
              {t('nav_signin')}
            </Link>
          )}

          <button
            ref={menuBtnRef}
            type="button"
            className="icon-btn nav-mobile-toggle"
            aria-expanded={menuOpen}
            aria-controls="mobile-nav-drawer"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            onClick={() => setMenuOpen((prev) => !prev)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              {menuOpen ? (
                <path d="M6 6L18 18M6 18L18 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              ) : (
                <path d="M4 7H20M4 12H20M4 17H20" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              )}
            </svg>
          </button>
        </div>
      </div>

      {menuOpen && (
        <nav id="mobile-nav-drawer" className="nav-mobile-drawer" aria-label="Mobile navigation">
          <div style={{ padding: '4px 12px' }}>
            <span className={`status-badge ${quotaStatusClass}`}>
              <span className="status-dot" aria-hidden="true" />
              Free plan: {remaining} of {limit} checks left today
            </span>
          </div>
          <a href="/#tools" className="nav-link" onClick={() => setMenuOpen(false)}>{t('nav_tools')}</a>
          <Link to="/compare" className="nav-link" onClick={() => setMenuOpen(false)}>{t('nav_compare')}</Link>
          <Link to="/docs/api" className="nav-link" onClick={() => setMenuOpen(false)}>{t('nav_api')}</Link>
          <Link to="/pricing" className="nav-link" onClick={() => setMenuOpen(false)}>{t('nav_pricing')}</Link>
          {user ? (
            <>
              <Link to="/my-sites" className="nav-link" onClick={() => setMenuOpen(false)}>
                {t('nav_dashboard')}
              </Link>
              <button type="button" className="btn btn-secondary" onClick={handleLogout}>
                {t('nav_signout')}
              </button>
            </>
          ) : (
            <Link to="/signup" className="btn btn-secondary" onClick={() => setMenuOpen(false)}>
              Create free account
            </Link>
          )}
        </nav>
      )}
    </header>
  );
}
