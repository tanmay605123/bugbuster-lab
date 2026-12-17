const SEVERITY_META = {
  Critical: { cls: 'status-fail', icon: '⛔', label: 'Critical' },
  High: { cls: 'status-warning', icon: '▲', label: 'High' },
  Medium: { cls: 'status-sample', icon: '◆', label: 'Medium' },
  Low: { cls: 'status-pass', icon: '●', label: 'Low' },
};

export default function SeverityChip({ severity = 'High' }) {
  const meta = SEVERITY_META[severity] || SEVERITY_META.High;
  return (
    <span className={`status-badge ${meta.cls}`}>
      <span aria-hidden="true">{meta.icon}</span>
      <span>{meta.label}</span>
    </span>
  );
}
