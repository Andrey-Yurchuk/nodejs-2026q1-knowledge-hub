export function buildSummarizeUserPrompt(input: {
  title: string;
  content: string;
  maxLength: 'short' | 'medium' | 'detailed';
}): string {
  const lengthHint = {
    short: 'Roughly 1–3 short sentences.',
    medium: 'Roughly one short paragraph (about 80–160 words).',
    detailed:
      'Multiple paragraphs covering main ideas and conclusions (still concise).',
  }[input.maxLength];

  return [
    `You are an assistant summarizing Knowledge Hub articles.`,
    ``,
    `Article title: ${input.title}`,
    ``,
    `Article body:`,
    input.content,
    ``,
    `Task: Produce a factual summary only. ${lengthHint}`,
    `Respond with plain text — no headings, bullets, markdown, or JSON.`,
  ].join('\n');
}
