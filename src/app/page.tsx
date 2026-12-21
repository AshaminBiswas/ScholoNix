import type { Metadata } from "next";
import { HomePage } from "@/modules/marketing/components/landing-page";
import { platformPlansService } from "@/server/platform/platform-plans-service";

export const dynamic = "force-static";
export const revalidate = 300;

export const metadata: Metadata = {
  title: "ScholoNix | Run Your School Smarter, Simpler & More Efficiently",
  description:
    "ScholoNix - A complete cloud-based school management platform for schools to manage admissions, student lifecycle, attendance, fees, examinations, staff, and parent communication.",
  keywords: [
    "ScholoNix",
    "school management software",
    "school erp india",
    "student information system",
    "school attendance",
    "fee management saas",
    "cbse school portal",
  ],
  openGraph: {
    title: "ScholoNix | Run Your School Smarter, Simpler & More Efficiently",
    description:
      "All-in-one school management platform for schools across India. Digitize admissions, fees, attendance, and academics with ScholoNix.",
    url: "https://scholonix.com",
    siteName: "ScholoNix",
    type: "website",
  },
};

export default async function RootHomePage() {
  const { plans, settings } = await platformPlansService.listPublicPlansAndSettings();
  const pricedPlans = plans.filter((p) => !p.isCustomPricing && p.monthlyPaise > 0);
  const minMonthlyPaise =
    pricedPlans.length > 0 ? Math.min(...pricedPlans.map((p) => p.monthlyPaise)) : 199_900;

  const overrideRupees = settings.landingPricingConfig?.startingPriceOverrideRupees;
  const computedRupees =
    typeof overrideRupees === "number" && Number.isFinite(overrideRupees)
      ? overrideRupees
      : Math.round(minMonthlyPaise / 100);

  return (
    <HomePage
      startingMonthlyPriceRupees={computedRupees}
      currencySymbol={settings.currencySymbol || "₹"}
      showPricingOnWebsite={settings.showPricingOnWebsite}
      landingPricing={settings.landingPricingConfig}
    />
  );
}
