"use client";
import { useMarketplaceLanguage } from "../../lib/use-marketplace-language";
import { operationText } from "../../lib/operations-copy";

import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";
import {
  createListing,
  deleteListingImages,
  getProfile,
  getSession,
  signOut,
  uploadListingImage,
  type SupabaseSession,
} from "../../lib/supabase-browser";
import ListingAdOptions, { listingDescription, ListingPhotoOrder } from "../marketplace/ListingAdOptions";
import SupabaseAuthCard from "./SupabaseAuthCard";

const categories = [
  { id: "mineral", label: "Albuuda / Mineral", icon: "🪨", accent: "violet" },
  { id: "electronics", label: "Elektirooniksii", icon: "💻", accent: "blue" },
  { id: "farm", label: "Oomisha qonnaa", icon: "🌾", accent: "green" },
  { id: "construction", label: "Meeshaa ijaarsaa", icon: "🏗️", accent: "orange" },
  { id: "property", label: "Mana fi lafa", icon: "🏠", accent: "rose" },
  { id: "manufactured", label: "Oomisha warshaa", icon: "🏭", accent: "slate" },
  { id: "broker", label: "Tajaajila broker", icon: "🤝", accent: "teal" },
  { id: "buyer", label: "Barbaacha bitataa", icon: "🛒", accent: "gold" },
  { id: "livestock", label: "Beeledaa fi Bu’a Beeladaa", icon: "🐄", accent: "brown" },
];

export default function DatabasePostForm() {
  const language = useMarketplaceLanguage();
  const tr = (value: string) => operationText(language, value);
  const [session, setSession] = useState<SupabaseSession | null | undefined>(undefined);
  const [transaction, setTransaction] = useState<"sell" | "buy" | "broker">("sell");
  const [category, setCategory] = useState("farm");
  const [title, setTitle] = useState("");
  const [price, setPrice] = useState("");
  const [priceSuffix, setPriceSuffix] = useState("total");
  const [condition, setCondition] = useState("New");
  const [location, setLocation] = useState("");
  const [seller, setSeller] = useState("");
  const [phone, setPhone] = useState("");
  const [description, setDescription] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [optionsVersion, setOptionsVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const selectedCategory = categories.find((item) => item.id === category) ?? categories[0];
  const previews = useMemo(() => files.map((file) => URL.createObjectURL(file)), [files]);

  useEffect(() => () => previews.forEach((url) => URL.revokeObjectURL(url)), [previews]);

  useEffect(() => {
    let active = true;
    void (async () => {
      const current = await getSession();
      if (!active) return;
      setSession(current);
      if (!current) return;
      try {
        const profile = await getProfile(current);
        if (!active) return;
        setSeller(profile?.full_name || String(current.user.user_metadata?.full_name ?? current.user.email ?? ""));
        setPhone(profile?.phone ?? "");
      } catch {
        setSeller(String(current.user.user_metadata?.full_name ?? current.user.email ?? ""));
      }
    })().catch((caught: unknown) => {
      if (active) setError(caught instanceof Error ? caught.message : "Account check failed.");
    });
    return () => { active = false; };
  }, []);

  function choosePhotos(event: ChangeEvent<HTMLInputElement>) {
    const selected = Array.from(event.target.files ?? []).slice(0, 5);
    setFiles(selected);
    const invalidType = selected.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type));
    const tooLarge = selected.some((file) => file.size > 5 * 1024 * 1024);
    setError(invalidType ? "JPG, PNG ykn WebP qofa filadhu." : tooLarge ? "Suuraan tokko 5 MB caaluu hin qabu." : "");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session) return;
    if (files.length < 1 || files.length > 5) {
      setError("Suuraa 1 hanga 5 filadhu.");
      return;
    }
    if (files.some((file) => !["image/jpeg", "image/png", "image/webp"].includes(file.type))) { setError("JPG, PNG ykn WebP qofa filadhu."); return; }
    if (files.some((file) => file.size > 5 * 1024 * 1024)) {
      setError("Suuraan tokko 5 MB caaluu hin qabu.");
      return;
    }

    const form = event.currentTarget;
    setBusy(true);
    setError("");
    setSuccess("");
    const uploadedUrls: string[] = [];
    try {
      const fullDescription = listingDescription(description, form, language);
      for (const file of files) {
        const uploaded = await uploadListingImage(session, file);
        uploadedUrls.push(uploaded.url);
      }

      const listing = await createListing(session, {
        title: title.trim(),
        category,
        category_label: selectedCategory.label,
        transaction,
        price: Number(price),
        price_suffix: priceSuffix,
        location: location.trim(),
        seller_name: seller.trim(),
        phone: phone.trim(),
        role_label: transaction === "broker" ? "Broker" : transaction === "buy" ? "Buyer" : "Seller",
        condition,
        description: fullDescription,
        image_urls: uploadedUrls,
      });

      setSuccess(`Maxxansi ${listing.title} Supabase database fi listing-images storage keessatti kuufameera.`);
      setTitle("");
      setPrice("");
      setLocation("");
      setDescription("");
      setFiles([]);
      setOptionsVersion((version) => version + 1);
      form.reset();
    } catch (caught) {
      if (uploadedUrls.length) {
        try { await deleteListingImages(session, uploadedUrls); } catch { /* best-effort rollback */ }
      }
      setError(caught instanceof Error ? caught.message : "Maxxansi hin milkoofne.");
    } finally {
      setBusy(false);
    }
  }

  if (session === undefined) return (
    <section className="ops-card">
      {error ? (
        <>
          <p className="ops-alert" role="alert">{tr(error)}</p>
          <button className="ops-button secondary" type="button" onClick={() => window.location.reload()}>{tr("Retry account check")}</button>
        </>
      ) : <p>{tr("Supabase account ilaalaa jira…")}</p>}
    </section>
  );
  if (!session) return <SupabaseAuthCard title="Maxxansa baasuuf FUAD account seeni" />;

  return (
    <form className="ops-card" onSubmit={submit}>
      <div className="ops-note">
        Account: <strong>{session.user.email}</strong>. Maxxansi Supabase database keessatti, suuraan <strong>listing-images</strong> Storage keessatti kuufama; browser hundarra mul&apos;ata.
      </div>
      <div className="ops-actions" style={{ marginTop: 12 }}>
        <button className="ops-button secondary" type="button" onClick={() => void signOut().then(() => window.location.reload())}>{tr("Logout")}</button>
      </div>
      <div className="ops-grid" style={{ marginTop: 18 }}>
        <label className="ops-field">{tr("Gosa daldalaa")}
          <select value={transaction} onChange={(event) => setTransaction(event.target.value as "sell" | "buy" | "broker")}>
            <option value="sell">{tr("Gurgurtaa")}</option><option value="buy">{tr("Barbaacha bitataa")}</option><option value="broker">{tr("Broker")}</option>
          </select>
        </label>
        <label className="ops-field">{tr("Category")}
          <select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option value={item.id} key={item.id}>{item.icon} {tr(item.label)}</option>)}</select>
        </label>
        <label className="ops-field ops-span-2">{tr("Mata-duree")}
          <input value={title} onChange={(event) => setTitle(event.target.value)} minLength={4} maxLength={120} required placeholder={tr("Fkn: Sibiila 12mm gurgurama")} />
        </label>
        <label className="ops-field">{tr("Gatii ETB")}
          <input type="number" min="0" value={price} onChange={(event) => setPrice(event.target.value)} required />
        </label>
        <label className="ops-field">{tr("Safartuu gatii")}
          <select value={priceSuffix} onChange={(event) => setPriceSuffix(event.target.value)}><option value="total">{tr("Waliigala")}</option><option value="kg">{tr("Kiiloo")}</option><option value="ton">{tr("Toonii")}</option><option value="piece">{tr("Tokko")}</option><option value="month">{tr("Ji'a")}</option><option value="percent">{tr("Komishinii %")}</option></select>
        </label>
        <label className="ops-field">{tr("Haala")}
          <select value={condition} onChange={(event) => setCondition(event.target.value)}><option value="New">{tr("New")}</option><option value="Used">{tr("Used")}</option><option value="Fresh">{tr("Fresh")}</option><option value="Available">{tr("Available")}</option><option value="Wanted">{tr("Wanted")}</option><option value="Service">{tr("Service")}</option></select>
        </label>
        <label className="ops-field">{tr("Bakka")}
          <input value={location} onChange={(event) => setLocation(event.target.value)} required placeholder="Adama" />
        </label>
        <label className="ops-field">{tr("Maqaa gurguraa/company")}
          <input value={seller} onChange={(event) => setSeller(event.target.value)} minLength={2} required />
        </label>
        <label className="ops-field">{tr("Bilbila")}
          <input value={phone} onChange={(event) => setPhone(event.target.value)} minLength={9} required placeholder="+2519..." />
        </label>
        <label className="ops-field ops-span-2">{tr("Ibsa")}
          <textarea value={description} onChange={(event) => setDescription(event.target.value)} minLength={12} rows={5} required placeholder={tr("Qulqullina, baay'ina, geejjiba fi odeeffannoo barbaachisaa...")} />
        </label>
        <label className="ops-field ops-span-2 ops-photo-input">{tr("Suuraa 1–5 (JPG, PNG, WebP; tokkoon 5 MB gadi)")}
          <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={choosePhotos} required />
        </label>
        <ListingPhotoOrder previews={previews} language={language} onCover={(index) => setFiles((current) => [current[index], ...current.filter((_, position) => position !== index)])} />
        <ListingAdOptions key={optionsVersion} language={language} />
      </div>
      {error && <p className="ops-alert" role="alert">{tr(error)}</p>}
      {success && <p className="ops-success">{success} <a href="/live-listings">{tr("Live marketplace ilaali →")}</a></p>}
      <div className="ops-actions"><button className="ops-button" type="submit" disabled={busy}>{busy ? tr("Suuraa fi maxxansa kuusaa jira…") : tr("Supabase keessatti maxxansi")}</button></div>
    </form>
  );
}
