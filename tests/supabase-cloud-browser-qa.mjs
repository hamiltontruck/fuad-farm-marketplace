import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

const { chromium } = await import(pathToFileURL(process.env.FUAD_PLAYWRIGHT_PATH).href);
const preview = new URL(process.env.SUPABASE_QA_PREVIEW_URL);
const expectedRef = "wyoqgdgzrcgfhsdektxi";
const projectRef = process.env.SUPABASE_QA_PROJECT_REF;
const projectUrl = new URL(process.env.SUPABASE_QA_URL);
const accessId = process.env.CLOUDFLARE_ACCESS_CLIENT_ID;
const accessSecret = process.env.CLOUDFLARE_ACCESS_CLIENT_SECRET;
const diagnosticsDirectory = process.env.QA_BROWSER_DIAGNOSTICS_DIR ?? path.resolve("qa-browser-diagnostics");

function sanitizeUrl(value) {
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}${url.search ? "?[REDACTED]" : ""}`;
  } catch {
    return "[invalid URL]";
  }
}

function sanitizeText(value) {
  return String(value)
    .replace(/(authorization|cf-access-client-(?:id|secret)|apikey|access_token|refresh_token|password|secret)(\s*[:=]\s*)["']?[^"'\s,;<>]+/gi, "$1$2[REDACTED]")
    .replace(/\bBearer\s+\S+/gi, "Bearer [REDACTED]")
    .replace(/sb_(?:publishable|secret)_[A-Za-z0-9_-]+/gi, "[REDACTED_SUPABASE_KEY]")
    .replace(/https?:\/\/[^\s"'<>?]+\?[^\s"'<>]*/g, (value) => sanitizeUrl(value));
}

function sanitizeHtml(value) {
  return sanitizeText(value)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "<script>[script content redacted]</script>")
    .replace(/\s(value)=("[^"]*"|'[^']*')/gi, " $1=\"[REDACTED]\"");
}

async function captureBrowserFailureDiagnostics(page, diagnostics, error) {
  const captureErrors = [];
  diagnostics.failure = sanitizeText(error instanceof Error ? error.stack ?? error.message : error);
  if (page) {
    diagnostics.finalUrl = sanitizeUrl(page.url());
    diagnostics.finalHostMatchesPreview = (() => {
      try { return new URL(page.url()).hostname === preview.hostname; } catch { return false; }
    })();
    diagnostics.pageTitle = sanitizeText(await page.title().catch((caught) => `Unavailable: ${caught}`));
    diagnostics.htmlLanguage = await page.locator("html").getAttribute("lang").catch(() => null);
    diagnostics.opsCheckTexts = (await page.locator(".ops-check").allTextContents().catch((caught) => {
      captureErrors.push(`Could not read .ops-check DOM: ${sanitizeText(caught)}`);
      return [];
    })).map(sanitizeText);
    diagnostics.englishDatabaseLabelPresent = diagnostics.opsCheckTexts.some((text) => text.includes("Supabase database"));
    diagnostics.supabaseHostsObserved = [...diagnostics.supabaseHostsObserved];
    diagnostics.blockedSupabaseHosts = [...diagnostics.blockedSupabaseHosts];
    try {
      await writeFile(path.join(diagnosticsDirectory, "browser-failure.html"), sanitizeHtml(await page.content()));
    } catch (caught) {
      captureErrors.push(`Could not save sanitized HTML: ${sanitizeText(caught)}`);
    }
    try {
      await page.screenshot({ path: path.join(diagnosticsDirectory, "browser-failure.png"), fullPage: true, timeout: 5000 });
    } catch (caught) {
      captureErrors.push(`Could not save screenshot: ${sanitizeText(caught)}`);
    }
  }
  diagnostics.captureErrors = captureErrors;
  try {
    await mkdir(diagnosticsDirectory, { recursive: true });
    await writeFile(path.join(diagnosticsDirectory, "browser-failure.json"), JSON.stringify(diagnostics, null, 2));
  } catch (caught) {
    console.error(`Could not write browser diagnostics: ${sanitizeText(caught)}`);
  }
}

async function accessPreview(route) {
  const response = await route.fetch({
    headers: {
      ...route.request().headers(),
      ...(route.request().isNavigationRequest() ? { "Cache-Control": "no-cache" } : {}),
      "CF-Access-Client-Id": accessId,
      "CF-Access-Client-Secret": accessSecret,
    },
    maxRedirects: 0,
  });
  try {
    await route.fulfill({ response });
  } finally {
    await response.dispose();
  }
}

function routedContext(context) {
  const routingFailures = [];
  return {
    handle(handler) {
      return async (route) => {
        try {
          await handler(route);
        } catch (error) {
          // Route callbacks run outside the test promise. Record failures and unblock the request.
          // Do not include Playwright call logs, which can contain Access headers.
          routingFailures.push(new Error(
            `Preview ${route.request().resourceType()} route failed (${error.name}).`,
          ));
          await route.abort("failed").catch(() => {});
        }
      };
    },
    async close(routeOwner, testFailure) {
      try {
        // route.fetch and response disposal both require the context to remain open.
        await routeOwner.unrouteAll({ behavior: "wait" });
      } catch {
        routingFailures.push(new Error("Could not drain the preview route handlers."));
      } finally {
        try {
          await context.close();
        } catch {
          routingFailures.push(new Error("Could not close the preview browser context."));
        }
      }
      if (routingFailures.length) {
        if (testFailure) {
          throw new AggregateError([testFailure, ...routingFailures], testFailure.message);
        }
        throw new AggregateError(routingFailures, "Preview request routing or cleanup failed.");
      }
    },
  };
}

async function selectLanguage(page, button) {
  const languageButton = page.getByRole("button", { name: button, exact: true });
  if (!(await languageButton.isVisible().catch(() => false))) {
    await page.locator(".fuad-more").locator("summary").click();
  }
  await languageButton.click();
}

assert.equal(projectRef, expectedRef);
assert.equal(projectUrl.hostname, `${expectedRef}.supabase.co`);
assert.ok(preview.hostname.endsWith(".workers.dev"));
assert.ok(preview.hostname.includes("fuad-marketplace-qa"));
assert.ok(accessId && accessSecret, "Cloudflare Access service-token credentials are required");

function previewDocument(pathname) {
  const url = new URL(pathname, preview);
  url.searchParams.set("qa_revision", process.env.GITHUB_SHA);
  return url.href;
}

function assertCurrentDocument(response) {
  assert.equal(response?.status(), 200, "protected preview document must respond successfully");
  assert.equal(response.headers()["x-fuad-qa-commit"], process.env.GITHUB_SHA,
    "preview document must come from the Worker revision reported by health");
  assert.match(response.headers()["cache-control"] ?? "", /(?:^|,\s*)no-store(?:,|$)/);
}

const navigationUrl = previewDocument("/system-check");
const expectedSupabaseHost = `${expectedRef}.supabase.co`;
const diagnostics = {
  expectedCommit: process.env.GITHUB_SHA ?? null,
  expectedProjectRef: expectedRef,
  configuredProjectRef: projectRef,
  configuredSupabaseHost: projectUrl.hostname,
  expectedSupabaseHost: `${expectedRef}.supabase.co`,
  previewUrl: sanitizeUrl(preview.href),
  accessServiceTokenConfigured: Boolean(accessId && accessSecret),
  accessHeadersApplied: false,
  navigationUrl: sanitizeUrl(navigationUrl),
  navigationStatus: null,
  htmlLanguage: null,
  previewResponses: [],
  failedResponses: [],
  supabaseHostsObserved: new Set(),
  blockedSupabaseHosts: new Set(),
  consoleErrors: [],
  pageErrors: [],
  failedRequests: [],
  opsCheckTexts: [],
};

const browser = await chromium.launch({ headless: true });
let page;
let context;
let routing;
let testFailure;
try {
  context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  routing = routedContext(context);
  page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on("console", (message) => {
    if (message.type() === "error") diagnostics.consoleErrors.push(sanitizeText(message.text()));
  });
  page.on("pageerror", (error) => diagnostics.pageErrors.push(sanitizeText(error.stack ?? error.message)));
  page.on("requestfailed", (request) => diagnostics.failedRequests.push({
    method: request.method(),
    url: sanitizeUrl(request.url()),
    error: sanitizeText(request.failure()?.errorText ?? "unknown network failure"),
  }));
  page.on("request", (request) => {
    const hostname = new URL(request.url()).hostname;
    if (hostname.endsWith(".supabase.co")) diagnostics.supabaseHostsObserved.add(hostname);
  });
  page.on("response", (response) => {
    const url = new URL(response.url());
    if (response.status() >= 400) {
      diagnostics.failedResponses.push({
        url: sanitizeUrl(response.url()),
        status: response.status(),
        contentType: response.headers()["content-type"] ?? null,
      });
    }
    if (url.origin === preview.origin) {
      diagnostics.previewResponses.push({
        url: sanitizeUrl(response.url()),
        status: response.status(),
        contentType: response.headers()["content-type"] ?? null,
      });
    }
  });
  await page.route("**/*", routing.handle((route) => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.hostname.endsWith(".supabase.co") && requestUrl.hostname !== expectedSupabaseHost) {
      diagnostics.blockedSupabaseHosts.add(requestUrl.hostname);
      return route.abort();
    }
    if (requestUrl.origin !== preview.origin) return route.continue();
    diagnostics.accessHeadersApplied = true;
    return accessPreview(route);
  }));
  assert.ok(process.env.GITHUB_SHA, "the expected PR commit must be provided");
  await assertEventually(async () => {
    const healthResponse = await page.goto(new URL("/api/health", preview).href, {
      waitUntil: "domcontentloaded",
      timeout: 10000,
    });
    assert.equal(new URL(page.url()).origin, preview.origin, "health must stay on the authenticated preview");
    const health = await healthResponse?.json().catch(() => null);
    diagnostics.health = {
      status: healthResponse?.status() ?? null,
      backend: health?.backend === "supabase" ? "supabase" : null,
      projectRef: health?.projectRef === expectedRef ? expectedRef : null,
      sourceCommit: /^[0-9a-f]{40}$/.test(health?.sourceCommit ?? "") ? health.sourceCommit : null,
      database: health?.checks?.database === true,
      photoStorage: health?.checks?.photoStorage === true,
      legacyChecks: typeof health?.checks?.adminConfigured === "boolean",
    };
    assert.equal(healthResponse?.status(), 200, "QA preview health endpoint must respond successfully");
    assert.ok(health);
    diagnostics.servedCommit = health.sourceCommit;
    assert.equal(health.sourceCommit, process.env.GITHUB_SHA, "preview must serve the tested PR commit");
    assert.equal(health.backend, "supabase");
    assert.equal(health.projectRef, expectedRef);
    assert.deepEqual(health.checks, { api: true, database: true, photoStorage: true });
  }, 45000);
  console.log(`PASS preview runtime health ${JSON.stringify(diagnostics.health)}`);

  // Arm the network listener before loading the authenticated document.
  const [supabaseRequest] = await Promise.all([
    page.waitForRequest(
      (request) => new URL(request.url()).hostname.endsWith(".supabase.co"),
      { timeout: 10000 },
    ),
    page.goto(navigationUrl, { waitUntil: "commit" }).then(async (response) => {
      diagnostics.navigationStatus = response?.status() ?? null;
      diagnostics.documentCommit = response?.headers()["x-fuad-qa-commit"] ?? null;
      assert.equal(new URL(page.url()).origin, preview.origin, "preview must not remain at Cloudflare Access login");
      assertCurrentDocument(response);
    }),
  ]);
  await page.locator(".fuad-bottom-nav").waitFor({ state: "visible" });
  assert.equal(new URL(supabaseRequest.url()).hostname, expectedSupabaseHost, "preview browser must connect only to the isolated QA Supabase project");
  assert.deepEqual([...diagnostics.supabaseHostsObserved], [expectedSupabaseHost]);
  assert.ok(diagnostics.accessHeadersApplied, "Cloudflare Access service-token headers must be applied to preview requests");

  await selectLanguage(page, "EN");
  assert.equal(await page.locator("html").getAttribute("lang"), "en", "initialize the system-check page in English");

  const database = page.getByTestId("supabase-database-check").locator("strong");
  const storage = page.getByTestId("listing-images-storage-check").locator("strong");
  await assertEventually(async () => {
    assert.equal((await database.textContent())?.trim(), "PASS");
    assert.equal((await storage.textContent())?.trim(), "PASS");
  }, 30000);
  console.log("PASS Cloudflare Access preview reaches the configured isolated Supabase database and Storage");

  const translations = [
    { button: "OR", lang: "om", heading: "Qorannoo sirnaa" },
    { button: "EN", lang: "en", heading: "System check" },
    { button: "አማ", lang: "am", heading: "የስርዓት ምርመራ" },
  ];
  for (const translation of translations) {
    await selectLanguage(page, translation.button);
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

} catch (error) {
  testFailure = error;
  try {
    await mkdir(diagnosticsDirectory, { recursive: true });
    await captureBrowserFailureDiagnostics(page, diagnostics, error);
    console.error(`Browser failure diagnostics saved to ${diagnosticsDirectory}`);
  } catch (captureError) {
    console.error(`Browser failure diagnostics capture failed: ${sanitizeText(captureError)}`);
  }
  throw error;
} finally {
  try {
    if (routing) await routing.close(page ?? context, testFailure);
  } finally {
    await browser.close();
  }
}

if (process.env.QA_AUTHENTICATED_PREVIEW === "true") {
  await checkAuthenticatedRoleViews();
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

async function checkAuthenticatedRoleViews() {
  const roles = ["buyer", "seller", "broker", "admin"];
  const qaOrigin = `https://${expectedSupabaseHost}`;
  const roleBrowser = await chromium.launch({ headless: true });
  try {
    for (const role of roles) {
      const context = await roleBrowser.newContext({
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        serviceWorkers: "block",
      });
      const routing = routedContext(context);
      let testFailure;
      let stage = "preview sign-in page";
      try {
        await context.route("**/*", routing.handle((route) => {
          const origin = new URL(route.request().url()).origin;
          if (origin === qaOrigin) return route.continue();
          if (origin !== preview.origin) return route.abort();
          return accessPreview(route);
        }));
        await context.addInitScript(() => localStorage.setItem("fuad-marketplace-language-v1", "en"));
        const rolePage = await context.newPage();
        rolePage.setDefaultTimeout(15000);

        async function open(pathname) {
          const response = await rolePage.goto(previewDocument(pathname), { waitUntil: "domcontentloaded" });
          assert.equal(new URL(rolePage.url()).origin, preview.origin);
          assertCurrentDocument(response);
        }

        await open("/my-listings");
        stage = "real Supabase password login and owner listing query";
        const email = process.env[`QA_${role.toUpperCase()}_EMAIL`];
        const password = process.env[`QA_${role.toUpperCase()}_PASSWORD`];
        assert.ok(email && password);
        const form = rolePage.locator("form").filter({ has: rolePage.locator('input[type="password"]') });
        await form.getByLabel("Email", { exact: true }).fill(email);
        await form.getByLabel("Password", { exact: true }).fill(password);
        const [auth, ownListings] = await Promise.all([
          rolePage.waitForResponse((response) => {
            const url = new URL(response.url());
            return url.origin === qaOrigin && url.pathname === "/auth/v1/token" && response.request().method() === "POST";
          }),
          rolePage.waitForResponse((response) => {
            const url = new URL(response.url());
            return url.origin === qaOrigin && url.pathname === "/rest/v1/listings" && url.searchParams.has("owner_id");
          }),
          form.locator('button[type="submit"]').click(),
        ]);
        assert.ok(auth.ok() && ownListings.ok());
        await rolePage.getByLabel("Customer listing summary").waitFor();

        if (role === "buyer" || role === "seller") {
          stage = "authenticated Orders inbox and filter";
          await open("/orders");
          const filter = rolePage.locator(".fuad-order-tabs button")
            .filter({ hasText: role === "buyer" ? "Sent" : "Received" });
          await filter.locator("strong").filter({ hasText: /^\d+$/ }).waitFor();
          await filter.click();
          assert.equal(await filter.getAttribute("aria-pressed"), "true");
        }
        if (role === "seller") {
          stage = "seller listing form and image picker";
          await open("/post");
          await rolePage.locator('select').filter({ has: rolePage.locator('option[value="sell"]') }).selectOption("sell");
          await rolePage.locator('input[type="file"][multiple]').waitFor();
        }
        if (role === "broker") {
          stage = "authenticated broker dashboard";
          const [listings] = await Promise.all([
            rolePage.waitForResponse((response) => {
              const url = new URL(response.url());
              return url.origin === qaOrigin && url.pathname === "/rest/v1/listings" && url.searchParams.has("owner_id");
            }),
            open("/broker-dashboard"),
          ]);
          assert.ok(listings.ok());
          await rolePage.getByLabel("Search broker listings", { exact: true }).waitFor();
        }

        stage = role === "admin" ? "authorized moderation audit view" : "Admin access denial";
        const [profileResponse] = await Promise.all([
          rolePage.waitForResponse((response) => {
            const url = new URL(response.url());
            return url.origin === qaOrigin && url.pathname === "/rest/v1/profiles";
          }),
          open("/admin"),
        ]);
        assert.ok(profileResponse.ok());
        const profiles = await profileResponse.json();
        assert.equal(profiles.length, 1);
        assert.equal(profiles[0].role, role === "admin" ? "buyer" : role);
        assert.equal(profiles[0].is_admin, role === "admin");
        if (role === "admin") {
          await rolePage.getByRole("heading", { name: "Moderation audit", exact: true }).waitFor();
          assert.equal(await rolePage.locator(".ops-alert").count(), 0);
        } else {
          await rolePage.getByRole("heading", { name: "This account is not an admin", exact: true }).waitFor();
        }

      } catch {
        // Playwright errors can include input values or account details.
        testFailure = new Error(`Authenticated preview QA failed for ${role} at ${stage}.`);
        throw testFailure;
      } finally {
        await routing.close(context, testFailure);
      }
      console.log(`PASS authenticated preview ${role} workflow and Admin permissions`);
    }
  } finally {
    await roleBrowser.close();
  }
}
