import type { ChatMessage } from "../types";

export interface ChatRegenerationContext {
  question: string;
  previousAnswer: string;
  targetIndex: number;
  userIndex: number;
  historyMessages: ChatMessage[];
  voiceOnly?: boolean;
  dialect?: ChatMessage["dialect"];
  dialectName?: string;
}

export function resolveChatRegeneration(
  messages: ChatMessage[],
  targetMessageId: string
): ChatRegenerationContext | null {
  const targetIndex = messages.findIndex(
    (message) =>
      message.id === targetMessageId && message.role === "assistant"
  );
  if (targetIndex < 0) return null;
  for (let index = targetIndex - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message.role === "user") {
      return {
        question:
          message.voiceTranscript || message.content,
        previousAnswer: messages[targetIndex].content,
        targetIndex,
        userIndex: index,
        historyMessages: messages.slice(0, index),
        voiceOnly: message.voiceOnly,
        dialect: message.dialect,
        dialectName: message.dialectName
      };
    }
  }
  return null;
}
