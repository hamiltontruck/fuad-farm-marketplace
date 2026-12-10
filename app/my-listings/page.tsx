"use client";
import OperationsShell from "../../components/operations/OperationsShell";
import MyListingsPanel from "../../components/operations/MyListingsPanel";
import { useMarketplaceLanguage } from "../../lib/use-marketplace-language";
const copy = {
  "om": {
    "title": "Maxxansa koo",
    "description": "Maxxansa kee ilaali, gulaali fi bulchi.",
    "back": "Gabaa"
  },
  "en": {
    "title": "My listings",
    "description": "View, edit and manage your listings.",
    "back": "Marketplace"
  },
  "am": {
    "title": "ማስታወቂያዎቼ",
    "description": "ማስታወቂያዎችዎን ይመልከቱ፣ ያርትዑ እና ያስተዳድሩ።",
    "back": "ገበያ"
  }
};
export default function MyListingsPage() {
  const t = copy[useMarketplaceLanguage()];
  return <OperationsShell eyebrow="FUAD LISTINGS" title={t.title} description={t.description} backLabel={t.back}><MyListingsPanel /></OperationsShell>;
}
