import { cache } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { readSharedChat } from "@/app/lib/shared-chat";
import { Looks } from "@/app/looks/Looks";
import CarryOn from "./CarryOn";
import Words from "./Words";
import styles from "./share.module.scss";

// A link that was ended has to be gone right away.
export const dynamic = "force-dynamic";

type Props = { params: { id: string } };
const read = cache(readSharedChat);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const chat = await read(params.id);
  const title = chat?.title ?? "This chat isn't shared";
  const description = "Read this chat, then carry it on yourself.";
  return {
    title: { absolute: title },
    description,
    openGraph: { title, description, type: "article" },
    twitter: { card: "summary", title, description },
    // For the people who get the link, not for search engines.
    robots: { index: false, follow: false },
  };
}

/** A copy of somebody's chat, and a way to carry it on. */
export default async function SharedChatPage({ params }: Props) {
  const chat = await read(params.id);
  if (!chat) notFound();

  return (
    <div className={`ui ${styles.root}`}>
      <nav className="ui-bar">
        <Link href="/">Island</Link>
        <Link href="/chat">Chat</Link>
        <Looks />
      </nav>
      <main className={`ui-win ${styles.chat}`}>
        <h1>{chat.title}</h1>
        <p className={styles.soft}>
          Somebody shared this chat with you. Carry it on and you talk in your
          own copy. They won&apos;t see it.
        </p>
        <ol>
          {chat.lines.map((line, i) => (
            <li key={i} data-role={line.role}>
              <Words text={line.text} />
            </li>
          ))}
        </ol>
        <CarryOn chat={chat} />
      </main>
    </div>
  );
}
