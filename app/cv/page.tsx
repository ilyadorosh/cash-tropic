import fs from "fs";
import path from "path";
import InteractiveCV from "./InteractiveCV";
import { parseCV } from "./parse";

export const metadata = { title: { absolute: "Illia Dorosh, CV" } };

export default function Page() {
  const source = fs.readFileSync(
    path.join(process.cwd(), "docs", "CV.md"),
    "utf8",
  );
  return <InteractiveCV cv={parseCV(source)} />;
}
