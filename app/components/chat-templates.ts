/** Where the cursor lands: you replace this part and send. */
export const BLANK = "…";

export const TEMPLATES = [
  {
    icon: "📖",
    name: "Explain a word",
    text: `What does "${BLANK}" really mean? Start with one plain sentence, then where the word comes from, one everyday example, and what people often confuse it with.`,
  },
  {
    icon: "🪜",
    name: "Teach me something",
    text: `Teach me ${BLANK} in small steps. Ask me one question after each step and wait for my answer before you go on.`,
  },
  {
    icon: "🪞",
    name: "See their side",
    text: `Help me understand the other person. This happened: ${BLANK} What might they have felt and needed, and what could I say that is honest and kind?`,
  },
  {
    icon: "✉️",
    name: "Write a message",
    text: `Write a short, warm message to ${BLANK}. It should sound like me, not like a company. Give me two versions.`,
  },
  {
    icon: "🎲",
    name: "Invent a game",
    text: `Invent a tiny game about ${BLANK}. One rule that is easy to learn, one twist that keeps it interesting, and why it would make someone smile.`,
  },
  {
    icon: "🔧",
    name: "Fix my code",
    text: `Find the actual cause of this bug, explain it in two sentences, then show the smallest fix:\n\n${BLANK}`,
  },
];
