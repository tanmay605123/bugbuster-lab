import React from 'react';

function isSafeHref(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (trimmed.startsWith('#') || trimmed.startsWith('/')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

function isSafeImageSrc(url) {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderInline(text, keyPrefix = 'in') {
  const tokens = [];
  let remaining = String(text || '');
  let idx = 0;

  // Match images ![alt](url), links [text](url), inline code `code`, bold **text**, italic *text*
  const pattern = /(!\[([^\]]*)\]\(([^)\s]+)\)|\[([^\]]+)\]\(([^)\s]+)\)|`([^`]+)`|\*\*([^*]+)\*\*|\*([^*]+)\*)/;

  while (remaining.length > 0) {
    const match = pattern.exec(remaining);
    if (!match) {
      tokens.push(remaining);
      break;
    }
    if (match.index > 0) {
      tokens.push(remaining.slice(0, match.index));
    }
    const key = `${keyPrefix}-${idx++}`;
    if (match[2] !== undefined && match[3] !== undefined) {
      const alt = match[2];
      const src = match[3];
      if (isSafeImageSrc(src)) {
        tokens.push(
          <img
            key={key}
            src={src}
            alt={alt}
            loading="lazy"
            style={{ display: 'inline-block', maxHeight: 36, verticalAlign: 'middle', borderRadius: 4 }}
          />
        );
      } else {
        tokens.push(`[Image: ${alt}]`);
      }
    } else if (match[4] !== undefined && match[5] !== undefined) {
      const label = match[4];
      const href = match[5];
      if (isSafeHref(href)) {
        tokens.push(
          <a key={key} href={href} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)', textDecoration: 'underline' }}>
            {label}
          </a>
        );
      } else {
        tokens.push(label);
      }
    } else if (match[6] !== undefined) {
      tokens.push(<code key={key}>{match[6]}</code>);
    } else if (match[7] !== undefined) {
      tokens.push(<strong key={key}>{match[7]}</strong>);
    } else if (match[8] !== undefined) {
      tokens.push(<em key={key}>{match[8]}</em>);
    }
    remaining = remaining.slice(match.index + match[0].length);
  }

  return tokens;
}

/**
 * Renders untrusted Markdown safely into React nodes without dangerouslySetInnerHTML.
 * Strips raw HTML tags and blocks javascript:/data: URLs.
 */
export default function SafeMarkdown({ content = '' }) {
  const lines = String(content || '').replace(/\r\n/g, '\n').split('\n');
  const elements = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code blocks
    if (/^```/.test(line.trim())) {
      const codeLines = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i += 1;
      }
      elements.push(
        <pre key={`pre-${i}`}>
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(?:---|\*\*\*|___)\s*$/.test(line.trim())) {
      elements.push(<hr key={`hr-${i}`} style={{ border: 0, borderTop: '1px solid var(--border)', margin: '14px 0' }} />);
      i += 1;
      continue;
    }

    // Headings
    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const Tag = `h${level}`;
      elements.push(<Tag key={`h-${i}`}>{renderInline(headingMatch[2], `h-${i}`)}</Tag>);
      i += 1;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].replace(/^\s*>\s?/, ''));
        i += 1;
      }
      elements.push(
        <blockquote key={`bq-${i}`}>
          {renderInline(quoteLines.join(' '), `bq-${i}`)}
        </blockquote>
      );
      continue;
    }

    // Unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*+]\s+/, ''));
        i += 1;
      }
      elements.push(
        <ul key={`ul-${i}`} style={{ paddingLeft: 20, margin: '8px 0' }}>
          {items.map((item, idx) => (
            <li key={idx} style={{ marginBottom: 4 }}>
              {renderInline(item, `li-${i}-${idx}`)}
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+\.\s+/, ''));
        i += 1;
      }
      elements.push(
        <ol key={`ol-${i}`} style={{ paddingLeft: 20, margin: '8px 0' }}>
          {items.map((item, idx) => (
            <li key={idx} style={{ marginBottom: 4 }}>
              {renderInline(item, `oli-${i}-${idx}`)}
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Markdown table
    if (line.includes('|') && i + 1 < lines.length && /^\s*\|?[\s:-]+\|/.test(lines[i + 1])) {
      const splitRow = (row) =>
        row
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = splitRow(line);
      i += 2; // skip separator
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
        rows.push(splitRow(lines[i]));
        i += 1;
      }
      elements.push(
        <table key={`tbl-${i}`}>
          <thead>
            <tr>
              {headers.map((h, idx) => (
                <th key={idx}>{renderInline(h, `th-${i}-${idx}`)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, rIdx) => (
              <tr key={rIdx}>
                {r.map((cell, cIdx) => (
                  <td key={cIdx}>{renderInline(cell, `td-${i}-${rIdx}-${cIdx}`)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
      continue;
    }

    if (!line.trim()) {
      i += 1;
      continue;
    }

    elements.push(
      <p key={`p-${i}`} style={{ margin: '8px 0' }}>
        {renderInline(line, `p-${i}`)}
      </p>
    );
    i += 1;
  }

  return <div className="markdown-preview">{elements}</div>;
}
