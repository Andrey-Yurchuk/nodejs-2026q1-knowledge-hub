export function stripPotentialMarkdownFence(raw: string): string {
  const s = raw.trim();
  const fenceMatch = /^```(?:json)?\s*\n?([\s\S]*?)\n?```\s*$/i.exec(s);
  if (fenceMatch) {
    return fenceMatch[1].trim();
  }
  return s;
}
