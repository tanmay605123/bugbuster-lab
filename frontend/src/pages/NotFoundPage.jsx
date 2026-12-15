import { Link } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';

/**
 * Custom 404 Page with noindex directive.
 */
export default function NotFoundPage() {
  return (
    <div className="container section" style={{ maxWidth: 560, textAlign: 'center' }}>
      <PageHead
        title="Page Not Found (404) — BugBuster Lab"
        description="The requested BugBuster Lab page could not be found."
        path="/404"
        noindex
      />
      <div className="card" style={{ padding: 32 }}>
        <span className="status-badge status-warning" style={{ marginBottom: 14 }}>
          <span className="status-dot" aria-hidden="true" />
          404 · Not found
        </span>
        <h1 style={{ margin: '0 0 10px', fontSize: '1.75rem' }}>We couldn’t find that page</h1>
        <p style={{ margin: '0 0 22px', color: 'var(--text-slate)' }}>
          The link may be outdated or mistyped. Run a new real-time website scan from our home page.
        </p>
        <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 10 }}>
          <Link to="/" className="btn btn-primary">
            Go to scanner
          </Link>
          <Link to="/compare" className="btn btn-secondary">
            Compare sites
          </Link>
        </div>
      </div>
    </div>
  );
}
