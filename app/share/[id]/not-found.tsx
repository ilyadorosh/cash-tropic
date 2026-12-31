import Link from "next/link";
import "@/app/looks/looks.scss";
import styles from "./share.module.scss";

export default function NotShared() {
  return (
    <div className={`ui ${styles.root}`}>
      <main className={`ui-win ${styles.chat}`}>
        <h1>This chat isn&apos;t shared</h1>
        <p>Whoever made the link has ended it, or a letter is missing.</p>
        <Link href="/chat" className="ui-btn ui-go">
          Start your own chat
        </Link>
      </main>
    </div>
  );
}
