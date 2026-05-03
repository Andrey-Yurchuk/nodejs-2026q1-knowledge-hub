import { stripPotentialMarkdownFence } from '../gemini-text.util';

const MAX_TRANSLATED_CHARS = 500_000;
const MAX_LANGUAGE_TAG_LEN = 32;
const MAX_ANALYSIS_CHARS = 120_000;
const MAX_SUGGESTION_CHARS = 1_024;
const MAX_SUGGESTIONS = 24;

const LANGUAGE_TAG = /^[^\s]{1,32}$/;

export type AnalyzeShape = {
  analysis: string;
  suggestions: string[];
  severity: 'info' | 'warning' | 'error';
};

export type TranslateShape = {
  translatedText: string;
  detectedLanguage: string;
};

export function schemaValidateTranslate(value: unknown): TranslateShape | null {
  if (value === null || typeof value !== 'object') {
    return null;
  }
  const o = value as Record<string, unknown>;
  const tt = o.translatedText;
  const dl = o.detectedLanguage;
  if (typeof tt !== 'string' || typeof dl !== 'string') {
    return null;
  }
  const translatedText = tt.trim().slice(0, MAX_TRANSLATED_CHARS);
  const detectedLanguage = dl.trim().slice(0, MAX_LANGUAGE_TAG_LEN);
  if (
    !translatedText ||
    !detectedLanguage ||
    !LANGUAGE_TAG.test(detectedLanguage)
  ) {
    return null;
  }
  return { translatedText, detectedLanguage };
}

export function schemaValidateAnalyze(value: unknown): AnalyzeShape | null {
  if (value === null || typeof value !== 'object') {
    return null;
  }
  const o = value as Record<string, unknown>;

  const sev = o.severity;
  if (sev !== 'info' && sev !== 'warning' && sev !== 'error') {
    return null;
  }

  const rawAnalysis = o.analysis;
  if (typeof rawAnalysis !== 'string' || !rawAnalysis.trim()) {
    return null;
  }

  let suggestions: string[] = [];
  if (Array.isArray(o.suggestions)) {
    suggestions = o.suggestions
      .filter((s): s is string => typeof s === 'string')
      .map((s) => s.trim().slice(0, MAX_SUGGESTION_CHARS).replace(/\s+/g, ' '))
      .filter(Boolean)
      .slice(0, MAX_SUGGESTIONS);
  }

  const analysis = rawAnalysis.trim().slice(0, MAX_ANALYSIS_CHARS);
  return { analysis, suggestions, severity: sev };
}

export function parseTranslateJsonEnvelope(raw: string): TranslateShape | null {
  try {
    const inner = stripPotentialMarkdownFence(raw);
    const parsed: unknown = JSON.parse(inner);
    return schemaValidateTranslate(parsed);
  } catch {
    return null;
  }
}

export function parseAnalyzeJsonEnvelope(raw: string): AnalyzeShape | null {
  try {
    const inner = stripPotentialMarkdownFence(raw);
    const parsed: unknown = JSON.parse(inner);
    return schemaValidateAnalyze(parsed);
  } catch {
    return null;
  }
}

export function coerceSummarizePlainText(raw: string): string {
  const t = raw
    .trim()
    .replace(/\u0000/g, '')
    .slice(0, 250_000);
  return t || '(empty summary)';
}
