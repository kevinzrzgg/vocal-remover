import type { ComponentType } from "react";
import HomePage from "./HomePage";
import { PricingPage, AboutPage } from "./StandardPage";
import ContactPage from "./ContactPage";
import { PrivacyPage, TermsPage, CookiesPage, RefundPage } from "./LegalPage";

export type NativePageProps = {
  route: import("@/lib/site-config").Route;
  content: import("@/lib/content").PageContent;
  config: import("@/lib/site-config").SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativePageProps>> = {
  "/": HomePage,
  "/pricing/": PricingPage,
  "/about/": AboutPage,
  "/contact/": ContactPage,
  "/privacy/": PrivacyPage,
  "/terms/": TermsPage,
  "/cookies/": CookiesPage,
  "/refund/": RefundPage,
};
