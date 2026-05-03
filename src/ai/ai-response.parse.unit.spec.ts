import { describe, expect, it } from 'vitest';
import {
  parseAnalyzeJsonEnvelope,
  parseTranslateJsonEnvelope,
} from './ai-response.parse';

describe('parseTranslateJsonEnvelope', () => {
  it('parses fenced JSON', () => {
    expect(
      parseTranslateJsonEnvelope(
        '```json\n{"translatedText":"Hallo","detectedLanguage":"en"}\n```',
      ),
    ).toEqual({
      translatedText: 'Hallo',
      detectedLanguage: 'en',
    });
  });

  it('returns null when shape wrong', () => {
    expect(parseTranslateJsonEnvelope('{"detectedLanguage":"en"}')).toBeNull();
  });
});

describe('parseAnalyzeJsonEnvelope', () => {
  it('parses severity and suggestions', () => {
    const raw =
      '{"analysis":"Nice","suggestions":["A","B"],"severity":"warning"}';
    expect(parseAnalyzeJsonEnvelope(raw)).toEqual({
      analysis: 'Nice',
      suggestions: ['A', 'B'],
      severity: 'warning',
    });
  });

  it('filters non-string suggestion entries', () => {
    const raw =
      '{"analysis":"x","suggestions":["ok",123,false],"severity":"info"}';
    expect(parseAnalyzeJsonEnvelope(raw)?.suggestions).toEqual(['ok']);
  });

  it('requires analysis and severity', () => {
    expect(
      parseAnalyzeJsonEnvelope('{"suggestions":[],"severity":"info"}'),
    ).toBeNull();
  });
});
