"use client";
import { useMarketplaceLanguage } from "../../lib/use-marketplace-language";
import { operationText } from "../../lib/operations-copy";

import { useEffect, useState } from "react";
import { checkSupabase } from "../../lib/supabase-browser";

type Health = {
  database: boolean;
  storage: boolean;
  signedIn: boolean;
  admin: boolean;
  errors: string[];
};

export default function SystemCheckPanel() {
  const language = useMarketplaceLanguage();
  const tr = (value: string) => operationText(language, value);
  const [health, setHealth] = useState<Health | null>(null);
  const [loading, setLoading] = useState(true);
  const [browserStorage, setBrowserStorage] = useState(false);

  async function run() {
    setLoading(true);
    try {
      const token = `fuad-test-${Date.now()}`;
      window.localStorage.setItem("fuad-system-check", token);
      setBrowserStorage(window.localStorage.getItem("fuad-system-check") === token);
      window.localStorage.removeItem("fuad-system-check");
      setHealth(await checkSupabase());
    } catch (error) {
      setHealth({ database: false, storage: false, signedIn: false, admin: false, errors: [error instanceof Error ? error.message : "System check failed."] });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void run(), 0);
    return () => window.clearTimeout(timer);
  }, []);

  const coreHealthy = Boolean(health?.database && health?.storage);

  return (
    <section className="ops-card">
      <div className="ops-note">{tr("Page kana Chrome, Firefox, Safari ykn mobile browser adda addaa irraa bani. Supabase Database fi listing-images Storage PASS yoo ta'an, data cloud keessatti browser hundarra qoodama.")}</div>
      <div className="ops-checks" style={{ marginTop: 18 }}>
        <div className="ops-check"><span>{tr("Browser local session capability")}</span><strong className={browserStorage ? "ok" : "fail"}>{browserStorage ? "PASS" : "FAIL"}</strong></div>
        <div className="ops-check" data-testid="supabase-database-check"><span>{tr("Supabase database")}</span><strong className={health?.database ? "ok" : "fail"}>{health?.database ? "PASS" : tr("NOT READY")}</strong></div>
        <div className="ops-check" data-testid="listing-images-storage-check"><span>{tr("listing-images Storage")}</span><strong className={health?.storage ? "ok" : "fail"}>{health?.storage ? "PASS" : tr("NOT READY")}</strong></div>
        <div className="ops-check"><span>{tr("FUAD account signed in")}</span><strong className={health?.signedIn ? "ok" : "fail"}>{health?.signedIn ? "PASS" : tr("OPTIONAL")}</strong></div>
        <div className="ops-check"><span>{tr("Supabase admin access")}</span><strong className={health?.admin ? "ok" : "fail"}>{health?.admin ? "PASS" : tr("NOT ADMIN")}</strong></div>
      </div>
      {loading && <p>{tr("Supabase system check fiigaa jira…")}</p>}
      {health?.errors.length ? <div className="ops-alert">{health.errors.map((error) => <div key={error}>{tr(error)}</div>)}</div> : null}
      {coreHealthy && <p className="ops-success">{tr("Supabase database fi photo storage hojii irra jiru.")}</p>}
      <div className="ops-actions"><button className="ops-button" type="button" onClick={() => void run()} disabled={loading}>{tr("Check again")}</button><a className="ops-button secondary" style={{ display: "inline-flex", alignItems: "center", textDecoration: "none" }} href="/post">{tr("Test post")}</a></div>
      <p style={{ color: "#64748b", marginTop: 18, overflowWrap: "anywhere" }}>Browser: {typeof navigator === "undefined" ? "server" : navigator.userAgent}</p>
    </section>
  );
}
