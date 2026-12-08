import type { ReactNode } from "react";

// The approved copy writes body text with two inline marks: **bold** and
// [text](href). Paragraphs split on blank lines; lines that start with "- "
// are list items. Nothing here changes the copy's words.

function inline(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    if (m[1] !== undefined) out.push(<strong key={`${keyPrefix}-b${i++}`}>{m[1]}</strong>);
    else
      out.push(
        <a key={`${keyPrefix}-a${i++}`} href={m[3]}>
          {m[2]}
        </a>,
      );
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export type RichBlock = { kind: "p" | "ul"; text?: string; items?: string[] };

export function parseBlocks(markdown: string): RichBlock[] {
  const blocks: RichBlock[] = [];
  for (const raw of markdown.split(/\n\s*\n/)) {
    const para = raw.trim();
    if (!para) continue;
    const lines = para.split("\n");
    if (lines.every((l) => /^[-*]\s+/.test(l.trim()))) {
      blocks.push({ kind: "ul", items: lines.map((l) => l.trim().replace(/^[-*]\s+/, "")) });
    } else {
      blocks.push({ kind: "p", text: lines.map((l) => l.trim()).join(" ") });
    }
  }
  return blocks;
}

export function Rich({ text }: { text: string }) {
  const blocks = parseBlocks(text);
  return (
    <>
      {blocks.map((b, i) =>
        b.kind === "ul" ? (
          <ul key={i}>
            {b.items?.map((it, j) => (
              <li key={j}>{inline(it, `${i}-${j}`)}</li>
            ))}
          </ul>
        ) : (
          <p key={i}>{inline(b.text ?? "", String(i))}</p>
        ),
      )}
    </>
  );
}

/** Inline rich text (links, strong) with no block wrapping. */
export function rich(text: string): ReactNode[] { return inline(text, "r"); }

/** The body with nothing but plain characters, for a meta description. */
export function plainText(markdown: string): string {
  return markdown
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}
