import { Ctas, Faq, Section, Shell, type PageProps } from "./PageBits";
import { rich } from "@/lib/rich";

/** One legal page: its title, what it says in sections, and the way back to the tool. */
function LegalPage(back: string) {
  return function Page(props: PageProps) {
    const { content } = props;
    return (
      <Shell props={props} className="inner legal">
        <header className="page-head">
          <h1>{content.h1}</h1>
          <p className="lead">{rich(content.heroText)}</p>
        </header>
        {content.sections.map((s) => (
          <Section key={s.id} s={s} />
        ))}
        <Faq faq={content.faq} />
        <section className="block back">
          <a className="btn btn-primary" href="/#tool">{back}</a>
        </section>
      </Shell>
    );
  };
}

export const PrivacyPage = LegalPage("Reduce a song's vocal now");
export const TermsPage = LegalPage("Reduce a song's vocal now");
export const CookiesPage = LegalPage("Reduce a song's vocal now");
export const RefundPage = LegalPage("Reduce a song's vocal now");
