import express from 'express';
import { z } from 'zod';
import { GoogleGenAI } from '@google/genai';
import { optionalAuth } from '../middleware/auth.js';
import { getStore } from '../store/index.js';
import { normalizeAndValidateDomain } from '../utils/domain.js';
import { fetchWithTimeout } from '../utils/fetcher.js';

const router = express.Router();

const geminiRequestSchema = z.object({
  domain: z.string().trim().max(255).optional(),
  shareToken: z.string().trim().max(64).optional(),
  focusPrompt: z.string().trim().max(600).optional(),
  report: z.any().optional(),
});

function isGeminiConfigured() {
  const key = (process.env.GEMINI_API_KEY || '').trim();
  return Boolean(key && !key.includes('replace_with') && !key.includes('•'));
}

function extractJsonFromText(rawText) {
  const trimmed = (rawText || '').trim();
  if (!trimmed) return null;

  // Strip markdown ```json ... ``` fences if present
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function fetchSnippetSafe(domain) {
  try {
    const res = await fetchWithTimeout(`https://${domain}/`, { redirect: 'follow' }, 3000);
    if (!res.ok) return '';
    const html = await res.text();
    return html.slice(0, 4500);
  } catch {
    return '';
  }
}

const GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];

/**
 * GET /api/frontend-code/status
 * Reports whether GEMINI_API_KEY is configured on the backend.
 */
router.get('/status', (_req, res) => {
  res.json({
    configured: isGeminiConfigured(),
    model: GEMINI_MODELS[0],
  });
});

/**
 * POST /api/frontend-code
 * Uses Google Gemini (@google/genai Interactions API, gemini-3.8-flash)
 * to diagnose frontend issues from a live scan and generate production-ready
 * interactive frontend fix code for the developer.
 */
router.post('/', optionalAuth, async (req, res) => {
  try {
    if (!isGeminiConfigured()) {
      return res.status(503).json({
        configured: false,
        error:
          'Google Gemini is not configured yet (missing GEMINI_API_KEY on the server). Add GEMINI_API_KEY in Vercel Environment Variables and backend/.env to generate frontend code.',
      });
    }

    const parsedBody = geminiRequestSchema.safeParse(req.body || {});
    if (!parsedBody.success) {
      return res.status(400).json({ error: 'Invalid request parameters.' });
    }

    const { domain: rawDomain, shareToken, focusPrompt = '', report: inlineReport } =
      parsedBody.data;
    const domainCheck = normalizeAndValidateDomain(rawDomain || inlineReport?.domain || '');
    if (!domainCheck.valid) {
      return res.status(400).json({ error: domainCheck.error });
    }

    let report = inlineReport || null;
    if (!report && shareToken) {
      const store = await getStore();
      report = await store.getReportByIdOrToken(String(shareToken));
    }

    const frontendMetrics = report?.metrics?.frontend || {};
    const relevantIssues = (report?.issues || []).filter(
      (i) =>
        ['frontend', 'accessibility', 'performance'].includes(i.category) &&
        (i.status === 'fail' || i.status === 'warning')
    );

    const htmlSnippet = await fetchSnippetSafe(domainCheck.domain);

    const client = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY.trim() });

    const systemInstruction = `You are a senior frontend engineer auditing ${domainCheck.domain}.
Return ONLY valid JSON (no prose outside JSON) matching this exact structure:
{
  "workingProperly": boolean,
  "developerVerdict": "1-2 sentence plain-language assessment of whether the frontend is working properly and what changes the developer needs to make.",
  "requiredChanges": [
    { "title": "short change title", "why": "plain-language reason", "priority": "High" | "Medium" | "Low" }
  ],
  "codeFiles": [
    {
      "filename": "e.g. index.html or FrontendFixes.jsx or styles.css",
      "language": "html" | "jsx" | "css" | "javascript",
      "description": "What this code fixes and makes interactive",
      "code": "Complete, clean, copy-ready production code"
    }
  ]
}
Requirements for the generated code:
- Fix every detected frontend, accessibility, responsive viewport, broken asset, button type, target="_blank" rel="noopener noreferrer", and interactive state issue.
- Make UI controls interactive, responsive (390px mobile + desktop), accessible (visible labels, aria attributes, keyboard focus), and production-ready.`;

    const promptPayload = {
      domain: domainCheck.domain,
      frameworkDetected: frontendMetrics.frameworkDetected || 'Unknown',
      frontendScore: report?.categoryScores?.frontend ?? null,
      frontendMetrics,
      detectedIssues: relevantIssues.map((i) => ({
        category: i.category,
        status: i.status,
        title: i.title,
        explanation: i.explanation,
        howToFix: i.howToFix,
      })),
      developerRequest:
        String(focusPrompt || '').trim() ||
        'Audit the frontend and provide clean, interactive, responsive fix code for all detected issues.',
      liveHtmlSnippet: htmlSnippet,
    };

    let interaction = null;
    let usedModel = GEMINI_MODELS[0];
    let lastError = null;

    for (const modelName of GEMINI_MODELS) {
      try {
        interaction = await client.interactions.create(
          {
            model: modelName,
            system_instruction: systemInstruction,
            input: JSON.stringify(promptPayload),
            store: false,
          },
          { timeout: 10000 }
        );
        usedModel = modelName;
        break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!interaction) {
      throw lastError || new Error('Gemini model did not respond.');
    }

    const rawOutput = interaction.output_text || '';
    const parsed = extractJsonFromText(rawOutput);

    if (!parsed || !Array.isArray(parsed.codeFiles)) {
      return res.json({
        configured: true,
        model: usedModel,
        domain: domainCheck.domain,
        workingProperly: Boolean(frontendMetrics.workingProperly),
        developerVerdict:
          rawOutput.slice(0, 600) ||
          'Gemini analyzed your frontend and provided code recommendations below.',
        requiredChanges: relevantIssues.slice(0, 5).map((i) => ({
          title: i.title,
          why: i.howToFix,
          priority: i.impact || 'Medium',
        })),
        codeFiles: [
          {
            filename: 'frontend-recommendations.txt',
            language: 'html',
            description: 'Generated Gemini response',
            code: rawOutput,
          },
        ],
      });
    }

    return res.json({
      configured: true,
      model: usedModel,
      domain: domainCheck.domain,
      workingProperly: Boolean(parsed.workingProperly),
      developerVerdict: parsed.developerVerdict || '',
      requiredChanges: Array.isArray(parsed.requiredChanges) ? parsed.requiredChanges : [],
      codeFiles: parsed.codeFiles,
    });
  } catch (err) {
    console.error('Gemini frontend code error:', err);
    return res.status(502).json({
      configured: isGeminiConfigured(),
      error: err?.message || 'Google Gemini could not generate frontend code right now. Please try again.',
    });
  }
});

export default router;
