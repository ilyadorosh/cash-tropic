import { PLANTS } from "./plants";
import type { Help, Pot, Way } from "./sum";

/** The pot as something you can really cook. All amounts are one day for one
    grown-up, times the people at the table. */
export function recipe(pot: Pot, help: Help, way: Way, people: number) {
  const mine = PLANTS.filter((p) => pot[p.id] && (way === "soup" || p.press));
  const amount = (id: string, g: number) => Math.round(pot[id] * g * people);
  const things = mine.map((p) => `${amount(p.id, p.g)} g ${low(p.name)}`);
  const has = (id: string) => mine.some((p) => p.id === id);
  const steps: string[] = [];
  const weigh = mine.reduce((s, p) => s + pot[p.id] * p.g, 0) * people;

  if (way === "juice") {
    things.push(...extras(help, people, false));
    if (mine.length)
      steps.push(
        `Wash everything, cut it up and press it: ${list(mine.map((p) => low(p.name)))}.`,
        "Drink it fresh. It is a lot, so share it.",
        "Do not throw away what stays in the press. It is what your bacteria live on: into a soup with it, or into bread.",
      );
    return { things, steps, bowls: 0 };
  }

  const dry = mine
    .filter((p) => ["bean", "lentil", "barley"].includes(p.id))
    .reduce((s, p) => s + pot[p.id] * p.g * people, 0);
  const litres = Math.max(
    0.3,
    Math.round(((weigh - dry) * 0.7 + dry * 5) / 100) / 10,
  );
  if (has("bean"))
    steps.push("The evening before: put the beans into plenty of cold water.");
  if (help.sun && has("mushroom"))
    steps.push(
      "Around noon: cut the mushrooms in slices and leave them in the sun for 15 minutes.",
    );
  if (has("onion") || has("garlic"))
    steps.push(
      `Chop the ${list(["onion", "garlic"].filter(has))} and let it go soft in a spoon of oil.`,
    );

  const hot = mine
    .filter((p) => p.cook > 0 && p.id !== "onion" && p.id !== "garlic")
    .sort((a, b) => b.cook - a.cook);
  // what needs about the same time goes in together
  const rounds: (typeof hot)[] = [];
  for (const p of hot) {
    const last = rounds[rounds.length - 1];
    if (last && last[0].cook - p.cook <= 5) last.push(p);
    else rounds.push([p]);
  }
  rounds.forEach((round, i) => {
    const what = list(round.map((p) => `${low(p.name)} ${p.cut}`));
    if (!i)
      steps.push(
        has("bean")
          ? `Pour the soaking water away. Bring ${litres} l of fresh water to the boil with the beans${
              round.length > 1
                ? " and " +
                  list(
                    round
                      .filter((p) => p.id !== "bean")
                      .map((p) => `the ${low(p.name)}`),
                  )
                : ""
            }, 10 minutes hard, then gently.`
          : `Add ${litres} l of water and bring it to the boil: ${what}.`,
      );
    else
      steps.push(
        `${rounds[i - 1][0].cook - round[0].cook} minutes later: ${what}.`,
      );
  });
  const end = rounds.length ? rounds[rounds.length - 1][0].cook : 0;
  const cold = mine.filter((p) => !p.cook);
  const top = cold.map((p) => `${low(p.name)} ${p.cut}`);
  if (help.salt) top.push("the iodised salt");
  if (help.nori) top.push("the nori, torn");
  if (rounds.length)
    steps.push(
      `After ${end} more minutes turn the fire off.` +
        (top.length ? ` Only now: ${list(top)}.` : ""),
    );
  else if (top.length) steps.push(`Mix: ${list(top)}.`);
  if (help.b12)
    steps.push("With it: the B12 tablet, or an egg, or a glass of milk.");
  things.push(...extras(help, people, true));
  return {
    things,
    steps,
    bowls: Math.max(1, Math.round((weigh + litres * 1000) / 400)),
  };
}

const extras = (help: Help, people: number, soup: boolean) => [
  ...(help.salt ? [`${5 * people} g iodised salt`] : []),
  ...(help.nori
    ? [`${people} ${people > 1 ? "sheets" : "sheet"} of nori`]
    : []),
  ...(help.sun && soup ? ["15 minutes of sun"] : []),
  ...(help.b12 ? ["vitamin B12"] : []),
];
const low = (s: string) => s[0].toLowerCase() + s.slice(1);
const list = (a: string[]) =>
  a.length < 2
    ? (a[0] ?? "")
    : a.slice(0, -1).join(", ") + " and " + a[a.length - 1];
