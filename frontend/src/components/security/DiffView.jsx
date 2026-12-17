export default function DiffView({ removed = '', added = '', filePath = '' }) {
  return (
    <div
      style={{
        borderRadius: 12,
        overflow: 'hidden',
        border: '1px solid var(--border)',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
        fontSize: '0.82rem',
      }}
    >
      {filePath && (
        <div style={{ padding: '6px 12px', background: 'var(--bg-subtle)', fontWeight: 700, borderBottom: '1px solid var(--border)' }}>
          {filePath}
        </div>
      )}
      {removed && (
        <div style={{ padding: '8px 12px', background: 'var(--status-fail-bg)', color: 'var(--status-fail)', whiteSpace: 'pre-wrap' }}>
          - {removed}
        </div>
      )}
      {added && (
        <div style={{ padding: '8px 12px', background: 'var(--status-pass-bg)', color: 'var(--status-pass)', whiteSpace: 'pre-wrap' }}>
          + {added.split('\n').join('\n+ ')}
        </div>
      )}
    </div>
  );
}
