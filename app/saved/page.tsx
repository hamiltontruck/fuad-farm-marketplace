"use client";
import OperationsShell from "../../components/operations/OperationsShell";
import SavedListingsPanel from "../../components/operations/SavedListingsPanel";
import { useMarketplaceLanguage } from "../../lib/use-marketplace-language";
const copy = {
  "om": {
    "title": "Maxxansa kuufaman",
    "description": "Maxxansa barbaachisaa account kee keessatti kuusi.",
    "back": "Gabaa"
  },
  "en": {
    "title": "Saved marketplace posts",
    "description": "Keep useful listings in your account.",
    "back": "Marketplace"
  },
  "am": {
    "title": "የተቀመጡ ማስታወቂያዎች",
    "description": "ጠቃሚ ማስታወቂያዎችን በመለያዎ ያስቀምጡ።",
    "back": "ገበያ"
  }
};
export default function SavedListingsPage() {
  const t = copy[useMarketplaceLanguage()];
  return <OperationsShell eyebrow="FUAD SAVED" title={t.title} description={t.description} backLabel={t.back}><SavedListingsPanel /></OperationsShell>;
}
