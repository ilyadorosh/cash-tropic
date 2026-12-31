export interface CatalogItem {
  title: string;
  note: string;
  href: string;
}

export interface CatalogSection {
  title: string;
  items: CatalogItem[];
}

/** Everything playable or readable on the site, in one place. */
export const CATALOG: CatalogSection[] = [
  {
    title: "Worlds",
    items: [
      {
        title: "3D City",
        note: "Drive Nürnberg, open the Map of Meaning with N.",
        href: "/game?mode=3d",
      },
      {
        title: "Vice Mitte",
        note: "Neon night driving on real Mitte streets.",
        href: "/game?mode=vice",
      },
      {
        title: "Kaivos",
        note: "Slide between stacked worlds.",
        href: "/game?mode=kaivos",
      },
      {
        title: "0D → 5D",
        note: "Start as a point and expand into meaning.",
        href: "/game?mode=bloom",
      },
      {
        title: "SimCity Logistics",
        note: "Zone, connect and watch the traffic.",
        href: "/game?mode=simcity",
      },
      {
        title: "Overclocked City",
        note: "Balance throughput against heat.",
        href: "/game?mode=logistics",
      },
      {
        title: "Dig Lab",
        note: "Excavate a cellular automaton, take a core sample.",
        href: "/game?mode=field",
      },
      {
        title: "Earthworks",
        note: "An old town, a museum and a campus to walk, dig and rebuild together.",
        href: "/game?mode=earth",
      },
      {
        title: "Undercity",
        note: "Dig down through falling sand, and make wishes.",
        href: "/game?mode=cave",
      },
      {
        title: "Under Ukraine",
        note: "Five towns seen from below, from the mountains to the sea.",
        href: "/game?mode=ukraine",
      },
      {
        title: "Slingshot Cosmos",
        note: "Press on space, it bends, and you fall along the curve.",
        href: "/game?mode=cosmos",
      },
      {
        title: "Sand Sort",
        note: "Sort by hand, then race six algorithms.",
        href: "/game?mode=sort",
      },
    ],
  },
  {
    title: "Quick games",
    items: [
      {
        title: "Play Loop",
        note: "Black hole, automata, organ, kind notes.",
        href: "/game",
      },
      {
        title: "Black Hole Slingshot",
        note: "Cast black holes made of your own mass.",
        href: "/lab/black-hole-slingshot.html",
      },
      {
        title: "Turing Quest 1D",
        note: "A runaway head on an infinite tape.",
        href: "/lab/turing-quest-1d.html",
      },
      {
        title: "Turing Quest, reversible",
        note: "Swipe down to rewind time, bit for bit.",
        href: "/lab/turing-quest-reversible.html",
      },
      { title: "Flow State", note: "Ride the kicked rotor.", href: "/kam" },
      {
        title: "Twice Around",
        note: "Escape a room that winds around itself.",
        href: "/twice-around",
      },
    ],
  },
  {
    title: "Instruments and experiments",
    items: [
      {
        title: "Act in Love v3",
        note: "The love organ, universe edition.",
        href: "/lab/act-in-love-v3.html",
      },
      {
        title: "KAM Tori",
        note: "A Poincaré observatory.",
        href: "/lab/kam-explorer.html",
      },
      {
        title: "KAM Flow",
        note: "The original flow sketch.",
        href: "/kam_flow.html",
      },
      {
        title: "Free Energy Field",
        note: "Energy and entropy on a lattice.",
        href: "/free_energy_field.html",
      },
      {
        title: "Cellular automata",
        note: "Neural automata, trained and live.",
        href: "/nca",
      },
    ],
  },
  {
    title: "Read and learn",
    items: [
      {
        title: "Memory 1D",
        note: "One tape, from Turing machines to DNA.",
        href: "/lab/memory-1d.html",
      },
      {
        title: "Causal Market Map",
        note: "How the pieces of a market push each other.",
        href: "/lab/causal-market-map.html",
      },
      {
        title: "Foundry",
        note: "To-dos on conveyor belts, from fleeting to forever.",
        href: "/foundry",
      },
      {
        title: "Graph",
        note: "Drag things in, connect them, take them with you.",
        href: "/graph",
      },
      {
        title: "Needs as Control",
        note: "Human needs seen as control systems.",
        href: "/lab/needs-as-control.html",
      },
      {
        title: "Courses",
        note: "Includes the live backprop lab.",
        href: "/courses",
      },
    ],
  },
];
