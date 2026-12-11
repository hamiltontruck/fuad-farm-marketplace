import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const workerName = "fuad-farm-marketplace";
const supabaseOrigin = "https://wyoqgdgzrcgfhsdektxi.supabase.co";
const databaseName = "fuad-farm-marketplace-public-db";
const bucketName = "fuad-farm-marketplace-public-media";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const databaseId = process.env.FUAD_PUBLIC_D1_ID;

if (url !== supabaseOrigin) {
  throw new Error("NEXT_PUBLIC_SUPABASE_URL must match the isolated marketplace project.");
}
if (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key ?? "")) {
  throw new Error("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be a Supabase publishable key.");
}
const placeholderIds = new Set([
  "00000000-0000-0000-0000-000000000000",
  "00000000-0000-4000-8000-000000000000",
]);
if (!/^[a-f\d]{8}(?:-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(databaseId ?? "") ||
    placeholderIds.has(databaseId)) {
  throw new Error("FUAD_PUBLIC_D1_ID must be the UUID of the dedicated public Worker database.");
}

const response = await fetch(`${supabaseOrigin}/rest/v1/listings?select=id&limit=0`, {
  headers: { apikey: key },
  redirect: "manual",
  signal: AbortSignal.timeout(15000),
});
await response.body?.cancel();
if (!response.ok) {
  throw new Error(`Isolated Supabase publishable-key check failed (HTTP ${response.status}).`);
}

execFileSync("npm", ["run", "build"], { stdio: "inherit" });
const config = JSON.parse(readFileSync("dist/server/wrangler.json", "utf8"));
const { main, compatibility_date, compatibility_flags, assets, rules } = config;

writeFileSync("dist/server/wrangler.public.json", JSON.stringify({
  name: workerName,
  main,
  compatibility_date,
  compatibility_flags,
  assets,
  rules,
  workers_dev: true,
  preview_urls: false,
  d1_databases: [{ binding: "DB", database_name: databaseName, database_id: databaseId }],
  r2_buckets: [{ binding: "MEDIA", bucket_name: bucketName }],
  vars: {
    FUAD_PUBLIC_WORKER: "true",
    NEXT_PUBLIC_SUPABASE_URL: supabaseOrigin,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key,
  },
}, null, 2) + "\n");
console.log("Prepared isolated public Worker configuration. No deployment performed.");
