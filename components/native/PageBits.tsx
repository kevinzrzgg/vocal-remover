import type { ReactNode } from "react";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { rich } from "@/lib/rich";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent, PageSection } from "@/lib/content";

export type PageProps = { route: Route; content: PageContent; config: SiteConfig };

/** The copy's calls to action are links; this site launches free first and sells nothing today. */
export function buyHref(c: { href: string; action?: string; product?: string }): { href: string; attrs: Record<string, string> } {
  return { href: c.href, attrs: {} };
}

export function Ctas({ ctas }: { ctas: PageContent["ctas"] }) {
  if (!ctas?.length) return null;
  return (
    <p className="ctas">
      {ctas.map((c, i) => {
        const b = buyHref(c);
        return (
          <a key={i} className={c.primary ? "btn btn-primary" : "btn"} href={b.href} {...b.attrs}>
            {c.label}
          </a>
        );
      })}
    </p>
  );
}

/** One table: columns, rows, and the source a row names. */
export function DataTable({ table }: { table: NonNullable<PageSection["table"]> }) {
  const sourced = table.rows.some((r) => r.sourceUrl);
  const checked = sourced ? table.lastCheckedAt : undefined;
  return (
    <div className="table-wrap">
      <table>
        {table.caption ? <caption>{table.caption}</caption> : null}
        <thead>
          <tr>
            {table.columns.map((c) => (
              <th key={c} scope="col">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r, i) => (
            <tr key={i}>
              {r.cells.map((cell, j) => (
                <th key={j} scope={j === 0 ? "row" : undefined}>{rich(cell)}</th>
              ))}
              {sourced ? (
                <td>
                  {r.sourceUrl ? <a href={r.sourceUrl} target="_blank" rel="noopener noreferrer">Source</a> : null}
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
      {checked ? <p className="checked">Checked <time dateTime={checked}>{checked.slice(0, 10)}</time>.</p> : null}
    </div>
  );
}

export function Section({ s, children }: { s: PageSection; children?: ReactNode }) {
  return (
    <section className="block" id={s.id}>
      <h2>{s.title}</h2>
      {s.body ? <div className="prose">{rich(s.body)}</div> : null}
      {s.items?.length ? (
        <ul className="items">
          {s.items.map((it, i) => (
            <li key={i}>
              <h3>{it.title}</h3>
              {it.body ? <p>{rich(it.body)}</p> : null}
            </li>
          ))}
        </ul>
      ) : null}
      {s.steps?.length ? (
        <ol className="steps">
          {s.steps.map((st, i) => (
            <li key={i}>
              <h3>{st.title}</h3>
              {st.body ? <p>{rich(st.body)}</p> : null}
            </li>
          ))}
        </ol>
      ) : null}
      {s.table ? <DataTable table={s.table} /> : null}
      {children}
    </section>
  );
}

export function Faq({ faq }: { faq: PageContent["faq"] }) {
  if (!faq?.length) return null;
  return (
    <section className="block faq" id="faq">
      {faq.map((f, i) => (
        <details key={i}>
          <summary>{f.question}</summary>
          <p>{rich(f.answer)}</p>
        </details>
      ))}
    </section>
  );
}

export function Shell({ props, className, children }: { props: PageProps; className: string; children: ReactNode }) {
  const { route, content, config } = props;
  void content;
  return (
    <>
      <a className="skip" href="#main">{uiSkip(config.language)}</a>
      <SiteHeader config={config} path={route.path} />
      <main id="main" className={className}>
        <article className="wrap">{children}</article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}

function uiSkip(language?: string): string {
  return uiStringsFor(language || "en").skipToContent;
}

import { uiStringsFor } from "@/lib/ui-strings";

/** The page's last block: one action that says the tool's own verb and returns to it. */
export function BackToTool({ label }: { label: string }) {
  return (
    <section className="block back">
      <a className="btn btn-primary" href="#tool">{label}</a>
    </section>
  );
}
