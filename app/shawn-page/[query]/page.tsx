import { redirect } from "next/navigation";

type Props = { params: { query: string } };

/** An early sketch that showed a friend's chats. The question still gets asked. */
export default function Page({ params }: Props) {
  redirect(`/chat#/chat?fill=${params.query}`);
}
