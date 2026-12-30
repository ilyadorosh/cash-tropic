export interface CV {
  name: string;
  tagline: string[];
  sections: { title: string; text: string }[];
  /** The source without its commented-out drafts, fit to hand to anyone. */
  latex: string;
}

const ARG = String.raw`\{((?:[^{}]|\{[^{}]*\})*)\}`;
const cmd = (name: string, args: number) =>
  new RegExp(String.raw`\\${name}(?:\[[^\]]*\])?` + ARG.repeat(args), "g");

/** Prose only. Formulas pass through untouched, for KaTeX. */
const prose = (text: string) =>
  text
    .replace(cmd("textbf", 1), "**$1**")
    .replace(cmd("emph", 1), "*$1*")
    .replace(cmd("printlink", 2), "[$1]($2)")
    .replace(cmd("cvskill", 2), "- **$1:** $2")
    .replace(
      cmd("cvevent", 4),
      (_, what: string, where: string, when: string, place: string) =>
        `\n### ${what}\n\n${[where, when.replace(/\s*--\s*/, " – "), place]
          .filter(Boolean)
          .join(" · ")}\n\n`,
    )
    .replace(
      /\\begin\{quote\}([\s\S]*?)\\end\{quote\}/g,
      (_, q: string) => `\n> ${q.trim()}\n\n`,
    )
    .replace(/\\(begin|end)\{itemize\}/g, "\n")
    .replace(/^\s*\\item\s*/gm, "- ")
    .replace(/\\divider\b/g, "")
    .replace(/\\today\b/g, "")
    .replace(/\\([&%$#_])/g, "$1");

export function parseCV(source: string): CV {
  const latex = source
    .split("\n")
    .filter((line) => !/^\s*%/.test(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
  const one = (name: string) => cmd(name, 1).exec(latex)?.[1] ?? "";
  const body = latex.replace(/\\end\{document\}[\s\S]*/, "");
  const [, ...parts] = body.split(cmd("cvsection", 1));

  const sections: CV["sections"] = [];
  for (let i = 0; i < parts.length; i += 2) {
    sections.push({
      title: prose(parts[i]),
      text: parts[i + 1]
        .replace(/^Stand:.*$/m, "")
        .split(/(\$\$[\s\S]*?\$\$|\$[^$\n]+\$)/)
        .map((bit, k) => (k % 2 ? bit : prose(bit)))
        .join("")
        // A formula set on its own line needs the line to itself.
        .replace(/\$\$([\s\S]*?)\$\$/g, "\n$$$$\n$1\n$$$$\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim(),
    });
  }
  return {
    name: one("name"),
    tagline: one("tagline")
      .split("|")
      .map((t) => t.trim())
      .filter(Boolean),
    sections,
    latex,
  };
}
