import type { World } from "./Leave";

/** Where the chat keeps your conversations. They never leave this device. */
const KEY = "chat-next-web-store";
/** As many as fit next to each other. The others are behind "All". */
const ROOM = 11;

/** What a title is about, in one sign. These are beginnings of words in the
 * languages that are spoken here, and the first line that fits wins. Short
 * ones, and those with a dot, have to be the whole word. */
const SIGNS: Array<[sign: string, words: string]> = [
  ["🥣", "soup suppe cook koch recipe rezept bean bohne суп рецепт готов"],
  ["🥕", "vegetab gemüse nutrit ernähr food essen diet їжа еда овощ овоч"],
  ["🧬", "dna gene. genes genet genom biolog cell zelle protein evolut клітин"],
  ["🩺", "health gesund doctor arzt medic medizin krank здоров врач лікар"],
  ["🌌", "sky himmel star. stars planet universe cosmo galax weltraum небо"],
  ["⚛️", "physic physik quantum quant. atom entrop thermo boltzm физик фізик"],
  ["🌀", "chaos torus tori rotor kam dynam attract хаос"],
  ["🧮", "math gleichung equation proof beweis matrix theorem матем теорем"],
  ["🧠", "neural neuro brain gehirn model learn lern мозг мозок нейро навч"],
  ["💼", "job jobs career karriere cv lebensl bewerb interview работ робота"],
  ["🤖", "robot agent llm gpt claude робот"],
  ["💻", "code python javascr react program debug bug server api код програм"],
  ["🏗️", "build bauen city stadt archite archite haus house город місто"],
  ["🎮", "game spiel gta level игра игры ігри гра"],
  ["🎸", "chord akkord guitar gitarre music musik song lied piano музык пісн"],
  ["🎨", "design paint color farbe art kunst bild draw дизайн рисов малюв"],
  ["🎬", "film movie kino video фильм фільм кино"],
  ["📚", "book buch reading lesen novel literat книг читат"],
  ["✍️", "write writing schreib letter brief essay poem gedicht напис писат"],
  ["📧", "email mail inbox почт пошт"],
  ["💶", "money geld price preis budget tax steuer invoice деньг деньги грош"],
  ["📈", "stock. stocks aktie market markt invest trading econom рынок ринок"],
  ["⚖️", "law laws recht legal gesetz contract vertrag visa закон право"],
  ["🇩🇪", "german deutsch grammat немец німец"],
  ["🇺🇦", "ukrain україн украин"],
  ["🗣️", "translat übersetz language sprache english englisch перевод перекл"],
  ["✈️", "travel reise flight flug trip. airport путеш подорож"],
  ["🚗", "car cars auto fahr машин авто"],
  ["🏃", "sport run running laufen gym fitness спорт бег"],
  ["🌱", "plant pflanz garden garten tree baum растен рослин сад"],
  ["🐈", "cat cats katze dog dogs hund animal кот кіт собак"],
  ["☕", "coffee kaffee tea tee кофе кава чай"],
  ["❤️", "love liebe relation bezieh friend freund любов дружб друзі"],
  ["🕊️", "peace frieden"],
  ["💡", "idea idee plan startup идея идеи ідея ідеї"],
];
const STEMS = SIGNS.flatMap(([sign, words]) =>
  words.split(" ").map((w) => [w, sign] as const),
);

/** One sign for a title. Without a word I know, it is the first letter. */
export function sign(title: string) {
  const own = title.match(/\p{Extended_Pictographic}\uFE0F?/u);
  if (own) return own[0];
  const words = title.toLowerCase().match(/\p{L}+/gu) ?? [];
  const fits = ([stem]: readonly [string, string]) =>
    words.some((w) =>
      stem.length < 4 || stem.endsWith(".")
        ? w === stem.replace(".", "")
        : w.startsWith(stem),
    );
  return STEMS.find(fits)?.[1] ?? words[0]?.[0].toUpperCase() ?? "💬";
}

export interface Chat {
  id: string;
  name: string;
  icon: string;
  /** The last thing that was said. */
  last: string;
}

const plain = (s: unknown) =>
  typeof s === "string"
    ? s
        .replace(/[*_`#>|]+/g, "")
        .replace(/\s+/g, " ")
        .trim()
    : "";
const cut = (s: string, n: number) =>
  s.length > n ? `${s.slice(0, n - 1).trim()}…` : s;

/** Your conversations, the newest first. Empty ones don't count. */
export function readChats(kept: string | null): Chat[] {
  try {
    const sessions: any[] = JSON.parse(kept ?? "").state.sessions;
    return sessions
      .filter((s) => s?.messages?.length)
      .sort((a, b) => (b.lastUpdate ?? 0) - (a.lastUpdate ?? 0))
      .map((s) => {
        const said = s.messages.map((m: any) => plain(m?.content));
        const topic = plain(s.topic);
        // Before it has a name, it is called after what you said first.
        const name =
          (/^(new conversation|neues gespräch)$/i.test(topic) ? "" : topic) ||
          said.find(Boolean) ||
          "Chat";
        return {
          id: String(s.id),
          name: cut(name, 42),
          icon: sign(name),
          last: cut(said.filter(Boolean).pop() ?? "", 56),
        };
      });
  } catch {
    return [];
  }
}

/** The row in the deck: a new one, the latest, and all of them. */
export function chats(go: (to: string) => void): World[] {
  let kept: string | null = null;
  try {
    kept = localStorage.getItem(KEY);
  } catch {
    // Private mode: then there is only a new one.
  }
  const all = readChats(kept);
  const open = async (id?: string) => {
    // It may be awake already, so ask it and don't write behind its back.
    const { useChatStore } = await import("../store/chat");
    const chat = useChatStore.getState();
    const i = chat.sessions.findIndex((s) => s.id === id);
    if (i >= 0) chat.selectSession(i);
    else chat.freshSession();
    go("/chat#/chat");
  };
  return [
    { icon: "＋", name: "New chat", what: "Think out loud", go: () => open() },
    ...all.slice(0, ROOM).map((c) => ({
      icon: c.icon,
      name: c.name,
      what: c.last,
      go: () => open(c.id),
    })),
    {
      icon: "💬",
      name: all.length > 1 ? `All ${all.length} chats` : "All chats",
      what: "And everybody you can talk to",
      go: () => go("/chat"),
    },
  ];
}
