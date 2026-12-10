"use client";
import OperationsShell from "../../components/operations/OperationsShell";
import NotificationsPanel from "../../components/operations/NotificationsPanel";
import { useMarketplaceLanguage } from "../../lib/use-marketplace-language";
const copy = {
  "om": {
    "title": "Beeksisa account",
    "description": "Jijjiirama maxxansaa fi hojii admin ilaali.",
    "back": "Gabaa"
  },
  "en": {
    "title": "Account notifications",
    "description": "View listing changes and moderation updates.",
    "back": "Marketplace"
  },
  "am": {
    "title": "የመለያ ማሳወቂያዎች",
    "description": "የማስታወቂያ ለውጥና የአስተዳዳሪ ማሳወቂያዎችን ይመልከቱ።",
    "back": "ገበያ"
  }
};
export default function NotificationsPage() {
  const t = copy[useMarketplaceLanguage()];
  return <OperationsShell eyebrow="FUAD ALERTS" title={t.title} description={t.description} backLabel={t.back}><NotificationsPanel /></OperationsShell>;
}
