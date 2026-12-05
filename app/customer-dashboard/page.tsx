"use client";
import OperationsShell from "../../components/operations/OperationsShell";
import MyListingsPanel from "../../components/operations/MyListingsPanel";
import { useMarketplaceLanguage } from "../../lib/use-marketplace-language";
const copy = {
  "om": {
    "title": "Daashboordii maamilaa",
    "description": "Maxxansa mataa keetii ilaali fi bulchi.",
    "back": "Gabaa"
  },
  "en": {
    "title": "Customer dashboard",
    "description": "View and manage your own listings.",
    "back": "Marketplace"
  },
  "am": {
    "title": "የደንበኛ ዳሽቦርድ",
    "description": "የራስዎን ማስታወቂያዎች ይመልከቱ እና ያስተዳድሩ።",
    "back": "ገበያ"
  }
};
export default function CustomerDashboardPage() {
  const t = copy[useMarketplaceLanguage()];
  return <OperationsShell eyebrow="FUAD CUSTOMER" title={t.title} description={t.description} backLabel={t.back}><MyListingsPanel /></OperationsShell>;
}
