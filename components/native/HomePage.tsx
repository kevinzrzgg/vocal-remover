import VocalRemover from "@/components/tool/VocalRemover";
import { BackToTool, Faq, Section, Shell, type PageProps } from "./PageBits";
import { rich } from "@/lib/rich";

/** The home: the wall in pink, the headline, the tool, then the questions in order. */
export default function HomePage(props: PageProps) {
  const { content } = props;
  const [tool, ...rest] = content.sections;
  // One sentence above the tool; the rest of the lede sits under it, so the tool starts high.
  const cut = content.heroText.indexOf(". ");
  const lede = cut > 0 ? content.heroText.slice(0, cut + 1) : content.heroText;
  const after = cut > 0 ? content.heroText.slice(cut + 2) : "";
  return (
    <Shell props={props} className="home">
      <section className="wall" aria-labelledby="home-title">
        <h1 id="home-title">{content.h1}</h1>
        <p className="lead">{lede}</p>
        <VocalRemover />
        {after ? <p className="lead lead--after">{after}</p> : null}
      </section>
      {tool?.body ? (
        <section className="block" id={tool.id}>
          <div className="prose prose--lead">{rich(tool.body)}</div>
        </section>
      ) : null}
      {rest.map((s) =>
        s.id === "start-now" ? (
          <Section key={s.id} s={s}>
            <BackToTool label={content.ctas?.[0]?.label ?? "Reduce the vocals"} />
          </Section>
        ) : (
          <Section key={s.id} s={s} />
        ),
      )}
      <Faq faq={content.faq} />
      <BackToTool label={content.ctas?.[0]?.label ?? "Reduce the vocals"} />
    </Shell>
  );
}
