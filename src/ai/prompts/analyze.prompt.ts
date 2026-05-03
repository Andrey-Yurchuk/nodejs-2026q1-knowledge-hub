export function buildAnalyzeUserPrompt(input: {
  title: string;
  content: string;
  task: 'review' | 'bugs' | 'optimize' | 'explain';
}): string {
  const tasks: Record<typeof input.task, string> = {
    review: 'General editorial-style review for clarity and reader value.',
    bugs: 'Treat the text like technical/documentation content; list likely mistakes, contradictions, or unclear spots.',
    optimize: 'Suggest concrete optimizations for structure, wording, or flow.',
    explain:
      'Explain the content to an intelligent reader unfamiliar with jargon (explain core ideas plainly).',
  };

  const taskPhrase = tasks[input.task];

  return [
    `You analyze Knowledge Hub articles. Task type: "${input.task}" — ${taskPhrase}`,
    ``,
    `Article title:`,
    input.title,
    ``,
    `Article body:`,
    input.content,
    ``,
    `Respond with ONLY a JSON object (no markdown, no prose outside JSON) with:`,
    `"analysis": string — main takeaway for the chosen task.`,
    `"suggestions": string[] — 0–8 short actionable bullets (empty array allowed).`,
    `"severity": exactly one of "info" | "warning" | "error" — urgency of findings (use "info" when nothing alarming).`,
  ].join('\n');
}
