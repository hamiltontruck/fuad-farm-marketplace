"use client";
import OperationsShell from "../../components/operations/OperationsShell";
import AdminPanel from "../../components/operations/AdminPanel";
import { useMarketplaceLanguage } from "../../lib/use-marketplace-language";
const copy = {
  "om": {
    "title": "Bulchiinsa gabaa",
    "description": "Maxxansa fi haala isaanii hayyama admin waliin to’adhu.",
    "back": "Gabaa"
  },
  "en": {
    "title": "Marketplace moderation",
    "description": "Manage listings and their status with admin permissions.",
    "back": "Marketplace"
  },
  "am": {
    "title": "የገበያ አስተዳደር",
    "description": "ማስታወቂያዎችንና ሁኔታቸውን በአስተዳዳሪ ፈቃድ ያስተዳድሩ።",
    "back": "ገበያ"
  }
};
export default function AdminPage() {
  const t = copy[useMarketplaceLanguage()];
  return <OperationsShell eyebrow="FUAD ADMIN" title={t.title} description={t.description} backLabel={t.back}><AdminPanel /></OperationsShell>;
}
