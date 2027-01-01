export interface Place {
  href: string;
  icon: string;
  name: string;
}

/** Twelve to a page, like the menu of a good phone. */
export const PLAY: Place[] = [
  { href: "/world", icon: "🏝️", name: "Island" },
  { href: "/game?mode=3d", icon: "🏙️", name: "3D City" },
  { href: "/twice-around", icon: "🚪", name: "Twice Around" },
  { href: "/foundry", icon: "🏭", name: "Foundry" },
  { href: "/game?mode=simcity", icon: "🏗️", name: "Sim City" },
  { href: "/game?mode=vice", icon: "🌆", name: "Vice Mitte" },
  { href: "/kaivos", icon: "🌀", name: "Kaivos" },
  { href: "/nca", icon: "🧬", name: "NCA TV" },
  { href: "/game?mode=cave", icon: "⛏️", name: "Undercity" },
  { href: "/game?mode=cosmos", icon: "🕳️", name: "Cosmos" },
  { href: "/kam", icon: "🪐", name: "KAM Flow" },
  { href: "/play", icon: "🎲", name: "Everything" },
];

export const WORK: Place[] = [
  { href: "/chat", icon: "💬", name: "Chat" },
  { href: "/cv", icon: "🧑‍🔬", name: "CV" },
  { href: "/courses", icon: "🎓", name: "Courses" },
  { href: "/conversations", icon: "🗂️", name: "Threads" },
  { href: "/clipboard", icon: "📋", name: "Clipboard" },
  { href: "/editor", icon: "✏️", name: "Editor" },
  { href: "/swipe", icon: "⌨️", name: "Swipe" },
  { href: "/4d", icon: "🧊", name: "4D" },
  { href: "/tensor", icon: "🔭", name: "Tensor" },
  { href: "/matrix", icon: "🟢", name: "Matrix" },
  { href: "/chat#/love", icon: "💕", name: "36 Questions" },
  { href: "/admin/profiles", icon: "👤", name: "Profiles" },
];

/** From sand to people. We build the top two. */
export const STACK = [
  { icon: "👥", name: "People", who: "you, friends, strangers", us: true },
  { icon: "🎮", name: "Worlds", who: "Action in Love", us: true },
  { icon: "🧠", name: "Models", who: "OpenAI, Anthropic, Google, Meta" },
  { icon: "☁️", name: "Inference", who: "Groq, SambaNova, AWS, Azure" },
  { icon: "⚡", name: "Chips", who: "NVIDIA, AMD, Groq, Cerebras" },
  { icon: "🏭", name: "Fabs", who: "TSMC, Samsung, Intel" },
  { icon: "🔬", name: "Light", who: "ASML, Zeiss, Applied Materials" },
];
