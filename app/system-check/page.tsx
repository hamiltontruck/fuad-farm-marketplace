"use client";
import OperationsShell from "../../components/operations/OperationsShell";
import SystemCheckPanel from "../../components/operations/SystemCheckPanel";
import { useMarketplaceLanguage } from "../../lib/use-marketplace-language";
const copy = {
  "om": {
    "title": "Qorannoo sirnaa",
    "description": "Database, storage fi account mirkaneessi.",
    "back": "Gabaa"
  },
  "en": {
    "title": "System check",
    "description": "Check database, storage and account access.",
    "back": "Marketplace"
  },
  "am": {
    "title": "የስርዓት ምርመራ",
    "description": "የመረጃ ቋት፣ ማከማቻና መለያ መዳረሻ ያረጋግጡ።",
    "back": "ገበያ"
  }
};
export default function SystemCheckPage() {
  const t = copy[useMarketplaceLanguage()];
  return <OperationsShell eyebrow="FUAD SYSTEM" title={t.title} description={t.description} backLabel={t.back}><SystemCheckPanel /></OperationsShell>;
}
