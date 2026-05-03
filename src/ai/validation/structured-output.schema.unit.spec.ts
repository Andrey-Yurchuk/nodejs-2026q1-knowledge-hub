import { describe, expect, it } from 'vitest';
import {
  coerceSummarizePlainText,
  schemaValidateAnalyze,
  schemaValidateTranslate,
} from './structured-output.schema';

describe('schemaValidateTranslate', () => {
  it('accepts valid object', () => {
    expect(
      schemaValidateTranslate({
        translatedText: '  hi  ',
        detectedLanguage: 'de',
      }),
    ).toEqual({ translatedText: 'hi', detectedLanguage: 'de' });
  });

  it('rejects empty strings', () => {
    expect(
      schemaValidateTranslate({ translatedText: '', detectedLanguage: 'en' }),
    ).toBeNull();
  });

  it('rejects non-object', () => {
    expect(schemaValidateTranslate(null)).toBeNull();
    expect(schemaValidateTranslate('x')).toBeNull();
  });
});

describe('schemaValidateAnalyze', () => {
  it('accepts known severity', () => {
    expect(
      schemaValidateAnalyze({
        analysis: 'ok',
        suggestions: ['a'],
        severity: 'warning',
      }),
    ).toEqual({
      analysis: 'ok',
      suggestions: ['a'],
      severity: 'warning',
    });
  });

  it('rejects invalid severity', () => {
    expect(
      schemaValidateAnalyze({
        analysis: 'x',
        suggestions: [],
        severity: 'critical',
      }),
    ).toBeNull();
  });

  it('trims suggestions', () => {
    const r = schemaValidateAnalyze({
      analysis: 'x',
      suggestions: ['  a  ', 1, 'b'],
      severity: 'info',
    });
    expect(r?.suggestions).toEqual(['a', 'b']);
  });
});

describe('coerceSummarizePlainText', () => {
  it('returns placeholder for blank', () => {
    expect(coerceSummarizePlainText('   \n')).toBe('(empty summary)');
  });

  it('trims', () => {
    expect(coerceSummarizePlainText('  hello  ')).toBe('hello');
  });
});
