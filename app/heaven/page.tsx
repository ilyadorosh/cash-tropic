import { redirect } from "next/navigation";

/** Heaven lives among the games, so the city's well and the menu reach it. */
export default function Page() {
  redirect("/game?mode=heaven");
}
