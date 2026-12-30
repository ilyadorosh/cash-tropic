import { redirect } from "next/navigation";

export default function CosmosPage() {
  redirect("/game?mode=cosmos");
}
