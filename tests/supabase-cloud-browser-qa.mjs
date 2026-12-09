import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";

const { chromium } = await import(pathToFileURL(process.env.FUAD_PLAYWRIGHT_PATH).href);
const preview = new URL(process.env.SUPABASE_QA_PREVIEW_URL);
const expectedRef = "wyoqgdgzrcgfhsdektxi";
const projectRef = process.env.SUPABASE_QA_PROJECT_REF;
const projectUrl = new URL(process.env.SUPABASE_QA_URL);
const accessId = process.env.CLOUDFLARE_ACCESS_CLIENT_ID;
const accessSecret = process.env.CLOUDFLARE_ACCESS_CLIENT_SECRET;

assert.equal(projectRef, expectedRef);
assert.equal(projectUrl.hostname, `${expectedRef}.supabase.co`);
assert.ok(preview.hostname.endsWith(".workers.dev"));
assert.ok(preview.hostname.includes("fuad-marketplace-qa"));
assert.ok(accessId && accessSecret, "Cloudflare Access service-token credentials are required");

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  await page.route("**/*", (route) => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.origin !== preview.origin) return route.continue();
    return route.continue({
      headers: {
        ...route.request().headers(),
        "CF-Access-Client-Id": accessId,
        "CF-Access-Client-Secret": accessSecret,
      },
    });
  });
  const supabaseHosts = new Set();
  page.on("request", (request) => {
    const hostname = new URL(request.url()).hostname;
    if (hostname.endsWith(".supabase.co")) supabaseHosts.add(hostname);
  });

  await page.goto(new URL("/system-check", preview).href, { waitUntil: "domcontentloaded" });
  assert.equal(new URL(page.url()).hostname, preview.hostname, "preview must not remain at Cloudflare Access login");
  await page.locator(".fuad-bottom-nav").waitFor({ state: "visible" });

  const database = page.locator(".ops-check").filter({ hasText: "Supabase database" });
  const storage = page.locator(".ops-check").filter({ hasText: "listing-images Storage" });
  await assertEventually(async () => {
    assert.equal((await database.locator("strong").textContent())?.trim(), "PASS");
    assert.equal((await storage.locator("strong").textContent())?.trim(), "PASS");
  }, 30000);
  assert.deepEqual([...supabaseHosts], [`${expectedRef}.supabase.co`]);
  console.log("PASS Cloudflare Access preview reaches the configured isolated Supabase database and Storage");

  const translations = [
    { button: "OR", lang: "om", heading: "Qorannoo sirnaa" },
    { button: "EN", lang: "en", heading: "System check" },
    { button: "አማ", lang: "am", heading: "የስርዓት ምርመራ" },
  ];
  for (const translation of translations) {
    const menu = page.locator(".fuad-more");
    if (!(await page.getByRole("button", { name: translation.button, exact: true }).isVisible().catch(() => false))) {
      await menu.locator("summary").click();
    }
    await page.getByRole("button", { name: translation.button, exact: true }).click();
    await page.getByRole("heading", { name: translation.heading, exact: true }).waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), translation.lang);
    console.log(`PASS preview language ${translation.lang}`);
  }

  for (const width of [320, 360, 390, 412, 430]) {
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(100);
    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      content: document.documentElement.scrollWidth,
    }));
    assert.ok(dimensions.content <= dimensions.viewport + 1, `system-check overflow at ${width}px: ${JSON.stringify(dimensions)}`);
    await page.locator(".fuad-bottom-nav").waitFor({ state: "visible" });
    console.log(`PASS preview mobile navigation/layout ${width}px`);
  }

  await context.close();
} finally {
  await browser.close();
}

async function assertEventually(assertion, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      await assertion();
      return;
    } catch (error) {
      lastError = error;
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
  }
  throw lastError;
}