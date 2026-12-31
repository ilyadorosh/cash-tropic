import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { lead, pictureOf } from "./github";
import { repo } from "./repo";
import styles from "./reader.module.scss";

/**
 * A page of words. A link to another file is a way through the city. Pictures
 * from elsewhere stay where they are, so nobody learns that you read this.
 */
export default function Paper({
  path,
  text,
  all,
  go,
}: {
  path: string;
  text: string;
  all: Set<string>;
  go(path: string): void;
}) {
  const away = (to = "") => /^(\w+:|\/\/)/.test(to);
  const inside = (to = "") =>
    away(to) ? null : lead(path, decodeURI(to.replace(/[?#].*$/, "")), all);
  return (
    <div className={styles.paper}>
      <ReactMarkdown
        skipHtml
        remarkPlugins={[remarkGfm]}
        components={{
          a({ href, children }) {
            const to = inside(href);
            if (to)
              return (
                <button type="button" onClick={() => go(to)}>
                  {children}
                </button>
              );
            return away(href) ? (
              <a href={href} target="_blank" rel="noreferrer">
                {children}
              </a>
            ) : (
              <>{children}</>
            );
          },
          img({ src, alt }) {
            const to = inside(src);
            return to ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={pictureOf(repo(), to)} alt={alt ?? ""} loading="lazy" />
            ) : (
              <>{alt}</>
            );
          },
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
