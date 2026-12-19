import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { optionalAuth } from '../middleware/auth.js';
import { stripSecretsFromText } from '../github/secretScanner.js';

const router = express.Router();

const CHAT_SYSTEM_PROMPT =
  'You are BugBuster AI, a friendly web and GitHub expert. Explain in simple language first, then give exact copy-paste code. Be accurate, never invent scan data, and say when you are unsure.';

const GEMINI_CHAT_MODELS = ['gemini-3.8-flash', 'gemini-3.5-flash-lite', 'gemini-flash-latest'];

export const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many BugBuster AI requests from this IP (max 20/min). Please wait a moment and try again.',
  },
});

const chatSchema = z.object({
  message: z
    .string({ required_error: 'Please enter a message.' })
    .trim()
    .min(1, 'Message cannot be empty.')
    .max(2000, 'Message is too long (max 2000 characters).'),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string().trim().max(2000),
      })
    )
    .max(10)
    .optional()
    .default([]),
  mode: z.enum(['beginner', 'expert']).optional().default('beginner'),
  language: z.enum(['en', 'hi']).optional().default('en'),
  stream: z.boolean().optional().default(true),
  reportContext: z.any().optional().nullable(),
});

export function isGeminiKeyConfigured() {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(key && !key.includes('replace_with') && !key.includes('your_key_here') && !key.includes('•'));
}

/**
 * Sanitizes report context before sending to Gemini: truncates and strips any accidental tokens.
 */
export function buildSafeReportContext(raw) {
  if (!raw || typeof raw !== 'object') return null;

  if (raw.mode === 'github' || raw.username) {
    const safeIssues = (Array.isArray(raw.checks) ? raw.checks : [])
      .filter((c) => c.status === 'ERROR' || c.status === 'WARNING')
      .slice(0, 12)
      .map((c, idx) => ({
        index: idx + 1,
        title: stripSecretsFromText(String(c.title || '')).slice(0, 140),
        severity: c.severity,
        category: c.category,
        howToFix: stripSecretsFromText(String(c.howToFix || '')).slice(0, 220),
      }));

    return {
      auditMode: 'github',
      username: String(raw.username || '').slice(0, 60),
      overallScore: Number(raw.overallScore ?? 0),
      grade: raw.grade,
      developerLevel: raw.developerLevel,
      subScores: raw.subScores || {},
      topLanguages: (raw.languageBreakdown || []).slice(0, 5),
      topRepos: (raw.repos || []).slice(0, 5).map((r) => ({
        name: r.name,
        score: r.score,
        readmeScore: r.readmeScore,
        hasCi: Boolean(r.hasCi),
        hasTests: Boolean(r.hasTests),
        license: r.license || 'Missing',
      })),
      issues: safeIssues,
    };
  }

  const safeIssues = (Array.isArray(raw.issues) ? raw.issues : [])
    .filter((i) => i.status === 'fail' || i.status === 'warning')
    .slice(0, 15)
    .map((i, idx) => ({
      index: idx + 1,
      id: i.id,
      category: i.category,
      status: i.status,
      impact: i.impact,
      title: stripSecretsFromText(String(i.title || '')).slice(0, 140),
      howToFix: stripSecretsFromText(String(i.howToFix || '')).slice(0, 220),
    }));

  return {
    auditMode: 'website',
    domain: String(raw.domain || '').slice(0, 160),
    finalUrl: String(raw.finalUrl || '').slice(0, 200),
    overallScore: Number(raw.overallScore ?? 0),
    categoryScores: raw.categoryScores || {},
    performance: raw.metrics?.performance || null,
    seo: {
      titleLength: raw.metrics?.seo?.titleLength,
      metaDescriptionPresent: raw.metrics?.seo?.metaDescriptionPresent,
      h1Count: raw.metrics?.seo?.h1Count,
      crawledPagesCount: raw.metrics?.seo?.crawledPagesCount,
      brokenLinksCount: raw.metrics?.seo?.brokenLinksCount,
    },
    techStack: raw.metrics?.frontend?.techStack || null,
    issues: safeIssues,
  };
}

function buildConversationPrompt({ message, history, mode, language, reportContext }) {
  const modeLine =
    mode === 'expert'
      ? 'Response style: EXPERT MODE — include concise technical specifics, exact headers, HTTP/TLS details, and production-ready code.'
      : 'Response style: BEGINNER MODE — start with super simple everyday language anyone can understand, then show clean copy-paste code.';

  const langLine =
    language === 'hi' || /hindi|हिंदी/i.test(message)
      ? 'Respond in clear natural Hindi (Devanagari / simple Hindi technical explanations) with English code snippets.'
      : 'Respond in English unless the user explicitly asks for another language.';

  const safeCtx = buildSafeReportContext(reportContext);
  const ctxBlock = safeCtx
    ? `\n<scan_context>\n${JSON.stringify(safeCtx)}\n</scan_context>\nRefer only to exact metrics/issues present inside <scan_context>. Never invent scores or files.`
    : '\nNo scan report is currently open. Answer web performance, SEO, security, WCAG 2.2 accessibility, and GitHub profile best practices clearly.';

  const histText = history.length
    ? `\nRecent conversation:\n${history
        .map((h) => `${h.role === 'user' ? 'User' : 'BugBuster AI'}: ${stripSecretsFromText(h.content)}`)
        .join('\n')}\n`
    : '';

  return {
    systemInstruction: `${CHAT_SYSTEM_PROMPT}\n${modeLine}\n${langLine}`,
    userInput: `${ctxBlock}${histText}\nUser question: ${stripSecretsFromText(message)}`,
  };
}

router.get('/status', (_req, res) => {
  res.json({
    configured: isGeminiKeyConfigured(),
    model: GEMINI_CHAT_MODELS[0],
  });
});

router.post('/', chatLimiter, optionalAuth, async (req, res) => {
  const parsed = chatSchema.safeParse(req.body || {});
  if (!parsed.success) {
    return res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid chat input.' });
  }

  if (!isGeminiKeyConfigured()) {
    return res.status(503).json({
      configured: false,
      error:
        'BugBuster AI is not configured yet (missing GEMINI_API_KEY on the server). Add GEMINI_API_KEY in Vercel Environment Variables to enable live AI replies.',
    });
  }

  const { message, history, mode, language, stream, reportContext } = parsed.data;
  const { systemInstruction, userInput } = buildConversationPrompt({
    message,
    history,
    mode,
    language,
    reportContext,
  });

  const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY.trim() });

  if (!stream) {
    let lastError = null;
    for (const modelName of GEMINI_CHAT_MODELS) {
      try {
        const interaction = await client.interactions.create({
          model: modelName,
          system_instruction: systemInstruction,
          input: userInput,
          store: false,
        });
        return res.json({
          reply: interaction.output_text || 'I could not generate a reply right now.',
          model: modelName,
        });
      } catch (err) {
        lastError = err;
      }
    }
    const status = lastError?.status === 429 ? 429 : 502;
    return res.status(status).json({
      error:
        status === 429
          ? 'BugBuster AI reached its Gemini API quota limit. Please try again shortly.'
          : 'BugBuster AI could not reach Gemini right now. Please try again.',
    });
  }

  // Server-Sent Events streaming mode
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  let streamed = false;
  let lastError = null;

  for (const modelName of GEMINI_CHAT_MODELS) {
    try {
      const eventStream = await client.interactions.create({
        model: modelName,
        system_instruction: systemInstruction,
        input: userInput,
        store: false,
        stream: true,
      });

      res.write(`data: ${JSON.stringify({ meta: { model: modelName } })}\n\n`);
      for await (const event of eventStream) {
        if (event.event_type === 'step.delta' && event.delta?.type === 'text' && event.delta.text) {
          streamed = true;
          res.write(`data: ${JSON.stringify({ delta: event.delta.text })}\n\n`);
        }
      }
      res.write('data: [DONE]\n\n');
      res.end();
      return;
    } catch (err) {
      lastError = err;
      if (streamed) break;
    }
  }

  const friendlyErr =
    lastError?.status === 429
      ? 'BugBuster AI hit a temporary Gemini quota limit. Please try again in a minute.'
      : 'BugBuster AI could not complete the reply right now. Check your GEMINI_API_KEY configuration and try again.';
  res.write(`data: ${JSON.stringify({ error: friendlyErr })}\n\n`);
  res.write('data: [DONE]\n\n');
  res.end();
});

export default router;
