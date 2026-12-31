/**
 * Guesses the next word from sentences it has seen: a few that come with it,
 * and your own, which count much more. It is a table that counts, no network,
 * and nothing leaves the device.
 */
export interface Guess {
  word: string;
  /** 0 to 1, against the best one. */
  p: number;
  icon?: string;
}
const START = "^";
const SPLIT = /[\p{L}\p{N}][\p{L}\p{N}'’\-]*|[.?!,]/gu;
const MARK = /^[.?!,]$/;
const STOP = /[.?!]$/;
export const split = (text: string) => text.match(SPLIT) ?? [];

export function createWords(icons: Record<string, string> = {}) {
  /** What came after one word, and after two, and how often. */
  const after = new Map<string, Map<string, number>>();
  /** How a word is written most of the time. */
  const looks = new Map<string, Map<string, number>>();
  const add = <K>(m: Map<K, number>, k: K, n: number) =>
    m.set(k, (m.get(k) ?? 0) + n);
  const count = (from: string, to: string, n: number) => {
    let m = after.get(from);
    if (!m) after.set(from, (m = new Map()));
    add(m, to, n);
  };
  const write = (key: string) => {
    const m = looks.get(key);
    if (!m) return key;
    let [best, most] = [key, 0];
    m.forEach((n, look) => n > most && ([best, most] = [look, n]));
    return best;
  };
  const context = (words: string[]) => {
    const keys: string[] = [];
    for (let i = words.length - 1; i >= 0 && keys.length < 2; i--) {
      if (STOP.test(words[i])) break;
      keys.unshift(words[i].toLowerCase());
    }
    return keys.length < 2 ? [START, ...keys].slice(-2) : keys;
  };

  return {
    learn(text: string, n = 1) {
      const words = split(text);
      words.forEach((word, i) => {
        const key = word.toLowerCase();
        const seen = context(words.slice(0, i));
        // The first letter of a sentence says nothing about the word.
        const first = seen[seen.length - 1] === START;
        let look = looks.get(key);
        if (!look) looks.set(key, (look = new Map()));
        add(look, first ? word.toLowerCase() : word, first ? n * 0.4 : n);
        count("", key, n);
        count(seen[seen.length - 1], key, n);
        if (seen.length > 1) count(seen.join(" "), key, n * 4);
      });
    },
    /** What could come next, or how the word you are typing goes on. */
    next(text: string, most = 9): Guess[] {
      const words = split(text);
      const open = /[\p{L}\p{N}'’\-]$/u.test(text) ? words.pop()! : "";
      const start = open.toLowerCase();
      const seen = context(words);
      const sum = new Map<string, number>();
      const take = (from: string, weight: number) =>
        after.get(from)?.forEach((n, key) => {
          if (start ? key.startsWith(start) && key !== start : true)
            add(sum, key, n * weight);
        });
      take(seen.join(" "), 1);
      take(seen[seen.length - 1], 0.5);
      // Only if nothing better comes to mind, or to finish a word.
      if (start || sum.size < 3) take("", 0.01);
      const best = Array.from(sum)
        .filter(([key]) => !(start && MARK.test(key)))
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, most);
      const top = best[0]?.[1] ?? 1;
      const first = seen[seen.length - 1] === START && seen.length < 3;
      return best.map(([key, n]) => {
        const word = write(key);
        return {
          word: first ? word[0].toUpperCase() + word.slice(1) : word,
          p: n / top,
          icon: icons[key],
        };
      });
    },
  };
}
export type Words = ReturnType<typeof createWords>;

/** The text with this word in it, whether it was begun already or not. */
export function put(text: string, word: string) {
  if (MARK.test(word)) return `${text.trimEnd()}${word} `;
  const begun = text.match(/[\p{L}\p{N}'’\-]+$/u)?.[0] ?? "";
  const cut =
    begun && word.toLowerCase().startsWith(begun.toLowerCase())
      ? text.slice(0, -begun.length)
      : text;
  return `${cut && !/\s$/.test(cut) ? `${cut} ` : cut}${word} `;
}
/** And without its last word. */
export const pop = (text: string) =>
  text
    .trimEnd()
    .replace(/(^|\s*)([^\s.?!,]+|[.?!,])$/u, "")
    .trimEnd() + (text.trimEnd().match(/\s\S+$|\S[.?!,]$/u) ? " " : "");

/** For the first weeks in a new country. */
export const GERMAN = `Guten Morgen!
Guten Tag!
Guten Abend!
Hallo, wie geht es Ihnen?
Hallo, wie geht es dir?
Mir geht es gut, danke.
Ich heiße Alex.
Wie heißen Sie?
Wie heißt du?
Woher kommen Sie?
Woher kommst du?
Ich komme aus der Stadt.
Ich wohne hier.
Ich wohne in Nürnberg.
Ich wohne neben dem Hotel.
Ich arbeite im Hotel.
Ich arbeite heute.
Ich lerne Deutsch.
Ich verstehe das nicht.
Ich verstehe Sie gut.
Können Sie das bitte wiederholen?
Können Sie bitte langsam sprechen?
Können Sie mir helfen?
Kannst du mir helfen?
Kannst du mir das zeigen?
Ich brauche Hilfe.
Ich brauche ein Zimmer.
Ich möchte einen Kaffee.
Ich möchte ein Brötchen, bitte.
Ich möchte in die Stadt gehen.
Ich möchte hier etwas bauen.
Ich suche den Bahnhof.
Ich suche das Hotel.
Ich suche eine Wohnung.
Ich suche Freunde.
Ich habe Hunger.
Ich habe Zeit.
Ich habe eine Frage.
Wo ist der Bahnhof?
Wo ist das Hotel?
Wo ist die Burg?
Wo ist der Fluss?
Wo finde ich das Museum?
Was ist das?
Was machen Sie hier?
Was machst du heute?
Was kostet das?
Wie komme ich zum Bahnhof?
Wie komme ich zur Burg?
Wie spät ist es?
Wann fährt der Zug?
Wann kommt die U-Bahn?
Wohnen Sie hier?
Wollen wir einen Kaffee trinken?
Haben Sie Zeit?
Hast du Zeit?
Das ist schön.
Das ist sehr gut.
Das ist mein Haus.
Das Wetter ist schön.
Es tut mir leid.
Vielen Dank!
Danke, auch so.
Bis morgen!
Bis später!
Tschüss!`;
/** For asking a machine something. */
export const ENGLISH = `What is this?
What is the difference between them?
What can you do?
What should I do next?
How do I start?
How does it work?
How can I make it faster?
How can I learn German?
Why is it slow?
Why is that important?
Explain it simply.
Explain it with an example.
Explain this code.
Write a short email.
Write a story about the city.
Write it in German.
Translate this into German.
Translate it into English.
Make it shorter.
Make it more friendly.
Make a list.
Make a plan for today.
Show me an example.
Show me the code.
Help me with my application.
Help me find a job.
Help me write a letter.
Can you make it shorter?
Can you explain that again?
Can you give me an example?
Give me three ideas.
Give me a plan.
Tell me more about it.
Tell me a story.
I want to build a game.
I want to learn something new.
I need a plan for today.
I need help with this.
Thank you, that helps.`;
export const ICONS: Record<string, string> = {
  hotel: "🏨",
  bahnhof: "🚉",
  zug: "🚆",
  "u-bahn": "🚇",
  burg: "🏰",
  fluss: "🌊",
  museum: "🏛️",
  kaffee: "☕",
  brötchen: "🥐",
  wohnung: "🏠",
  haus: "🏠",
  zimmer: "🛏️",
  freunde: "🫂",
  hunger: "🍽️",
  zeit: "⏰",
  frage: "❓",
  hilfe: "🛟",
  deutsch: "💬",
  stadt: "🏙️",
  wetter: "🌤️",
  danke: "🙏",
  tschüss: "👋",
  hallo: "👋",
  morgen: "🌅",
  bauen: "🏗️",
  email: "✉️",
  story: "📖",
  code: "💻",
  list: "📋",
  plan: "🗺️",
  game: "🎮",
  job: "💼",
  ideas: "💡",
  letter: "✉️",
};
