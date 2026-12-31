"use client";

import "katex/dist/katex.min.css";
import ReactMarkdown from "react-markdown";
import rehypeKatex from "rehype-katex";
import remarkBreaks from "remark-breaks";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";

/**
 * Words from a stranger: text, tables and formulas. Unlike in the chat, code
 * is only shown and never run, and pictures aren't loaded from anywhere.
 */
export default function Words({ text }: { text: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkMath, remarkGfm, remarkBreaks]}
      rehypePlugins={[rehypeKatex]}
      components={{
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noreferrer nofollow">
            {children}
          </a>
        ),
        img: ({ alt }) => <em>[picture{alt && `: ${alt}`}]</em>,
      }}
    >
      {text}
    </ReactMarkdown>
  );
}
