import { Component } from 'react';

/**
 * Top-level React Error Boundary so unexpected render errors display
 * a clean recovery screen instead of a blank page.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      message: error?.message || 'An unexpected UI error occurred.',
    };
  }

  componentDidCatch(error) {
    console.error('BugBuster Lab UI boundary caught error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="container section" style={{ maxWidth: 560, textAlign: 'center' }}>
          <div className="card" style={{ padding: 28 }}>
            <span className="status-badge status-fail" style={{ marginBottom: 12 }}>
              <span className="status-dot" aria-hidden="true" />
              Something went wrong
            </span>
            <h1 style={{ margin: '0 0 8px', fontSize: '1.4rem' }}>We hit a temporary error</h1>
            <p style={{ margin: '0 0 20px', color: 'var(--text-slate)' }}>{this.state.message}</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                window.location.href = '/';
              }}
            >
              Return to home
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
