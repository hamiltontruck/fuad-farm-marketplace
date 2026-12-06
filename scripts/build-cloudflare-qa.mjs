import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

for (const name of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]) {
  if (!process.env[name]?.trim()) throw new Error(`Missing build variable: ${name}`);
}

execFileSync("npm", ["run", "build"], { stdio: "inherit" });

const configPath = "dist/server/wrangler.json";
const config = JSON.parse(readFileSync(configPath, "utf8"));

// This Worker uses Supabase for the marketplace. Sites-only bindings are
// placeholders tied to ChatGPT Sites and must not be deployed to this account.
config.name = "fuad-marketplace-qa";
config.d1_databases = [];
config.r2_buckets = [];
config.workers_dev = false;
config.preview_urls = false;
delete config.legacy_env;
config.previews = {};
writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n");
