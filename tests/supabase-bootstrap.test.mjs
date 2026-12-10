import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const migrationDir = path.join(root, "supabase", "migrations");
const read = (file) => readFileSync(path.join(root, file), "utf8");
const base = read("supabase/migrations/20261207000100_qa_base_schema.sql");
const admin = read("supabase/migrations/20261207000200_private_admin_helper.sql");
const storage = read("supabase/migrations/20261207000900_listing_images_storage.sql");
const securityTests = read("supabase/tests/qa_security.test.sql");
const cloudQa = read("tests/supabase-cloud-qa.mjs");
const cloudBrowserQa = read("tests/supabase-cloud-browser-qa.mjs");
const qaWorkflow = read(".github/workflows/supabase-qa.yml");
const systemCheckPanel = read("components/operations/SystemCheckPanel.tsx");

const mirrors = [
  ["drizzle/0003_harden_owner_updates.sql", "20261207000300_profile_listing_rls.sql"],
  ["drizzle/0004_saved_broker_notifications.sql", "20261207000400_saved_moderation_notifications.sql"],
  ["drizzle/0005_revoke_anon_moderation_rpc.sql", "20261207000500_revoke_anon_moderation_rpc.sql"],
  ["drizzle/0006_index_moderation_notification_foreign_keys.sql", "20261207000600_moderation_indexes.sql"],
  ["drizzle/0007_consolidate_markets_rls.sql", "20261207000700_markets_rls.sql"],
  ["drizzle/0008_order_requests.sql", "20261207000800_order_requests.sql"],
];

test("QA migrations are ordered and include every application migration", () => {
  const files = readdirSync(migrationDir).filter((file) => file.endsWith(".sql")).sort();
  assert.deepEqual(files, [
    "20261207000100_qa_base_schema.sql",
    "20261207000200_private_admin_helper.sql",
    "20261207000300_profile_listing_rls.sql",
    "20261207000400_saved_moderation_notifications.sql",
    "20261207000500_revoke_anon_moderation_rpc.sql",
    "20261207000600_moderation_indexes.sql",
    "20261207000700_markets_rls.sql",
    "20261207000800_order_requests.sql",
    "20261207000900_listing_images_storage.sql",
  ]);
});

test("isolated QA pins the previously successful Supabase CLI release", () => {
  assert.match(qaWorkflow, /runs-on: ubuntu-24\.04/);
  assert.match(qaWorkflow, /uses: supabase\/setup-cli@v1\s+with:\s+version: 3\.5\.0/);
  assert.doesNotMatch(qaWorkflow, /uses: supabase\/setup-cli@v1\s+with:\s+version: latest/);
  assert.match(qaWorkflow, /playwright@1\.56\.1/);
});

test("Postgres migration mirrors stay identical to reviewed SQL sources", () => {
  for (const [source, target] of mirrors) {
    assert.equal(
      readFileSync(path.join(root, source), "utf8"),
      readFileSync(path.join(migrationDir, target), "utf8"),
      `${target} must remain synchronized with ${source}`,
    );
  }
});

test("QA base schema includes the application contract and safe signup trigger", () => {
  for (const token of [
    "create table public.profiles",
    "create table public.listings",
    "create table public.markets",
    "image_urls jsonb",
    "market_country text",
    "is_admin boolean not null default false",
    "create function public.handle_new_auth_user()",
    "security definer",
    "set search_path = ''",
    "false\n  )\n  on conflict (id) do nothing",
  ]) assert.ok(base.includes(token), `QA base migration must contain ${token}`);
  assert.match(base, /listings_market_country_created_at_idx/);
  assert.doesNotMatch(base, /voebwdpwwibghfydgawa|gdckzjtneidkngfjfjlx|service_role/i);
});

test("admin helper is definer-scoped and unavailable to anon", () => {
  assert.match(admin, /security definer/i);
  assert.match(admin, /set search_path = ''/i);
  assert.match(admin, /alter function private\.is_admin\(\) owner to postgres/i);
  assert.match(admin, /revoke all on function private\.is_admin\(\) from public, anon, authenticated/i);
  assert.match(admin, /grant execute on function private\.is_admin\(\) to authenticated/i);
});

test("storage policies confine writes to the authenticated owner's folder", () => {
  assert.match(storage, /values\s*\([\s\S]*'listing-images'[\s\S]*true[\s\S]*5242880/i);
  assert.match(storage, /array\['image\/jpeg', 'image\/png', 'image\/webp'\]/);
  for (const operation of ["insert", "update", "delete"]) {
    const policy = storage.match(new RegExp(`create policy listing_images_owner_${operation}[\\s\\S]*?;`, "i"))?.[0];
    assert.ok(policy, `owner ${operation} policy exists`);
    assert.match(policy, /bucket_id = 'listing-images'/);
    assert.match(policy, /storage\.foldername\(name\)/);
    assert.match(policy, /auth\.uid\(\)/);
  }
});

test("pgTAP security cases cover escalation, moderation, audit, and notification", () => {
  assert.match(securityTests, /select plan\(37\)/);
  const assertionCount = [...securityTests.matchAll(/^select\s+(?:has_table|ok|is|throws_ok|lives_ok)\(/gim)].length;
  assert.equal(assertionCount, 37, "pgTAP plan must match executable assertions");
  for (const token of [
    "buyer.qa@example.test",
    "seller.qa@example.test",
    "broker.qa@example.test",
    "admin.qa@example.test",
    "self-promo.qa@example.test",
    "cannot grant administrator access",
    "buyer cannot create a listing owned by another user",
    "seller can insert own listing with RETURNING",
    "seller INSERT RETURNING row is owner-scoped",
    "anonymous role cannot execute admin moderation RPC",
    "non-admin moderation RPC is denied",
    "buyer can request an active seller listing",
    "buyer can read sent order",
    "buyer cannot create an order as another user",
    "seller can read received order",
    "unrelated broker cannot read order",
    "admin can moderate isolated test listing",
    "moderation creates an audit event",
    "moderation notifies listing owner",
    "image delete policy restricts paths to owner",
    "buyer can upload into own UUID folder",
    "buyer cannot upload into seller UUID folder",
    "database enforces owner-scoped image delete policy",
    "unrelated buyer cannot read hidden listing",
  ]) assert.ok(securityTests.includes(token), `pgTAP suite must include ${token}`);
});

test("cloud Storage deletion QA verifies object metadata, not cached downloads", () => {
  assert.match(cloudQa, /\/storage\/v1\/object\/list\/listing-images/);
  assert.match(cloudQa, /seller Storage object listing before delete/);
  assert.match(cloudQa, /seller Storage object listing after unauthorized delete/);
  assert.match(cloudQa, /seller Storage object listing after owner delete/);
  assert.match(cloudQa, /cross-user delete must not remove the seller's object/);
  assert.match(cloudQa, /owner Storage deletion must remove the object/);
  assert.doesNotMatch(cloudQa, /object\/authenticated\/listing-images/);
});

test("cloud browser QA validates the isolated preview and navigates to a URL string", () => {
  assert.match(cloudBrowserQa, /projectUrl\.hostname, `\$\{expectedRef\}\.supabase\.co`/);
  assert.match(cloudBrowserQa, /preview\.hostname\.endsWith\("\.workers\.dev"\)/);
  assert.match(cloudBrowserQa, /preview\.hostname\.includes\("fuad-marketplace-qa"\)/);
  assert.match(cloudBrowserQa, /const navigationUrl = new URL\("\/system-check", preview\)\.href/);
  assert.match(cloudBrowserQa, /page\.goto\(navigationUrl/);
  assert.match(systemCheckPanel, /data-testid="supabase-database-check"/);
  assert.match(systemCheckPanel, /data-testid="listing-images-storage-check"/);
  assert.match(cloudBrowserQa, /await selectLanguage\(page, "EN"\)/);
  assert.match(cloudBrowserQa, /getByTestId\("supabase-database-check"\)/);
  assert.match(cloudBrowserQa, /getByTestId\("listing-images-storage-check"\)/);
  assert.match(cloudBrowserQa, /expectedCommit: process\.env\.GITHUB_SHA/);
  assert.match(cloudBrowserQa, /accessHeadersApplied/);
  assert.match(cloudBrowserQa, /"CF-Access-Client-Id": accessId/);
  assert.match(cloudBrowserQa, /"CF-Access-Client-Secret": accessSecret/);
  assert.match(cloudBrowserQa, /navigationStatus/);
  assert.match(cloudBrowserQa, /finalUrl = sanitizeUrl\(page\.url\(\)\)/);
  assert.match(cloudBrowserQa, /pageTitle = sanitizeText/);
  assert.match(cloudBrowserQa, /previewResponses/);
  assert.match(cloudBrowserQa, /failedResponses/);
  assert.match(cloudBrowserQa, /consoleErrors/);
  assert.match(cloudBrowserQa, /pageErrors/);
  assert.match(cloudBrowserQa, /failedRequests/);
  assert.match(cloudBrowserQa, /requestUrl\.hostname !== expectedSupabaseHost/);
  assert.match(cloudBrowserQa, /return route\.abort\(\)/);
  assert.match(cloudBrowserQa, /await selectLanguage\(page, translation\.button\)/);
  for (const locale of [
    '{ button: "OR", lang: "om", heading: "Qorannoo sirnaa" }',
    '{ button: "EN", lang: "en", heading: "System check" }',
    '{ button: "አማ", lang: "am", heading: "የስርዓት ምርመራ" }',
  ]) assert.ok(cloudBrowserQa.includes(locale), `browser QA must retain ${locale}`);
  assert.match(cloudBrowserQa, /browser-failure\.html/);
  assert.match(cloudBrowserQa, /browser-failure\.png/);
  assert.match(qaWorkflow, /QA_BROWSER_DIAGNOSTICS_DIR:/);
  assert.match(qaWorkflow, /uses: actions\/upload-artifact@v4/);
  assert.match(qaWorkflow, /if: \$\{\{ always\(\) && \(inputs\.verify_preview \|\| inputs\.run_live_qa\) \}\}/);
});

test("local Supabase config cannot target either known production project", () => {
  const config = read("supabase/config.toml");
  assert.match(config, /project_id = "fuad-pr23-qa-local"/);
  assert.doesNotMatch(config, /voebwdpwwibghfydgawa|gdckzjtneidkngfjfjlx/);
});

test("Cloudflare QA build is pinned to the isolated project and generated vars", () => {
  const buildScript = read("scripts/build-cloudflare-qa.mjs");
  assert.match(buildScript, /const expectedProjectRef = "wyoqgdgzrcgfhsdektxi"/);
  assert.match(buildScript, /projectUrl\.hostname !== `\$\{expectedProjectRef\}\.supabase\.co`/);
  assert.match(buildScript, /\/auth\/v1\/health/);
  assert.match(buildScript, /claims\.role === "service_role"/);
  assert.match(buildScript, /target\.vars\.NEXT_PUBLIC_SUPABASE_URL = projectUrl\.origin/);
  assert.match(buildScript, /target\.vars\.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = publishableKey/);
  assert.doesNotMatch(buildScript, /voebwdpwwibghfydgawa|gdckzjtneidkngfjfjlx/);
});

test("protected preview network verification runs without migrations or live accounts", () => {
  const previewOnlyConditions = [...qaWorkflow.matchAll(/if: \$\{\{ inputs\.verify_preview \|\| inputs\.run_live_qa \}\}/g)];
  assert.equal(previewOnlyConditions.length, 2, "Playwright install and browser check support preview-only mode");
  assert.match(qaWorkflow, /name: Apply migrations to verified QA project\s+if: \$\{\{ inputs\.apply_migrations \}\}/);
  assert.match(qaWorkflow, /name: Run pgTAP security suite against verified QA project\s+if: \$\{\{ inputs\.run_live_qa \}\}/);
  assert.match(qaWorkflow, /name: Verify QA preview network, translations, and mobile layouts\s+if: \$\{\{ inputs\.verify_preview \|\| inputs\.run_live_qa \}\}/);
});
