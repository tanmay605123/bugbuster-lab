/**
 * Renders ONLY a masked credential preview (e.g., "sk-ab****9xz1").
 * Never renders, copies, or stores any unmasked secret value.
 */
export default function MaskedSecretBox({
  maskedPreview = '****',
  filePath = '',
  lineNumber = null,
}) {
  return (
    <div
      style={{
        display: 'grid',
        gap: 6,
        padding: '10px 14px',
        borderRadius: 12,
        background: 'var(--bg-subtle)',
        border: '1px solid var(--border)',
      }}
    >
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <code
          data-testid="masked-secret-preview"
          style={{
            fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
            fontWeight: 700,
            fontSize: '0.96rem',
            letterSpacing: '0.03em',
            color: 'var(--status-fail)',
          }}
        >
          {maskedPreview || '****'}
        </code>
        {filePath && (
          <span style={{ fontSize: '0.82rem', color: 'var(--text-slate)' }}>
            {filePath}
            {lineNumber ? `:${lineNumber}` : ''}
          </span>
        )}
      </div>
      <div style={{ fontSize: '0.76rem', color: 'var(--text-slate)' }}>
        Full value is never stored, logged, or shown.
      </div>
    </div>
  );
}
