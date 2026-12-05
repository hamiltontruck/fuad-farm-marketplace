"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { getSession, requestMarketplaceOrder } from "../../lib/supabase-browser";
import type { Language } from "../../lib/i18n";

export const orderCopy = {
  om: { order: "Ajaji", inbox: "Ajajoota", quantity: "Baay’ina", delivery: "Bakka geessummaa", send: "Gaaffii ergi", sending: "Ergaa jira…", close: "Cufi", login: "Ajaja erguuf account keetiin seeni.", success: "Gaaffiin ajajaa gurguraaf ergameera.", error: "Gaaffii erguun hin milkoofne. Irra deebi’i." },
  en: { order: "Order", inbox: "Orders", quantity: "Quantity", delivery: "Delivery location", send: "Send request", sending: "Sending…", close: "Close", login: "Sign in to send an order request.", success: "Your order request was sent to the seller.", error: "The request could not be sent. Please try again." },
  am: { order: "ይዘዙ", inbox: "ትዕዛዞች", quantity: "ብዛት", delivery: "የማድረሻ ቦታ", send: "ጥያቄ ይላኩ", sending: "በመላክ ላይ…", close: "ዝጋ", login: "ጥያቄ ለመላክ ወደ መለያዎ ይግቡ።", success: "የትዕዛዝ ጥያቄዎ ለሻጩ ተልኳል።", error: "ጥያቄው አልተላከም። እንደገና ይሞክሩ።" },
};

export default function OrderRequestForm({ listing, language, onClose, onSignIn }: {
  listing: { id: string; title: string };
  language: Language;
  onClose: () => void;
  onSignIn: () => void;
}) {
  const t = orderCopy[language];
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const pending = useRef<{ key: string; id: string } | null>(null);
  const submitting = useRef(false);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !submitting.current) onClose(); };
    document.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = previous; document.removeEventListener("keydown", onKey); };
  }, [onClose]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const data = new FormData(event.currentTarget);
    const quantity = Number(data.get("quantity"));
    const delivery = String(data.get("delivery") ?? "").trim();
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 1000000 || delivery.length < 3 || delivery.length > 200) {
      setError(t.error);
      return;
    }
    submitting.current = true;
    setBusy(true);
    setError("");
    try {
      const session = await getSession();
      if (!session) { setNeedsLogin(true); setError(t.login); return; }
      const key = JSON.stringify([quantity, delivery]);
      if (pending.current?.key !== key) pending.current = { key, id: crypto.randomUUID() };
      await requestMarketplaceOrder(session, pending.current.id, listing.id, quantity, delivery);
      setSent(true);
    } catch {
      setError(t.error);
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="flow-layer">
      <section className="flow-modal order-dialog" role="dialog" aria-modal="true" aria-labelledby="order-title">
        <button className="flow-close" type="button" onClick={onClose} disabled={busy} aria-label={t.close}>×</button>
        <h2 id="order-title">{t.order} · {listing.title}</h2>
        {sent ? <div className="order-fields"><p className="ops-success" role="status">{t.success}</p><Link className="ops-button" href="/orders">{t.inbox}</Link><button type="button" className="ops-button secondary" onClick={onClose}>{t.close}</button></div> : (
          <form onSubmit={submit} className="order-fields">
            <label>{t.quantity}<input name="quantity" type="number" required min="1" max="1000000" defaultValue="1" autoFocus /></label>
            <label>{t.delivery}<input name="delivery" required minLength={3} maxLength={200} /></label>
            {error && <p role="alert">{error}</p>}
            {needsLogin
              ? <button type="button" className="ops-button" onClick={onSignIn}>{t.login}</button>
              : <button type="submit" className="ops-button" disabled={busy}>{busy ? t.sending : t.send}</button>}
          </form>
        )}
      </section>
    </div>
  );
}
