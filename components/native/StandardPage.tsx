import { BackToTool, Faq, Section, Shell, type PageProps } from "./PageBits";
import { uiStringsFor } from "@/lib/ui-strings";
import { rich } from "@/lib/rich";
import { ResultsThisWeek } from "./ResultsThisWeek";

/** Pricing: the pass (the cheapest way in), Practice and Batch side by side, each with its own checkout, then the table and the questions. */
const PLAN_PRICE: Record<string, { now: string; then: string; year: string }> = {
  "pass-7day": { now: "$2.99", then: "once, for 7 days", year: "" },
  practice: { now: "$3.99", then: "a month", year: "$39.99 a year ($3.33 a month, save 17%)" },
  batch: { now: "$5.99", then: "a month", year: "$59.99 a year ($5.00 a month, save 17%)" },
};
const PLAN_NOTE: Record<string, string> = {
  "pass-7day": "One song that has to be ready this week.",
  practice: "For one singer working through one song at a time.",
  batch: "For a teacher or a band preparing many songs at once.",
};
const CARD_ORDER = ["pass-7day", "practice", "batch"];
const CARD_COL: Record<string, number> = { "pass-7day": 3, practice: 1, batch: 2 };
const CARD_ROWS = ["Enhanced files", "Songs per batch"];

export function PricingPage(props: PageProps) {
  const { content } = props;
  const [plans, comparison, ...rest] = content.sections;
  const t = uiStringsFor(props.config.language || "en");
  const buys = [
    { id: "pass-7day", label: "The 7-Day Pass" },
    { id: "practice", label: "Practice" },
    { id: "batch", label: "Batch" },
  ];
  const table = comparison?.table;
  const cell = (row: number, col: number) => table?.rows?.[row]?.cells?.[col];
  return (
    <Shell props={props} className="inner pricing">
      <header className="page-head">
        <h1>{content.h1}</h1>
        <p className="lead">{rich(content.heroText)}</p>
      </header>
      {plans ? (
        <section className="block" id={plans.id}>
          <h2>{plans.title}</h2>
          {plans.body ? <div className="prose">{rich(plans.body)}</div> : null}
          <ul className="plans">
            {CARD_ORDER.map((id) => {
              const m = buys.find((b) => b.id === id);
              if (!m) return null;
              const price = PLAN_PRICE[id] ?? { now: "", then: "", year: "" };
              const name = m.label;
              return (
                <li className="plan" key={id}>
                  {id === "batch" ? <p className="plan-tag">Recommended</p> : null}
                  <h3>{name}</h3>
                  <p className="price">
                    <strong>{price.now}</strong>
                    <small>{price.then}</small>
                  </p>
                  {id === "practice" ? <p className="plan-yearly">Practice keeps the plan for twelve months and covers files up to 20 minutes and 80 MB.</p> : null}
                  {price.year && id === "batch" ? <p className="plan-yearly">{price.year} billed once a year for Batch.</p> : null}
                  <p className="plan-note">{PLAN_NOTE[id]}</p>
                  <ul className="plan-feats">
                    {CARD_ROWS.map((r, k) => (
                      <li key={r}>
                        <span>{r}</span> {cell(k, CARD_COL[id])}
                      </li>
                    ))}
                  </ul>
                  <span className="btn btn-secondary plan-soon" data-shipsite-soon={id}>{t.planComingSoon}</span>
                  <ResultsThisWeek label={t.planResultsWeek} />
                </li>
              );
            })}
          </ul>
          <p className="plan-refund">{t.planRefundNote}</p>
        </section>
      ) : null}
      {comparison ? <Section key={comparison.id} s={comparison} /> : null}
      {rest.map((s) => (
        <Section key={s.id} s={s} />
      ))}
      <Faq faq={content.faq} />
      <BackToTool label="Reduce the vocals in my song" />
    </Shell>
  );
}

/** About: the story straight down, with its steps and its limits. */
export function AboutPage(props: PageProps) {
  const { content } = props;
  return (
    <Shell props={props} className="inner">
      <header className="page-head">
        <h1>{content.h1}</h1>
        <p className="lead">{rich(content.heroText)}</p>
      </header>
      {content.sections.map((s) => (
        <Section key={s.id} s={s} />
      ))}
      <Faq faq={content.faq} />
      <BackToTool label={content.ctas?.[0]?.label ?? "Reduce a song's vocal now"} />
    </Shell>
  );
}
