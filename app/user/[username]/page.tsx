import type { Metadata } from "next";
import Link from "next/link";
import { getUserCourseData } from "@/app/lib/course-data";
import { Looks } from "@/app/looks/Looks";
import OwnersShelf from "./OwnersShelf";
import { weave } from "./pattern";
import styles from "./user.module.scss";

type Props = { params: { username: string } };

const nameOf = ({ params }: Props) => {
  try {
    return decodeURIComponent(params.username).slice(0, 60);
  } catch {
    return params.username.slice(0, 60);
  }
};

export function generateMetadata(props: Props): Metadata {
  return {
    title: { absolute: `${nameOf(props)}, Action in Love` },
    // A person's page is for the people they send it to.
    robots: { index: false, follow: false },
  };
}

/** What anybody may see about somebody: a name, its cloth, what they learned. */
export default async function UserPage(props: Props) {
  const name = nameOf(props);
  const data = await getUserCourseData(name);
  const { rows, hue } = weave(name);
  const size = rows.length;
  const courses = Object.values(data?.courses ?? {});
  const facts = [
    { n: data?.totalPoints ?? 0, what: "points" },
    { n: courses.length, what: courses.length === 1 ? "course" : "courses" },
    { n: data?.achievements?.length ?? 0, what: "achievements" },
  ].filter((f) => f.n > 0);

  return (
    <div className={`ui ${styles.root}`}>
      <header className={styles.top}>
        <Link href="/" className="ui-btn">
          Island
        </Link>
        <Looks />
      </header>
      <main className={`ui-win ${styles.card}`}>
        <svg
          className={styles.cloth}
          viewBox={`0 0 ${size} ${size}`}
          shapeRendering="crispEdges"
          role="img"
          aria-label={`The pattern that grows from the name ${name}`}
          style={{ background: `hsl(${hue} 60% 22%)` }}
        >
          {rows.map((row, y) =>
            row.map(
              (on, x) =>
                on === 1 && (
                  <rect
                    key={`${x}.${y}`}
                    x={x}
                    y={y}
                    width={1}
                    height={1}
                    fill={`hsl(${(hue + 28 + y * 3) % 360} 78% ${58 + y}%)`}
                  />
                ),
            ),
          )}
        </svg>
        <div className={styles.about}>
          <h1>{name}</h1>
          {facts.length > 0 && (
            <ul className={styles.facts}>
              {facts.map((f) => (
                <li key={f.what}>
                  <b>{f.n}</b> {f.what}
                </li>
              ))}
            </ul>
          )}
          {data?.publicContext && <p>{data.publicContext}</p>}
          <p className={styles.soft}>
            This cloth grew from the letters of the name. Another name grows
            another one.
          </p>
          <div className={styles.go}>
            <Link href="/chat" className="ui-btn ui-go">
              Open a chat
            </Link>
            <Link href="/game?mode=3d" className="ui-btn">
              Drive through the city
            </Link>
          </div>
          <OwnersShelf name={name} />
        </div>
      </main>
    </div>
  );
}
