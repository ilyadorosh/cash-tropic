type Said = { id: string; role: string };

/**
 * The question and the answer a message belongs to, for asking again.
 * An answer looks back for its question, a question looks ahead for its answer.
 */
export function findExchange<M extends Said>(
  messages: M[],
  message: M,
): { question?: M; answer?: M } {
  const at = messages.findIndex((m) => m.id === message.id);
  if (at < 0) return {};

  if (message.role === "assistant") {
    const before = messages.slice(0, at).reverse();
    return {
      question: before.find((m) => m.role === "user"),
      answer: message,
    };
  }
  if (message.role === "user") {
    const after = messages.slice(at + 1);
    return {
      question: message,
      answer: after.find((m) => m.role === "assistant"),
    };
  }
  return {};
}
