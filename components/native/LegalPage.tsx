import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { rich } from "@/lib/rich";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";

/** A policy page: the policy's own words, read straight down one measure. */
export function makeLegalPage(toTool: string) {
  return function LegalPage({ route, content, config }: { route: Route; content: PageContent; config: SiteConfig }) {
    return (
      <>
        <SiteHeader config={config} path={route.path} />
        <main id="main" className="legal">
          <article className="wrap">
            <h1>{content.h1}</h1>
            <p className="lede">{rich(content.heroText)}</p>
            {content.sections.map((s) => (
              <section key={s.id} id={s.id}>
                <h2>{s.title}</h2>
                {s.body ? <p>{rich(s.body)}</p> : null}
                {s.items?.length ? (
                  <dl className="dl">
                    {s.items.map((it) => (<div key={it.title}><dt>{it.title}</dt><dd>{rich(it.body)}</dd></div>))}
                  </dl>
                ) : null}
              </section>
            ))}
            <p className="closing-link"><a className="btn" href="/">{toTool}</a></p>
          </article>
        </main>
        <SiteFooter config={config} />
      </>
    );
  };
}
