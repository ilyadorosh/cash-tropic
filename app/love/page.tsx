import { redirect } from "next/navigation";

/** This page used to show somebody's private chats to everyone. */
export default function Page() {
  redirect("/user/love");
}
