import { redirect } from "next/navigation";

/** Heaven is up: the old address leads to the sky. */
export default function HeavenPage() {
  redirect("/game?mode=cosmos");
}
