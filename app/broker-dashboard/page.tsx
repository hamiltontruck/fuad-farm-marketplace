"use client";
import OperationsShell from "../../components/operations/OperationsShell";
import BrokerDashboardPanel from "../../components/operations/BrokerDashboardPanel";
import { useMarketplaceLanguage } from "../../lib/use-marketplace-language";
const copy = {
  "om": {
    "title": "Daashboordii dillaalaa",
    "description": "Maxxansa, haala hojii fi quunnamtii maamilaa ilaali.",
    "back": "Gabaa"
  },
  "en": {
    "title": "Broker operations dashboard",
    "description": "Manage broker listings, status and customer contacts.",
    "back": "Marketplace"
  },
  "am": {
    "title": "የደላላ ዳሽቦርድ",
    "description": "የደላላ ማስታወቂያ፣ ሁኔታና የደንበኛ ግንኙነት ያስተዳድሩ።",
    "back": "ገበያ"
  }
};
export default function BrokerDashboardPage() {
  const t = copy[useMarketplaceLanguage()];
  return <OperationsShell eyebrow="FUAD BROKER" title={t.title} description={t.description} backLabel={t.back}><BrokerDashboardPanel /></OperationsShell>;
}
