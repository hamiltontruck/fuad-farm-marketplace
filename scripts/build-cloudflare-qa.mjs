import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

const expectedProjectRef = "wyoqgdgzrcgfhsdektxi";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

for (const name of ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"]) {
  if (!process.env[name]?.trim()) throw new Error(`Missing build variable: ${name}`);
}

const projectUrl = new URL(supabaseUrl);
if (projectUrl.protocol !== "https:" || projectUrl.hostname !== `${expectedProjectRef}.supabase.co`) {
  throw new Error(`Cloudflare QA build must use the isolated Supabase project ${expectedProjectRef}.`);
}

if (publishableKey.startsWith("sb_secret_")) {
  throw new Error("Cloudflare QA build requires a publishable key, not a secret key.");
}

const jwtPayload = publishableKey.split(".")[1];
if (jwtPayload) {
  try {
    const claims = JSON.parse(Buffer.from(jwtPayload, "base64url").toString("utf8"));
    if (claims.role === "service_role") {
      throw new Error("Cloudflare QA build refuses a service-role key.");
    }
  } catch (error) {
    if (error instanceof Error && error.message.includes("service-role key")) throw error;
  }
}

const healthResponse = await fetch(`${projectUrl.origin}/auth/v1/health`, {
  headers: {
    apikey: publishableKey,
    Authorization: `Bearer ${publishableKey}`,
  },
  signal: AbortSignal.timeout(20000),
});
if (!healthResponse.ok) {
  throw new Error(`Isolated Supabase Auth health check failed with HTTP ${healthResponse.status}.`);
}

const sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim();
if (!/^[0-9a-f]{40}$/.test(sourceCommit)) throw new Error("Could not identify the QA source commit.");

execFileSync("npm", ["run", "build"], { stdio: "inherit" });

const configPath = "dist/server/wrangler.json";
const config = JSON.parse(readFileSync(configPath, "utf8"));

function setQaSupabaseVariables(target) {
  target.vars ??= {};
  target.vars.FUAD_QA_SOURCE_COMMIT = sourceCommit;
  target.vars.NEXT_PUBLIC_SUPABASE_URL = projectUrl.origin;
  target.vars.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = publishableKey;
}

setQaSupabaseVariables(config);
for (const environment of Object.values(config.env ?? {})) {
  setQaSupabaseVariables(environment);
}

// This Worker uses Supabase for the marketplace. Sites-only bindings are
// placeholders tied to ChatGPT Sites and must not be deployed to this account.
config.name = "fuad-marketplace-qa";
config.d1_databases = [];
config.r2_buckets = [];
config.workers_dev = false;
config.preview_urls = true;
delete config.legacy_env;
// Preview bindings are separate from top-level Worker bindings.
config.previews = {};
setQaSupabaseVariables(config.previews);
writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n");
