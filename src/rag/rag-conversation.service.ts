import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

export type RagConversationTurn = {
  role: 'user' | 'assistant';
  text: string;
};

@Injectable()
export class RagConversationService {
  private readonly buckets = new Map<string, RagConversationTurn[]>();

  constructor(private readonly config: ConfigService) {}

  private maxMessages(): number {
    const n = Number(
      this.config.get<string>('RAG_CONVERSATION_MAX_MESSAGES') ?? '20',
    );
    return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 20;
  }

  getTurns(conversationId: string): RagConversationTurn[] {
    return [...(this.buckets.get(conversationId) ?? [])];
  }

  append(conversationId: string, role: 'user' | 'assistant', text: string) {
    const list = this.buckets.get(conversationId) ?? [];
    list.push({ role, text });
    const max = this.maxMessages();
    while (list.length > max) {
      list.shift();
    }
    this.buckets.set(conversationId, list);
  }
}
