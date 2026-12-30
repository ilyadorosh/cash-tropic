import type { Metadata } from "next";
import Graph from "../graph/Graph";

export const metadata: Metadata = {
  title: { absolute: "For Shawn — Action in Love" },
  // A page for one person is for the people it is sent to.
  robots: { index: false, follow: false },
};

export default function ShawnPage() {
  return (
    <Graph title="For Shawn">
      <p>
        The shelf, the verbs and the replay come from{" "}
        <a
          className="ui-link"
          href="https://github.com/smurp/huviz"
          target="_blank"
          rel="noreferrer"
        >
          HuViz
        </a>
        . Drop your own .ttl file in here.
      </p>
    </Graph>
  );
}
