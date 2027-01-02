export interface Credit {
  name: string;
  /** What they gave. */
  gave: string;
  url?: string;
}

/**
 * The end credits: people and projects this work stands on. Everybody here is
 * in because their idea or their work is used or cited in the repo. Friends
 * only come in when they said yes.
 */
export const CREDITS: { title: string; who: Credit[] }[] = [
  {
    title: "Made by",
    who: [
      {
        name: "Illia Dorosh",
        gave: "Wrote it, since 2024: the code, the first city, the idea and the taste",
        url: "https://github.com/ilyadorosh",
      },
    ],
  },
  {
    title: "With help from",
    who: [
      {
        name: "Claude, by Anthropic",
        gave: "Code for what Illia asked for",
      },
      {
        name: "GitHub Copilot",
        gave: "Some of the code, too",
      },
      {
        name: "Mistral Vibe — mistral-5-0-flash",
        gave: "By Mistral AI: coding help with the play loop, city, map, dashboard, and scrolling",
        url: "https://mistral.ai",
      },
    ],
  },
  {
    title: "Motion that stays",
    who: [
      {
        name: "Andrey Kolmogorov, Vladimir Arnold, Jürgen Moser",
        gave: "KAM theory: order survives a small push",
      },
      { name: "Boris Chirikov", gave: "The kicked rotor, and its chaos" },
      { name: "Michel Hénon, Carl Heiles", gave: "Stars that lose their way" },
      {
        name: "Nikolai Nekhoroshev",
        gave: "How long a motion stays close to itself",
      },
      {
        name: "Håkan Eliasson, Bassam Fayad, Raphaël Krikorian, Jürgen Pöschel, Helmut Rüssmann",
        gave: "The work on it since",
      },
    ],
  },
  {
    title: "Space, heat and light",
    who: [
      { name: "Albert Einstein", gave: "Gravity that bends light and time" },
      { name: "Karl Schwarzschild", gave: "The space around a star" },
      {
        name: "Arthur Eddington",
        gave: "Starlight next to the Sun, in 1919",
      },
      {
        name: "Ernst Straus",
        gave: "With Einstein: stars in their own hollow of space",
      },
      { name: "Leo Szilard", gave: "Knowing something costs something" },
      { name: "Rolf Landauer", gave: "The least heat of a forgotten bit" },
      { name: "Emmy Noether", gave: "Why nothing gets lost" },
    ],
  },
  {
    title: "Ways and order",
    who: [
      {
        name: "Edsger Dijkstra, Robert Dial",
        gave: "The shortest way through the old town",
      },
      {
        name: "Peter Hart, Nils Nilsson, Bertram Raphael",
        gave: "A*, for the roads of the island",
      },
      { name: "Tony Hoare", gave: "Quicksort" },
      { name: "J. W. J. Williams", gave: "Heapsort" },
      { name: "John von Neumann", gave: "Merge sort" },
    ],
  },
  {
    title: "One number",
    who: [
      {
        name: "Philippe de La Hire, Johann Castillon",
        gave: "The heart that a rolling coin draws, and its name",
      },
      {
        name: "Simon Plouffe",
        gave: "Times tables as threads in a circle",
      },
      {
        name: "Helmut Vogel",
        gave: "A whole sunflower out of one angle",
      },
      {
        name: "Ralph Merkle",
        gave: "A tree of hashes: one number that vouches for all",
      },
      {
        name: "Rudolf Bayer, Leonidas Guibas, Robert Sedgewick",
        gave: "Trees that stay flat, in red and black",
      },
    ],
  },
  {
    title: "Learning machines",
    who: [
      {
        name: "Seppo Linnainmaa, David Rumelhart, Geoffrey Hinton, Ronald Williams",
        gave: "Learning backwards from a mistake",
      },
      {
        name: "Alexander Mordvintsev, Ettore Randazzo, Eyvind Niklasson, Michael Levin",
        gave: "Growing Neural Cellular Automata",
        url: "https://distill.pub/2020/growing-ca",
      },
      {
        name: "Sam Greydanus, Misko Dzamba, Jason Yosinski",
        gave: "Hamiltonian Neural Networks",
      },
      {
        name: "George Karniadakis and co-authors",
        gave: "Networks that know physics",
      },
      {
        name: "Jon Como",
        gave: "INTER-NET, 2017: a network you can touch while it learns",
        url: "https://github.com/JonComo/INTER-NET",
      },
    ],
  },
  {
    title: "What a body needs",
    who: [
      {
        name: "Michael Brown, Joseph Goldstein",
        gave: "How a cell asks for what it needs",
      },
      {
        name: "Roderick MacKinnon",
        gave: "The door that only potassium fits through",
      },
      { name: "Gregor Mendel", gave: "Peas, counted, and how we inherit" },
      {
        name: "U.S. Department of Agriculture",
        gave: "What is in a hundred grams of everything",
        url: "https://fdc.nal.usda.gov/",
      },
      {
        name: "T. Longvah and colleagues, National Institute of Nutrition, Hyderabad",
        gave: "The Indian Food Composition Tables",
      },
      {
        name: "Subhajit Sahu",
        gave: "Those tables, open for everybody",
        url: "https://github.com/ifct2017",
      },
    ],
  },
  {
    title: "Cascading and stylish",
    who: [
      {
        name: "Lea Verou",
        gave: "The typewriter and the blueprint",
        url: "https://lea.verou.me/",
      },
      {
        name: "Bramus Van Damme",
        gave: "The running border and the film reel",
        url: "https://www.bram.us/",
      },
      {
        name: "Nelson Menezes",
        gave: "Unfolding to any height",
      },
    ],
  },
  {
    title: "Tools",
    who: [
      {
        name: "Ricardo Cabello and everybody at three.js",
        gave: "3D in a browser",
        url: "https://github.com/mrdoob/three.js",
      },
      {
        name: "Richard Davey and everybody at Phaser",
        gave: "2D in a browser",
        url: "https://github.com/phaserjs/phaser",
      },
      {
        name: "Mike Bostock",
        gave: "D3, and graphs that push each other apart",
        url: "https://github.com/d3/d3-force",
      },
      {
        name: "Zhang Yifei and everybody at NextChat",
        gave: "The chat this site grew out of",
        url: "https://github.com/ChatGPTNextWeb/NextChat",
      },
      {
        name: "The makers of HuViz",
        gave: "The shelf and the verbs of the graph",
        url: "https://github.com/smurp/huviz",
      },
      {
        name: "Shawn Murphy",
        gave: "The handle with five dots: pull it, and there is one more line",
      },
      {
        name: "Will Wright and everybody at Maxis",
        gave: "The panel in the corner that leaves the city free",
      },
      {
        name: "The makers of the first iPod",
        gave: "A small click for every step",
      },
      { name: "The makers of React and Next.js", gave: "The frame around it" },
    ],
  },
  {
    title: "Letters, cars and streets",
    who: [
      {
        name: "Kenney",
        gave: "The cars, given to everybody",
        url: "https://www.kenney.nl",
      },
      {
        name: "OpenStreetMap contributors",
        gave: "The streets of Nürnberg",
        url: "https://www.openstreetmap.org/copyright",
      },
      {
        name: "The authors of B612, Chakra Petch, Fredoka, JetBrains Mono, Silkscreen, Syne and Ubuntu",
        gave: "Fonts that anybody may use",
      },
    ],
  },
  {
    title: "Worlds that came before",
    who: [
      { name: "Edwin Abbott", gave: "Flatland" },
      { name: "Nolla Games", gave: "Noita, where every grain falls" },
      {
        name: "The students who made Narbacular Drop",
        gave: "Two holes that are one door",
      },
      {
        name: "Rockstar North",
        gave: "San Andreas, whose credits fly like this",
      },
    ],
  },
  {
    title: "Schools",
    who: [
      {
        name: "Igor Sikorsky Kyiv Polytechnic Institute",
        gave: "Kyiv",
      },
      { name: "Taras Shevchenko National University", gave: "Kyiv" },
      {
        name: "Friedrich-Alexander-Universität Erlangen-Nürnberg",
        gave: "Erlangen and Nürnberg",
      },
    ],
  },
  {
    title: "And you",
    who: [
      {
        name: "Friends and teachers",
        gave: "You know who you are. Say yes, and your name stands here.",
      },
    ],
  },
];
