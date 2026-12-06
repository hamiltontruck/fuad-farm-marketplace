"use client";

import { useState } from "react";
import type { Language } from "../../lib/i18n";

const copy = {
  om: {
    type: "Gosa oomishaa", quantity: "Baay’ina", video: "Linkii viidiyoo YouTube ykn Facebook",
    bulk: "Gatii jumlaa (ETB)", bulkMinimum: "Baay’ina jumlaa isa xiqqaa", negotiate: "Gatii irratti mari’achuun ni danda’amaa?",
    yes: "Eeyyee", no: "Lakki", unsure: "Hin murtoofne", delivery: "Geejjiba", deliveryName: "Maqaa geejjibaa",
    region: "Naannoo geejjibaa", daysFrom: "Guyyoota xiqqaa", daysTo: "Guyyoota ol’aanaa", fee: "Kaffaltii geejjibaa",
    feeFrom: "Kaffaltii xiqqaa (ETB)", feeTo: "Kaffaltii ol’aanaa (ETB)", free: "Bilisa",
    promotion: "Beeksisa kee ol kaasa", standard: "Maxxansa bilisaa", preview: "Filannoowwan beeksisaa ilaali",
    unavailable: "Kaffaltiin beeksisaa amma hin banamne.", close: "Cufi",
    invalidVideo: "Linkii HTTPS YouTube ykn Facebook sirrii galchi.", invalidRange: "Daangaan ol’aanaan isa xiqqaa gadi ta’uu hin qabu.",
    cover: "Suuraa jalqabaa", setCover: "Suuraa jalqabaa godhi",
  },
  en: {
    type: "Product type", quantity: "Quantity", video: "YouTube or Facebook video link",
    bulk: "Bulk price (ETB)", bulkMinimum: "Minimum bulk quantity", negotiate: "Open to negotiation?",
    yes: "Yes", no: "No", unsure: "Not sure", delivery: "Delivery", deliveryName: "Delivery name",
    region: "Delivery region", daysFrom: "Minimum days", daysTo: "Maximum days", fee: "Delivery fee",
    feeFrom: "Minimum fee (ETB)", feeTo: "Maximum fee (ETB)", free: "Free",
    promotion: "Promote your listing", standard: "Free listing", preview: "View promotion options",
    unavailable: "Paid promotion is currently unavailable.", close: "Close",
    invalidVideo: "Enter a valid HTTPS YouTube or Facebook link.", invalidRange: "The maximum must be at least the minimum.",
    cover: "Cover photo", setCover: "Set as cover",
  },
  am: {
    type: "የምርት ዓይነት", quantity: "ብዛት", video: "የዩቲዩብ ወይም ፌስቡክ ቪዲዮ አገናኝ",
    bulk: "የጅምላ ዋጋ (ብር)", bulkMinimum: "ዝቅተኛ የጅምላ ብዛት", negotiate: "ዋጋ መደራደር ይቻላል?",
    yes: "አዎ", no: "አይ", unsure: "እርግጠኛ አይደለሁም", delivery: "ማድረስ", deliveryName: "የማድረስ አገልግሎት ስም",
    region: "የማድረሻ ክልል", daysFrom: "ዝቅተኛ ቀናት", daysTo: "ከፍተኛ ቀናት", fee: "የማድረሻ ክፍያ",
    feeFrom: "ዝቅተኛ ክፍያ (ብር)", feeTo: "ከፍተኛ ክፍያ (ብር)", free: "ነፃ",
    promotion: "ማስታወቂያዎን ያስተዋውቁ", standard: "ነፃ ማስታወቂያ", preview: "የማስተዋወቂያ አማራጮችን ይመልከቱ",
    unavailable: "የማስተዋወቂያ ክፍያ በአሁኑ ጊዜ አይገኝም።", close: "ዝጋ",
    invalidVideo: "ትክክለኛ የዩቲዩብ ወይም ፌስቡክ HTTPS አገናኝ ያስገቡ።", invalidRange: "ከፍተኛው ከዝቅተኛው ማነስ የለበትም።",
    cover: "ዋና ፎቶ", setCover: "ዋና ፎቶ ያድርጉ",
  },
};

export function listingDescription(description: string, form: HTMLFormElement, language: Language) {
  const data = new FormData(form);
  const value = (key: string) => String(data.get(key) ?? "").trim();
  const t = copy[language];
  const video = value("adVideo");
  if (video) {
    const url = URL.canParse(video) ? new URL(video) : undefined;
    if (!url || url.protocol !== "https:" || url.username || url.password ||
        !/(^|\.)(youtube\.com|youtu\.be|facebook\.com|fb\.watch)$/.test(url.hostname)) {
      throw new Error(t.invalidVideo);
    }
  }
  const days = [value("adDaysFrom"), value("adDaysTo")];
  const fees = [value("adFeeFrom"), value("adFeeTo")];
  if ([days, fees].some(([from, to]) => from && to && Number(from) > Number(to))) {
    throw new Error(t.invalidRange);
  }
  const negotiation = value("adNegotiation");
  const delivery = value("adDeliveryName");
  const details = [
    value("adType") && `${t.type}: ${value("adType")}`,
    value("adQuantity") && `${t.quantity}: ${value("adQuantity")}`,
    video && `${t.video}: ${video}`,
    value("adBulk") && `${t.bulk}: ${value("adBulk")} · ${t.bulkMinimum}: ${value("adBulkMinimum")}`,
    negotiation && `${t.negotiate} ${negotiation === "yes" ? t.yes : negotiation === "no" ? t.no : t.unsure}`,
    delivery && `${t.delivery}: ${delivery} · ${value("adRegion")} · ${t.daysFrom}: ${days[0]} · ${t.daysTo}: ${days[1]} · ${t.fee}: ${fees[0] ? `ETB ${fees.join("–")}` : t.free}`,
  ].filter(Boolean);
  return [description.trim(), ...details].join("\n");
}

export function ListingPhotoOrder({ previews, language, onCover }: {
  previews: string[];
  language: Language;
  onCover: (index: number) => void;
}) {
  const t = copy[language];
  return <div className="fuad-ad-photos">
    {previews.map((url, index) => <div key={url}>
      {/* eslint-disable-next-line @next/next/no-img-element -- Local object URL */}
      <img src={url} alt={`${index + 1}`} />
      {index === 0 ? <span>{t.cover}</span> : <button type="button" onClick={() => onCover(index)}>{t.setCover}</button>}
    </div>)}
  </div>;
}

export default function ListingAdOptions({ language }: { language: Language }) {
  const t = copy[language];
  const [bulk, setBulk] = useState(false);
  const [delivery, setDelivery] = useState(false);
  const [charge, setCharge] = useState(false);
  const [promotion, setPromotion] = useState(false);

  return <div className="fuad-ad-options ops-span-2">
    <div className="fuad-ad-fields">
      <label className="ops-field">{t.type}<input name="adType" maxLength={80} /></label>
      <label className="ops-field">{t.quantity}<input name="adQuantity" type="number" min="1" step="1" /></label>
      <label className="ops-field">{t.video}<input name="adVideo" type="url" maxLength={500} /></label>
      <label className="ops-field">{t.negotiate}<select name="adNegotiation" defaultValue=""><option value="">—</option><option value="yes">{t.yes}</option><option value="no">{t.no}</option><option value="unsure">{t.unsure}</option></select></label>
    </div>
    <label className="fuad-ad-toggle"><input type="checkbox" checked={bulk} onChange={(event) => setBulk(event.target.checked)} />{t.bulk}</label>
    {bulk && <div className="fuad-ad-fields">
      <label className="ops-field">{t.bulk}<input name="adBulk" type="number" min="0.01" step="0.01" required /></label>
      <label className="ops-field">{t.bulkMinimum}<input name="adBulkMinimum" type="number" min="2" step="1" required /></label>
    </div>}
    <label className="fuad-ad-toggle"><input type="checkbox" checked={delivery} onChange={(event) => setDelivery(event.target.checked)} />{t.delivery}</label>
    {delivery && <>
      <div className="fuad-ad-fields">
        <label className="ops-field">{t.deliveryName}<input name="adDeliveryName" maxLength={80} required /></label>
        <label className="ops-field">{t.region}<input name="adRegion" maxLength={80} required /></label>
        <label className="ops-field">{t.daysFrom}<input name="adDaysFrom" type="number" min="0" step="1" required /></label>
        <label className="ops-field">{t.daysTo}<input name="adDaysTo" type="number" min="0" step="1" required /></label>
        <label className="ops-field">{t.fee}<select value={charge ? "paid" : "free"} onChange={(event) => setCharge(event.target.value === "paid")}><option value="free">{t.free}</option><option value="paid">{t.yes}</option></select></label>
      </div>
      {charge && <div className="fuad-ad-fields">
        <label className="ops-field">{t.feeFrom}<input name="adFeeFrom" type="number" min="0.01" step="0.01" required /></label>
        <label className="ops-field">{t.feeTo}<input name="adFeeTo" type="number" min="0.01" step="0.01" required /></label>
      </div>}
    </>}
    <section className="fuad-ad-promotion">
      <strong>{t.promotion}</strong>
      <span>{t.standard}</span>
      <button type="button" className="ops-button secondary" aria-expanded={promotion} onClick={() => setPromotion(!promotion)}>{promotion ? t.close : t.preview}</button>
      {promotion && <div>
        <p>TOP · {language === "om" ? "Guyyaa 7 / 30" : language === "am" ? "7 / 30 ቀናት" : "7 / 30 days"} · ETB 430 ({language === "om" ? "guyyaa 7" : language === "am" ? "7 ቀናት" : "7 days"})</p>
        <p>Boost Premium · {language === "om" ? "Guyyaa 28" : language === "am" ? "28 ቀናት" : "28 days"} · ETB 2,499</p>
        <p>{t.unavailable}</p>
      </div>}
    </section>
  </div>;
}
