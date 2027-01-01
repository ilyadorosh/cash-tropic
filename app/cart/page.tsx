import { redirect } from "next/navigation";

/** An early sketch that showed kept chats to everybody. They are behind the admin code now. */
export default function Page() {
  redirect("/messages/10");
}
