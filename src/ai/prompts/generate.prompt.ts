export function buildGenerateUserPrompt(freePrompt: string): string {
  return [
    `You generate helpful replies for authenticated Knowledge Hub users.`,
    ``,
    `User request:`,
    freePrompt,
    ``,
    `Answer clearly and accurately. Prefer plain prose unless markdown would help.`,
  ].join('\n');
}
