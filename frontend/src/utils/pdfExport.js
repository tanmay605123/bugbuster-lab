/**
 * Opens a clean, self-contained printable report window so users can save as PDF
 * from any Results, Full Report, or My Sites page without external dependencies.
 */
export function exportReportPdf(report, { whiteLabelBrand = '' } = {}) {
  if (!report) return;
  const brandTitle = whiteLabelBrand.trim() || 'BugBuster Lab';

  const esc = (str) =>
    String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const scores = report.categoryScores || {};
  const issuesHtml = (report.issues || [])
    .map(
      (issue) => `
      <div style="border:1px solid #E2E8F0;border-radius:12px;padding:14px;margin-bottom:10px;page-break-inside:avoid;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
          <strong>${esc(issue.title)}</strong>
          <span style="font-size:12px;font-weight:700;text-transform:uppercase;">${esc(issue.status)} · ${esc(issue.category)}</span>
        </div>
        <p style="margin:8px 0 6px;color:#475569;font-size:13px;">${esc(issue.explanation)}</p>
        <p style="margin:0;background:#EEF2FF;padding:10px;border-radius:8px;font-size:13px;">
          <strong>How to fix:</strong> ${esc(issue.howToFix)}
        </p>
      </div>`
    )
    .join('');

  const html = `<!doctype html>
  <html>
    <head>
      <meta charset="utf-8" />
      <title>${esc(brandTitle)} Report — ${esc(report.domain)}</title>
      <style>
        body { font-family: Inter, -apple-system, sans-serif; color: #0F172A; margin: 32px; line-height: 1.5; }
        .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin: 20px 0; }
        .card { border: 1px solid #E2E8F0; border-radius: 12px; padding: 12px; }
      </style>
    </head>
    <body>
      <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #E2E8F0;padding-bottom:16px;">
        <div>
          <div style="color:#4F46E5;font-weight:700;font-size:14px;">${esc(brandTitle)}</div>
          <h1 style="margin:4px 0 0;font-size:24px;">Website Report: ${esc(report.domain)}</h1>
          <div style="color:#475569;font-size:13px;">Live real-time audit · Tested ${esc(new Date(report.testedAt || Date.now()).toLocaleString())}</div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:36px;font-weight:700;color:#4F46E5;">${esc(report.overallScore)}/100</div>
          <div style="font-size:12px;color:#475569;">Overall Score</div>
        </div>
      </div>

      <div class="grid">
        <div class="card"><div>Performance</div><strong style="font-size:22px;">${esc(scores.performance)}</strong></div>
        <div class="card"><div>SEO</div><strong style="font-size:22px;">${esc(scores.seo)}</strong></div>
        <div class="card"><div>Security</div><strong style="font-size:22px;">${esc(scores.security)}</strong></div>
        <div class="card"><div>Accessibility</div><strong style="font-size:22px;">${esc(scores.accessibility)}</strong></div>
      </div>

      <h2 style="margin-top:24px;">All Checks & How to Fix</h2>
      ${issuesHtml}
    </body>
  </html>`;

  const win = window.open('', '_blank', 'width=900,height=720');
  if (!win) {
    window.print();
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  setTimeout(() => {
    win.print();
  }, 250);
}
