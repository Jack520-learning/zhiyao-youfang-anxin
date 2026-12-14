export function resolveInitialChatView(input: {
  query?: string | null;
  messageCount: number;
  hasMedicineContext: boolean;
}): "home" | "conversation" {
  return input.query ||
    input.messageCount > 0 ||
    input.hasMedicineContext
    ? "conversation"
    : "home";
}
