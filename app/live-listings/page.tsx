"use client";
import OperationsShell from "../../components/operations/OperationsShell";
import PublicListingsPanel from "../../components/operations/PublicListingsPanel";
import { useMarketplaceLanguage } from "../../lib/use-marketplace-language";
const copy = {
 om:{title:"Maxxansa kallattii",description:"Maxxansa fi suuraa gabaa yeroo tokko keessatti ilaali.",back:"Gabaa"},
 en:{title:"Cloud listings",description:"Browse live marketplace listings and photos.",back:"Marketplace"},
 am:{title:"የቀጥታ ማስታወቂያዎች",description:"የገበያ ማስታወቂያዎችንና ፎቶዎችን ይመልከቱ።",back:"ገበያ"}
};
export default function LiveListingsPage() {
 const t=copy[useMarketplaceLanguage()];
 return <OperationsShell eyebrow="FUAD SMART" title={t.title} description={t.description} backLabel={t.back}><PublicListingsPanel /></OperationsShell>;
}
