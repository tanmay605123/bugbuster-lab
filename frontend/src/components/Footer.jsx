import { Link } from 'react-router-dom';

/**
 * Shared site footer with quick links and real-time scan overview.
 */
export default function Footer() {
  return (
    <footer className="footer no-print">
      <div className="container footer-grid">
        <div>
          <div className="brand-logo" style={{ marginBottom: 6 }}>
            <span className="brand-mark" aria-hidden="true" style={{ width: 28, height: 28 }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 3L19 7V12C19 16.5 16 20 12 21C8 20 5 16.5 5 12V7L12 3Z"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <path d="M9 12.2L11 14.2L15.2 10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </svg>
            </span>
            <span>BugBuster Lab</span>
          </div>
          <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-slate)' }}>
            Real-time speed, SEO, SSL/security, accessibility &amp; global traffic rank diagnostics with plain-language fixes.
          </p>
        </div>

        <div className="footer-links">
          <a href="/#tools">Tools</a>
          <Link to="/website-speed-test">Speed Test</Link>
          <Link to="/seo-checker">SEO Checker</Link>
          <Link to="/accessibility-checker-wcag">WCAG 2.2</Link>
          <Link to="/website-security-scanner">Security Scan</Link>
          <Link to="/github-profile-analyzer">GitHub Analyzer</Link>
          <Link to="/broken-link-checker">Broken Links</Link>
          <Link to="/blog">Blog</Link>
          <Link to="/compare">Compare</Link>
          <Link to="/docs">API &amp; Docs</Link>
          <Link to="/pricing">Pricing</Link>
          <Link to="/privacy">Privacy</Link>
          <Link to="/terms">Terms</Link>
          <Link to="/login">Log in</Link>
          <Link to="/signup">Sign up</Link>
        </div>
      </div>
    </footer>
  );
}
