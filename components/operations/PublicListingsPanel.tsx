"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  deleteListing,
  deleteListingImages,
  fetchPublicListings,
  fetchSavedListingIds,
  getSession,
  saveListing,
  unsaveListing,
  type SupabaseSession,
} from "../../lib/supabase-browser";
import type { DatabaseListing } from "./types";
import OrderRequestForm, { orderCopy } from "../orders/OrderRequestForm";
import LocalLogin from "../auth/LocalLogin";
import { useMarketplaceLanguage } from "../../lib/use-marketplace-language";

const copy = {
  "om": {
    "note": "Maxxansi kallattiin database irraa dhufa.",
    "search": "Gabaa barbaadi",
    "placeholder": "Meeshaa, gurguraa ykn bakka barbaadi…",
    "type": "Gosa maxxansaa",
    "all": "Hunda",
    "buy": "Bitannaaf",
    "sell": "Gurgurtaaf",
    "broker": "Tajaajila dillaalaa",
    "refresh": "Haaromsi",
    "mine": "Maxxansa koo",
    "saved": "Kuufaman",
    "loading": "Maxxansa fidaa jira…",
    "savedLoading": "Kuufaman fidaa jira…",
    "savedError": "Kuufaman fiduun hin milkoofne. Gabaa ilaaluu dandeessa.",
    "retry": "Irra deebi’i",
    "signIn": "Maxxansa kuusuuf seeni.",
    "removed": "Kuufamaa keessaa haqameera.",
    "added": "Maxxansi kuufameera.",
    "saveError": "Kuufamaa jijjiiruun hin milkoofne.",
    "ownerError": "Abbaa maxxansaa ta’uun barbaachisa.",
    "confirm": "Maxxansa kana fi suuraawwan isaa haquu?",
    "deleted": "Maxxansi haqameera.",
    "deleteError": "Maxxansa haquun hin milkoofne.",
    "unsave": "Kuufamaa keessaa haqi",
    "save": "Kuusi",
    "photos": "Suuraawwan",
    "owner": "Maxxansa kee",
    "call": "Bilbili",
    "deleting": "Haqaa jira…",
    "delete": "Haqi",
    "empty": "Maxxansi wal-simu hin argamne.",
    "loadError": "Maxxansa fiduun hin milkoofne.",
    "active": "Hojii irra",
    "pending": "Eeggataa",
    "sold": "Gurgurame",
    "hidden": "Dhoksame"
  },
  "en": {
    "note": "Listings are loaded directly from the marketplace database.",
    "search": "Marketplace search",
    "placeholder": "Search product, seller or location…",
    "type": "Post type",
    "all": "All posts",
    "buy": "Buy requests",
    "sell": "For sale",
    "broker": "Broker services",
    "refresh": "Refresh",
    "mine": "My listings",
    "saved": "Saved",
    "loading": "Loading listings…",
    "savedLoading": "Loading Saved posts…",
    "savedError": "Saved posts could not be loaded. You can still browse marketplace posts.",
    "retry": "Retry Saved posts",
    "signIn": "Sign in to save a post.",
    "removed": "Removed from Saved.",
    "added": "Post saved.",
    "saveError": "Unable to update Saved.",
    "ownerError": "Only the listing owner can delete this post.",
    "confirm": "Delete this listing and its photos?",
    "deleted": "Listing deleted.",
    "deleteError": "Unable to delete listing.",
    "unsave": "Remove from Saved",
    "save": "Save",
    "photos": "Photos",
    "owner": "Your listing",
    "call": "Call seller",
    "deleting": "Deleting…",
    "delete": "Delete post",
    "empty": "No matching listings.",
    "loadError": "Unable to load listings.",
    "active": "Active",
    "pending": "Pending",
    "sold": "Sold",
    "hidden": "Hidden"
  },
  "am": {
    "note": "ማስታወቂያዎች በቀጥታ ከመረጃ ቋት ይመጣሉ።",
    "search": "ገበያ ውስጥ ፈልግ",
    "placeholder": "ምርት፣ ሻጭ ወይም ቦታ ይፈልጉ…",
    "type": "የማስታወቂያ ዓይነት",
    "all": "ሁሉም",
    "buy": "የግዢ ጥያቄ",
    "sell": "ለሽያጭ",
    "broker": "የደላላ አገልግሎት",
    "refresh": "አድስ",
    "mine": "ማስታወቂያዎቼ",
    "saved": "የተቀመጡ",
    "loading": "ማስታወቂያዎች በመጫን ላይ…",
    "savedLoading": "የተቀመጡት በመጫን ላይ…",
    "savedError": "የተቀመጡትን ማግኘት አልተቻለም። ገበያውን ማየት ይችላሉ።",
    "retry": "ደግመው ይሞክሩ",
    "signIn": "ለማስቀመጥ ይግቡ።",
    "removed": "ከተቀመጡት ተወግዷል።",
    "added": "ማስታወቂያው ተቀምጧል።",
    "saveError": "ማስቀመጥ አልተቻለም።",
    "ownerError": "ባለቤቱ ብቻ ማጥፋት ይችላል።",
    "confirm": "ማስታወቂያውንና ፎቶዎቹን ያጥፉ?",
    "deleted": "ማስታወቂያው ተሰርዟል።",
    "deleteError": "ማጥፋት አልተቻለም።",
    "unsave": "ከተቀመጡት አስወግድ",
    "save": "አስቀምጥ",
    "photos": "ፎቶዎች",
    "owner": "የእርስዎ ማስታወቂያ",
    "call": "ወደ ሻጩ ይደውሉ",
    "deleting": "በማጥፋት ላይ…",
    "delete": "አጥፋ",
    "empty": "ተዛማጅ ማስታወቂያ የለም።",
    "loadError": "ማስታወቂያዎችን ማግኘት አልተቻለም።",
    "active": "ንቁ",
    "pending": "በመጠባበቅ ላይ",
    "sold": "የተሸጠ",
    "hidden": "የተደበቀ"
  }
};

export default function PublicListingsPanel() {
  const language = useMarketplaceLanguage();
  const t = copy[language];
  const [orderListing, setOrderListing] = useState<DatabaseListing | null>(null);
  const [loginListing, setLoginListing] = useState<DatabaseListing | null>(null);
  const [listings, setListings] = useState<DatabaseListing[]>([]);
  const [session, setSession] = useState<SupabaseSession | null>(null);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [transaction, setTransaction] = useState("");
  const [loading, setLoading] = useState(true);
  const [listingsError, setListingsError] = useState("");
  const [savedStatus, setSavedStatus] = useState<"loading" | "ready" | "error">("loading");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const loadListings = useCallback(async () => {
    setLoading(true);
    setListingsError("");
    try {
      setListings(await fetchPublicListings());
    } catch (caught) {
      setListingsError(caught instanceof Error ? caught.message : "Listings load failed.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSaved = useCallback(async () => {
    setSavedStatus("loading");
    setSession(null);
    setSavedIds(new Set());
    let activeSession: SupabaseSession | null = null;
    try {
      activeSession = await getSession();
      setSession(activeSession);
      const nextSavedIds = activeSession ? await fetchSavedListingIds(activeSession) : [];
      setSavedIds(new Set(nextSavedIds));
      setSavedStatus("ready");
    } catch {
      setSession(activeSession);
      setSavedIds(new Set());
      setSavedStatus("error");
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadListings();
      void loadSaved();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadListings, loadSaved]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return listings.filter((listing) => {
      const haystack = `${listing.title} ${listing.categoryLabel} ${listing.location} ${listing.seller}`.toLowerCase();
      return (!transaction || listing.transaction === transaction) && (!needle || haystack.includes(needle));
    });
  }, [listings, query, transaction]);

  async function toggleSaved(listing: DatabaseListing) {
    if (savedStatus !== "ready" || busyId) return;
    if (!session) {
      setError(t.signIn);
      return;
    }

    const isSaved = savedIds.has(listing.id);
    setBusyId(`save:${listing.id}`);
    setError("");
    setNotice("");
    try {
      if (isSaved) {
        await unsaveListing(session, listing.id);
        setSavedIds((current) => {
          const next = new Set(current);
          next.delete(listing.id);
          return next;
        });
        setNotice(t.removed);
      } else {
        await saveListing(session, listing.id);
        setSavedIds((current) => new Set(current).add(listing.id));
        setNotice(t.added);
      }
    } catch {
      setError(t.saveError);
    } finally {
      setBusyId(null);
    }
  }

  async function removePost(listing: DatabaseListing) {
    if (loading || busyId) return;
    if (!session || session.user.id !== listing.ownerId) {
      setError(t.ownerError);
      return;
    }
    if (!window.confirm(t.confirm)) return;

    setBusyId(`delete:${listing.id}`);
    setError("");
    setNotice("");
    try {
      await deleteListing(session, listing.id);
      try {
        await deleteListingImages(session, listing.images);
      } catch {
        // The database row is already deleted. A storage cleanup failure must not restore the post.
      }
      setListings((current) => current.filter((item) => item.id !== listing.id));
      setSavedIds((current) => {
        const next = new Set(current);
        next.delete(listing.id);
        return next;
      });
      setNotice(t.deleted);
    } catch {
      setError(t.deleteError);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="ops-card">
      <div className="ops-note">{t.note}</div>
      <div className="ops-grid ops-listing-search">
        <label className="ops-field ops-span-2">{t.search}
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={t.placeholder} />
        </label>
        <label className="ops-field">{t.type}
          <select value={transaction} onChange={(event) => setTransaction(event.target.value)}>
            <option value="">{t.all}</option>
            <option value="buy">{t.buy}</option>
            <option value="sell">{t.sell}</option>
            <option value="broker">{t.broker}</option>
          </select>
        </label>
      </div>
      <div className="ops-actions">
        <button className="ops-button secondary" type="button" onClick={() => void loadListings()} disabled={loading || busyId !== null}>{t.refresh}</button>
        <Link className="ops-button secondary" href="/my-listings">{t.mine}</Link>
        <Link className="ops-button secondary" href="/orders">{orderCopy[language].inbox}</Link>
        <Link className="ops-button secondary" href="/saved">♡ {t.saved}{savedStatus === "ready" ? ` (${savedIds.size})` : ""}</Link>
      </div>
      {loading && <p role="status">{t.loading}</p>}
      {listingsError && <p className="ops-alert" role="alert">{t.loadError}</p>}
      {savedStatus === "loading" && <p role="status">{t.savedLoading}</p>}
      {savedStatus === "error" && (
        <div className="ops-note">
          <p role="status">{t.savedError}</p>
          <button className="ops-button secondary" type="button" onClick={() => void loadSaved()} disabled={busyId !== null}>{t.retry}</button>
        </div>
      )}
      {notice && <p className="ops-success" role="status">{notice}</p>}
      {error && <p className="ops-alert" role="alert">{error}</p>}
      <div className="ops-list">
        {visible.map((listing) => {
          const isOwner = session?.user.id === listing.ownerId;
          const isSaved = savedIds.has(listing.id);
          const saveBusy = busyId === `save:${listing.id}`;
          const deleteBusy = busyId === `delete:${listing.id}`;
          return (
            <article className="ops-listing" key={listing.id}>
              <div>{listing.images[0] ? <img className="ops-listing-image" src={listing.images[0]} alt={listing.title} loading="lazy" decoding="async" /> : <div className="ops-listing-placeholder">{listing.icon}</div>}</div>
              <div>
                <div className="ops-listing-title-row">
                  <h3>{listing.title}</h3>
                  <button
                    className={`ops-save-button${isSaved ? " active" : ""}`}
                    type="button"
                    onClick={() => void toggleSaved(listing)}
                    disabled={savedStatus !== "ready" || busyId !== null}
                    aria-pressed={isSaved}
                    aria-label={isSaved ? t.unsave : t.save}
                  >{saveBusy ? "…" : isSaved ? `♥ ${t.saved}` : `♡ ${t.save}`}</button>
                </div>
                <div className="fuad-live-price"><p><strong>ETB {Number(listing.price).toLocaleString()}</strong>{listing.priceSuffix !== "total" ? ` / ${listing.priceSuffix}` : ""} · {listing.location}</p>
                  {listing.transaction === "sell" && listing.status === "active" && !isOwner && <button className="ops-button" type="button" onClick={() => setOrderListing(listing)}>{orderCopy[language].order}</button>}</div>
                <p>{listing.description}</p>
                <p><strong>{listing.seller}</strong> · {listing.categoryLabel}</p>
                <div className="ops-meta"><span className="ops-pill" data-status={listing.status}>{t[listing.status]}</span><span className="ops-pill">{listing.transaction === "sell" ? t.sell : listing.transaction === "buy" ? t.buy : listing.transaction === "broker" ? t.broker : listing.transaction}</span>{listing.images.length > 1 && <span className="ops-pill">{listing.images.length} {t.photos}</span>}{isOwner && <span className="ops-pill">{t.owner}</span>}</div>
                <div className="ops-actions">
                  <a className="ops-button" href={`tel:${listing.phone.replace(/\s/g, "")}`}>{t.call}</a>
                  {isOwner && (
                    <button
                      className="ops-button danger"
                      type="button"
                      onClick={() => void removePost(listing)}
                      disabled={loading || busyId !== null}
                      aria-busy={deleteBusy}
                    >
                      {deleteBusy ? t.deleting : t.delete}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {!loading && !listingsError && visible.length === 0 && <div className="ops-note">{t.empty}</div>}
      {orderListing && <OrderRequestForm key={orderListing.id} listing={orderListing} language={language} onClose={() => setOrderListing(null)} onSignIn={() => {setLoginListing(orderListing); setOrderListing(null);}} />}
      {loginListing && <LocalLogin open account={null} language={language} onClose={() => setLoginListing(null)} onLogin={() => {setOrderListing(loginListing); setLoginListing(null); void loadSaved();}} onRegister={() => {window.location.href="/";}} />}
    </section>
  );
}
