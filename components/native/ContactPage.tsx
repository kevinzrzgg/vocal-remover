import { SiteHeader, SiteFooter } from "@/components/site/SiteChrome";
import { rich } from "@/lib/rich";
import { uiStringsFor } from "@/lib/ui-strings";
import { ContactForm } from "@/components/site/ContactForm";
import type { Route, SiteConfig } from "@/lib/site-config";
import type { PageContent } from "@/lib/content";

/** Contact: the form where the eye lands, what to write beside it. */
export default function ContactPage({ route, content, config }: { route: Route; content: PageContent; config: SiteConfig }) {
  const ui = uiStringsFor("en");
  return (
    <>
      <SiteHeader config={config} path={route.path} />
      <main id="main" className="contact">
        <article className="wrap">
          <h1>{content.h1}</h1>
          <p className="lede">{rich(content.heroText)}</p>
          <div className="contact-grid">
            <ContactForm ui={ui} />
            <div className="contact-notes">
              {content.sections.map((s) => (
                <section key={s.id} id={s.id}>
                  <h2>{s.title}</h2>
                  {s.body ? <p>{rich(s.body)}</p> : null}
                  {s.items?.length ? <ul>{s.items.map((it) => (<li key={it.title}><strong>{it.title}.</strong> {rich(it.body)}</li>))}</ul> : null}
                </section>
              ))}
            </div>
          </div>
        </article>
      </main>
      <SiteFooter config={config} />
    </>
  );
}
