import { useEffect, useRef, useState } from 'react';
import { useI18n } from '../context/I18nContext.jsx';
import { useScanExperience } from '../context/ScanExperienceContext.jsx';
import { buildApiUrl } from '../utils/api.js';
import { getAuthTokenSync, getClientIdSync } from '../utils/secureStorage.js';
import { copyTextNative, hapticTap } from '../utils/native.js';

const QUICK_CHIPS = [
  'Explain my score',
  'Fix top 3 issues',
  'Make my GitHub README professional',
  'Explain in Hindi',
];

function parseMessageSegments(text) {
  const parts = [];
  const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
  let lastIndex = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', content: text.slice(lastIndex, match.index) });
    }
    parts.push({ type: 'code', lang: match[1] || 'code', content: match[2].trimEnd() });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push({ type: 'text', content: text.slice(lastIndex) });
  }
  return parts;
}

function renderRichText(text) {
  return text.split('\n').map((line, i) => {
    const clean = line.trim();
    if (!clean) return <br key={i} />;
    if (clean.startsWith('### ')) {
      return (
        <div key={i} style={{ fontWeight: 700, marginTop: 8, marginBottom: 2, fontSize: '0.94rem' }}>
          {clean.slice(4)}
        </div>
      );
    }
    if (clean.startsWith('## ')) {
      return (
        <div key={i} style={{ fontWeight: 800, marginTop: 10, marginBottom: 4, fontSize: '0.98rem' }}>
          {clean.slice(3)}
        </div>
      );
    }
    // Render inline `code` and **bold** safely without HTML injection
    const tokens = line.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
    return (
      <div key={i} style={{ marginBottom: 4, lineHeight: 1.5 }}>
        {tokens.map((tok, idx) => {
          if (tok.startsWith('`') && tok.endsWith('`') && tok.length > 2) {
            return (
              <code
                key={idx}
                style={{
                  padding: '1px 5px',
                  borderRadius: 5,
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border)',
                  fontSize: '0.84em',
                }}
              >
                {tok.slice(1, -1)}
              </code>
            );
          }
          if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
            return <strong key={idx}>{tok.slice(2, -2)}</strong>;
          }
          return <span key={idx}>{tok}</span>;
        })}
      </div>
    );
  });
}

function ChatMessageBubble({ msg }) {
  const [copiedIdx, setCopiedIdx] = useState(-1);
  const isUser = msg.role === 'user';
  const segments = parseMessageSegments(msg.content || '');

  const copyCode = async (idx, code) => {
    hapticTap('light');
    await copyTextNative(code);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(-1), 1600);
  };

  return (
    <div
      style={{
        alignSelf: isUser ? 'flex-end' : 'flex-start',
        maxWidth: '92%',
        padding: '10px 14px',
        borderRadius: isUser ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
        background: isUser ? 'var(--accent)' : 'var(--bg-subtle)',
        color: isUser ? '#FFFFFF' : 'var(--text-primary)',
        border: isUser ? 'none' : '1px solid var(--border)',
        fontSize: '0.89rem',
      }}
    >
      {segments.map((seg, idx) =>
        seg.type === 'code' ? (
          <div key={idx} style={{ margin: '8px 0', borderRadius: 10, overflow: 'hidden', border: '1px solid var(--border)' }}>
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: '4px 10px',
                background: 'var(--bg-card)',
                color: 'var(--text-slate)',
                fontSize: '0.75rem',
                fontWeight: 700,
              }}
            >
              <span>{seg.lang}</span>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 32, padding: '2px 10px', fontSize: '0.74rem' }}
                onClick={() => copyCode(idx, seg.content)}
              >
                {copiedIdx === idx ? '✓ Copied' : 'Copy'}
              </button>
            </div>
            <pre
              className="code-block"
              style={{
                margin: 0,
                borderRadius: 0,
                border: 0,
                fontSize: '0.8rem',
                maxHeight: 240,
                overflow: 'auto',
              }}
            >
              {seg.content}
            </pre>
          </div>
        ) : (
          <div key={idx}>{isUser ? seg.content : renderRichText(seg.content)}</div>
        )
      )}
    </div>
  );
}

export default function BugBusterChat() {
  const { lang } = useI18n();
  const { experienceMode, setExperienceMode, activeReportContext } = useScanExperience();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Hi! I am **BugBuster AI**. Ask me anything about website speed, Core Web Vitals, SEO, security headers, or fixing your GitHub profile — in English or Hindi.',
    },
  ]);
  const [streaming, setStreaming] = useState(false);
  const listEndRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    if (open) {
      listEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [open, messages.length]);

  useEffect(() => {
    if (!open) return undefined;
    const onEsc = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [open]);

  const sendMessage = async (textOverride) => {
    const query = String(textOverride ?? input).trim();
    if (!query || streaming) return;

    hapticTap('light');
    if (!textOverride) setInput('');

    const userMsg = { id: `u-${Date.now()}`, role: 'user', content: query };
    const assistantId = `a-${Date.now()}`;
    const historyPayload = messages
      .filter((m) => m.id !== 'welcome')
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg, { id: assistantId, role: 'assistant', content: '' }]);
    setStreaming(true);

    try {
      const headers = {
        'Content-Type': 'application/json',
        'X-Client-Id': getClientIdSync(),
      };
      const tok = getAuthTokenSync();
      if (tok) headers.Authorization = `Bearer ${tok}`;

      const res = await fetch(buildApiUrl('/api/chat'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          message: query,
          history: historyPayload,
          mode: experienceMode,
          language: lang === 'hi' ? 'hi' : 'en',
          stream: true,
          reportContext: activeReportContext || null,
        }),
      });

      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId
              ? {
                  ...m,
                  content:
                    errPayload.error ||
                    'BugBuster AI could not reply right now. Please try again in a moment.',
                }
              : m
          )
        );
        return;
      }

      const contentType = res.headers.get('content-type') || '';
      if (contentType.includes('application/json') || !res.body) {
        const json = await res.json().catch(() => ({}));
        setMessages((prev) =>
          prev.map((m) =>
            m.id === assistantId ? { ...m, content: json.reply || json.error || 'No response.' } : m
          )
        );
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let assembled = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() || '';

        for (const evt of events) {
          for (const line of evt.split('\n')) {
            if (!line.startsWith('data: ')) continue;
            const payloadStr = line.slice(6).trim();
            if (payloadStr === '[DONE]') continue;
            try {
              const parsed = JSON.parse(payloadStr);
              if (parsed.delta) {
                assembled += parsed.delta;
                setMessages((prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, content: assembled } : m))
                );
              } else if (parsed.error) {
                assembled = parsed.error;
                setMessages((prev) =>
                  prev.map((m) => (m.id === assistantId ? { ...m, content: assembled } : m))
                );
              }
            } catch {
              // ignore malformed SSE fragment
            }
          }
        }
      }
    } catch {
      setMessages((prev) =>
        prev.map((m) =>
          m.id === assistantId
            ? { ...m, content: 'Network issue connecting to BugBuster AI. Please check your connection and try again.' }
            : m
        )
      );
    } finally {
      setStreaming(false);
    }
  };

  const contextLabel = activeReportContext
    ? activeReportContext.username
      ? `@${activeReportContext.username} (${activeReportContext.overallScore}/100)`
      : `${activeReportContext.domain} (${activeReportContext.overallScore}/100)`
    : null;

  return (
    <div className="no-print">
      {/* Floating Chat Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((p) => !p)}
        aria-label={open ? 'Close BugBuster AI chat' : 'Open BugBuster AI chat assistant'}
        aria-expanded={open}
        style={{
          position: 'fixed',
          right: 18,
          bottom: 78,
          zIndex: 75,
          minWidth: 56,
          height: 56,
          borderRadius: 9999,
          border: '1px solid rgba(255,255,255,0.22)',
          background: 'linear-gradient(135deg, #4F46E5, #0EA5E9)',
          color: '#FFFFFF',
          boxShadow: '0 10px 28px rgba(79, 70, 229, 0.42)',
          cursor: 'pointer',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          padding: '0 18px',
          fontWeight: 700,
          fontSize: '0.9rem',
        }}
      >
        <span aria-hidden="true" style={{ fontSize: '1.15rem' }}>
          {open ? '✕' : '✦'}
        </span>
        <span>{open ? 'Close AI' : 'BugBuster AI'}</span>
      </button>

      {/* Expandable Mobile-Friendly Chat Drawer */}
      {open && (
        <section
          role="dialog"
          aria-label="BugBuster AI Assistant"
          className="card"
          style={{
            position: 'fixed',
            right: 14,
            left: 'auto',
            bottom: 144,
            width: 'min(420px, calc(100vw - 28px))',
            height: 'min(560px, calc(100vh - 170px))',
            zIndex: 76,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            boxShadow: '0 24px 48px rgba(15, 23, 42, 0.35)',
          }}
        >
          {/* Drawer Header */}
          <div
            style={{
              padding: '12px 14px',
              borderBottom: '1px solid var(--border)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              background: 'var(--bg-subtle)',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontWeight: 800, fontSize: '0.98rem', display: 'flex', alignItems: 'center', gap: 6 }}>
                <span>✦ BugBuster AI</span>
                <span className="pill-tag" style={{ fontSize: '0.7rem' }}>
                  {experienceMode === 'expert' ? 'Expert' : 'Beginner'}
                </span>
              </div>
              {contextLabel && (
                <div style={{ fontSize: '0.75rem', color: 'var(--status-pass)', fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  Context: {contextLabel}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 36, padding: '4px 10px', fontSize: '0.76rem' }}
                onClick={() => setExperienceMode(experienceMode === 'beginner' ? 'expert' : 'beginner')}
              >
                {experienceMode === 'beginner' ? 'Expert mode' : 'Beginner mode'}
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ minHeight: 36, padding: '4px 10px', fontSize: '0.76rem' }}
                onClick={() => setMessages((prev) => prev.slice(0, 1))}
              >
                Clear
              </button>
            </div>
          </div>

          {/* Messages List */}
          <div
            aria-live="polite"
            style={{
              flex: 1,
              overflowY: 'auto',
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            {messages.map((msg) => (
              <ChatMessageBubble key={msg.id} msg={msg} />
            ))}
            {streaming && messages[messages.length - 1]?.content === '' && (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-slate)', paddingLeft: 4 }}>
                BugBuster AI is thinking…
              </div>
            )}
            <div ref={listEndRef} />
          </div>

          {/* Quick-Action Chips */}
          <div
            style={{
              padding: '8px 12px',
              borderTop: '1px solid var(--border)',
              display: 'flex',
              gap: 6,
              overflowX: 'auto',
              background: 'var(--bg-subtle)',
            }}
          >
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                type="button"
                className="try-chip"
                style={{ whiteSpace: 'nowrap', flexShrink: 0, minHeight: 34 }}
                disabled={streaming}
                onClick={() => sendMessage(chip)}
              >
                {chip}
              </button>
            ))}
          </div>

          {/* Input Form */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            style={{
              padding: 10,
              borderTop: '1px solid var(--border)',
              display: 'flex',
              gap: 8,
            }}
          >
            <input
              ref={inputRef}
              type="text"
              className="input-field"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask why LCP is slow or how to fix issue #1…"
              aria-label="Ask BugBuster AI"
              maxLength={2000}
              style={{ flex: 1, minHeight: 44 }}
            />
            <button
              type="submit"
              className="btn btn-primary"
              disabled={streaming || !input.trim()}
              style={{ minHeight: 44, padding: '0 16px' }}
            >
              {streaming ? '…' : 'Send'}
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
