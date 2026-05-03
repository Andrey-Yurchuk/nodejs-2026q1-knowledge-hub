import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

type ConversationTurn = { role: 'user' | 'model'; text: string };

type SessionBucket = {
  turns: ConversationTurn[];
  expiresAtMs: number;
};

const TTL_MS = 30 * 60 * 1000;
const MAX_EXCHANGES = 10;

@Injectable()
export class AiConversationService {
  private readonly store = new Map<string, SessionBucket>();

  touch(expiresBucket: SessionBucket): void {
    expiresBucket.expiresAtMs = Date.now() + TTL_MS;
  }

  createSession(): string {
    const id = randomUUID();
    const now = Date.now();
    this.store.set(id, { turns: [], expiresAtMs: now + TTL_MS });
    return id;
  }

  getActive(sessionId: string): SessionBucket | null {
    this.pruneStale();
    const s = this.store.get(sessionId);
    if (!s) {
      return null;
    }
    if (Date.now() >= s.expiresAtMs) {
      this.store.delete(sessionId);
      return null;
    }
    this.touch(s);
    return s;
  }

  resolveSession(sessionId?: string): { id: string; bucket: SessionBucket } {
    this.pruneStale();
    if (sessionId) {
      const bucket = this.getActive(sessionId);
      if (bucket) {
        return { id: sessionId, bucket };
      }
    }
    const id = this.createSession();
    const bucket = this.store.get(id)!;
    return { id, bucket };
  }

  appendUser(bucket: SessionBucket, text: string): void {
    bucket.turns.push({ role: 'user', text: text.trim() });
    this.trimToMax(bucket);
    this.touch(bucket);
  }

  appendModel(bucket: SessionBucket, text: string): void {
    bucket.turns.push({ role: 'model', text: text.trim().slice(0, 96_384) });
    this.trimToMax(bucket);
    this.touch(bucket);
  }

  toGeminiContents(
    bucket: SessionBucket,
  ): Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> {
    const turns = [...bucket.turns];
    while (turns.length > 0 && turns[0].role !== 'user') {
      turns.shift();
    }
    return turns.map((t) => ({
      role: t.role,
      parts: [{ text: t.text }],
    }));
  }

  private trimToMax(bucket: SessionBucket): void {
    const maxTurns = MAX_EXCHANGES * 2;
    if (bucket.turns.length <= maxTurns) {
      return;
    }
    const drop = bucket.turns.length - maxTurns;
    bucket.turns.splice(0, drop);
  }

  private pruneStale(): void {
    const now = Date.now();
    for (const [id, bucket] of this.store) {
      if (bucket.expiresAtMs <= now) {
        this.store.delete(id);
      }
    }
  }
}
