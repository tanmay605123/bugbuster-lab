import { useState } from 'react';
import { copyTextNative, hapticTap } from '../../utils/native.js';

export default function CodeBlockWithCopy({
  code = '',
  label = 'Copy command',
  ariaLabel = 'Copy code block',
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    hapticTap('light');
    await copyTextNative(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <pre className="code-block" style={{ margin: 0, overflowX: 'auto', fontSize: '0.82rem' }}>
        {code}
      </pre>
      <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
        <button
          type="button"
          className="btn btn-secondary"
          style={{ minHeight: 44, fontSize: '0.84rem' }}
          aria-label={ariaLabel}
          onClick={handleCopy}
        >
          {copied ? '✓ Copied!' : label}
        </button>
      </div>
    </div>
  );
}
