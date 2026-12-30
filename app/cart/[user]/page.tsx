import { redirect } from "next/navigation";

type Props = { params: { user: string } };

/** An early sketch that showed chats and overwrote notes. It only leads on now. */
export default function Page({ params }: Props) {
  redirect(`/user/${params.user}`);
}
