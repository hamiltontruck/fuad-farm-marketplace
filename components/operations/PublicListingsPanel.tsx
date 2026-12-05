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

export default function PublicListingsPanel() {
  const language = useMarketplaceLanguage();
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
      setError("Post save gochuuf jalqaba FUAD account seeni.");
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
        setNotice("Post Saved keessaa haqameera.");
      } else {
        await saveListing(session, listing.id);
        setSavedIds((current) => new Set(current).add(listing.id));
        setNotice("Post Saved keessatti kuufameera.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Saved jijjiiruu hin dandeenye.");
    } finally {
      setBusyId(null);
    }
  }

  async function removePost(listing: DatabaseListing) {
    if (loading || busyId) return;
    if (!session || session.user.id !== listing.ownerId) {
      setError("Post kana haquuf account abbaa post sanaatiin seenuu qabda.");
      return;
    }
    if (!window.confirm("Post kana guutummaatti haquu? Suuraawwan isaa illee ni haqamu.")) return;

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
      setNotice("Post kee milkaa'inaan haqameera.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Post haquu hin dandeenye.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <section className="ops-card">
      <div className="ops-note">{"Maxxansi kun Supabase database irraa kallattiin dhufa; Chrome, Firefox, Safari, mobile fi computer irratti data tokko mul'ata."}</div>
      <div className="ops-grid ops-listing-search">
        <label className="ops-field ops-span-2">Marketplace search
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Meeshaa, category, seller ykn location barbaadi…" />
        </label>
        <label className="ops-field">Post type
          <select value={transaction} onChange={(event) => setTransaction(event.target.value)}>
            <option value="">All posts</option>
            <option value="buy">Buy requests</option>
            <option value="sell">For sale</option>
            <option value="broker">Broker services</option>
          </select>
        </label>
      </div>
      <div className="ops-actions">
        <button className="ops-button secondary" type="button" onClick={() => void loadListings()} disabled={loading || busyId !== null}>Refresh Supabase</button>
        <Link className="ops-button secondary" href="/my-listings">Maxxansa koo bulchi</Link>
        <Link className="ops-button secondary" href="/orders">{orderCopy[language].inbox}</Link>
        <Link className="ops-button secondary" href="/saved">♡ Saved{savedStatus === "ready" ? ` (${savedIds.size})` : ""}</Link>
      </div>
      {loading && <p>Supabase keessaa maxxansa fidaa jira…</p>}
      {listingsError && <p className="ops-alert" role="alert">{listingsError}</p>}
      {savedStatus === "loading" && <p role="status">Loading Saved posts…</p>}
      {savedStatus === "error" && (
        <div className="ops-note">
          <p role="status">Saved posts could not be loaded. You can still browse marketplace posts.</p>
          <button className="ops-button secondary" type="button" onClick={() => void loadSaved()} disabled={busyId !== null}>Retry Saved posts</button>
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
                    aria-label={isSaved ? "Saved keessaa haqi" : "Saved keessatti kuusi"}
                  >{saveBusy ? "…" : isSaved ? "♥ Saved" : "♡ Save"}</button>
                </div>
                <div className="fuad-live-price"><p><strong>ETB {Number(listing.price).toLocaleString()}</strong>{listing.priceSuffix !== "total" ? ` / ${listing.priceSuffix}` : ""} · {listing.location}</p>
                  {listing.transaction === "sell" && listing.status === "active" && !isOwner && <button className="ops-button" type="button" onClick={() => setOrderListing(listing)}>{orderCopy[language].order}</button>}</div>
                <p>{listing.description}</p>
                <p><strong>{listing.seller}</strong> · {listing.categoryLabel}</p>
                <div className="ops-meta"><span className={`ops-pill ${listing.status}`}>{listing.status}</span><span className="ops-pill">{listing.transaction}</span>{listing.images.length > 1 && <span className="ops-pill">{listing.images.length} photos</span>}{isOwner && <span className="ops-pill">Post kee</span>}</div>
                <div className="ops-actions">
                  <a className="ops-button" href={`tel:${listing.phone.replace(/\s/g, "")}`}>Contact seller</a>
                  {isOwner && (
                    <button
                      className="ops-button danger"
                      type="button"
                      onClick={() => void removePost(listing)}
                      disabled={loading || busyId !== null}
                      aria-busy={deleteBusy}
                    >
                      {deleteBusy ? "Haqaa jira…" : "Post haqi"}
                    </button>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
      {!loading && !listingsError && visible.length === 0 && <div className="ops-note">Maxxansi wal-simu hin argamne.</div>}
      {orderListing && <OrderRequestForm key={orderListing.id} listing={orderListing} language={language} onClose={() => setOrderListing(null)} onSignIn={() => {setLoginListing(orderListing); setOrderListing(null);}} />}
      {loginListing && <LocalLogin open account={null} language={language} onClose={() => setLoginListing(null)} onLogin={() => {setOrderListing(loginListing); setLoginListing(null); void loadSaved();}} onRegister={() => {window.location.href="/";}} />}
    </section>
  );
}
