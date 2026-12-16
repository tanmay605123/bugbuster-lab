function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function downloadFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportGitHubReportJson(report) {
  if (!report) return;
  downloadFile(
    `github-doctor-${report.username}.json`,
    JSON.stringify(report, null, 2),
    'application/json'
  );
}

export function exportGitHubReportMarkdown(report) {
  if (!report) return;
  const sub = report.subScores || {};
  const lines = [
    `# GitHub Doctor Audit — @${report.username}`,
    ``,
    `- **Overall Score:** ${report.overallScore}/100 (Grade **${report.grade}** · ${report.developerLevel})`,
    `- **Scan Level:** ${report.scanLevel === 'deep' ? 'Deep Scan (OAuth)' : 'Quick Scan (Public)'}`,
    `- **Audited:** ${new Date(report.testedAt || Date.now()).toLocaleString()}`,
    ``,
    `## Sub-Scores`,
    `- Profile: ${sub.profile ?? 0}/100`,
    `- Repositories: ${sub.repositories ?? 0}/100`,
    `- Documentation: ${sub.documentation ?? 0}/100`,
    `- Security: ${sub.security ?? 0}/100`,
    `- Activity: ${sub.activity ?? 0}/100`,
    `- Professional Brand: ${sub.brand ?? 0}/100`,
    ``,
    `## Top Quick Wins`,
    ...(report.topQuickWins || []).map(
      (q, i) => `${i + 1}. **${q.title}** (+${q.estimatedPoints} pts · ${q.effort} effort) — ${q.howToFix}`
    ),
    ``,
    `## All Findings`,
    ...(report.checks || []).map(
      (c) => `- **[${c.status} · ${c.severity}]** ${c.title}\n  - ${c.explanation}\n  - *How to fix:* ${c.howToFix}`
    ),
  ];

  downloadFile(`github-doctor-${report.username}.md`, lines.join('\n'), 'text/markdown');
}

export function exportGitHubReportPdf(report, { whiteLabelBrand = '' } = {}) {
  if (!report) return;
  const brand = whiteLabelBrand.trim() || 'BugBuster Lab · GitHub Doctor';
  const sub = report.subScores || {};

  const checksHtml = (report.checks || [])
    .map(
      (c) => `
      <div style="border:1px solid #E2E8F0;border-radius:12px;padding:14px;margin-bottom:10px;page-break-inside:avoid;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <strong>${esc(c.title)}</strong>
          <span style="font-size:12px;font-weight:700;">${esc(c.status)} · ${esc(c.severity)}</span>
        </div>
        <p style="margin:6px 0;color:#475569;font-size:13px;">${esc(c.explanation)}</p>
        <p style="margin:0;background:#EEF2FF;padding:9px;border-radius:8px;font-size:13px;">
          <strong>How to fix:</strong> ${esc(c.howToFix)}
        </p>
      </div>`
    )
    .join('');

  const html = `<!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />
      <title>${esc(brand)} — @${esc(report.username)}</title>
      <style>
        body { font-family: Inter, -apple-system, sans-serif; color: #0F172A; margin: 32px; line-height: 1.5; }
        .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 18px 0; }
        .card { border: 1px solid #E2E8F0; border-radius: 10px; padding: 10px; }
      </style>
    </head>
    <body>
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #E2E8F0;padding-bottom:14px;">
        <div>
          <div style="color:#4F46E5;font-weight:700;font-size:14px;">${esc(brand)}</div>
          <h1 style="margin:4px 0 0;font-size:24px;">GitHub Audit: @${esc(report.username)}</h1>
          <div style="color:#475569;font-size:13px;">${esc(report.developerLevel)} · Grade ${esc(report.grade)} · ${esc(new Date(report.testedAt || Date.now()).toLocaleString())}</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:36px;font-weight:700;color:#4F46E5;">${esc(report.overallScore)}/100</div>
          <div style="font-size:12px;color:#475569;">GitHub Score</div>
        </div>
      </div>

      <p style="margin:14px 0;font-size:14px;color:#334155;">${esc(report.plainSummary)}</p>

      <div class="grid">
        <div class="card"><div>Profile</div><strong>${esc(sub.profile)}/100</strong></div>
        <div class="card"><div>Repositories</div><strong>${esc(sub.repositories)}/100</strong></div>
        <div class="card"><div>Documentation</div><strong>${esc(sub.documentation)}/100</strong></div>
        <div class="card"><div>Security</div><strong>${esc(sub.security)}/100</strong></div>
        <div class="card"><div>Activity</div><strong>${esc(sub.activity)}/100</strong></div>
        <div class="card"><div>Professional Brand</div><strong>${esc(sub.brand)}/100</strong></div>
      </div>

      <h2>Audit Checks & Recommendations</h2>
      ${checksHtml}
    </body>
  </html>`;

  const win = window.open('', '_blank', 'width=920,height=740');
  if (!win) {
    window.print();
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 250);
}
