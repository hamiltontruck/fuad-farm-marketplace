"use client";
import OperationsShell from "../../components/operations/OperationsShell";
import DatabasePostForm from "../../components/operations/DatabasePostForm";
import { useMarketplaceLanguage } from "../../lib/use-marketplace-language";
const copy = {
  "om": {
    "title": "Maxxansa haaraa",
    "description": "Maxxansa fi suuraa kee gabaa irratti galchi.",
    "back": "Gabaa"
  },
  "en": {
    "title": "Create a listing",
    "description": "Publish a listing with photos to the marketplace.",
    "back": "Marketplace"
  },
  "am": {
    "title": "አዲስ ማስታወቂያ",
    "description": "ማስታወቂያዎን ከፎቶ ጋር በገበያው ላይ ያትሙ።",
    "back": "ገበያ"
  }
};
export default function PostPage() {
  const t = copy[useMarketplaceLanguage()];
  return <OperationsShell eyebrow="FUAD · SUPABASE" title={t.title} description={t.description} backLabel={t.back}><DatabasePostForm /></OperationsShell>;
}
