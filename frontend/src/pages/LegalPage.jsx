import { Link } from 'react-router-dom';
import PageHead from '../components/PageHead.jsx';

export default function LegalPage({ type = 'privacy' }) {
  const isPrivacy = type === 'privacy';

  return (
    <div className="container section" style={{ maxWidth: 780 }}>
      <PageHead
        title={`${isPrivacy ? 'Privacy Policy' : 'Terms of Service'} — BugBuster Lab`}
        description={
          isPrivacy
            ? 'How BugBuster Lab handles scan reports, GitHub OAuth tokens, and user data deletion.'
            : 'Terms of Service and authorized scanning rules for BugBuster Lab.'
        }
        path={isPrivacy ? '/privacy' : '/terms'}
      />

      <div className="card" style={{ padding: 28 }}>
        <h1 style={{ margin: '0 0 12px', fontSize: '1.8rem' }}>
          {isPrivacy ? 'Privacy Policy' : 'Terms of Service'}
        </h1>

        {isPrivacy ? (
          <div style={{ display: 'grid', gap: 14, color: 'var(--text-slate)' }}>
            <p>
              <strong>Data Minimization:</strong> BugBuster Lab only collects the details required to run your website and GitHub Doctor audits and save your report history.
            </p>
            <p>
              <strong>No Secret Storage:</strong> When scanning GitHub repositories for leaked credentials, full secret values are NEVER stored or logged. Only masked previews (e.g. <code>AKIA****WXYZ</code>) are displayed in your report.
            </p>
            <p>
              <strong>GitHub OAuth Tokens:</strong> OAuth tokens are encrypted at rest with AES-256-GCM, transmitted over HTTPS with PKCE and state verification, never logged, and can be revoked anytime from <Link to="/github/connect" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>GitHub OAuth Settings</Link>.
            </p>
            <p>
              <strong>Right to Deletion:</strong> You can permanently delete your account, saved sites, GitHub reports, and audit logs from <Link to="/profile" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>Profile &amp; Settings</Link>.
            </p>
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 14, color: 'var(--text-slate)' }}>
            <p>
              <strong>Authorized Passive Scanning Only:</strong> You agree to use BugBuster Lab only on websites, domains, and GitHub repositories you own or have explicit permission to audit.
            </p>
            <p>
              <strong>Non-Intrusive Checks:</strong> BugBuster Lab performs passive HTTP, TLS, DNS, DOM, and GitHub API inspections. Exploitation, brute force, and destructive payloads are strictly prohibited.
            </p>
            <p>
              <strong>Pull Request Safety:</strong> One-click GitHub fixes only create Pull Requests on new branches with your explicit approval and never force-push or delete history.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
