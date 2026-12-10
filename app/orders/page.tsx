"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import OperationsShell from "../../components/operations/OperationsShell";
import { fetchOrderRequests, getSession, type OrderRequest } from "../../lib/supabase-browser";
import { useMarketplaceLanguage } from "../../lib/use-marketplace-language";
import { orderCopy } from "../../components/orders/OrderRequestForm";
import LocalLogin from "../../components/auth/LocalLogin";
const copy = {
  om:{description:"Gaaffii ajajaa ergitee fi kan siif dhufe ilaali.",market:"Gabaa",all:"Hunda",sent:"Ergame",received:"Dhufe",refresh:"Haaromsi",loading:"Ajajoota fidaa jira…",empty:"Gaaffiin ajajaa hin jiru.",error:"Ajajoota fiduun hin milkoofne.",login:"Ajajoota ilaaluuf seeni.",request:"Gaaffii ajajaa",browse:"Gabaa ilaali",hint:"Kun gaaffii ajajaa qofa; kaffaltii miti."},
  en:{description:"See order requests you sent and received.",market:"Marketplace",all:"All",sent:"Sent",received:"Received",refresh:"Refresh",loading:"Loading orders…",empty:"No order requests yet.",error:"Unable to load orders.",login:"Sign in to view your orders.",request:"Order request",browse:"Browse marketplace",hint:"These are order requests, not payments."},
  am:{description:"የላኳቸውንና የተቀበሏቸውን የትዕዛዝ ጥያቄዎች ይመልከቱ።",market:"ገበያ",all:"ሁሉም",sent:"የተላኩ",received:"የተቀበሉ",refresh:"አድስ",loading:"ትዕዛዞች በመጫን ላይ…",empty:"የትዕዛዝ ጥያቄ የለም።",error:"ትዕዛዞችን ማግኘት አልተቻለም።",login:"ትዕዛዞችዎን ለማየት ይግቡ።",request:"የትዕዛዝ ጥያቄ",browse:"ገበያውን ይመልከቱ",hint:"እነዚህ የትዕዛዝ ጥያቄዎች እንጂ ክፍያዎች አይደሉም።"},
};
export default function OrdersPage() {
  const language = useMarketplaceLanguage();
  const t = copy[language], labels = orderCopy[language];
  const [orders,setOrders] = useState<OrderRequest[]>([]);
  const [userId,setUserId] = useState("");
  const [status,setStatus] = useState<"loading"|"ready"|"login"|"error">("loading");
  const [filter,setFilter] = useState<"all"|"sent"|"received">("all");
  const [loginOpen,setLoginOpen] = useState(false);
  const generation = useRef(0);
  const invalidate = useCallback(() => { generation.current++; }, []);
  const load = useCallback(async () => {
    const current = ++generation.current;
    setStatus("loading"); setOrders([]); setUserId("");
    try {
      const session = await getSession();
      if (current !== generation.current) return;
      if (!session) { setStatus("login"); return; }
      const requests = await fetchOrderRequests(session);
      if (current !== generation.current) return;
      setUserId(session.user.id);
      setOrders(requests.filter(order => order.buyer_id === session.user.id || order.seller_id === session.user.id));
      setStatus("ready");
    } catch { if (current === generation.current) setStatus("error"); }
  }, []);
  useEffect(() => {
    const timer = window.setTimeout(() => void load(),0);
    return () => { window.clearTimeout(timer); invalidate(); };
  }, [load, invalidate]);
  const sent = orders.filter(order => order.buyer_id === userId);
  const received = orders.filter(order => order.seller_id === userId);
  const visible = filter === "sent" ? sent : filter === "received" ? received : orders;
  return <OperationsShell eyebrow="FUAD SMART" title={labels.inbox} description={t.description} backLabel={t.market}>
    <section className="ops-card fuad-orders">
      <div className="ops-note">{t.hint}</div>
      <div className="fuad-order-tabs" role="group" aria-label={labels.inbox}>
        {(["all","sent","received"] as const).map(key => <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}><span>{t[key]}</span><strong>{status === "ready" ? (key === "all" ? orders.length : key === "sent" ? sent.length : received.length) : "—"}</strong></button>)}
      </div>
      <div className="ops-actions"><button type="button" className="ops-button secondary" disabled={status === "loading"} onClick={() => void load()}>{t.refresh}</button><Link className="ops-button secondary" href="/live-listings">{t.browse}</Link></div>
      {status === "loading" && <p role="status">{t.loading}</p>}
      {status === "error" && <p className="ops-alert" role="alert">{t.error}</p>}
      {status === "login" && <button type="button" className="ops-button" onClick={() => setLoginOpen(true)}>{t.login}</button>}
      {status === "ready" && visible.length === 0 && <p role="status">{t.empty}</p>}
      <div className="ops-list">{visible.map(order => <article key={order.id} className="fuad-order-card">
        <div className="fuad-order-card-head"><span className="ops-pill">{order.seller_id === userId ? t.received : t.sent}</span><time dateTime={order.created_at}>{new Date(order.created_at).toLocaleString(language === "om" ? "om-ET" : language === "am" ? "am-ET" : "en-ET")}</time></div>
        <h2>{order.listing_title}</h2>
        <dl><div><dt>{labels.quantity}</dt><dd>{order.quantity.toLocaleString()}</dd></div><div><dt>{labels.delivery}</dt><dd>{order.delivery_location}</dd></div></dl>
      </article>)}</div>
    </section>
    {loginOpen && <LocalLogin open account={null} language={language} onClose={() => setLoginOpen(false)} onLogin={() => {setLoginOpen(false); void load();}} onRegister={() => {window.location.href="/";}} />}
  </OperationsShell>;
}
