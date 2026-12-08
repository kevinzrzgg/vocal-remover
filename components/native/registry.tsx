import type { ComponentType } from "react";
import HomePage from "./HomePage";
import { PricingPage, AboutPage } from "./StandardPage";
import ContactPage from "./ContactPage";
import { makeLegalPage } from "./LegalPage";
import { SignInPage, AccountPage } from "./AccountPages";

export type NativePageProps = {
  route: import("@/lib/site-config").Route;
  content: import("@/lib/content").PageContent;
  config: import("@/lib/site-config").SiteConfig;
};

const privacy = makeLegalPage("Read the privacy policy");
const terms = makeLegalPage("Read the terms");
const cookies = makeLegalPage("Read the cookie policy");
const refund = makeLegalPage("Read the refund terms");

export const nativeRoutes: Record<string, ComponentType<NativePageProps>> = {
  "/": HomePage,
  "/pricing/": PricingPage,
  "/about/": AboutPage,
  "/contact/": ContactPage,
  "/privacy/": privacy,
  "/terms/": terms,
  "/cookies/": cookies,
  "/refund/": refund,
  "/signin/": SignInPage,
  "/account/": AccountPage,
};
