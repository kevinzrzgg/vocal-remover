import type { ReactNode } from "react";
import { SiteEvents } from "@/components/SiteEvents";
import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { rich } from "@/lib/rich";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent, PageSection } from "@/lib/content";

export type PageProps = { route: Route; content: PageContent; config: SiteConfig };

/** The copy's calls to action are links; this site launches free first and sells nothing today. */
export function buyHref(c: { href: string; action?: string; product?: string }): { href: string; attrs: Record<string, string> } {
  return { href: c.href, attrs: {} };
}

const FIGURES: Record<string, { src: string; alt: string; caption: string }> = {
  "how-it-works": {
    src: "/images/studio-mixer-faders.png",
    alt: "A mixing desk with faders, the place a lead vocal is centered between the speakers",
    caption: "A lead vocal is usually mixed to the center. The channel trick turns that part down.",
  },
  "audio-example": {
    src: "/images/singer-rehearsal.png",
    alt: "A singer rehearsing with headphones, the use this tool is built for",
    caption: "The reduced file is the one you sing along with. The original stays as your baseline.",
  },
  "choosing-a-song": {
    src: "/images/karaoke-microphone.png",
    alt: "A microphone on a stand, ready for a karaoke practice take",
    caption: "A centered lead drops. A voice already pushed to one side does not.",
  },
  "formats-and-limits": {
    src: "/images/phone-headphones-song.png",
    alt: "A phone and headphones, the device the tool runs on",
    caption: "The song stays on this device. Nothing is uploaded.",
  },
  comparison: {
    src: "/images/channel-split.svg",
    alt: "A diagram of left and right channels meeting in a centered vocal",
    caption: "What sits equally in both channels is the part the yearly plans turn down more often.",
  },
  "after-checkout": {
    src: "/images/practice-loop.svg",
    alt: "A loop mark for the passage a singer drills on a paid plan",
    caption: "After a plan is on, the loop and the slower playback sit on the same page as the two files.",
  },
  "who-runs-it": {
    src: "/images/owner-desk.svg",
    alt: "A small desk with a notebook, how one independent owner runs this site",
    caption: "One owner answers the mail. There is no company behind the tool.",
  },
  "your-files": {
    src: "/images/on-device.svg",
    alt: "A device outline with the song staying inside it",
    caption: "The song is decoded on this device. The page never sends the file.",
  },
};

export function PageFigure({ sectionId }: { sectionId: string }) {
  const fig = FIGURES[sectionId];
  if (!fig) return null;
  return (
    <figure className="page-figure">
      <img src={fig.src} alt={fig.alt} width={960} height={640} />
      <figcaption>{fig.caption}</figcaption>
    </figure>
  );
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
      <table className="data">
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
              {r.cells.slice(0, table.columns.length).map((cell, j) =>
                j === 0 ? (
                  <th key={j} scope="row">{rich(cell)}</th>
                ) : (
                  <td key={j} data-col={table.columns[j] || ""}>{rich(cell)}</td>
                ),
              )}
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
      <PageFigure sectionId={s.id} />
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
      <SiteEvents />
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
