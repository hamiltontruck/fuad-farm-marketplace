"use client";
import Link from "next/link";
import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { languageOptions } from "../../lib/i18n";
import { useMarketplaceLanguage, setMarketplaceLanguage } from "../../lib/use-marketplace-language";
const copy = {
  om: { nav:"Menu gabaa", home:"Mana", market:"Gabaa", post:"Maxxansi", orders:"Ajajoota", more:"Dabalata", saved:"Kuufaman", dashboard:"Dashboard", broker:"Dillaalaa", alerts:"Beeksisa", admin:"Admin", check:"Qorannoo", mine:"Maxxansa koo", language:"Afaan fili" },
  en: { nav:"Marketplace navigation", home:"Home", market:"Market", post:"Post", orders:"Orders", more:"More", saved:"Saved", dashboard:"Dashboard", broker:"Broker", alerts:"Alerts", admin:"Admin", check:"System check", mine:"My listings", language:"Choose language" },
  am: { nav:"የገበያ ምናሌ", home:"መነሻ", market:"ገበያ", post:"ለጥፍ", orders:"ትዕዛዞች", more:"ተጨማሪ", saved:"የተቀመጡ", dashboard:"ዳሽቦርድ", broker:"ደላላ", alerts:"ማሳወቂያ", admin:"አስተዳዳሪ", check:"ምርመራ", mine:"ማስታወቂያዎቼ", language:"ቋንቋ ይምረጡ" },
};
export default function MarketplaceControlBar() {
  const language = useMarketplaceLanguage();
  const pathname = usePathname();
  const t = copy[language];
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  const main = [["/","⌂",t.home],["/live-listings","▦",t.market],["/post","＋",t.post],["/orders","▤",t.orders]];
  const extra = [["/saved",t.saved],["/my-listings",t.mine],["/customer-dashboard",t.dashboard],["/broker-dashboard",t.broker],["/notifications",t.alerts],["/admin",t.admin],["/system-check",t.check]];
  return <nav className="ops-floating-nav fuad-bottom-nav" aria-label={t.nav}>
    {main.map(([href, glyph, label]) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}><span aria-hidden="true">{glyph}</span>{label}</Link>)}
    <details className="fuad-more" key={pathname}><summary><span aria-hidden="true">⋯</span>{t.more}</summary><div className="fuad-more-menu">
      <div className="fuad-language" role="group" aria-label={t.language}>{languageOptions.map(item => <button key={item.code} type="button" aria-pressed={language === item.code} onClick={() => setMarketplaceLanguage(item.code)}>{item.short}</button>)}</div>
      {extra.map(([href,label]) => <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>{label}</Link>)}
    </div></details>
  </nav>;
}
