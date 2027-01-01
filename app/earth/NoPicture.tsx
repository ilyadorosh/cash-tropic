import Link from "next/link";
import styles from "./earth.module.scss";

/** This computer can't draw the land. Say what may help, and where else to go. */
export function NoPicture({ why }: { why: string }) {
  return (
    <div className={styles.wait} role="status">
      <div className={styles.sorry}>
        <p>
          <b>This computer can&apos;t draw the land right now.</b>
        </p>
        <p>
          Often this helps: close the browser completely and open it again. If
          not, look in the browser&apos;s settings under System for
          &quot;graphics acceleration&quot;, and turn it on.
        </p>
        <p>
          <button type="button" onClick={() => location.reload()}>
            Try again
          </button>
          <Link href="/conversations">Read the letters</Link>
          <Link href="/play">See everything else</Link>
        </p>
        <small>{why.slice(0, 200)}</small>
      </div>
    </div>
  );
}
