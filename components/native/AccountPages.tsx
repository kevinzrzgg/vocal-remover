import { AccountArea } from "@/components/AccountArea";
import { Ctas, Section, Shell, type PageProps } from "./PageBits";
import { rich } from "@/lib/rich";
import { AccountPanel } from "./AccountPanel";

/** Sign-in: the Google button first, then what an account gives. */
export function SignInPage(props: PageProps) {
  const { content } = props;
  return (
    <Shell props={props} className="page page--account">
      <header className="page-head">
        <h1>{content.h1}</h1>
        {content.heroText ? <p className="lead">{rich(content.heroText)}</p> : null}
        <div className="account-start">
          <AccountArea />
        </div>
      </header>
      {content.sections.map((s) => (
        <Section key={s.id} s={s} />
      ))}
      <Ctas ctas={content.ctas} />
    </Shell>
  );
}

/** Account: the plan state and the portal link, then how signing in works. */
export function AccountPage(props: PageProps) {
  const { content } = props;
  return (
    <Shell props={props} className="page page--account">
      <header className="page-head">
        <h1>{content.h1}</h1>
        {content.heroText ? <p className="lead">{rich(content.heroText)}</p> : null}
      </header>
      <AccountPanel />
      {content.sections.map((s) => (
        <Section key={s.id} s={s} />
      ))}
      <Ctas ctas={content.ctas} />
    </Shell>
  );
}
