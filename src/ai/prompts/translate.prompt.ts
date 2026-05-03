export function buildTranslateUserPrompt(input: {
  title: string;
  content: string;
  targetLanguage: string;
  sourceLanguage?: string;
}): string {
  const sourceClause = input.sourceLanguage
    ? `The source language is "${input.sourceLanguage}" (ISO 639-1 preferred). `
    : `Detect the source language. `;

  return [
    `You translate Knowledge Hub articles to natural, fluent prose.`,
    sourceClause.trim(),
    `Translate into "${input.targetLanguage}" (human-readable language name or ISO code is fine).`,
    ``,
    `Article title:`,
    input.title,
    ``,
    `Article body:`,
    input.content,
    ``,
    `Respond with ONLY a single JSON object, no markdown fences, matching shape:`,
    `{"translatedText":"<full translated body as one string>","detectedLanguage":"<ISO 639-1 source code>"}`,
    `Preserve meaning; keep paragraph breaks as \\n in translatedText.`,
  ].join('\n');
}
