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
  await writeFile(path.join(diagnosticsDirectory, "browser-failure.json"), JSON.stringify(diagnostics, null, 2));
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

const routeFetchTimeout = 8000;
const routeHandlerTimeout = 12000;
const routeDrainTimeout = 15000;
const closeTimeout = 5000;

async function within(promise, milliseconds, operation) {
  let timer;
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => {
          const error = new Error(`${operation} exceeded ${milliseconds}ms.`);
          error.name = "TimeoutError";
          reject(error);
        }, milliseconds);
      }),
    ]);
  } finally {
    clearTimeout(timer);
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
    timeout: routeFetchTimeout,
  });
  try {
    await route.fulfill({ response });
  } finally {
    await response.dispose();
  }
}

function routedContext(context, label) {
  const routingFailures = [];
  const pending = new Set();
  return {
    handle(handler) {
      return async (route) => {
        const request = route.request();
        const entry = { type: request.resourceType(), started: Date.now(), url: sanitizeUrl(request.url()) };
        pending.add(entry);
        try {
          await within(handler(route), routeHandlerTimeout, "Preview route handler");
        } catch (error) {
          // Playwright call logs can contain Access headers.
          const operation = /route\.(fetch|fulfill|continue|abort):/.exec(error.message)?.[1] ?? "handler";
          const failure = new Error(`[${label}] ${entry.type} route ${operation} failed (${error.name}) after ${Date.now() - entry.started}ms: ${entry.url}`);
          routingFailures.push(failure);
          console.error(failure.message);
          // A failed fulfill may already have settled the request.
          await within(route.abort("failed"), 2000, "Abort failed preview route").catch(() => {});
        } finally {
          pending.delete(entry);
        }
      };
    },
    async close(routeOwner, testFailure) {
      console.log(`[${label}] draining ${pending.size} routed request(s)`);
      try {
        await within(routeOwner.unrouteAll({ behavior: "wait" }), routeDrainTimeout, "Drain preview routes");
      } catch {
        const unfinished = [...pending].map(({type, started}) => `${type}:${Date.now() - started}ms`).join(", ");
        const failure = new Error(`[${label}] route drain failed or timed out; unfinished routes: ${unfinished || "none tracked"}.`);
        routingFailures.push(failure);
        console.error(failure.message);
      } finally {
        try {
          await within(context.close(), closeTimeout, "Close preview context");
          console.log(`[${label}] context closed`);
        } catch {
          routingFailures.push(new Error(`[${label}] context close failed or timed out.`));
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

if (process.env.QA_VERIFY_ACCESS === "true") {
  const protectedOrigin = "https://pr23-git-qa-fuad-marketplace-qa.hamiltoninternational8.workers.dev";
  assert.equal(preview.origin, protectedOrigin);
  for (const pathname of ["/system-check", "/api/health"]) {
    const response = await fetch(new URL(pathname, preview), {
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    const location = response.headers.get("location");
    await response.body?.cancel();
    assert.ok([302, 303, 307, 308].includes(response.status), `${pathname} must reject unauthenticated access`);
    assert.ok(location, `${pathname} must redirect unauthenticated users to Cloudflare Access`);
    const destination = new URL(location, preview);
    assert.ok(destination.protocol === "https:" && destination.hostname.endsWith(".cloudflareaccess.com"));
    assert.ok(destination.pathname.startsWith("/cdn-cgi/access/login"));
    console.log(`PASS Cloudflare Access protects ${pathname}`);
  }
}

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
  routing = routedContext(context, "public preview");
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

  console.log("[public preview] opening system check and observing Supabase traffic");
  // Arm the network listener before loading the authenticated document.
  const [supabaseRequest] = await Promise.all([
    page.waitForRequest(
      (request) => new URL(request.url()).hostname.endsWith(".supabase.co"),
      { timeout: 10000 },
    ),
    page.goto(navigationUrl, { waitUntil: "commit", timeout: 10000 }).then(async (response) => {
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
  console.error(`[public preview] check failed (${error.name}); collecting browser diagnostics`);
  try {
    await mkdir(diagnosticsDirectory, { recursive: true });
    await within(captureBrowserFailureDiagnostics(page, diagnostics, error), 8000, "Capture browser diagnostics");
    console.error(`Browser failure diagnostics saved to ${diagnosticsDirectory}`);
  } catch (captureError) {
    console.error(`Browser failure diagnostics capture failed: ${sanitizeText(captureError)}`);
  }
  throw error;
} finally {
  try {
    if (routing) await routing.close(page ?? context, testFailure);
  } finally {
    await within(browser.close(), closeTimeout, "Close public preview browser");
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

async function captureRoleFailure(rolePage, report) {
  await mkdir(diagnosticsDirectory, { recursive: true });
  await writeFile(path.join(diagnosticsDirectory, `authenticated-${report.role}.json`), JSON.stringify(report, null, 2));

  // Only capture a known, public heading. Signed-in pages can display account and listing data.
  if (rolePage?.url().startsWith(`${preview.origin}/admin?`)) {
    const heading = rolePage.getByRole("heading", { name: "This account is not an admin", exact: true });
    if (await heading.isVisible()) {
      await heading.screenshot({ path: path.join(diagnosticsDirectory, `admin-denial-${report.role}.png`), timeout: 2000, animations: "disabled" });
    }
  }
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
      const routing = routedContext(context, role);
      let testFailure;
      let stage = "preview sign-in page";
      let activePage;
      const report = { role, responses: [], requestFailures: [], consoleErrors: [], pageErrors: [] };
      context.on("response", (response) => {
        const request = response.request();
        report.responses.push({ type: request.resourceType(), url: sanitizeUrl(response.url()), status: response.status() });
      });
      context.on("requestfailed", (request) => {
        report.requestFailures.push({ type: request.resourceType(), url: sanitizeUrl(request.url()), error: request.failure()?.errorText });
      });
      try {
        console.log(`[${role}] starting authenticated preview checks`);
        await context.route("**/*", routing.handle((route) => {
          const origin = new URL(route.request().url()).origin;
          if (origin === qaOrigin) return route.continue();
          if (origin !== preview.origin) return route.abort();
          return accessPreview(route);
        }));
        await context.addInitScript(() => localStorage.setItem("fuad-marketplace-language-v1", "en"));
        async function newRolePage() {
          const page = await context.newPage();
          activePage = page;
          page.setDefaultTimeout(15000);
          page.on("pageerror", (error) => report.pageErrors.push(error.name));
          page.on("console", (message) => {
            if (message.type() !== "error") return;
            // Log browser error codes and source paths, without application-supplied console text.
            report.consoleErrors.push({
              url: sanitizeUrl(message.location().url),
              browserError: message.text().match(/net::ERR_[A-Z_]+/)?.[0] ?? null,
            });
          });
          return page;
        }

        async function open(pathname, page = rolePage) {
          console.log(`[${role}] opening ${pathname}`);
          const response = await page.goto(previewDocument(pathname), { waitUntil: "load", timeout: 15000 });
          report.document = { pathname, status: response?.status(), url: sanitizeUrl(page.url()),
            commitMatches: response?.headers()["x-fuad-qa-commit"] === process.env.GITHUB_SHA,
            noStore: response?.headers()["cache-control"]?.includes("no-store") ?? false };
          assert.equal(new URL(page.url()).origin, preview.origin);
          assertCurrentDocument(response);
        }

        const rolePage = await newRolePage();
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
          const postPage = await newRolePage();
          await open("/post", postPage);
          await postPage.locator('select').filter({ has: postPage.locator('option[value="sell"]') }).selectOption("sell");
          await postPage.locator('input[type="file"][multiple]').waitFor();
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
        // Keep the previous page alive so deferred chunks can settle during this navigation.
        const adminPage = await newRolePage();
        report.document = null;
        const [profileResponse] = await Promise.all([
          adminPage.waitForResponse((response) => {
            const url = new URL(response.url());
            return url.origin === qaOrigin && url.pathname === "/rest/v1/profiles";
          }),
          open("/admin", adminPage),
        ]);
        report.profile = { status: profileResponse.status() };
        assert.ok(profileResponse.ok(), "Admin authorization profile request must succeed");
        const profiles = await profileResponse.json();
        report.profile.rows = profiles.length;
        report.profile.role = ["buyer", "seller", "broker"].includes(profiles[0]?.role) ? profiles[0].role : null;
        report.profile.isAdmin = typeof profiles[0]?.is_admin === "boolean" ? profiles[0].is_admin : null;
        console.log(`[${role}] Admin authorization profile ${JSON.stringify(report.profile)}`);
        assert.equal(profiles.length, 1);
        assert.equal(profiles[0].role, role === "admin" ? "buyer" : role);
        assert.equal(profiles[0].is_admin, role === "admin");
        if (role === "admin") {
          await adminPage.getByRole("heading", { name: "Moderation audit", exact: true }).waitFor();
          assert.equal(await adminPage.locator(".ops-alert").count(), 0);
        } else {
          await adminPage.getByRole("heading", { name: "This account is not an admin", exact: true }).waitFor();
        }

      } catch (error) {
        // Playwright errors can include input values or account details.
        testFailure = new Error(`Authenticated preview QA failed for ${role} at ${stage} (${error.name}).`);
        report.stage = stage;
        report.errorType = error.name;
        report.finalUrl = activePage ? sanitizeUrl(activePage.url()) : null;
        console.error(testFailure.message, JSON.stringify({ document: report.document, profile: report.profile, finalUrl: report.finalUrl }));
        await within(captureRoleFailure(activePage, report), 4000, "Capture authenticated role diagnostics").catch(() => {
          console.error(`[${role}] role diagnostic capture failed or timed out`);
        });
        throw testFailure;
      } finally {
        await routing.close(context, testFailure);
      }
      console.log(`PASS authenticated preview ${role} workflow and Admin permissions`);
    }
  } finally {
    await within(roleBrowser.close(), closeTimeout, "Close authenticated preview browser");
  }
}
